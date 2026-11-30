import { useCallback, useRef, useState, type ChangeEvent } from 'react';
import { fechaCaducidadMinima, textoVigenciaMinima } from '../../../shared/utils/vigenciaDocumentos';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as productosApi from '../api/productosApi';
import type { IdProveedorObjetivo } from '../api/productosApi';
import type { ClasificacionProducto, DocumentoProducto, Producto, TipoDocumentoProducto } from '../types';
import { CLASIFICACIONES_PRODUCTO, etiquetaClasificacion } from '../types';
import { tiposParaProducto } from '../utils/obligatoriedadDocumentos';
import Modal from '../../../shared/components/Modal';
import Button from '../../../shared/components/Button';
import Spinner from '../../../shared/components/Spinner';
import ModalVisorPdf from '../../../shared/components/ModalVisorPdf';
import { CORREO_LABORATORIO } from '../../../shared/config/contactos';
import { mensajeDeError } from '../../miFicha/utils/mensajeDeError';
import { formatearPrecio } from '../../../shared/utils/formatoPrecio';

const TAMANO_MAXIMO_MB = 4;

// Catálogo de tipos de documento de producto: ya NO está hardcodeado
// acá -> viene del backend (GET /mis-productos/tipos-documento), así
// un cambio de negocio (agregar/quitar un tipo, hacerlo opcional,
// pedirle fecha de caducidad) no requiere tocar el frontend. Este hook
// lo comparte cualquier componente que necesite el catálogo (acá y en
// ListaProductos.tsx) sin repetir el fetch -> react-query dedupe por
// query key.
export function useTiposDocumentoProducto() {
  return useQuery({
    queryKey: ['tipos-documento-producto'],
    queryFn: productosApi.listarTiposDocumentoProducto,
    staleTime: 5 * 60 * 1000,
  });
}

export function tieneDocumentosObligatoriosCompletos(producto: Producto, tipos: TipoDocumentoProducto[]): boolean {
  if (!producto.clasificacion) return false;
  const obligatorios = tiposParaProducto(producto, tipos).filter((t) => t.obligatorio);
  return obligatorios.every((tipo) => producto.documentos.some((d) => d.tipo === tipo.carpeta_slug));
}

export function contarDocumentosPorObligatoriedad(
  producto: Producto,
  tipos: TipoDocumentoProducto[]
): {
  obligatoriosSubidos: number;
  obligatoriosTotal: number;
  opcionalesSubidos: number;
  opcionalesTotal: number;
} {
  const delProducto = tiposParaProducto(producto, tipos);
  const obligatorios = delProducto.filter((t) => t.obligatorio);
  const opcionales = delProducto.filter((t) => !t.obligatorio);
  return {
    obligatoriosSubidos: obligatorios.filter((tipo) => producto.documentos.some((d) => d.tipo === tipo.carpeta_slug))
      .length,
    obligatoriosTotal: obligatorios.length,
    opcionalesSubidos: opcionales.filter((tipo) => producto.documentos.some((d) => d.tipo === tipo.carpeta_slug))
      .length,
    opcionalesTotal: opcionales.length,
  };
}

/**
 * Único lugar que traduce Estado_Calificacion + Bloqueado a lo que ve el
 * proveedor. Los 4 estados posibles para el proveedor son exactamente
 * "Pendiente" | "En revisión" | "Aprobado" | "Rechazado" -> "Pendiente"
 * y "En revisión" comparten el mismo Estado_Calificacion en la base
 * ("Pendiente"), la diferencia real está en Bloqueado (recién enviado y
 * en revisión = bloqueado; producto nuevo que todavía no se envió = no
 * bloqueado).
 */
