import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Button from '../../../shared/components/Button';
import Spinner from '../../../shared/components/Spinner';
import { useBackHandler } from '../../../shared/hooks/useBackHandler';
import { formatearPrecio } from '../../../shared/utils/formatoPrecio';
import {
  asignarFechaCaducidadDocumento,
  asignarFechaCaducidadDocumentoProducto,
  calificarDocumento,
  calificarProducto,
  obtenerUrlVisorDocumento,
  obtenerUrlVisorDocumentoProducto,
} from '../../proveedores/api/proveedoresApi';
import { aprobarDocumentos, aprobarProductos, leerDocumentoConHana } from '../api/centroAprobacionApi';
import type { DocumentoEnCola, EstadoLecturaAsistida, LecturaHana, ProductoEnCola } from '../types';
import { fechaCorta, mensajeDeError, textoEspera } from '../utils/formato';
import Celebracion from './Celebracion';
import PanelLecturaHana from './LecturaHana';

export type ElementoRevision =
  | { tipo: 'documento'; documento: DocumentoEnCola }
  | { tipo: 'producto'; producto: ProductoEnCola };

export interface ResumenRevision {
  aprobados: number;
  rechazados: number;
  huboCambios: boolean;
}

/** Igual que la columna y que la validación del servidor. */
const MAX_MOTIVO = { documento: 250, producto: 500 } as const;

const MOTIVOS_RAPIDOS = {
  documento: [
    'No es el documento solicitado.',
    'El documento está vencido. Sube uno vigente.',
    'No se puede leer. Súbelo de nuevo con mejor calidad.',
    'Está a nombre de otra persona o empresa.',
    'Está incompleto: faltan páginas.',
    'Falta la firma o el sello.',
  ],
  producto: [
    'La ficha técnica no corresponde a este producto.',
    'A la ficha técnica le falta información.',
    'El análisis del producto está vencido.',
    'Un documento no se puede leer. Súbelo de nuevo.',
  ],
} as const;

interface Archivo {
  clave: string;
  nombre: string;
  obtener: () => Promise<string>;
}

function hoyLocal(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
}

function claveDe(elemento: ElementoRevision): string {
  return elemento.tipo === 'documento' ? `d-${elemento.documento.id_documento_proveedor}` : `p-${elemento.producto.id_producto}`;
}

function archivosDe(elemento: ElementoRevision): Archivo[] {
  if (elemento.tipo === 'documento') {
    const id = elemento.documento.id_documento_proveedor;
    return [{ clave: `d-${id}`, nombre: elemento.documento.tipo, obtener: () => obtenerUrlVisorDocumento(id) }];
  }
  return elemento.producto.documentos.map((d) => ({
    clave: `dp-${d.id_documento_producto}`,
    nombre: d.nombre_documento,
    obtener: () => obtenerUrlVisorDocumentoProducto(d.id_documento_producto),
  }));
}

/**
 * Revisión uno tras otro, a pantalla completa: el documento a la izquierda,
 * los datos y los botones a la derecha, y al decidir pasa solo al siguiente.
 *
 * Existe porque revisar era lento por la pantalla, no por la decisión: había
 * que entrar a un proveedor, abrir el PDF en una ventana, cerrarla, calificar
 * y volver a la lista. Acá el siguiente documento ya está cargando mientras
 * se mira el actual.
 *
 * Aprobar y rechazar usan las mismas reglas de siempre. Atajos de teclado:
 * A aprueba, R rechaza, flechas para moverse, Esc cierra.
 */
