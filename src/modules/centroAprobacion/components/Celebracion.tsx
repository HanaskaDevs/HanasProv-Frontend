import { useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';

const COLORES = ['#E2DE3D', '#BDDEEB', '#34d399', '#ffffff', '#274E61', '#f59e0b'];

/**
 * Se muestra cuando una revisión deja a un proveedor APROBADO. Es el
 * momento que importa de todo el circuito, y antes pasaba sin que nadie se
 * enterara: el estado cambiaba en silencio.
 *
 * Se cierra sola a los pocos segundos o al tocarla.
 */
export default function Celebracion({ proveedores, onCerrar }: { proveedores: string[]; onCerrar: () => void }) {
  // En un ref: quien la usa suele pasar una función nueva en cada render, y
  // si el temporizador dependiera de ella volvería a empezar cada vez.
  const cerrar = useRef(onCerrar);
  useEffect(() => {
    cerrar.current = onCerrar;
  });

  useEffect(() => {
    const temporizador = window.setTimeout(() => cerrar.current(), 4200);
    return () => window.clearTimeout(temporizador);
  }, []);

  // Posiciones fijas por índice: no se recalculan en cada render.
  const papeles = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        izquierda: (i * 37) % 100,
        retraso: ((i * 53) % 90) / 100,
        duracion: 2.2 + ((i * 29) % 16) / 10,
        giro: (i * 47) % 360,
        color: COLORES[i % COLORES.length],
        ancho: 6 + (i % 3) * 2,
      })),
    []
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden bg-brand-900/70 p-6 backdrop-blur-[2px]"
      onClick={onCerrar}
      role="status"
      aria-live="polite"
    >
      {papeles.map((papel, i) => (
        <span
          key={i}
          className="papel-celebracion absolute top-0 block rounded-[1px]"
          style={{
            left: `${papel.izquierda}%`,
            width: papel.ancho,
            height: papel.ancho * 1.8,
            background: papel.color,
            animationDelay: `${papel.retraso}s`,
            animationDuration: `${papel.duracion}s`,
            transform: `rotate(${papel.giro}deg)`,
          }}
          aria-hidden
        />
      ))}

      <div className="animar-modal-exito relative max-w-md rounded-2xl bg-white px-8 py-7 text-center shadow-2xl">
        <div className="animar-rebote-check mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-600">
          {proveedores.length === 1 ? 'Proveedor aprobado' : `${proveedores.length} proveedores aprobados`}
        </p>
        <div className="mt-1.5 space-y-0.5">
          {proveedores.slice(0, 4).map((nombre) => (
            <p key={nombre} className="font-display text-xl font-bold leading-snug text-brand-900">
              {nombre}
            </p>
          ))}
          {proveedores.length > 4 && <p className="text-sm text-brand-900/60">y {proveedores.length - 4} más</p>}
        </div>
        <p className="mt-3 text-sm text-brand-900/60">
          Con esta revisión cumplió todo lo necesario. Ya se le avisó por correo.
        </p>
      </div>
    </div>,
    document.body
  );
}
