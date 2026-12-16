import type { ProveedorPorAprobar, ResumenCentro } from '../types';
import { duracionAproximada, numero } from '../utils/formato';

/**
 * El encabezado del centro: de un vistazo, a cuántos proveedores se puede
 * aprobar HOY, en manos de quién está cada uno y a qué ritmo se revisa.
 *
 * Es la parte pensada para quien dirige: la respuesta a "¿por qué casi
 * nadie está aprobado y qué hay que hacer primero?".
 */
export default function PanoramaAprobacion({
  resumen,
  siguiente,
  textoBoton,
  onEmpezar,
}: {
  resumen: ResumenCentro;
  /** El proveedor más cercano a quedar aprobado. */
  siguiente: ProveedorPorAprobar | undefined;
  textoBoton: string | null;
  onEmpezar: () => void;
}) {
  const { turno, ritmo } = resumen;
  const porAprobar = Math.max(1, resumen.por_aprobar);
  const ancho = (cantidad: number) => `${(cantidad / porAprobar) * 100}%`;

  const hayAlcanzables = resumen.alcanzables > 0;

  return (
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-brand-900 via-brand-900 to-brand-700 text-white shadow-md">
        {/* Halo decorativo: da profundidad sin competir con los números. */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-yellow/15 blur-3xl" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-brand-200/10 blur-3xl" aria-hidden />

        <div className="relative grid gap-6 p-5 sm:p-7 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-yellow">Ruta a la aprobación</p>

            {hayAlcanzables ? (
              <>
                <div className="mt-3 flex items-end gap-3">
                  <span className="font-display text-6xl font-bold leading-none tabular-nums sm:text-7xl">
                    {numero(resumen.alcanzables)}
                  </span>
                  <span className="pb-1.5 text-lg font-medium leading-tight sm:text-xl">
                    {resumen.alcanzables === 1 ? 'proveedor está listo' : 'proveedores están listos'}
                    <br />
                    para <span className="text-brand-yellow">aprobarse</span>: solo falta{' '}
                    {resumen.alcanzables === 1 ? 'revisarlo' : 'revisarlos'}
                  </span>
                </div>
                <p className="mt-3 max-w-xl text-sm text-white/75">
                  Todo lo que les falta ya está en la cola de revisión: bastan{' '}
                  <strong className="font-semibold text-white">{numero(resumen.revisiones_minimas)} revisiones</strong> hechas en
                  el orden de abajo
                  {ritmo.en_cola > resumen.revisiones_minimas && (
                    <>
                      , de las {numero(ritmo.en_cola)} que hay pendientes en total
                    </>
                  )}
                  .
                </p>
              </>
            ) : (
              <>
                <p className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl">La cola de revisión está al día</p>
                <p className="mt-2 max-w-xl text-sm text-white/75">
                  Ningún proveedor depende hoy solo de una revisión. Los que faltan tienen algo pendiente de su lado.
                </p>
              </>
            )}

            {textoBoton && (
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <button
                  onClick={onEmpezar}
                  className="inline-flex items-center gap-2 rounded-md bg-brand-yellow px-4 py-2.5 text-sm font-semibold text-brand-900 shadow-sm transition-all hover:brightness-105 active:scale-[0.97]"
                >
                  {textoBoton}
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </button>
                {siguiente && siguiente.falta_revision.length > 0 && (
                  <p className="min-w-0 text-xs text-white/65">
                    <span className="font-semibold text-white/90">{siguiente.proveedor}</span>
                    <br />
                    le falta: {siguiente.falta_revision.join(' · ').toLowerCase()}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between gap-5">
            <div>
              <p className="text-xs font-medium text-white/65">
                En manos de quién están los {numero(resumen.por_aprobar)} proveedores por aprobar
              </p>
              <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-white/10" role="img" aria-label="Reparto de proveedores por aprobar">
                <div className="bg-brand-yellow" style={{ width: ancho(turno.revision) }} />
                <div className="bg-brand-200" style={{ width: ancho(turno.compras) }} />
                <div className="bg-white/25" style={{ width: ancho(turno.proveedor) }} />
              </div>
              <ul className="mt-3 space-y-1.5 text-sm">
                <Leyenda color="bg-brand-yellow" cantidad={turno.revision} texto="listos: solo falta revisarlos" />
                <Leyenda color="bg-brand-200" cantidad={turno.compras} texto="esperan la primera revisión de sus productos" />
                <Leyenda color="bg-white/25" cantidad={turno.proveedor} texto="tienen algo pendiente de su lado" />
              </ul>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Dato valor={`${numero(resumen.aprobados)} de ${numero(resumen.total)}`} texto="aprobados hasta hoy" />
              <Dato
                valor={`${numero(resumen.con_pedidos_recientes)}`}
                texto="por aprobar que ya nos venden"
                titulo="Proveedores sin aprobar con pedidos en los últimos 90 días"
              />
              <Dato valor={resumen.espera_maxima_dias > 0 ? `${numero(resumen.espera_maxima_dias)} días` : '—'} texto="la espera más larga" />
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-lg border border-brand-900/8 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-brand-900">Cuántos llegaron a cada paso</p>
          <div className="mt-3 space-y-2">
            {resumen.hitos.slice(1).map((hito) => {
              const porcentaje = resumen.total > 0 ? Math.round((hito.total / resumen.total) * 100) : 0;
              const esFinal = hito.clave === 'aprobados';
              return (
                <div key={hito.clave} className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 text-xs">
                  <span className={`truncate ${esFinal ? 'font-semibold text-brand-900' : 'text-brand-900/70'}`}>{hito.etiqueta}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-brand-900/6">
                    <div
                      className={`h-full rounded-full transition-[width] duration-700 ${esFinal ? 'bg-emerald-500' : 'bg-brand-700'}`}
                      style={{ width: `${Math.max(porcentaje, hito.total > 0 ? 1.5 : 0)}%` }}
                    />
                  </div>
                  <span className="w-20 text-right tabular-nums text-brand-900/70">
                    <strong className="font-semibold text-brand-900">{numero(hito.total)}</strong> · {porcentaje}%
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] text-brand-900/45">Sobre {numero(resumen.total)} proveedores activos en el portal.</p>
        </div>

        <div className="rounded-lg border border-brand-900/8 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-brand-900">Ritmo de revisión</p>
          <div className="mt-3 flex items-end gap-5">
            <div>
              <p className="font-display text-3xl font-bold leading-none tabular-nums text-brand-900">{numero(ritmo.revisiones_30_dias)}</p>
              <p className="mt-1 text-[11px] text-brand-900/55">revisiones en 30 días</p>
            </div>
            <div>
              <p className="font-display text-xl font-semibold leading-none tabular-nums text-brand-900/80">{numero(ritmo.revisiones_7_dias)}</p>
              <p className="mt-1 text-[11px] text-brand-900/55">esta semana</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-brand-900/65">
            {ritmo.en_cola === 0 ? (
              'No hay nada esperando revisión.'
            ) : ritmo.dias_para_vaciar === null ? (
              <>Hay {numero(ritmo.en_cola)} revisiones en cola y en el último mes no se registró ninguna.</>
            ) : (
              <>
                A este ritmo, las <strong className="font-semibold text-brand-900">{numero(ritmo.en_cola)}</strong> revisiones en cola
                tomarían <strong className="font-semibold text-brand-900">{duracionAproximada(ritmo.dias_para_vaciar)}</strong>.
                {hayAlcanzables && ritmo.en_cola > resumen.revisiones_minimas && (
                  <> Siguiendo el orden sugerido, con {numero(resumen.revisiones_minimas)} ya quedan aprobados {numero(resumen.alcanzables)}.</>
                )}
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}

function Leyenda({ color, cantidad, texto }: { color: string; cantidad: number; texto: string }) {
  return (
    <li className="flex items-baseline gap-2">
      <span className={`h-2.5 w-2.5 shrink-0 translate-y-px rounded-full ${color}`} aria-hidden />
      <span className="w-9 shrink-0 text-right font-semibold tabular-nums">{numero(cantidad)}</span>
      <span className="text-white/70">{texto}</span>
    </li>
  );
}

function Dato({ valor, texto, titulo }: { valor: string; texto: string; titulo?: string }) {
  return (
    <div className="rounded-lg bg-white/8 px-3 py-2.5 ring-1 ring-white/10" title={titulo}>
      <p className="font-display text-base font-semibold leading-tight tabular-nums sm:text-lg">{valor}</p>
      <p className="mt-0.5 text-[11px] leading-snug text-white/60">{texto}</p>
    </div>
  );
}
