import { type ReactNode, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth';
import * as facturasApi from '../api/facturasApi';
import type { DocumentoFactura, EstadoFactura, RespuestaFacturas } from '../types';
import Badge from '../../../shared/components/Badge';
import BarraBusqueda from '../../../shared/components/BarraBusqueda';
import Button from '../../../shared/components/Button';
import Card from '../../../shared/components/Card';
import Paginacion from '../../../shared/components/Paginacion';
import Spinner from '../../../shared/components/Spinner';
import { descargarExcel, nombreArchivoConFecha } from '../../../shared/utils/descargarExcel';

const DOCUMENTOS_POR_PAGINA = 20;

/** Rango con que abre la pestaña de pagadas. El backend usa el mismo por defecto. */
const DIAS_PAGADAS = 90;

type Pestana = 'pendientes' | 'pagadas';

// ---------------------------------------------------------------------------
// Formato
// ---------------------------------------------------------------------------

function aIso(fecha: Date): string {
  return [fecha.getFullYear(), String(fecha.getMonth() + 1).padStart(2, '0'), String(fecha.getDate()).padStart(2, '0')].join('-');
}

function hoyIso(): string {
  return aIso(new Date());
}

function haceDiasIso(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return aIso(fecha);
}

/**
 * "2026-12-29" -> "29/12/2026". Se arma a mano y no con new Date(texto): esa
 * forma lee la fecha como medianoche UTC y en Ecuador la mostraría un día antes.
 */
function fechaLegible(fecha: string | null): string {
  if (!fecha) return '—';
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  return `${dia}/${mes}/${anio}`;
}

function horaLegible(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return '';
  // 24 horas: con "a. m." la frase que lo usa terminaba en dos puntos seguidos.
  return fecha.toLocaleString('es-EC', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
}

function dinero(valor: number, moneda = 'USD'): string {
  // Punto decimal y coma de miles, como se escriben los valores en las
  // facturas del país. Las monedas que no sean dólar van con su código.
  const numero = Math.abs(valor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const simbolo = moneda === 'USD' ? '$' : `${moneda} `;
  return `${valor < 0 ? '−' : ''}${simbolo}${numero}`;
}

const ETIQUETA_ESTADO: Record<EstadoFactura, { texto: string; tono: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }> = {
  pendiente: { texto: 'Pendiente de pago', tono: 'warning' },
  vencida: { texto: 'Plazo vencido', tono: 'danger' },
  por_aplicar: { texto: 'Por descontar', tono: 'info' },
  pagada: { texto: 'Pagada', tono: 'success' },
  aplicada: { texto: 'Descontada', tono: 'neutral' },
};

function textoPlazo(documento: DocumentoFactura): string | null {
  const dias = documento.dias_para_vencer;
  if (dias === null) return null;
  if (dias === 0) return 'Vence hoy';
  if (dias === 1) return 'Vence mañana';
  if (dias > 1) return `Vence en ${dias} días`;
  return dias === -1 ? 'Venció ayer' : `Venció hace ${Math.abs(dias)} días`;
}

function nombreDocumento(documento: DocumentoFactura): string {
  return documento.tipo === 'nota_credito' ? 'Nota de crédito' : 'Factura';
}

// ---------------------------------------------------------------------------
// Piezas
// ---------------------------------------------------------------------------

function Tarjeta({ etiqueta, valor, detalle, tono = 'neutro' }: { etiqueta: string; valor: string; detalle?: string; tono?: 'neutro' | 'alerta' | 'ok' }) {
  const colores = {
    neutro: 'bg-brand-200/10',
    alerta: 'bg-brand-wine/8',
    ok: 'bg-emerald-50',
  }[tono];

  return (
    <div className={`rounded-xl p-4 ${colores}`}>
      <p className="text-xs font-medium text-brand-900/60">{etiqueta}</p>
      <p className={`mt-1.5 text-xl sm:text-2xl font-semibold leading-none ${tono === 'alerta' ? 'text-brand-wine' : 'text-brand-900'}`}>{valor}</p>
      {detalle && <p className="mt-1.5 text-xs text-brand-900/55">{detalle}</p>}
    </div>
  );
}

function Aviso({ children, tono = 'info' }: { children: ReactNode; tono?: 'info' | 'alerta' }) {
  return (
    <div
      role="status"
      className={`rounded-lg px-4 py-3 text-sm ${tono === 'alerta' ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-brand-200/30 text-brand-900 border border-brand-200'}`}
    >
      {children}
    </div>
  );
}

/** Una fila de escritorio. En el celular la misma información va en FichaDocumento. */
function FilaDocumento({ documento, pestana, onVerPedido }: { documento: DocumentoFactura; pestana: Pestana; onVerPedido: () => void }) {
  const estado = ETIQUETA_ESTADO[documento.estado];
  const plazo = textoPlazo(documento);

  return (
    <tr className="align-top">
      <td className="px-4 sm:px-5 py-3">
        <p className="font-medium text-brand-900">{documento.numero || documento.referencia}</p>
        <p className="text-xs text-brand-900/50">
          {nombreDocumento(documento)}
          {documento.referencia && documento.numero ? ` · Ref. ${documento.referencia}` : ''}
        </p>
        {documento.pedido && (
          <button type="button" onClick={onVerPedido} className="block text-left text-xs text-brand-700 hover:underline">
            Pedido {documento.pedido}
          </button>
        )}
      </td>
      <td className="px-3 py-3 whitespace-nowrap">{fechaLegible(documento.fecha_emision)}</td>
      {pestana === 'pendientes' ? (
        <td className="px-3 py-3 whitespace-nowrap">
          {fechaLegible(documento.fecha_vencimiento)}
          {plazo && <p className={`text-xs ${documento.estado === 'vencida' ? 'text-brand-wine' : 'text-brand-900/50'}`}>{plazo}</p>}
        </td>
      ) : (
        <td className="px-3 py-3 whitespace-nowrap">{fechaLegible(documento.fecha_pago)}</td>
      )}
      <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{dinero(documento.valor, documento.moneda)}</td>
      {pestana === 'pendientes' && (
        <>
          <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums text-brand-900/60">
            {documento.descontado !== 0 ? dinero(documento.descontado, documento.moneda) : '—'}
          </td>
          <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums font-semibold text-brand-900">
            {dinero(documento.pendiente, documento.moneda)}
          </td>
        </>
      )}
      <td className="px-4 sm:px-5 py-3 text-right">
        <Badge tone={estado.tono}>{estado.texto}</Badge>
      </td>
    </tr>
  );
}

function FichaDocumento({ documento, pestana, onVerPedido }: { documento: DocumentoFactura; pestana: Pestana; onVerPedido: () => void }) {
  const estado = ETIQUETA_ESTADO[documento.estado];
  const plazo = textoPlazo(documento);

  return (
    <div className="px-4 py-3.5 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-brand-900 break-words">{documento.numero || documento.referencia}</p>
          <p className="text-xs text-brand-900/50">
            {nombreDocumento(documento)} · Emitida el {fechaLegible(documento.fecha_emision)}
          </p>
        </div>
        <Badge tone={estado.tono}>{estado.texto}</Badge>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="text-xs text-brand-900/60 space-y-0.5">
          {pestana === 'pendientes' ? (
            <>
              <p>Vence el {fechaLegible(documento.fecha_vencimiento)}</p>
              {plazo && <p className={documento.estado === 'vencida' ? 'text-brand-wine font-medium' : ''}>{plazo}</p>}
              <p>Valor: {dinero(documento.valor, documento.moneda)}</p>
              {documento.descontado !== 0 && <p>Descuentos: {dinero(documento.descontado, documento.moneda)}</p>}
            </>
          ) : (
            <p>Pagada el {fechaLegible(documento.fecha_pago)}</p>
          )}
          {documento.pedido && (
            <button type="button" onClick={onVerPedido} className="block text-left text-brand-700 hover:underline">
              Pedido {documento.pedido}
            </button>
          )}
        </div>
        <div className="text-right">
          <p className="text-[11px] uppercase tracking-wide text-brand-900/45">{pestana === 'pendientes' ? 'Por cobrar' : 'Valor'}</p>
          <p className="text-lg font-semibold text-brand-900 tabular-nums">
            {dinero(pestana === 'pendientes' ? documento.pendiente : documento.valor, documento.moneda)}
          </p>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Página
// ---------------------------------------------------------------------------

function FacturasProveedor() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { usuario } = useAuth();

  const [pestana, setPestana] = useState<Pestana>('pendientes');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);

  // Lo que está escrito en los campos y lo que ya se consultó van aparte: la
  // consulta sale al apretar "Consultar", no con cada tecla del calendario.
  const [desdeEscrito, setDesdeEscrito] = useState(() => haceDiasIso(DIAS_PAGADAS));
  const [hastaEscrito, setHastaEscrito] = useState(() => hoyIso());
  const [rango, setRango] = useState(() => ({ desde: haceDiasIso(DIAS_PAGADAS), hasta: hoyIso() }));

  const pendientes = useQuery({
    queryKey: ['facturas', 'pendientes'],
    queryFn: () => facturasApi.listarFacturasPendientes(),
    staleTime: 60_000,
  });

  const pagadas = useQuery({
    queryKey: ['facturas', 'pagadas', rango.desde, rango.hasta],
    queryFn: () => facturasApi.listarFacturasPagadas(rango.desde, rango.hasta),
    // Recién al abrir la pestaña: la mayoría entra a ver qué le deben.
    enabled: pestana === 'pagadas',
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const actualizar = useMutation({
    mutationFn: () =>
      pestana === 'pendientes'
        ? facturasApi.listarFacturasPendientes(true)
        : facturasApi.listarFacturasPagadas(rango.desde, rango.hasta, true),
    onSuccess: (datos) => {
      const clave = pestana === 'pendientes' ? ['facturas', 'pendientes'] : ['facturas', 'pagadas', rango.desde, rango.hasta];
      queryClient.setQueryData<RespuestaFacturas>(clave, datos);
    },
  });

  const consulta = pestana === 'pendientes' ? pendientes : pagadas;
  const datos = consulta.data;
  const resumen = pendientes.data?.resumen;
  const moneda = pendientes.data?.moneda ?? 'USD';

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase().replace(/-/g, '');
    if (!texto) return datos?.documentos ?? [];

    return (datos?.documentos ?? []).filter((d) =>
      [d.numero, d.referencia, d.pedido ?? ''].some((campo) => campo.toLowerCase().replace(/-/g, '').includes(texto))
    );
  }, [datos, busqueda]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / DOCUMENTOS_POR_PAGINA));
  const deLaPagina = useMemo(
    () => filtrados.slice((pagina - 1) * DOCUMENTOS_POR_PAGINA, pagina * DOCUMENTOS_POR_PAGINA),
    [filtrados, pagina]
  );

  // La página vuelve a la primera cada vez que cambia lo que se lista. Va en
  // los propios cambios y no en un efecto: así no hay un render de más con
  // la página vieja sobre la lista nueva.
  function cambiarBusqueda(texto: string) {
    setBusqueda(texto);
    setPagina(1);
  }

  function cambiarPestana(nueva: Pestana) {
    setPestana(nueva);
    setPagina(1);
  }

  function consultarRango() {
    setRango({ desde: desdeEscrito, hasta: hastaEscrito });
    setPagina(1);
  }

  const rangoInvalido = !desdeEscrito || !hastaEscrito || desdeEscrito > hastaEscrito;

  async function descargar() {
    const filas = filtrados.map((d) => ({
      Documento: nombreDocumento(d),
      Número: d.numero || d.referencia,
      Referencia: d.referencia,
      Pedido: d.pedido ?? '',
      'Fecha de emisión': fechaLegible(d.fecha_emision),
      'Fecha de vencimiento': fechaLegible(d.fecha_vencimiento),
      ...(pestana === 'pagadas' ? { 'Fecha de pago': fechaLegible(d.fecha_pago) } : {}),
      Valor: d.valor,
      ...(pestana === 'pendientes' ? { Descuentos: d.descontado, 'Por cobrar': d.pendiente } : {}),
      Estado: ETIQUETA_ESTADO[d.estado].texto,
    }));

    await descargarExcel(
      filas,
      pestana === 'pendientes' ? 'Pendientes de pago' : 'Pagadas',
      nombreArchivoConFecha(pestana === 'pendientes' ? 'facturas-pendientes-de-pago' : 'facturas-pagadas')
    );
  }

  const sinCuenta = datos?.estado === 'sin_registros';
  const sinVerificar = datos?.estado === 'sin_verificar';
  const hayError = consulta.isError && !datos;

  return (
    <div className="max-w-6xl mx-auto w-full space-y-4">
      {/* Encabezado */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="font-display text-xl font-semibold text-brand-900 flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-brand-700" aria-hidden="true">
              <path d="M6 2h9l5 5v15H6z" />
              <path d="M15 2v5h5" />
              <path d="M9 13h6M9 17h4" />
            </svg>
            Facturas
          </h1>
          <p className="text-brand-900/50 text-xs mt-0.5">Tus facturas y notas de crédito: lo que está pendiente de pago y lo que ya se pagó.</p>
        </div>
        <div className="flex gap-2">
          {filtrados.length > 0 && (
            <Button variant="secondary" className="text-xs px-3 py-1.5" onClick={descargar}>
              Descargar Excel
            </Button>
          )}
          {!sinCuenta && !sinVerificar && (
            <Button className="text-xs px-3 py-1.5" onClick={() => actualizar.mutate()} isLoading={actualizar.isPending}>
              Actualizar
            </Button>
          )}
        </div>
      </div>

      {sinVerificar ? (
        <Aviso>
          <p className="font-medium">Todavía no podemos mostrarte tus facturas.</p>
          <p className="mt-1">
            Por seguridad, antes necesitamos confirmar que esta cuenta pertenece a tu empresa. Pídele a tu contacto de Compras en Hanaska
            que registre el correo <strong>{usuario?.email}</strong> en tus datos de proveedor. Cuando lo haga, tus facturas aparecerán aquí.
          </p>
        </Aviso>
      ) : sinCuenta ? (
        <Card>
          <p className="text-sm text-brand-900/60 text-center py-10">Todavía no tienes facturas registradas con Hanaska.</p>
        </Card>
      ) : (
        <>
          {/* Resumen: siempre el de lo pendiente, en las dos pestañas */}
          {resumen && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
              <Tarjeta
                etiqueta="Total por cobrar"
                valor={dinero(resumen.total_pendiente, moneda)}
                detalle={`${resumen.cantidad_facturas} ${resumen.cantidad_facturas === 1 ? 'factura pendiente' : 'facturas pendientes'}`}
              />
              <Tarjeta
                etiqueta="Dentro de plazo"
                valor={dinero(resumen.total_por_vencer, moneda)}
                detalle={resumen.proximo_vencimiento ? `Próximo vencimiento: ${fechaLegible(resumen.proximo_vencimiento)}` : undefined}
                tono="ok"
              />
              <Tarjeta
                etiqueta="Con plazo vencido"
                valor={dinero(resumen.total_vencido, moneda)}
                detalle={resumen.cantidad_vencidas > 0 ? `${resumen.cantidad_vencidas} ${resumen.cantidad_vencidas === 1 ? 'factura' : 'facturas'}` : 'Ninguna factura'}
                tono={resumen.total_vencido > 0 ? 'alerta' : 'neutro'}
              />
              <Tarjeta
                etiqueta="Notas de crédito por descontar"
                valor={dinero(resumen.total_notas_credito, moneda)}
                detalle="Ya están restadas del total"
              />
            </div>
          )}

          {datos?.desactualizado && (
            <Aviso tono="alerta">
              No pudimos actualizar la información en este momento. Te mostramos la última consulta, del {horaLegible(datos.actualizado_en)}.
            </Aviso>
          )}

          {actualizar.isError && <Aviso tono="alerta">No pudimos actualizar la información. Intenta de nuevo en unos minutos.</Aviso>}

          {/* Pestañas */}
          <div className="flex items-center gap-1 border-b border-brand-900/10" role="tablist">
            {(['pendientes', 'pagadas'] as const).map((p) => (
              <button
                key={p}
                role="tab"
                aria-selected={pestana === p}
                onClick={() => cambiarPestana(p)}
                className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
                  pestana === p ? 'border-brand-700 text-brand-900' : 'border-transparent text-brand-900/40 hover:text-brand-900/70'
                }`}
              >
                {p === 'pendientes' ? 'Pendientes de pago' : 'Pagadas'}
                {p === 'pendientes' && pendientes.data && (
                  <span className={`text-[12px] px-1.5 py-0.5 rounded-full ${pestana === p ? 'bg-brand-700 text-white' : 'bg-brand-900/8 text-brand-900/40'}`}>
                    {pendientes.data.documentos.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Filtros */}
          <div className="flex flex-wrap items-end gap-3">
            {pestana === 'pagadas' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-brand-900/60 mb-1" htmlFor="facturas-desde">
                    Pagadas desde
                  </label>
                  <input
                    id="facturas-desde"
                    type="date"
                    value={desdeEscrito}
                    max={hastaEscrito || hoyIso()}
                    onChange={(e) => setDesdeEscrito(e.target.value)}
                    className="min-h-10 rounded-lg border border-brand-900/15 px-3 text-sm focus:outline-none focus:border-brand-700"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-brand-900/60 mb-1" htmlFor="facturas-hasta">
                    Hasta
                  </label>
                  <input
                    id="facturas-hasta"
                    type="date"
                    value={hastaEscrito}
                    min={desdeEscrito}
                    max={hoyIso()}
                    onChange={(e) => setHastaEscrito(e.target.value)}
                    className="min-h-10 rounded-lg border border-brand-900/15 px-3 text-sm focus:outline-none focus:border-brand-700"
                  />
                </div>
                <Button
                  variant="secondary"
                  className="min-h-10"
                  disabled={rangoInvalido}
                  isLoading={pagadas.isFetching}
                  onClick={consultarRango}
                >
                  Consultar
                </Button>
              </>
            )}
            {/* En el celular va en su propio renglón: al lado de las fechas no cabe. */}
            <div className="w-full sm:w-auto sm:flex-1">
              <BarraBusqueda valor={busqueda} onCambiar={cambiarBusqueda} placeholder="Buscar por número de factura o de pedido..." />
            </div>
          </div>

          {pestana === 'pagadas' && pagadas.data && (
            <p className="text-xs text-brand-900/55">
              {pagadas.data.resumen.cantidad_pagadas === 0
                ? 'Sin facturas pagadas en esas fechas.'
                : `${pagadas.data.resumen.cantidad_pagadas} ${pagadas.data.resumen.cantidad_pagadas === 1 ? 'factura pagada' : 'facturas pagadas'} en esas fechas, por ${dinero(pagadas.data.resumen.total_pagado, pagadas.data.moneda)}.`}
            </p>
          )}

          {/* Contenido */}
          {consulta.isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner className="h-6 w-6" />
            </div>
          ) : hayError ? (
            <Card>
              <div className="text-center py-10 space-y-3">
                <p className="text-sm text-brand-900/70">No pudimos consultar tus facturas en este momento.</p>
                <Button variant="secondary" onClick={() => consulta.refetch()} isLoading={consulta.isFetching}>
                  Intentar de nuevo
                </Button>
              </div>
            </Card>
          ) : filtrados.length === 0 ? (
            <Card>
              <p className="text-sm text-brand-900/60 text-center py-10">
                {(datos?.documentos ?? []).length > 0
                  ? 'Sin resultados para tu búsqueda.'
                  : pestana === 'pendientes'
                    ? 'No tienes facturas pendientes de pago.'
                    : 'No hay facturas pagadas entre esas fechas. Prueba con un rango más amplio.'}
              </p>
            </Card>
          ) : (
            <>
              {/* Sin Card: su relleno fijo le quita al celular un tercio del ancho. */}
              <div className="rounded-lg border border-brand-900/8 bg-white shadow-sm overflow-hidden">
                {/* Escritorio */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-brand-900/4 text-xs uppercase tracking-wide text-brand-900/50">
                      <tr>
                        <th className="px-4 sm:px-5 py-2.5">Documento</th>
                        <th className="px-3 py-2.5">Emisión</th>
                        <th className="px-3 py-2.5">{pestana === 'pendientes' ? 'Vencimiento' : 'Fecha de pago'}</th>
                        <th className="px-3 py-2.5 text-right">Valor</th>
                        {pestana === 'pendientes' && (
                          <>
                            <th className="px-3 py-2.5 text-right" title="Retenciones, abonos y notas de crédito ya descontados">
                              Descuentos
                            </th>
                            <th className="px-3 py-2.5 text-right">Por cobrar</th>
                          </>
                        )}
                        <th className="px-4 sm:px-5 py-2.5 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-900/6">
                      {deLaPagina.map((d) => (
                        <FilaDocumento key={d.id} documento={d} pestana={pestana} onVerPedido={() => navigate('/pedidos')} />
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Celular */}
                <div className="md:hidden divide-y divide-brand-900/6">
                  {deLaPagina.map((d) => (
                    <FichaDocumento key={d.id} documento={d} pestana={pestana} onVerPedido={() => navigate('/pedidos')} />
                  ))}
                </div>
              </div>

              <Paginacion paginaActual={pagina} totalPaginas={totalPaginas} onCambiar={setPagina} />
            </>
          )}

          {datos && !datos.desactualizado && (
            <p className="text-xs text-brand-900/45">
              Información de Cuentas por Pagar de Hanaska, consultada el {horaLegible(datos.actualizado_en)}.
              {pestana === 'pendientes' && ' «Descuentos» reúne las retenciones, los abonos y las notas de crédito ya restados de cada factura.'}
            </p>
          )}
        </>
      )}
    </div>
  );
}

export default function FacturasPage() {
  const { esProveedor } = useAuth();

  // Solo el proveedor tiene facturas propias que consultar. El backend
  // rechaza igual a cualquier otro; esto evita mostrarle una pantalla de error.
  if (!esProveedor) {
    return <Navigate to="/panel" replace />;
  }

  return <FacturasProveedor />;
}