export function BadgeCalificacion({ producto }: { producto: Producto }) {
  if (producto.estado_calificacion === 'Aprobado') {
    return (
      <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 whitespace-nowrap">
        Aprobado
      </span>
    );
  }
  if (producto.estado_calificacion === 'Rechazado') {
    return (
      <span
        className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 whitespace-nowrap"
        // Quién lo devolvió. Antes decía solo "Por corregir" y el proveedor
        // no tenía a quién preguntarle.
        title={
          producto.etapa_aprobacion
            ? `Devuelto por ${producto.etapa_aprobacion === 'Compras' ? (producto.revisa_primer_paso ?? 'Compras') : producto.etapa_aprobacion}`
            : undefined
        }
      >
        Por corregir
      </span>
    );
  }
  if (producto.bloqueado) {
    // "En revisión" a secas no dice en qué parte del circuito está. Desde
    // el 23-sep-2026 el producto pasa por Compras y después por Calidad,
    // así que se nombra el escritorio donde está parado: el proveedor sabe
    // cuánto le falta y a quién corresponde preguntarle.
    const dondeEsta =
      // El primer paso lo revisa Compras o Catálogo según el producto
      // tenga código de Business Central (13-nov-2026).
      producto.etapa_aprobacion === 'Compras'
        ? `Revisando ${producto.revisa_primer_paso ?? 'Compras'}`
        : producto.etapa_aprobacion === 'Calidad'
          ? 'Revisando Calidad'
          : 'En revisión';

    return (
      <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-brand-200 text-brand-700 whitespace-nowrap">
        {dondeEsta}
      </span>
    );
  }
  return (
    <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-brand-900/8 text-brand-900/60 whitespace-nowrap">
      Pendiente
    </span>
  );
}

