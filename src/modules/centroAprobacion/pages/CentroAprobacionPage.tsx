import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import RoleRoute from '../../../routes/RoleRoute';
import Button from '../../../shared/components/Button';
import Spinner from '../../../shared/components/Spinner';
import { useAuth } from '../../auth/hooks/useAuth';
import ModalCalificarProveedor from '../../proveedores/components/ModalCalificarProveedor';
import {
  aprobarDocumentos,
  aprobarProductos,
  listarDocumentosEnCola,
  listarFichasEnCola,
  listarProductosEnCola,
  obtenerPanorama,
} from '../api/centroAprobacionApi';
import Celebracion from '../components/Celebracion';
import ModoRevision, { type ElementoRevision, type ResumenRevision } from '../components/ModoRevision';
import PanoramaAprobacion from '../components/PanoramaAprobacion';
import PestanaDocumentos from '../components/PestanaDocumentos';
import PestanaFichas from '../components/PestanaFichas';
import PestanaProductos from '../components/PestanaProductos';
import PestanaProveedores from '../components/PestanaProveedores';
import type { DocumentoEnCola, PermisosCentro, ProductoEnCola, ProveedorPorAprobar, ResultadoLote } from '../types';
import { mensajeDeError, numero } from '../utils/formato';

type Pestana = 'proveedores' | 'fichas' | 'documentos' | 'productos';

/** Todas las consultas del centro cuelgan de esta clave: se refrescan juntas. */
const CLAVE = 'centro-aprobacion';

/** El servidor acepta hasta 100 por llamada; un lote más grande se parte. */
const TAMANO_LOTE = 100;

interface LotePendiente {
  tipo: 'documentos' | 'productos';
  ids: number[];
  nombres: Map<number, string>;
  proveedores: number;
}

interface LoteTerminado {
  tipo: 'documentos' | 'productos';
  aprobados: number;
  fallidos: { nombre: string; motivo: string }[];
  proveedoresAprobados: string[];
}

/** Qué puede hacer quien mira con este proveedor, en orden de utilidad. */
function accionPosible(p: ProveedorPorAprobar, permisos: PermisosCentro): 'ficha' | 'documentos' | 'productos' | null {
  if (permisos.fichas && p.pasos.ficha === 'por_calificar') return 'ficha';
  if (permisos.documentos && p.conteos.documentos_por_revisar > 0 && p.pasos.documentos !== 'sin_registrar') return 'documentos';
  if (permisos.productos && p.conteos.productos_en_calidad > 0) return 'productos';
  return null;
}

/**
 * Centro de aprobación: la bandeja única de quien califica proveedores.
 *
 * Antes, para saber qué revisar había que entrar proveedor por proveedor.
 * Acá está todo junto y ordenado: primero lo que deja a un proveedor
 * aprobado con menos revisiones, después lo que más lleva esperando.
 */
export default function CentroAprobacionPage() {
  const { esSistemas, esAdmin, esCalidad, esCompras } = useAuth();

  return (
    <RoleRoute allow={esSistemas || esAdmin || esCalidad || esCompras}>
      <Contenido />
    </RoleRoute>
  );
}

