import { useMemo, useState } from 'react';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';
import Button from '../../../shared/components/Button';
import Spinner from '../../../shared/components/Spinner';
import type { ProductoEnCola } from '../types';
import { normalizar } from '../utils/formato';
import { Casilla, ChipEspera, ListaVacia, PieDeLista } from './piezas';

const POR_PAGINA = 25;

/**
 * Productos que ya pasaron la primera revisión y esperan la final, del más
 * antiguo al más nuevo. Mismo funcionamiento que la pestaña de documentos.
 */
export default function PestanaProductos({
  productos,
  cargando,
  onRevisar,
  onAprobar,
}: {
  productos: ProductoEnCola[] | undefined;
  cargando: boolean;
  onRevisar: (lista: ProductoEnCola[], indice: number) => void;
  onAprobar: (productos: ProductoEnCola[]) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [clasificacion, setClasificacion] = useState('');
  const [pagina, setPagina] = useState(1);
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());

  const clasificaciones = useMemo(() => {
    const conteo = new Map<string, number>();
    for (const p of productos ?? []) {
      const nombre = p.clasificacion ?? 'Sin clasificación';
      conteo.set(nombre, (conteo.get(nombre) ?? 0) + 1);
    }
    return [...conteo.entries()].sort((a, b) => b[1] - a[1]);
  }, [productos]);

  const filtrados = useMemo(() => {
    const texto = normalizar(busqueda.trim());
    return (productos ?? []).filter((p) => {
      if (clasificacion && (p.clasificacion ?? 'Sin clasificación') !== clasificacion) return false;
      if (!texto) return true;
      return (
        normalizar(p.proveedor).includes(texto) ||
        normalizar(p.nombre_producto).includes(texto) ||
        (p.ruc ?? '').toLowerCase().includes(texto) ||
        (p.codigo_barras ?? '').includes(texto)
      );
    });
  }, [productos, busqueda, clasificacion]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const inicio = (paginaSegura - 1) * POR_PAGINA;
  const visibles = filtrados.slice(inicio, inicio + POR_PAGINA);

  const seleccionados = useMemo(
    () => (productos ?? []).filter((p) => seleccion.has(p.id_producto) && !p.bloqueo),
    [productos, seleccion]
  );
  const aprobables = filtrados.filter((p) => !p.bloqueo);
  const todosMarcados = aprobables.length > 0 && aprobables.every((p) => seleccion.has(p.id_producto));

  const marcar = (id: number, marcada: boolean) =>
    setSeleccion((previa) => {
      const nueva = new Set(previa);
      if (marcada) nueva.add(id);
      else nueva.delete(id);
      return nueva;
    });

  const marcarTodos = (marcada: boolean) =>
    setSeleccion((previa) => {
      const nueva = new Set(previa);
      for (const p of aprobables) {
        if (marcada) nueva.add(p.id_producto);
        else nueva.delete(p.id_producto);
      }
      return nueva;
    });

  if (cargando && !productos) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-brand-900/8 px-4 py-3">
        <select
          value={clasificacion}
          onChange={(e) => {
            setClasificacion(e.target.value);
            setPagina(1);
          }}
          className="rounded-md border border-brand-900/15 bg-white px-2.5 py-1.5 text-xs text-brand-900 focus:outline-none focus:ring-2 focus:ring-brand-700"
          aria-label="Clasificación"
        >
          <option value="">Todas las clasificaciones ({productos?.length ?? 0})</option>
          {clasificaciones.map(([nombre, cantidad]) => (
            <option key={nombre} value={nombre}>
              {nombre} ({cantidad})
            </option>
          ))}
        </select>
        <p className="text-[11px] text-brand-900/50">Con un producto aprobado el proveedor ya puede quedar aprobado.</p>
        <BarraBusqueda
          valor={busqueda}
          onCambiar={(v) => {
            setBusqueda(v);
            setPagina(1);
          }}
          placeholder="Buscar producto, proveedor o código"
          className="ml-auto !max-w-[17rem] !py-1.5"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 border-b border-brand-900/8 bg-brand-200/15 px-4 py-2.5">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-brand-900">
          <Casilla marcada={todosMarcados} onCambiar={marcarTodos} deshabilitada={aprobables.length === 0} titulo="Seleccionar todos los de la lista" />
          {seleccionados.length > 0 ? `${seleccionados.length} seleccionados` : `Seleccionar los ${aprobables.length} que se pueden aprobar`}
        </label>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {seleccionados.length > 0 ? (
            <>
              <button onClick={() => setSeleccion(new Set())} className="text-xs text-brand-900/55 underline-offset-2 hover:underline">
                Quitar selección
              </button>
              <Button variant="secondary" className="!py-1.5 !text-xs" onClick={() => onRevisar(seleccionados, 0)}>
                Revisar seleccionados
              </Button>
              <Button className="!py-1.5 !text-xs" onClick={() => onAprobar(seleccionados)}>
                Aprobar {seleccionados.length}
              </Button>
            </>
          ) : (
            filtrados.length > 0 && (
              <Button className="!py-1.5 !text-xs" onClick={() => onRevisar(filtrados, 0)}>
                Revisar uno tras otro
              </Button>
            )
          )}
        </div>
      </div>

      {filtrados.length === 0 ? (
        <ListaVacia titulo={(productos?.length ?? 0) === 0 ? 'No hay productos esperando la revisión final' : 'Ningún producto coincide'}>
          {(productos?.length ?? 0) === 0
            ? 'Los productos llegan acá cuando pasan la primera revisión.'
            : 'Prueba con otra clasificación o borra la búsqueda.'}
        </ListaVacia>
      ) : (
        <ul className="divide-y divide-brand-900/8">
          {visibles.map((p, i) => (
            <li
              key={p.id_producto}
              onClick={() => onRevisar(filtrados, inicio + i)}
              className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 transition-colors hover:bg-brand-900/[0.025] lg:grid-cols-[auto_4.5rem_minmax(0,1.3fr)_minmax(0,1fr)_auto]"
            >
              <Casilla
                marcada={seleccion.has(p.id_producto)}
                onCambiar={(m) => marcar(p.id_producto, m)}
                deshabilitada={p.bloqueo !== null}
                titulo={
                  p.bloqueo === 'falta_fecha'
                    ? 'Primero hay que indicar la fecha de caducidad de un documento'
                    : p.bloqueo === 'calificacion_registrada'
                      ? 'La calificación de productos de este proveedor ya está registrada'
                      : 'Seleccionar'
                }
              />
              <ChipEspera dias={p.dias_espera} className="hidden justify-self-start lg:inline-flex" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-brand-900" title={p.nombre_producto}>
                  {p.nombre_producto}
                </p>
                <p className="truncate text-[11px] text-brand-900/50">
                  <span className="lg:hidden">Espera {p.dias_espera <= 0 ? 'desde hoy' : `hace ${p.dias_espera} d`} · </span>
                  {p.clasificacion ?? 'Sin clasificación'}
                  {p.unidad_presentacion && ` · ${p.unidad_presentacion}`}
                </p>
              </div>
              <div className="col-span-2 col-start-2 min-w-0 lg:col-span-1 lg:col-start-auto">
                <p className="truncate text-sm text-brand-900" title={p.proveedor}>
                  {p.proveedor}
                </p>
                <p className="flex flex-wrap items-center gap-1.5 text-[11px] text-brand-900/50">
                  <span>{p.documentos.length === 1 ? '1 documento' : `${p.documentos.length} documentos`}</span>
                  {p.bloqueo === 'falta_fecha' && (
                    <span className="rounded bg-amber-100 px-1.5 py-px text-[10.5px] font-semibold text-amber-800">Falta una fecha de caducidad</span>
                  )}
                  {p.bloqueo === 'calificacion_registrada' && (
                    <span className="rounded bg-brand-900/8 px-1.5 py-px text-[10.5px] font-semibold text-brand-900/60">Calificación ya registrada</span>
                  )}
                  {p.documentos.some((d) => d.vencido) && (
                    <span className="rounded bg-brand-wine/10 px-1.5 py-px text-[10.5px] font-semibold text-brand-wine">Documento vencido</span>
                  )}
                </p>
              </div>
              <span className="col-start-3 row-start-1 text-brand-900/30 lg:col-start-auto lg:row-start-auto" aria-hidden>
                ›
              </span>
            </li>
          ))}
        </ul>
      )}

      <PieDeLista pagina={paginaSegura} porPagina={POR_PAGINA} total={filtrados.length} onCambiar={setPagina} />
    </div>
  );
}