function UnDocumentoSubido({
  doc,
  tipo,
  puedeEditar,
  onReemplazar,
  reemplazando,
  idProveedor,
}: {
  doc: DocumentoProducto;
  tipo: TipoDocumentoProducto;
  puedeEditar: boolean;
  onReemplazar: () => void;
  reemplazando: boolean;
  idProveedor?: IdProveedorObjetivo;
}) {
  const queryClient = useQueryClient();
  const [mostrarVisor, setMostrarVisor] = useState(false);

  /*
   * useCallback OBLIGATORIO acá, no es una optimización.
   *
   * ModalVisorPdf lleva `obtenerUrl` en las dependencias de su useEffect.
   * Una flecha declarada en el render sería una función nueva en cada
   * pasada -> el efecto se volvería a disparar, pediría el PDF otra vez,
   * el setUrl provocaría otro render, y así en un bucle infinito de
   * descargas. Con la referencia estable, se pide una sola vez.
   */
  const obtenerUrlDelVisor = useCallback(
    (id: number) => productosApi.obtenerUrlVisorDocumentoProducto(id, idProveedor),
    [idProveedor]
  );

  const eliminarDoc = useMutation({
    mutationFn: (idDocumentoProducto: number) => productosApi.eliminarDocumentoProducto(idDocumentoProducto, idProveedor),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mis-productos'] });
      queryClient.invalidateQueries({ queryKey: ['resumen-registro'] });
    },
  });

  const vencido = doc.fecha_caducidad != null && new Date(doc.fecha_caducidad) < new Date();

  return (
    <div className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
      <p className="text-[12px] font-medium text-emerald-800">{tipo.nombre_documento}</p>
      <p className="text-[10.5px] truncate text-emerald-700/70" title={doc.nombre_original}>
        {doc.nombre_original}
      </p>
      {doc.fecha_caducidad && (
        <p className={`text-[10.5px] ${vencido ? 'text-brand-wine font-medium' : 'text-emerald-700/60'}`}>
          Vence: {doc.fecha_caducidad}
          {vencido && ' (vencido)'}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 mt-1.5">
        <Button onClick={() => setMostrarVisor(true)} className="!text-[10.5px] !px-2.5 !py-1">
          Ver
        </Button>
        {puedeEditar && (
          <>
            <button
              onClick={onReemplazar}
              disabled={reemplazando}
              className="text-[10.5px] font-medium text-brand-900/50 hover:underline"
            >
              Reemplazar
            </button>
            {(!tipo.obligatorio || tipo.permite_multiples || tipo.eliminable_aunque_obligatorio) && (
              <button
                onClick={() => eliminarDoc.mutate(doc.id_documento_producto)}
                disabled={eliminarDoc.isPending}
                className="text-[10.5px] font-medium text-brand-wine hover:underline"
              >
                Eliminar
              </button>
            )}
          </>
        )}
      </div>

      {mostrarVisor && (
        <ModalVisorPdf
          idDocumento={doc.id_documento_producto}
          nombre={doc.nombre_original}
          // Envuelto (y memorizado) en vez de pasar la función pelada: el
          // visor solo manda el id, y el endpoint del comprador necesita
          // además saber de qué proveedor es el documento.
          obtenerUrl={obtenerUrlDelVisor}
          onClose={() => setMostrarVisor(false)}
        />
      )}
    </div>
  );
}

function CasillaDocumento({
  producto,
  tipo,
  correccionesPendientes,
  idProveedor,
  soloLectura = false,
}: {
  producto: Producto;
  tipo: TipoDocumentoProducto;
  correccionesPendientes: boolean;
  idProveedor?: IdProveedorObjetivo;
  soloLectura?: boolean;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [mostrarPublicidad, setMostrarPublicidad] = useState(false);
  const [fechaCaducidad, setFechaCaducidad] = useState('');
  const [nombreDocumento, setNombreDocumento] = useState('');

  const documentosDeEsteTipo = producto.documentos.filter((d) => d.tipo === tipo.carpeta_slug);
  const yaSubido = documentosDeEsteTipo[0];
  const esAnalisisProducto = tipo.carpeta_slug === 'analisis-producto';

  const subir = useMutation({
    mutationFn: (archivo: File) =>
      productosApi.subirDocumentoProducto(
        producto.id_producto,
        tipo.id_tipo_documento_producto,
        archivo,
        tipo.requiere_fecha_caducidad ? fechaCaducidad : undefined,
        tipo.permite_multiples ? nombreDocumento : undefined,
        idProveedor
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['mis-productos'] });
      queryClient.invalidateQueries({ queryKey: ['resumen-registro'] });
      window.dispatchEvent(new Event('hana:celebrar'));
      setError(null);
      setNombreDocumento('');
      setFechaCaducidad('');
    },
    // El motivo real del servidor, no siempre el mismo texto fijo.
    onError: (e) => setError(mensajeDeError(e, 'No se pudo subir. Verifica que sea PDF y pese menos de 4MB.')),
  });

  function handleSeleccionar(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;

    if (archivo.type !== 'application/pdf') {
      setError('Solo se aceptan archivos PDF.');
      return;
    }
    if (archivo.size > TAMANO_MAXIMO_MB * 1024 * 1024) {
      setError(`El archivo supera los ${TAMANO_MAXIMO_MB}MB.`);
      return;
    }
    if (tipo.requiere_fecha_caducidad && !fechaCaducidad) {
      setError('Indica la fecha de caducidad antes de cargar el archivo.');
      return;
    }
    if (tipo.permite_multiples && !nombreDocumento.trim()) {
      setError('Indica el nombre de este documento antes de cargarlo.');
      return;
    }

    setError(null);
    subir.mutate(archivo);
  }

  // soloLectura (rol Catálogo, 29-oct-2026): ve los documentos pero no los
  // carga ni los borra -> se dibuja igual que un producto bloqueado.
  const bloqueado = producto.bloqueado || soloLectura;
  // A diferencia de Documentos, acá NO alcanza con "no está Aprobado":
  // un producto recién enviado y nunca revisado también queda en
  // "Pendiente" (mismo valor que un producto que ya se corrigió una vez
  // pero el proveedor todavía no confirmó) -> por eso se exige
  // específicamente "Rechazado".
  const puedeEditar =
    !soloLectura && (!bloqueado || (correccionesPendientes && producto.estado_calificacion === 'Rechazado'));
  const mostrarTooltipAnalisis = esAnalisisProducto && !yaSubido && mostrarPublicidad;

  const camposAntesDeSubir = (puedeEditar || !bloqueado) && (tipo.requiere_fecha_caducidad || tipo.permite_multiples) && (tipo.permite_multiples || !yaSubido);
  // El botón de "Cargue aquí..." se deshabilita hasta que estos campos
  // previos estén completos -> evita que el proveedor abra el selector
  // de PDF, elija un archivo, y recién ahí se entere de que le faltaba
  // poner el nombre o la fecha.
  const camposListos =
    !camposAntesDeSubir ||
    ((!tipo.permite_multiples || nombreDocumento.trim() !== '') &&
      (!tipo.requiere_fecha_caducidad || fechaCaducidad !== ''));

  return (
    <div className="min-w-0 flex-1 relative">
      <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={handleSeleccionar} />

      {mostrarTooltipAnalisis && (
        <div className="absolute bottom-full left-0 mb-2 z-20 w-64 rounded-lg bg-brand-900 text-white text-xs px-3 py-2.5 shadow-lg">
          <p className="font-medium mb-1">¿Aún no tienes el análisis de Laboratorio?</p>
          <p className="text-white/80 leading-relaxed">
            Puedes realizarlo con nosotros. Para más información contáctanos a{' '}
            <a href={`mailto:${CORREO_LABORATORIO}`} className="underline font-medium">
              {CORREO_LABORATORIO}
            </a>
          </p>
          <div className="absolute top-full left-4 h-2 w-2 -mt-1 rotate-45 bg-brand-900" />
        </div>
      )}

      <div
        onMouseEnter={() => esAnalisisProducto && !yaSubido && setMostrarPublicidad(true)}
        onMouseLeave={() => setMostrarPublicidad(false)}
      >
        {/* Tipos "Permite_Multiples" (ej. Hojas de seguridad): se listan
            TODOS los archivos ya cargados, uno por uno. */}
        {tipo.permite_multiples &&
          documentosDeEsteTipo.map((doc) => (
            <div key={doc.id_documento_producto} className="mb-1.5">
              <UnDocumentoSubido
                doc={doc}
                tipo={tipo}
                puedeEditar={puedeEditar}
                reemplazando={subir.isPending}
                onReemplazar={() => inputRef.current?.click()}
                idProveedor={idProveedor}
              />
            </div>
          ))}

        {!tipo.permite_multiples && yaSubido ? (
          <UnDocumentoSubido
            doc={yaSubido}
            tipo={tipo}
            puedeEditar={puedeEditar}
            reemplazando={subir.isPending}
            onReemplazar={() => inputRef.current?.click()}
            idProveedor={idProveedor}
          />
        ) : bloqueado && !puedeEditar ? (
          <div className="w-full rounded-md border-2 border-dashed border-brand-900/10 px-2.5 py-1.5 bg-brand-900/[0.02]">
            <p className="text-[12px] font-medium text-brand-900/40">
              {tipo.nombre_documento}
              {tipo.obligatorio && <span> *</span>}
            </p>
            <p className="text-[10.5px] text-brand-900/30">
              {soloLectura
                ? 'Sin cargar'
                : producto.estado_calificacion === 'Aprobado'
                  ? 'No se subió (no aplica)'
                  : 'Bloqueado durante revisión'}
            </p>
          </div>
        ) : (
          // Todo (nombre / fecha / botón de subir) va DENTRO de un único
          // rectángulo por documento -> antes eran dos cajas separadas
          // (una con los campos, otra con el botón) y no quedaba claro
          // que fueran del mismo documento. Ahora es una sola casilla:
          // título arriba, campos si aplica, y el "clic para elegir
          // archivo" como último renglón de la misma caja.
          <div
            className={`w-full rounded-md border-2 border-dashed px-2.5 py-2 transition-colors
              ${
                !camposListos
                  ? 'border-brand-900/10 bg-brand-900/[0.02]'
                  : tipo.obligatorio
                    ? 'border-brand-wine/30 hover:border-brand-wine/60'
                    : 'border-brand-900/15 hover:border-brand-900/30'
              }`}
          >
            <p className={`text-[12px] font-medium ${!camposListos ? 'text-brand-900/40' : 'text-brand-900'}`}>
              {tipo.permite_multiples && documentosDeEsteTipo.length > 0
                ? `Otro ${tipo.nombre_documento.toLowerCase()}`
                : tipo.nombre_documento}
              {tipo.obligatorio && <span className="text-brand-wine"> *</span>}
            </p>

            {camposAntesDeSubir && (
              <div className="flex flex-col gap-1.5 my-1.5">
                {tipo.permite_multiples && (
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-medium text-brand-900/60">
                      Nombre de este documento <span className="text-brand-wine">*</span>
                    </span>
                    <input
                      type="text"
                      value={nombreDocumento}
                      onChange={(e) => setNombreDocumento(e.target.value)}
                      placeholder="Ej. HACCP 2026"
                      className="text-[11px] rounded-md border border-brand-900/15 px-2 py-1.5 bg-white"
                    />
                  </label>
                )}
                {tipo.requiere_fecha_caducidad && (
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10.5px] font-medium text-brand-900/60">
                      Fecha de caducidad <span className="text-brand-wine">*</span>
                    </span>
                    <input
                      type="date"
                      min={fechaCaducidadMinima()}
                      title={textoVigenciaMinima()}
                      value={fechaCaducidad}
                      onChange={(e) => setFechaCaducidad(e.target.value)}
                      className="text-[11px] rounded-md border border-brand-900/15 px-2 py-1.5 bg-white"
                    />
                  </label>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={subir.isPending || !camposListos}
              title={!camposListos ? 'Completa el nombre/fecha de arriba antes de cargar el archivo.' : undefined}
              className={`text-left w-full ${!camposListos ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <p className={`text-[11px] font-medium underline ${!camposListos ? 'text-brand-900/30' : 'text-brand-900/70'}`}>
                {subir.isPending ? <Spinner className="h-3 w-3 inline mr-1" /> : null}
                {!camposListos ? 'Completa lo de arriba para poder cargar el PDF' : 'Clic para elegir el PDF (máx. 4MB)'}
              </p>
            </button>
          </div>
        )}
      </div>

      {error && <span className="text-[11px] text-brand-wine block mt-1">{error}</span>}
    </div>
  );
}

/**
 * Modal donde el proveedor gestiona los documentos de un producto
 * puntual (subir/ver/reemplazar/eliminar) y, si ya quedó todo completo,
 * lo registra o confirma su corrección sin salir del modal. El catálogo
 * de tipos ya no está fijo en 3 -> viene del backend, así que puede
 * crecer (ej. "Notificación sanitaria", "Hojas de seguridad") sin tocar
 * este componente.
 */
export default function ModalDocumentosProducto({
  producto,
  correccionesPendientes,
  onClose,
  onRegistrarUno,
  onConfirmarCorreccion,
  confirmandoCorreccion,
  idProveedor,
  soloLectura = false,
}: {
  producto: Producto;
  correccionesPendientes: boolean;
  onClose: () => void;
  onRegistrarUno: () => void;
  onConfirmarCorreccion: () => void;
  confirmandoCorreccion: boolean;
  /** Sin id = el propio proveedor. Con id = el comprador sobre ese proveedor. */
  idProveedor?: IdProveedorObjetivo;
  /** Rol Catálogo (29-oct-2026): ve los documentos, no los carga ni registra. */
  soloLectura?: boolean;
}) {
  const queryClient = useQueryClient();
  const { data: tiposCatalogo = [], isLoading } = useTiposDocumentoProducto();
  // Obligatoriedad de ESTE producto (en Fruver la Notificación sanitaria es opcional).
  const tipos = tiposParaProducto(producto, tiposCatalogo);
  const tiposObligatorios = tipos.filter((t) => t.obligatorio);
  const tiposOpcionales = tipos.filter((t) => !t.obligatorio);

  /*
   * PRIMERO LA CATEGORÍA (22-oct-2026). De ella depende qué documentos son
   * obligatorios, así que a un producto cargado antes de que se pidiera se
   * le pregunta antes de mostrarle los documentos. Solo si todavía se puede
   * editar: uno que ya está en revisión se ve tal cual.
   */
  const puedeElegirCategoria =
    !producto.bloqueado || (correccionesPendientes && producto.estado_calificacion === 'Rechazado');
  const pideCategoria = !producto.clasificacion && puedeElegirCategoria;

  /*
   * En revisión (Productos por revisar / Productos por proveedor), quien
   * revisa también puede completarla (23-oct-2026): antes el producto decía
   * "Sin categoría" y no había dónde ponérsela. Acá NO tapa los documentos,
   * porque quien revisa los tiene que ver igual; es un aviso con los tres
   * botones arriba. idProveedor presente = lo está viendo el personal interno.
   */
  const pideCategoriaEnRevision =
    !producto.clasificacion && !pideCategoria && !!idProveedor && producto.estado_calificacion !== 'Aprobado';

  const elegirCategoria = useMutation({
    mutationFn: (clasificacion: ClasificacionProducto) =>
      productosApi.asignarClasificacion(producto.id_producto, clasificacion, idProveedor),
    // Se DEVUELVE la promesa de las recargas: así la mutación sigue "en curso"
    // (botones deshabilitados, spinner) hasta que la lista trae el producto con
    // su categoría. Antes terminaba al guardar y, mientras la lista se
    // recargaba (unos segundos, porque en la página 1 sincroniza con BC), el
    // modal volvía a mostrar "Sin categoría" con los botones activos: parecía
    // que no se había guardado (visto el 04-nov-2026, FROZENTROPIC).
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mis-productos'] }),
        queryClient.invalidateQueries({ queryKey: ['resumen-registro'] }),
        // "Productos por revisar" (Compras / Calidad / Admin / Sistemas).
        queryClient.invalidateQueries({ queryKey: ['productos-en-revision'] }),
        queryClient.invalidateQueries({ queryKey: ['proveedores-con-productos'] }),
        queryClient.invalidateQueries({ queryKey: ['calificacion-productos'] }),
      ]),
  });

  const listoParaRegistrar = !soloLectura && !producto.bloqueado && tieneDocumentosObligatoriosCompletos(producto, tipos);
  const listoParaReenviarCorreccion =
    !soloLectura &&
    correccionesPendientes &&
    producto.estado_calificacion === 'Rechazado' &&
    tieneDocumentosObligatoriosCompletos(producto, tipos);

  return (
    <Modal
      title={producto.nombre_producto}
      tituloExtra={<BadgeCalificacion producto={producto} />}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <p className="text-xs text-brand-900/50 -mt-2 mb-3">
        {etiquetaClasificacion(producto.clasificacion) ?? 'Sin categoría'} · {producto.codigo_barras ?? 'Sin código de barras'} ·{' '}
        {producto.unidad_presentacion}
        {producto.precio != null && ` · $${formatearPrecio(producto.precio)}`}
        {producto.precio_en_revision && ' · 🔒 Precio en revisión'}
        {producto.contenido_paquete != null && ` · ${producto.contenido_paquete} u/paquete`}
        {producto.peso != null && ` · ${producto.peso} kg`}
        {producto.volumen != null && ` · ${producto.volumen} m³`}
        {/* "u/masterpack" y no "u/caja": es el mismo dato, con el nombre
            que usa ahora el formulario. */}
        {producto.unidad_por_caja != null && ` · ${producto.unidad_por_caja} u/masterpack`}
      </p>

      {/* Medidas, si las cargaron. En su propia línea: seis números
          metidos en el renglón de arriba lo volvían ilegible. */}
      {(producto.masterpack_largo_cm || producto.unidad_largo_cm) && (
        <p className="text-xs text-brand-900/40 -mt-2 mb-3">
          {producto.masterpack_largo_cm && (
            <>
              Masterpack: {producto.masterpack_largo_cm} × {producto.masterpack_ancho_cm ?? '?'} ×{' '}
              {producto.masterpack_alto_cm ?? '?'} cm
            </>
          )}
          {producto.masterpack_largo_cm && producto.unidad_largo_cm && ' · '}
          {producto.unidad_largo_cm && (
            <>
              Unidad: {producto.unidad_largo_cm} × {producto.unidad_ancho_cm ?? '?'} ×{' '}
              {producto.unidad_alto_cm ?? '?'} cm
            </>
          )}
        </p>
      )}

      {producto.estado_calificacion === 'Rechazado' && producto.comentario_calificacion && (
        <div className="mb-3 rounded-md bg-amber-50 border border-amber-200 px-2.5 py-1.5">
          <p className="text-[12px] font-medium text-amber-800">Motivo</p>
          <p className="text-[12px] text-brand-900/70 mt-0.5">{producto.comentario_calificacion}</p>
        </div>
      )}

      {pideCategoriaEnRevision && (
        <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 space-y-2">
          <p className="text-[12.5px] text-amber-900">
            Este producto no tiene categoría. Elígela para saber qué documentos son obligatorios (en Fruver la
            Notificación sanitaria es opcional).
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {CLASIFICACIONES_PRODUCTO.map((c) => (
              <Button
                key={c.valor}
                variant="secondary"
                className="text-xs px-3 py-1.5"
                onClick={() => elegirCategoria.mutate(c.valor)}
                disabled={elegirCategoria.isPending}
              >
                {c.etiqueta}
              </Button>
            ))}
            {elegirCategoria.isPending && <Spinner className="h-4 w-4" />}
          </div>
          {elegirCategoria.isError && (
            <p className="text-xs text-brand-wine">{mensajeDeError(elegirCategoria.error, 'No se pudo guardar la categoría.')}</p>
          )}
        </div>
      )}

      {pideCategoria ? (
        <div className="rounded-lg border border-brand-700/20 bg-brand-200/20 p-4 space-y-3">
          <div>
            <p className="text-sm font-semibold text-brand-900">Antes de cargar los documentos, elige la categoría del producto</p>
            <p className="text-xs text-brand-900/60 mt-0.5">
              Según la categoría cambian los documentos obligatorios: en Fruver, la Notificación sanitaria o
              Certificado de Inscripción de alimentos es opcional.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {CLASIFICACIONES_PRODUCTO.map((c) => (
              <Button
                key={c.valor}
                variant="secondary"
                className="text-sm"
                onClick={() => elegirCategoria.mutate(c.valor)}
                disabled={elegirCategoria.isPending}
              >
                {c.etiqueta}
              </Button>
            ))}
          </div>
          {elegirCategoria.isPending && <Spinner className="h-4 w-4" />}
          {elegirCategoria.isError && (
            <p className="text-xs text-brand-wine">{mensajeDeError(elegirCategoria.error, 'No se pudo guardar la categoría.')}</p>
          )}
        </div>
      ) : isLoading ? (
        <div className="flex justify-center py-4">
          <Spinner className="h-5 w-5" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {tiposObligatorios.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-wine/80">Obligatorios</p>
              {tiposObligatorios.map((tipo) => (
                <CasillaDocumento
                  key={tipo.id_tipo_documento_producto}
                  producto={producto}
                  tipo={tipo}
                  correccionesPendientes={correccionesPendientes}
                  idProveedor={idProveedor}
                  soloLectura={soloLectura}
                />
              ))}
            </div>
          )}

          {tiposOpcionales.length > 0 && (
            <div className="flex flex-col gap-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-900/40">Opcionales</p>
              {tiposOpcionales.map((tipo) => (
                <CasillaDocumento
                  key={tipo.id_tipo_documento_producto}
                  producto={producto}
                  tipo={tipo}
                  correccionesPendientes={correccionesPendientes}
                  idProveedor={idProveedor}
                  soloLectura={soloLectura}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 mt-4">
        <Button variant="ghost" className="!bg-brand-200/40" onClick={onClose}>
          Cerrar
        </Button>
        {listoParaRegistrar && <Button onClick={onRegistrarUno}>Registrar este producto</Button>}
        {listoParaReenviarCorreccion && (
          <Button isLoading={confirmandoCorreccion} onClick={onConfirmarCorreccion}>
            Registrar corrección
          </Button>
        )}
      </div>
    </Modal>
  );
}