export default function ModoRevision({
  elementos,
  inicio,
  lectura,
  onCerrar,
}: {
  elementos: ElementoRevision[];
  inicio: number;
  lectura: EstadoLecturaAsistida;
  onCerrar: (resumen: ResumenRevision) => void;
}) {
  const [indice, setIndice] = useState(Math.min(Math.max(inicio, 0), elementos.length - 1));
  const [resultados, setResultados] = useState<Record<string, 'aprobado' | 'rechazado'>>({});
  const [fechas, setFechas] = useState<Record<string, string>>({});
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [pdfFallidos, setPdfFallidos] = useState<Record<string, boolean>>({});
  const [archivoActivo, setArchivoActivo] = useState(0);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [terminado, setTerminado] = useState(false);
  const [celebracion, setCelebracion] = useState<string[] | null>(null);
  const [proveedoresAprobados, setProveedoresAprobados] = useState<string[]>([]);
  const [lecturas, setLecturas] = useState<Record<number, LecturaHana>>({});
  const [lecturasEstado, setLecturasEstado] = useState<Record<number, 'cargando' | 'error'>>({});
  const [lecturasError, setLecturasError] = useState<Record<number, string>>({});
  const [lecturaAgotada, setLecturaAgotada] = useState(!lectura.disponible);

  const pdfPedidos = useRef(new Set<string>());
  const urlsCreadas = useRef<string[]>([]);
  const lecturasPedidas = useRef(new Set<number>());
  const vivo = useRef(true);

  const actual = elementos[indice];
  const clave = claveDe(actual);
  const resultado = resultados[clave];
  const archivos = useMemo(() => archivosDe(actual), [actual]);
  const archivo = archivos[Math.min(archivoActivo, Math.max(archivos.length - 1, 0))];
  const hoy = hoyLocal();

  const conteo = useMemo(() => {
    const valores = Object.values(resultados);
    return {
      aprobados: valores.filter((v) => v === 'aprobado').length,
      rechazados: valores.filter((v) => v === 'rechazado').length,
    };
  }, [resultados]);

  const cerrar = useCallback(() => {
    onCerrar({ ...conteo, huboCambios: conteo.aprobados + conteo.rechazados > 0 || Object.keys(fechas).length > 0 });
  }, [onCerrar, conteo, fechas]);

  useBackHandler(cerrar);

  // Al salir: sin scroll bloqueado y sin PDFs ocupando memoria.
  useEffect(() => {
    vivo.current = true;
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const creadas = urlsCreadas.current;

    return () => {
      vivo.current = false;
      document.body.style.overflow = previo;
      creadas.forEach((url) => window.URL.revokeObjectURL(url));
    };
  }, []);

  const cargarPdf = useCallback((a: Archivo | undefined) => {
    if (!a || pdfPedidos.current.has(a.clave)) return;
    pdfPedidos.current.add(a.clave);

    a.obtener()
      .then((url) => {
        urlsCreadas.current.push(url);
        if (vivo.current) setUrls((previas) => ({ ...previas, [a.clave]: url }));
        else window.URL.revokeObjectURL(url);
      })
      .catch(() => {
        // Se permite reintentar: se quita de "pedidos".
        pdfPedidos.current.delete(a.clave);
        if (vivo.current) setPdfFallidos((previos) => ({ ...previos, [a.clave]: true }));
      });
  }, []);

  const pedirLectura = useCallback(
    (documento: DocumentoEnCola, forzar = false) => {
      const id = documento.id_documento_proveedor;
      if (!lectura.habilitada || documento.lectura || (lecturasPedidas.current.has(id) && !forzar)) return;
      lecturasPedidas.current.add(id);
      setLecturasEstado((previo) => ({ ...previo, [id]: 'cargando' }));

      leerDocumentoConHana(id)
        .then((leida) => {
          if (!vivo.current) return;
          setLecturas((previas) => ({ ...previas, [id]: leida }));
          setLecturasEstado((previo) => {
            const resto = { ...previo };
            delete resto[id];
            return resto;
          });
        })
        .catch((e) => {
          if (!vivo.current) return;
          const mensaje = mensajeDeError(e, 'Hana no pudo leer el documento.');
          // El tope del mes llega como aviso: no tiene sentido seguir pidiendo.
          if (mensaje.includes('tope')) setLecturaAgotada(true);
          setLecturasError((previo) => ({ ...previo, [id]: mensaje }));
          setLecturasEstado((previo) => ({ ...previo, [id]: 'error' }));
        });
    },
    [lectura.habilitada]
  );

  // El PDF del elemento actual y, de paso, el del siguiente: cuando se
  // decide sobre este, el otro ya está listo.
  useEffect(() => {
    cargarPdf(archivo);
    const siguiente = elementos[indice + 1];
    if (siguiente) cargarPdf(archivosDe(siguiente)[0]);
  }, [archivo, cargarPdf, elementos, indice]);

  // Lo mismo con la lectura de Hana (solo documentos del proveedor).
  useEffect(() => {
    if (!lectura.habilitada || lecturaAgotada) return;
    if (actual.tipo === 'documento') pedirLectura(actual.documento);
    const siguiente = elementos[indice + 1];
    if (siguiente?.tipo === 'documento') pedirLectura(siguiente.documento);
  }, [actual, elementos, indice, lectura.habilitada, lecturaAgotada, pedirLectura]);

  const irA = useCallback(
    (nuevo: number) => {
      if (nuevo < 0 || nuevo >= elementos.length) return;
      setIndice(nuevo);
      setArchivoActivo(0);
      setRechazando(false);
      setMotivo('');
      setError(null);
    },
    [elementos.length]
  );

  /** Pasa al siguiente sin decidir; si no queda ninguno, muestra el cierre. */
  const avanzar = useCallback(
    (resueltos: Record<string, 'aprobado' | 'rechazado'>) => {
      const pendiente = (i: number) => !resueltos[claveDe(elementos[i])];
      for (let i = indice + 1; i < elementos.length; i++) if (pendiente(i)) return irA(i);
      for (let i = 0; i < indice; i++) if (pendiente(i)) return irA(i);
      setTerminado(true);
    },
    [elementos, indice, irA]
  );

  // ---- Estado del elemento actual, con lo que se haya corregido acá ----

  const fechaDocumento = actual.tipo === 'documento' ? (fechas[clave] ?? actual.documento.fecha_caducidad) : null;

  const bloqueo: string | null = useMemo(() => {
    if (actual.tipo === 'documento') {
      if (actual.documento.requiere_fecha_caducidad && !fechaDocumento) return 'Indica la fecha de caducidad para poder aprobarlo.';
      if (fechaDocumento && fechaDocumento < hoy) return 'Está vencido: no se puede aprobar. Recházalo para que suba uno vigente.';
      return null;
    }
    if (actual.producto.bloqueo === 'calificacion_registrada') {
      return 'La calificación de productos de este proveedor ya está registrada.';
    }
    const sinFecha = actual.producto.documentos.some(
      (d) => d.requiere_fecha_caducidad && !(fechas[`dp-${d.id_documento_producto}`] ?? d.fecha_caducidad)
    );
    return sinFecha ? 'Indica la fecha de caducidad que falta para poder aprobarlo.' : null;
  }, [actual, fechaDocumento, fechas, hoy]);

  const aprobar = useCallback(async () => {
    if (enviando || resultado || bloqueo) return;
    setEnviando(true);
    setError(null);

    try {
      const respuesta =
        actual.tipo === 'documento'
          ? await aprobarDocumentos([actual.documento.id_documento_proveedor])
          : await aprobarProductos([actual.producto.id_producto]);
      const fila = respuesta.resultados[0];

      if (!fila?.aprobado) {
        setError(fila?.motivo ?? 'No se pudo aprobar.');
        return;
      }

      const nuevos = { ...resultados, [clave]: 'aprobado' as const };
      setResultados(nuevos);

      if (respuesta.proveedores_aprobados.length > 0) {
        const nombres = respuesta.proveedores_aprobados.map((p) => p.proveedor);
        setProveedoresAprobados((previos) => [...previos, ...nombres]);
        setCelebracion(nombres);
      }

      avanzar(nuevos);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo aprobar. Inténtalo de nuevo.'));
    } finally {
      setEnviando(false);
    }
  }, [actual, avanzar, bloqueo, clave, enviando, resultado, resultados]);

  const rechazar = useCallback(async () => {
    const texto = motivo.trim();
    if (enviando || resultado) return;
    if (texto.length < 5) {
      setError('Escribe el motivo: es lo que va a leer el proveedor para corregirlo.');
      return;
    }
    setEnviando(true);
    setError(null);

    try {
      if (actual.tipo === 'documento') {
        await calificarDocumento(actual.documento.id_documento_proveedor, { aprobado: false, observacion: texto });
      } else {
        await calificarProducto(actual.producto.id_producto, { aprobado: false, observacion: texto });
      }
      const nuevos = { ...resultados, [clave]: 'rechazado' as const };
      setResultados(nuevos);
      avanzar(nuevos);
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo rechazar. Inténtalo de nuevo.'));
    } finally {
      setEnviando(false);
    }
  }, [actual, avanzar, clave, enviando, motivo, resultado, resultados]);

  const guardarFecha = useCallback(async (claveFecha: string, fecha: string, guardar: () => Promise<unknown>) => {
    setError(null);
    try {
      await guardar();
      setFechas((previas) => ({ ...previas, [claveFecha]: fecha }));
    } catch (e) {
      setError(mensajeDeError(e, 'No se pudo guardar la fecha.'));
    }
  }, []);

  // Atajos de teclado. No actúan mientras se escribe en un campo.
  useEffect(() => {
    const alPulsar = (evento: KeyboardEvent) => {
      if (celebracion || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      const destino = evento.target as HTMLElement | null;
      const escribiendo = destino && ['INPUT', 'TEXTAREA', 'SELECT'].includes(destino.tagName);

      if (evento.key === 'Escape') {
        if (rechazando) setRechazando(false);
        else cerrar();
        return;
      }
      if (escribiendo || terminado) return;

      if (evento.key === 'ArrowRight') irA(indice + 1);
      else if (evento.key === 'ArrowLeft') irA(indice - 1);
      else if (evento.key.toLowerCase() === 'a' && !rechazando) void aprobar();
      else if (evento.key.toLowerCase() === 'r' && !resultado) {
        evento.preventDefault();
        setRechazando(true);
      }
    };

    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [aprobar, celebracion, cerrar, indice, irA, rechazando, resultado, terminado]);

  const hechos = conteo.aprobados + conteo.rechazados;
  const proveedor = actual.tipo === 'documento' ? actual.documento.proveedor : actual.producto.proveedor;
  const ruc = actual.tipo === 'documento' ? actual.documento.ruc : actual.producto.ruc;
  const diasEspera = actual.tipo === 'documento' ? actual.documento.dias_espera : actual.producto.dias_espera;
  const maxMotivo = MAX_MOTIVO[actual.tipo];

  const idLectura = actual.tipo === 'documento' ? actual.documento.id_documento_proveedor : null;
  const lecturaActual = actual.tipo === 'documento' ? (lecturas[actual.documento.id_documento_proveedor] ?? actual.documento.lectura ?? undefined) : undefined;
  const estadoLectura: 'lista' | 'cargando' | 'error' | 'pendiente' = lecturaActual
    ? 'lista'
    : idLectura !== null && lecturasEstado[idLectura]
      ? lecturasEstado[idLectura]
      : 'pendiente';

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-brand-900" role="dialog" aria-modal="true" aria-label="Revisión uno tras otro">
      {/* Barra superior: dónde voy y cuánto llevo. */}
      <header className="flex shrink-0 items-center gap-3 px-3 py-2 text-white sm:px-4">
        <button
          onClick={cerrar}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-white/80 hover:bg-white/10 hover:text-white"
        >
          <span aria-hidden>←</span> <span className="hidden sm:inline">Volver al centro</span>
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3 text-xs">
            <p className="truncate font-medium">
              {terminado ? 'Revisión terminada' : `${indice + 1} de ${elementos.length}`}
              {!terminado && <span className="text-white/50"> · {proveedor}</span>}
            </p>
            <p className="shrink-0 tabular-nums text-white/70">
              <span className="text-emerald-300">
                {conteo.aprobados} {conteo.aprobados === 1 ? 'aprobado' : 'aprobados'}
              </span>
              {conteo.rechazados > 0 && (
                <span>
                  {' '}
                  · {conteo.rechazados} {conteo.rechazados === 1 ? 'rechazado' : 'rechazados'}
                </span>
              )}
            </p>
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-brand-yellow transition-[width] duration-300" style={{ width: `${(hechos / elementos.length) * 100}%` }} />
          </div>
        </div>

        <p className="hidden shrink-0 text-[11px] text-white/45 xl:block">
          <Tecla>A</Tecla> aprobar · <Tecla>R</Tecla> rechazar · <Tecla>←</Tecla> <Tecla>→</Tecla> moverse · <Tecla>Esc</Tecla> salir
        </p>
      </header>

      {terminado ? (
        <Cierre
          total={elementos.length}
          aprobados={conteo.aprobados}
          rechazados={conteo.rechazados}
          proveedoresAprobados={proveedoresAprobados}
          onCerrar={cerrar}
          onSeguir={hechos < elementos.length ? () => setTerminado(false) : null}
        />
      ) : (
        <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,45vh)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-1">
          {/* El documento */}
          <div className="flex min-h-0 flex-col bg-black/25">
            {archivos.length > 1 && (
              <div className="flex shrink-0 gap-1 overflow-x-auto px-3 pt-2">
                {archivos.map((a, i) => (
                  <button
                    key={a.clave}
                    onClick={() => setArchivoActivo(i)}
                    className={`whitespace-nowrap rounded-t-md px-3 py-1.5 text-xs font-medium ${
                      a.clave === archivo?.clave ? 'bg-white text-brand-900' : 'bg-white/10 text-white/70 hover:bg-white/20'
                    }`}
                  >
                    {a.nombre}
                  </button>
                ))}
              </div>
            )}

            <div className="relative min-h-0 flex-1">
              {!archivo ? (
                <Aviso>Este producto no tiene documentos cargados.</Aviso>
              ) : urls[archivo.clave] ? (
                <>
                  <iframe key={archivo.clave} src={urls[archivo.clave]} title={archivo.nombre} className="h-full w-full border-0 bg-white" />
                  <a
                    href={urls[archivo.clave]}
                    target="_blank"
                    rel="noreferrer"
                    className="absolute bottom-3 left-3 rounded-md bg-brand-900/85 px-2.5 py-1.5 text-[11px] font-medium text-white shadow hover:bg-brand-900"
                  >
                    Abrir en otra pestaña
                  </a>
                </>
              ) : pdfFallidos[archivo.clave] ? (
                <Aviso>
                  No se pudo cargar el documento.{' '}
                  <button
                    className="font-semibold underline"
                    onClick={() => {
                      setPdfFallidos((previos) => ({ ...previos, [archivo.clave]: false }));
                      cargarPdf(archivo);
                    }}
                  >
                    Reintentar
                  </button>
                </Aviso>
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Spinner className="h-7 w-7 !border-white/30 !border-t-white" />
                </div>
              )}
            </div>
          </div>

          {/* Los datos y la decisión */}
          <aside className="flex min-h-0 flex-col bg-white lg:rounded-tl-xl">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-900/45">
                  {actual.tipo === 'documento' ? 'Documento' : 'Producto'}
                </p>
                <h2 className="font-display text-lg font-semibold leading-snug text-brand-900">
                  {actual.tipo === 'documento' ? actual.documento.tipo : actual.producto.nombre_producto}
                </h2>
                <p className="mt-0.5 text-sm text-brand-900/75">{proveedor}</p>
                <p className="text-xs text-brand-900/50">
                  {ruc ?? 'Sin RUC'} · espera {diasEspera <= 0 ? 'desde hoy' : `hace ${textoEspera(diasEspera)}`}
                </p>
              </div>

              {actual.tipo === 'documento' ? (
                <DatosDocumento
                  documento={actual.documento}
                  fecha={fechaDocumento}
                  hoy={hoy}
                  bloqueado={!!resultado}
                  onGuardarFecha={(fecha) =>
                    guardarFecha(clave, fecha, () => asignarFechaCaducidadDocumento(actual.documento.id_documento_proveedor, fecha))
                  }
                />
              ) : (
                <DatosProducto
                  producto={actual.producto}
                  fechas={fechas}
                  hoy={hoy}
                  bloqueado={!!resultado}
                  onGuardarFecha={(idDocumento, fecha) =>
                    guardarFecha(`dp-${idDocumento}`, fecha, () => asignarFechaCaducidadDocumentoProducto(idDocumento, fecha))
                  }
                />
              )}

              {actual.tipo === 'documento' && lectura.habilitada && (
                <PanelLecturaHana
                  estado={estadoLectura}
                  lectura={lecturaActual}
                  error={idLectura !== null ? lecturasError[idLectura] : undefined}
                  aviso={lecturaAgotada ? (lectura.aviso ?? 'La lectura asistida llegó a su tope de este mes.') : null}
                  onLeer={() => pedirLectura(actual.documento, true)}
                  onUsarFecha={
                    actual.documento.requiere_fecha_caducidad && !resultado
                      ? (fecha) =>
                          guardarFecha(clave, fecha, () => asignarFechaCaducidadDocumento(actual.documento.id_documento_proveedor, fecha))
                      : undefined
                  }
                  onUsarMotivo={
                    resultado
                      ? undefined
                      : (texto) => {
                          setMotivo(texto.slice(0, maxMotivo));
                          setRechazando(true);
                        }
                  }
                />
              )}
            </div>

            {/* Decisión: siempre a la vista, abajo. */}
            <div className="shrink-0 border-t border-brand-900/10 bg-white p-3">
              {error && <p className="mb-2 rounded-md bg-brand-wine/8 px-3 py-2 text-xs font-medium text-brand-wine">{error}</p>}

              {resultado ? (
                <div className="flex items-center justify-between gap-3">
                  <p className={`text-sm font-semibold ${resultado === 'aprobado' ? 'text-emerald-700' : 'text-brand-wine'}`}>
                    {resultado === 'aprobado' ? '✓ Aprobado' : '✕ Rechazado'}
                  </p>
                  <Button variant="secondary" onClick={() => avanzar(resultados)}>
                    Siguiente pendiente →
                  </Button>
                </div>
              ) : rechazando ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {MOTIVOS_RAPIDOS[actual.tipo].map((texto) => (
                      <button
                        key={texto}
                        onClick={() => setMotivo(texto)}
                        className="rounded-full border border-brand-900/15 px-2 py-1 text-[11px] text-brand-900/75 hover:border-brand-wine/50 hover:text-brand-wine"
                      >
                        {texto}
                      </button>
                    ))}
                  </div>
                  <textarea
                    autoFocus
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value.slice(0, maxMotivo))}
                    rows={3}
                    placeholder="Motivo del rechazo: es lo que va a leer el proveedor"
                    className="w-full resize-none rounded-md border border-brand-900/15 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-wine/60"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap text-[11px] tabular-nums text-brand-900/45">
                      {motivo.length} / {maxMotivo}
                    </span>
                    <div className="flex gap-2">
                      <Button variant="ghost" onClick={() => setRechazando(false)} disabled={enviando}>
                        Cancelar
                      </Button>
                      <Button variant="danger" onClick={() => void rechazar()} isLoading={enviando}>
                        Rechazar y avisar
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {bloqueo && <p className="mb-2 text-xs text-amber-800">{bloqueo}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="secondary" className="!py-2.5" onClick={() => setRechazando(true)} disabled={enviando}>
                      Rechazar
                    </Button>
                    <Button
                      className="!bg-emerald-600 !py-2.5 hover:!bg-emerald-700 disabled:!bg-emerald-600/40"
                      onClick={() => void aprobar()}
                      isLoading={enviando}
                      disabled={!!bloqueo}
                    >
                      Aprobar
                    </Button>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <button onClick={() => irA(indice - 1)} disabled={indice === 0} className="px-1 py-1 text-brand-900/55 hover:text-brand-900 disabled:opacity-30">
                      ‹ Anterior
                    </button>
                    <button
                      onClick={() => (indice + 1 < elementos.length ? irA(indice + 1) : setTerminado(true))}
                      className="px-1 py-1 text-brand-900/55 hover:text-brand-900"
                    >
                      {indice + 1 < elementos.length ? 'Dejar para después ›' : 'Terminar ›'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {celebracion && <Celebracion proveedores={celebracion} onCerrar={() => setCelebracion(null)} />}
    </div>,
    document.body
  );
}

function Tecla({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-white/25 px-1 py-px font-sans text-[10px] text-white/70">{children}</kbd>;
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <div className="flex h-full items-center justify-center px-6 text-center text-sm text-white/75">{children}</div>;
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1 text-xs">
      <span className="shrink-0 text-brand-900/50">{etiqueta}</span>
      <span className="min-w-0 truncate text-right font-medium text-brand-900">{children}</span>
    </div>
  );
}

/** Campo para completar una fecha de caducidad que falta. */
function CampoFecha({ hoy, onGuardar }: { hoy: string; onGuardar: (fecha: string) => Promise<void> }) {
  const [valor, setValor] = useState('');
  const [guardando, setGuardando] = useState(false);

  return (
    <div className="mt-1 flex items-center gap-2">
      <input
        type="date"
        min={hoy}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        className="min-w-0 flex-1 rounded-md border border-amber-300 px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-brand-700"
        aria-label="Fecha de caducidad"
      />
      <Button
        variant="secondary"
        className="!px-3 !py-1.5 !text-xs"
        disabled={!valor}
        isLoading={guardando}
        onClick={async () => {
          setGuardando(true);
          await onGuardar(valor);
          setGuardando(false);
        }}
      >
        Guardar
      </Button>
    </div>
  );
}

function DatosDocumento({
  documento,
  fecha,
  hoy,
  bloqueado,
  onGuardarFecha,
}: {
  documento: DocumentoEnCola;
  fecha: string | null;
  hoy: string;
  bloqueado: boolean;
  onGuardarFecha: (fecha: string) => Promise<void>;
}) {
  const cuenta = documento.datos_bancarios;

  return (
    <div className="space-y-3">
      <div className="divide-y divide-brand-900/6 rounded-lg border border-brand-900/8 px-3 py-1">
        <Dato etiqueta="Archivo">{documento.nombre_original}</Dato>
        {(documento.requiere_fecha_caducidad || fecha) && (
          <Dato etiqueta="Vence">
            {fecha ? (
              <span className={fecha < hoy ? 'text-brand-wine' : ''}>{fechaCorta(fecha)}</span>
            ) : (
              <span className="text-amber-700">Sin fecha</span>
            )}
          </Dato>
        )}
        {!documento.documentacion_registrada && <Dato etiqueta="Estado">Aún puede cambiarlo</Dato>}
      </div>

      {documento.requiere_fecha_caducidad && !fecha && !bloqueado && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <p className="text-xs font-medium text-amber-900">Este documento caduca. Indica hasta cuándo es válido:</p>
          <CampoFecha hoy={hoy} onGuardar={onGuardarFecha} />
        </div>
      )}

      {cuenta && (
        <div className="rounded-lg border border-brand-900/8 px-3 py-2">
          <p className="text-[11px] font-semibold text-brand-900/55">Cuenta que declaró el proveedor</p>
          <div className="divide-y divide-brand-900/6">
            <Dato etiqueta="Banco">{cuenta.banco ?? '—'}</Dato>
            <Dato etiqueta="Tipo">{cuenta.tipo_cuenta === 'AHO' ? 'Ahorros' : cuenta.tipo_cuenta === 'CTE' ? 'Corriente' : (cuenta.tipo_cuenta ?? '—')}</Dato>
            <Dato etiqueta="Número">
              <span className="tabular-nums">{cuenta.nro_cuenta ?? '—'}</span>
            </Dato>
          </div>
        </div>
      )}
    </div>
  );
}

function DatosProducto({
  producto,
  fechas,
  hoy,
  bloqueado,
  onGuardarFecha,
}: {
  producto: ProductoEnCola;
  fechas: Record<string, string>;
  hoy: string;
  bloqueado: boolean;
  onGuardarFecha: (idDocumento: number, fecha: string) => Promise<void>;
}) {
  return (
    <div className="space-y-3">
      <div className="divide-y divide-brand-900/6 rounded-lg border border-brand-900/8 px-3 py-1">
        <Dato etiqueta="Clasificación">{producto.clasificacion ?? '—'}</Dato>
        <Dato etiqueta="Presentación">{producto.unidad_presentacion ?? '—'}</Dato>
        <Dato etiqueta="Código de barras">{producto.codigo_barras ?? '—'}</Dato>
        <Dato etiqueta="Precio">{producto.precio !== null ? `$ ${formatearPrecio(producto.precio)}` : '—'}</Dato>
      </div>

      <div className="rounded-lg border border-brand-900/8 px-3 py-2">
        <p className="text-[11px] font-semibold text-brand-900/55">Documentos del producto</p>
        {producto.documentos.length === 0 && <p className="py-1 text-xs text-brand-900/50">No cargó ninguno.</p>}
        <ul className="divide-y divide-brand-900/6">
          {producto.documentos.map((d) => {
            const fecha = fechas[`dp-${d.id_documento_producto}`] ?? d.fecha_caducidad;
            return (
              <li key={d.id_documento_producto} className="py-1.5">
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate font-medium text-brand-900">{d.nombre_documento}</span>
                  <span className={`shrink-0 ${fecha && fecha < hoy ? 'font-semibold text-brand-wine' : 'text-brand-900/55'}`}>
                    {fecha ? `Vence ${fechaCorta(fecha)}` : d.requiere_fecha_caducidad ? <span className="text-amber-700">Sin fecha</span> : 'No caduca'}
                  </span>
                </div>
                {d.requiere_fecha_caducidad && !fecha && !bloqueado && (
                  <CampoFecha hoy={hoy} onGuardar={(nueva) => onGuardarFecha(d.id_documento_producto, nueva)} />
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function Cierre({
  total,
  aprobados,
  rechazados,
  proveedoresAprobados,
  onCerrar,
  onSeguir,
}: {
  total: number;
  aprobados: number;
  rechazados: number;
  proveedoresAprobados: string[];
  onCerrar: () => void;
  onSeguir: (() => void) | null;
}) {
  const sinDecidir = total - aprobados - rechazados;

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="animar-modal-exito w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-2xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-700">Revisión terminada</p>
        <p className="mt-2 font-display text-4xl font-bold tabular-nums text-brand-900">{aprobados + rechazados}</p>
        <p className="text-sm text-brand-900/60">{aprobados + rechazados === 1 ? 'revisión hecha' : 'revisiones hechas'}</p>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <Cifra valor={aprobados} texto="aprobados" clases="text-emerald-700" />
          <Cifra valor={rechazados} texto="rechazados" clases="text-brand-wine" />
          <Cifra valor={sinDecidir} texto="sin decidir" clases="text-brand-900/60" />
        </div>

        {proveedoresAprobados.length > 0 && (
          <div className="mt-4 rounded-lg bg-emerald-50 px-4 py-3 text-left">
            <p className="text-xs font-semibold text-emerald-800">
              {proveedoresAprobados.length === 1 ? 'Quedó aprobado:' : `Quedaron aprobados ${proveedoresAprobados.length} proveedores:`}
            </p>
            <ul className="mt-1 space-y-0.5 text-sm text-emerald-900">
              {proveedoresAprobados.map((nombre) => (
                <li key={nombre} className="truncate">
                  {nombre}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2">
          <Button onClick={onCerrar}>Volver al centro</Button>
          {onSeguir && sinDecidir > 0 && (
            <Button variant="ghost" onClick={onSeguir}>
              Seguir con los {sinDecidir} que quedaron
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Cifra({ valor, texto, clases }: { valor: number; texto: string; clases: string }) {
  return (
    <div className="rounded-lg bg-brand-900/[0.04] py-2">
      <p className={`font-display text-xl font-semibold tabular-nums ${clases}`}>{valor}</p>
      <p className="text-[11px] text-brand-900/55">{texto}</p>
    </div>
  );
}