function Contenido() {
  const { esSistemas } = useAuth();
  const queryClient = useQueryClient();

  const [pestana, setPestana] = useState<Pestana>('proveedores');
  const [incluirSinRegistrar, setIncluirSinRegistrar] = useState(false);
  const [revision, setRevision] = useState<{ elementos: ElementoRevision[]; inicio: number } | null>(null);
  const [ficha, setFicha] = useState<{ id: number; nombre: string } | null>(null);
  const [abriendo, setAbriendo] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [lote, setLote] = useState<LotePendiente | null>(null);
  const [aprobandoLote, setAprobandoLote] = useState(false);
  const [loteTerminado, setLoteTerminado] = useState<LoteTerminado | null>(null);
  const [celebracion, setCelebracion] = useState<string[] | null>(null);

  const panorama = useQuery({ queryKey: [CLAVE, 'panorama'], queryFn: obtenerPanorama });
  const permisos = panorama.data?.permisos;

  const documentos = useQuery({
    queryKey: [CLAVE, 'documentos', incluirSinRegistrar],
    queryFn: () => listarDocumentosEnCola(incluirSinRegistrar),
    enabled: !!permisos?.documentos && pestana === 'documentos',
  });
  const productos = useQuery({
    queryKey: [CLAVE, 'productos'],
    queryFn: listarProductosEnCola,
    enabled: !!permisos?.productos && pestana === 'productos',
  });
  const fichas = useQuery({
    queryKey: [CLAVE, 'fichas'],
    queryFn: listarFichasEnCola,
    enabled: !!permisos?.fichas && pestana === 'fichas',
  });

  const refrescar = useCallback(() => queryClient.invalidateQueries({ queryKey: [CLAVE] }), [queryClient]);

  const proveedores = useMemo(() => panorama.data?.proveedores ?? [], [panorama.data]);
  const yaAprobados = useMemo(() => panorama.data?.proveedores_ya_aprobados ?? [], [panorama.data]);
  const siguiente = useMemo(
    () => (permisos ? proveedores.find((p) => accionPosible(p, permisos) !== null) : undefined),
    [proveedores, permisos]
  );

  // ---- Abrir el trabajo de un proveedor concreto ----

  const abrirDocumentos = useCallback(
    async (p: ProveedorPorAprobar) => {
      setAbriendo(p.id_proveedor);
      setAviso(null);
      try {
        const cola = await queryClient.fetchQuery({
          queryKey: [CLAVE, 'documentos', false],
          queryFn: () => listarDocumentosEnCola(false),
          staleTime: 20_000,
        });
        const suyos = cola.filter((d) => d.id_proveedor === p.id_proveedor);
        if (suyos.length === 0) {
          setAviso(`Los documentos de ${p.proveedor} ya no están en la cola. Se actualizó la lista.`);
          void refrescar();
          return;
        }
        setRevision({ elementos: suyos.map((documento) => ({ tipo: 'documento', documento })), inicio: 0 });
      } catch (e) {
        setAviso(mensajeDeError(e, 'No se pudieron cargar los documentos.'));
      } finally {
        setAbriendo(null);
      }
    },
    [queryClient, refrescar]
  );

  const abrirProductos = useCallback(
    async (p: ProveedorPorAprobar) => {
      setAbriendo(p.id_proveedor);
      setAviso(null);
      try {
        const cola = await queryClient.fetchQuery({
          queryKey: [CLAVE, 'productos'],
          queryFn: listarProductosEnCola,
          staleTime: 20_000,
        });
        const suyos = cola.filter((producto) => producto.id_proveedor === p.id_proveedor);
        if (suyos.length === 0) {
          setAviso(`Los productos de ${p.proveedor} ya no están en la cola. Se actualizó la lista.`);
          void refrescar();
          return;
        }
        setRevision({ elementos: suyos.map((producto) => ({ tipo: 'producto', producto })), inicio: 0 });
      } catch (e) {
        setAviso(mensajeDeError(e, 'No se pudieron cargar los productos.'));
      } finally {
        setAbriendo(null);
      }
    },
    [queryClient, refrescar]
  );

  const abrirFicha = useCallback((p: { id_proveedor: number; proveedor: string }) => {
    setFicha({ id: p.id_proveedor, nombre: p.proveedor });
  }, []);

  const empezar = useCallback(() => {
    if (!siguiente || !permisos) return;
    const accion = accionPosible(siguiente, permisos);
    if (accion === 'ficha') abrirFicha(siguiente);
    else if (accion === 'documentos') void abrirDocumentos(siguiente);
    else if (accion === 'productos') void abrirProductos(siguiente);
  }, [siguiente, permisos, abrirFicha, abrirDocumentos, abrirProductos]);

  const cerrarRevision = useCallback(
    (resumen: ResumenRevision) => {
      setRevision(null);
      if (resumen.huboCambios) {
        void refrescar();
        const partes = [
          resumen.aprobados > 0 ? `${resumen.aprobados} ${resumen.aprobados === 1 ? 'aprobado' : 'aprobados'}` : null,
          resumen.rechazados > 0 ? `${resumen.rechazados} ${resumen.rechazados === 1 ? 'rechazado' : 'rechazados'}` : null,
        ].filter(Boolean);
        if (partes.length > 0) setAviso(`Revisión guardada: ${partes.join(' y ')}.`);
      }
    },
    [refrescar]
  );

  // ---- Aprobar varios a la vez ----

  const pedirLoteDocumentos = useCallback((seleccion: DocumentoEnCola[]) => {
    setLote({
      tipo: 'documentos',
      ids: seleccion.map((d) => d.id_documento_proveedor),
      nombres: new Map(seleccion.map((d) => [d.id_documento_proveedor, `${d.tipo} — ${d.proveedor}`])),
      proveedores: new Set(seleccion.map((d) => d.id_proveedor)).size,
    });
  }, []);

  const pedirLoteProductos = useCallback((seleccion: ProductoEnCola[]) => {
    setLote({
      tipo: 'productos',
      ids: seleccion.map((p) => p.id_producto),
      nombres: new Map(seleccion.map((p) => [p.id_producto, `${p.nombre_producto} — ${p.proveedor}`])),
      proveedores: new Set(seleccion.map((p) => p.id_proveedor)).size,
    });
  }, []);

  const aprobarLote = useCallback(async () => {
    if (!lote) return;
    setAprobandoLote(true);

    const terminado: LoteTerminado = { tipo: lote.tipo, aprobados: 0, fallidos: [], proveedoresAprobados: [] };
    const enviar = lote.tipo === 'documentos' ? aprobarDocumentos : aprobarProductos;

    for (let i = 0; i < lote.ids.length; i += TAMANO_LOTE) {
      const parte = lote.ids.slice(i, i + TAMANO_LOTE);
      let respuesta: ResultadoLote;
      try {
        respuesta = await enviar(parte);
      } catch (e) {
        // Un tramo que falla entero no detiene a los demás: se informa.
        const motivo = mensajeDeError(e, 'No se pudo enviar. Inténtalo de nuevo.');
        parte.forEach((id) => terminado.fallidos.push({ nombre: lote.nombres.get(id) ?? `#${id}`, motivo }));
        continue;
      }
      terminado.aprobados += respuesta.aprobados;
      respuesta.resultados
        .filter((r) => !r.aprobado)
        .forEach((r) => terminado.fallidos.push({ nombre: lote.nombres.get(r.id) ?? `#${r.id}`, motivo: r.motivo ?? 'No se pudo aprobar.' }));
      terminado.proveedoresAprobados.push(...respuesta.proveedores_aprobados.map((p) => p.proveedor));
    }

    setAprobandoLote(false);
    setLote(null);
    setLoteTerminado(terminado);
    if (terminado.proveedoresAprobados.length > 0) setCelebracion(terminado.proveedoresAprobados);
    void refrescar();
  }, [lote, refrescar]);

  // ---- Pantalla ----

  if (panorama.isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }

  if (panorama.isError || !panorama.data || !permisos) {
    return (
      <div className="mx-auto max-w-md rounded-lg border border-brand-900/8 bg-white p-6 text-center shadow-sm">
        <p className="font-display text-base font-semibold text-brand-900">No se pudo cargar el centro de aprobación</p>
        <p className="mt-1 text-sm text-brand-900/60">{mensajeDeError(panorama.error, 'Revisa tu conexión e inténtalo de nuevo.')}</p>
        <Button className="mt-4" onClick={() => void panorama.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const { resumen, lectura_asistida: lectura } = panorama.data;

  const pestanas: { valor: Pestana; etiqueta: string; cantidad: number; visible: boolean }[] = [
    { valor: 'proveedores', etiqueta: 'Proveedores', cantidad: resumen.por_aprobar, visible: true },
    { valor: 'fichas', etiqueta: 'Fichas', cantidad: resumen.colas.fichas, visible: permisos.fichas },
    { valor: 'documentos', etiqueta: 'Documentos', cantidad: resumen.colas.documentos, visible: permisos.documentos },
    { valor: 'productos', etiqueta: 'Productos', cantidad: resumen.colas.productos, visible: permisos.productos },
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold text-brand-900">Centro de aprobación</h1>
          <p className="text-sm text-brand-900/60">
            Todo lo que espera revisión en un solo lugar, en el orden que más proveedores deja aprobados.
          </p>
        </div>
        <button
          onClick={() => void refrescar()}
          disabled={panorama.isFetching}
          className="inline-flex items-center gap-1.5 rounded-md border border-brand-900/15 bg-white px-3 py-1.5 text-xs font-medium text-brand-900/75 hover:bg-brand-900/5 disabled:opacity-50"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={panorama.isFetching ? 'animate-spin' : ''}
            aria-hidden
          >
            <path d="M21 12a9 9 0 1 1-2.64-6.36" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Actualizar
        </button>
      </header>

      <PanoramaAprobacion
        resumen={resumen}
        siguiente={siguiente}
        textoBoton={siguiente ? (siguiente.alcanzable ? 'Empezar por el más cercano' : 'Empezar a revisar') : null}
        onEmpezar={empezar}
      />

      {aviso && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-brand-700/20 bg-brand-200/25 px-4 py-2.5 text-sm text-brand-900">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-brand-900/50 hover:text-brand-900" aria-label="Cerrar aviso">
            ✕
          </button>
        </div>
      )}

      <section className="overflow-hidden rounded-lg border border-brand-900/8 bg-white shadow-sm">
        <div className="flex overflow-x-auto border-b border-brand-900/10" role="tablist">
          {pestanas
            .filter((p) => p.visible)
            .map((p) => (
              <button
                key={p.valor}
                role="tab"
                aria-selected={pestana === p.valor}
                onClick={() => setPestana(p.valor)}
                className={`relative flex items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-medium transition-colors ${
                  pestana === p.valor ? 'text-brand-900' : 'text-brand-900/50 hover:text-brand-900/80'
                }`}
              >
                {p.etiqueta}
                <span
                  className={`rounded-full px-1.5 py-px text-[11px] tabular-nums ${
                    pestana === p.valor ? 'bg-brand-900 text-white' : 'bg-brand-900/8 text-brand-900/60'
                  }`}
                >
                  {numero(p.cantidad)}
                </span>
                {pestana === p.valor && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-brand-yellow" aria-hidden />}
              </button>
            ))}
        </div>

        {pestana === 'proveedores' && (
          <PestanaProveedores
            proveedores={proveedores}
            aprobados={yaAprobados}
            permisos={permisos}
            ocupado={abriendo}
            onFicha={abrirFicha}
            onDocumentos={(p) => void abrirDocumentos(p)}
            onProductos={(p) => void abrirProductos(p)}
          />
        )}

        {pestana === 'fichas' && permisos.fichas && (
          <PestanaFichas fichas={fichas.data} cargando={fichas.isLoading} onCalificar={abrirFicha} />
        )}

        {pestana === 'documentos' && permisos.documentos && (
          <PestanaDocumentos
            documentos={documentos.data}
            cargando={documentos.isLoading}
            incluirSinRegistrar={incluirSinRegistrar}
            sinRegistrar={resumen.colas.documentos_sin_registrar}
            onCambiarIncluir={setIncluirSinRegistrar}
            onRevisar={(lista, indice) =>
              setRevision({ elementos: lista.map((documento) => ({ tipo: 'documento', documento })), inicio: indice })
            }
            onAprobar={pedirLoteDocumentos}
          />
        )}

        {pestana === 'productos' && permisos.productos && (
          <PestanaProductos
            productos={productos.data}
            cargando={productos.isLoading}
            onRevisar={(lista, indice) =>
              setRevision({ elementos: lista.map((producto) => ({ tipo: 'producto', producto })), inicio: indice })
            }
            onAprobar={pedirLoteProductos}
          />
        )}
      </section>

      {permisos.productos && resumen.colas.productos_compras > 0 && (
        <p className="text-xs text-brand-900/50">
          Además hay {numero(resumen.colas.productos_compras)} productos en la primera revisión (Productos por revisar): llegan a esta cola
          cuando la pasan.
        </p>
      )}

      {esSistemas && permisos.documentos && !lectura.habilitada && (
        <p className="text-xs text-brand-900/45">
          La lectura de documentos con Hana está apagada. Cuando se encienda, al revisar un documento Hana mostrará lo que leyó en él y lo
          comparará con la ficha del proveedor.
        </p>
      )}

      {revision && (
        <ModoRevision elementos={revision.elementos} inicio={revision.inicio} lectura={lectura} onCerrar={cerrarRevision} />
      )}

      {ficha && (
        <ModalCalificarProveedor
          idProveedor={ficha.id}
          razonSocial={ficha.nombre}
          onClose={() => {
            setFicha(null);
            void refrescar();
          }}
        />
      )}

      {lote && (
        <Dialogo>
          <h2 className="font-display text-lg font-semibold text-brand-900">
            ¿Aprobar {lote.ids.length} {lote.tipo === 'documentos' ? (lote.ids.length === 1 ? 'documento' : 'documentos') : lote.ids.length === 1 ? 'producto' : 'productos'}?
          </h2>
          <p className="mt-2 text-sm text-brand-900/70">
            Son de {lote.proveedores} {lote.proveedores === 1 ? 'proveedor' : 'proveedores'}. Quedarán aprobados a tu nombre, con las mismas
            reglas que al aprobarlos uno por uno: los que no cumplan alguna se dejan sin tocar y se te dice por qué.
          </p>
          <p className="mt-2 text-sm text-brand-900/70">Si con esto un proveedor cumple todo, queda aprobado y se le avisa por correo.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setLote(null)} disabled={aprobandoLote}>
              Cancelar
            </Button>
            <Button onClick={() => void aprobarLote()} isLoading={aprobandoLote}>
              Aprobar {lote.ids.length}
            </Button>
          </div>
        </Dialogo>
      )}

      {loteTerminado && !celebracion && (
        <Dialogo>
          <h2 className="font-display text-lg font-semibold text-brand-900">
            {loteTerminado.aprobados === 0
              ? 'No se aprobó ninguno'
              : `${loteTerminado.aprobados} ${loteTerminado.aprobados === 1 ? 'aprobado' : 'aprobados'}`}
            {loteTerminado.fallidos.length > 0 && loteTerminado.aprobados > 0 && (
              <span className="font-normal text-brand-900/55"> · {loteTerminado.fallidos.length} sin aprobar</span>
            )}
          </h2>

          {loteTerminado.proveedoresAprobados.length > 0 && (
            <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2">
              <p className="text-xs font-semibold text-emerald-800">
                {loteTerminado.proveedoresAprobados.length === 1 ? 'Quedó aprobado:' : 'Quedaron aprobados:'}
              </p>
              <p className="text-sm text-emerald-900">{loteTerminado.proveedoresAprobados.join(' · ')}</p>
            </div>
          )}

          {loteTerminado.fallidos.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold text-brand-900/60">No se aprobaron:</p>
              <ul className="mt-1 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {loteTerminado.fallidos.map((f, i) => (
                  <li key={i} className="rounded-md bg-brand-900/[0.04] px-3 py-1.5 text-xs">
                    <p className="font-medium text-brand-900">{f.nombre}</p>
                    <p className="text-brand-900/65">{f.motivo}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-5 flex justify-end">
            <Button onClick={() => setLoteTerminado(null)}>Listo</Button>
          </div>
        </Dialogo>
      )}

      {celebracion && <Celebracion proveedores={celebracion} onCerrar={() => setCelebracion(null)} />}
    </div>
  );
}

function Dialogo({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-900/50 p-4" role="dialog" aria-modal="true">
      <div className="animar-modal-exito w-full max-w-md rounded-xl bg-white p-6 shadow-xl">{children}</div>
    </div>
  );
}
