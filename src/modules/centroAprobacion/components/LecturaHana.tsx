import type { EstadoSenal, LecturaHana } from '../types';
import { fechaCorta } from '../utils/formato';

const SUGERENCIA: Record<LecturaHana['sugerencia'], { texto: string; clases: string }> = {
  aprobar: { texto: 'Sugiere aprobar', clases: 'bg-emerald-100 text-emerald-800' },
  revisar: { texto: 'Sugiere mirarlo', clases: 'bg-amber-100 text-amber-800' },
  rechazar: { texto: 'Sugiere rechazar', clases: 'bg-brand-wine/10 text-brand-wine' },
};

function IconoHana({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2z" />
      <path d="M19 15l.9 2.6 2.6.9-2.6.9L19 22l-.9-2.6-2.6-.9 2.6-.9L19 15z" opacity=".6" />
    </svg>
  );
}

/** Marca breve en la lista: ya hay una lectura y qué sugiere. */
export function ChipSugerenciaHana({ lectura }: { lectura: LecturaHana }) {
  if (lectura.estado !== 'lista') return null;
  const { texto, clases } = SUGERENCIA[lectura.sugerencia];

  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-px text-[10.5px] font-semibold ${clases}`} title={lectura.resumen}>
      <IconoHana className="h-2.5 w-2.5" />
      Hana: {texto.toLowerCase()}
    </span>
  );
}

function IconoSenal({ estado }: { estado: EstadoSenal }) {
  const base = 'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none';

  if (estado === 'ok') {
    return (
      <span className={`${base} bg-emerald-500 text-white`}>
        <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    );
  }
  if (estado === 'alerta') return <span className={`${base} bg-brand-wine text-white`}>!</span>;
  if (estado === 'duda') return <span className={`${base} bg-amber-400 text-brand-900`}>?</span>;
  return <span className={`${base} bg-brand-900/10 text-brand-900/50`}>·</span>;
}

/**
 * Lo que Hana leyó en el documento, contrastado con la ficha del proveedor.
 * Es una ayuda para decidir más rápido: aprobar o rechazar lo hace siempre
 * quien revisa, con sus botones.
 */
export default function PanelLecturaHana({
  estado,
  lectura,
  error,
  aviso,
  onLeer,
  onUsarFecha,
  onUsarMotivo,
}: {
  estado: 'lista' | 'cargando' | 'error' | 'pendiente';
  lectura: LecturaHana | undefined;
  error: string | undefined;
  /** Por qué no se puede pedir una lectura nueva (tope del mes). */
  aviso: string | null;
  onLeer: () => void;
  onUsarFecha?: (fecha: string) => void;
  onUsarMotivo?: (motivo: string) => void;
}) {
  return (
    <section className="rounded-lg border border-brand-700/20 bg-gradient-to-b from-brand-200/25 to-white p-3">
      <header className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-700">
          <IconoHana className="h-3.5 w-3.5" />
          Lectura de Hana
        </p>
        {estado === 'lista' && lectura?.estado === 'lista' && (
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${SUGERENCIA[lectura.sugerencia].clases}`}>
            {SUGERENCIA[lectura.sugerencia].texto}
          </span>
        )}
      </header>

      {estado === 'cargando' && (
        <div className="mt-2.5 space-y-2" aria-live="polite">
          <p className="text-xs text-brand-900/60">Hana está leyendo el documento…</p>
          {[88, 72, 80].map((ancho) => (
            <div key={ancho} className="brillo-lectura h-2.5 rounded-full" style={{ width: `${ancho}%` }} />
          ))}
        </div>
      )}

      {estado === 'pendiente' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {aviso ? (
            <p className="text-xs text-brand-900/60">{aviso}</p>
          ) : (
            <button onClick={onLeer} className="text-xs font-semibold text-brand-700 underline-offset-2 hover:underline">
              Pedirle a Hana que lo lea
            </button>
          )}
        </div>
      )}

      {estado === 'error' && (
        <div className="mt-2 text-xs text-brand-900/65">
          <p>{error ?? 'Hana no pudo leer el documento.'}</p>
          <button onClick={onLeer} className="mt-1 font-semibold text-brand-700 underline-offset-2 hover:underline">
            Intentar de nuevo
          </button>
        </div>
      )}

      {estado === 'lista' && lectura && (
        <div className="mt-2">
          {lectura.estado === 'sin_lectura' ? (
            <p className="text-xs text-brand-900/65">{lectura.resumen}</p>
          ) : (
            <>
              <ul className="space-y-1.5">
                {lectura.senales.map((senal, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs leading-snug text-brand-900/85">
                    <IconoSenal estado={senal.estado} />
                    <span className={senal.estado === 'alerta' ? 'font-medium text-brand-wine' : ''}>{senal.texto}</span>
                  </li>
                ))}
              </ul>

              {lectura.observaciones.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-brand-900/8 pt-2">
                  {lectura.observaciones.map((observacion, i) => (
                    <li key={i} className="flex gap-1.5 text-xs leading-snug text-brand-900/70">
                      <span className="text-brand-900/35" aria-hidden>
                        —
                      </span>
                      {observacion}
                    </li>
                  ))}
                </ul>
              )}

              {(lectura.fecha_caducidad_sugerida && onUsarFecha) || (lectura.motivo_sugerido && onUsarMotivo) ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {lectura.fecha_caducidad_sugerida && onUsarFecha && (
                    <button
                      onClick={() => onUsarFecha(lectura.fecha_caducidad_sugerida as string)}
                      className="rounded-md border border-brand-700/30 bg-white px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-700 hover:text-white"
                    >
                      Usar la fecha {fechaCorta(lectura.fecha_caducidad_sugerida)}
                    </button>
                  )}
                  {lectura.motivo_sugerido && onUsarMotivo && (
                    <button
                      onClick={() => onUsarMotivo(lectura.motivo_sugerido as string)}
                      className="rounded-md border border-brand-700/30 bg-white px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-700 hover:text-white"
                    >
                      Rechazar con el motivo que propone
                    </button>
                  )}
                </div>
              ) : null}
            </>
          )}
          <p className="mt-2.5 text-[10.5px] text-brand-900/40">Hana ayuda a leer; la decisión es tuya.</p>
        </div>
      )}
    </section>
  );
}
