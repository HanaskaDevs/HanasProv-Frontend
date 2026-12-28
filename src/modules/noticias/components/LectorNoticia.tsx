import { useEffect } from 'react';
import { useBackHandler } from '../../../shared/hooks/useBackHandler';
import type { Noticia } from '../api/noticiasApi';
import { claseChip, etiquetaCategoria, fechaLarga, minutosDeLectura, parrafos, titularDe } from '../utils/noticias';
import PortadaNoticia from './PortadaNoticia';

/**
 * La nota abierta, como una página de revista: la imagen arriba, entera, y
 * debajo el titular, la bajada y el texto. Se cierra con la X, con Escape,
 * tocando fuera o con el botón "atrás" del celular.
 */
export default function LectorNoticia({
  noticia,
  onCerrar,
  onAnterior,
  onSiguiente,
}: {
  noticia: Noticia;
  onCerrar: () => void;
  onAnterior?: () => void;
  onSiguiente?: () => void;
}) {
  useBackHandler(onCerrar);

  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') onCerrar();
      if (evento.key === 'ArrowLeft' && onAnterior) onAnterior();
      if (evento.key === 'ArrowRight' && onSiguiente) onSiguiente();
    }

    window.addEventListener('keydown', alPresionar);
    // Sin esto la página de atrás se desplaza con la rueda del mouse.
    const desplazamientoAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', alPresionar);
      document.body.style.overflow = desplazamientoAnterior;
    };
  }, [onCerrar, onAnterior, onSiguiente]);

  const cuerpo = parrafos(noticia.texto);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titularDe(noticia)}
      className="fixed inset-0 z-[60] overflow-y-auto bg-brand-900/75 backdrop-blur-sm"
      onClick={onCerrar}
    >
      <div className="flex min-h-full items-start justify-center p-0 sm:p-6">
        <article
          className="animar-entrada-pagina relative w-full max-w-3xl overflow-hidden bg-white shadow-2xl sm:rounded-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={onCerrar}
            aria-label="Cerrar noticia"
            className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full bg-brand-900/60 text-white backdrop-blur-sm transition-colors hover:bg-brand-900/85"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          <PortadaNoticia noticia={noticia} conControles className="h-[55vh] max-h-[640px] min-h-[280px]" />

          <div className="px-5 pb-8 pt-6 sm:px-10">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-2.5 py-1 font-semibold ${claseChip(noticia.categoria)}`}>
                {etiquetaCategoria(noticia.categoria)}
              </span>
              {noticia.nueva && (
                <span className="rounded-full bg-brand-900 px-2.5 py-1 font-bold tracking-wider text-brand-yellow">NUEVO</span>
              )}
              <span className="text-brand-900/55">
                {fechaLarga(noticia.fecha)}
                {(noticia.texto || noticia.resumen) && ` · ${minutosDeLectura(noticia)} min de lectura`}
              </span>
            </div>

            <h2 className="mt-4 font-display text-3xl font-bold leading-tight text-brand-900 sm:text-4xl">
              {titularDe(noticia)}
            </h2>

            {noticia.resumen && (
              <p className="mt-3 border-l-4 border-brand-yellow pl-4 text-lg leading-relaxed text-brand-900/80">
                {noticia.resumen}
              </p>
            )}

            {cuerpo.length > 0 ? (
              <div className="mt-6 space-y-4 text-base leading-relaxed text-brand-900/85">
                {cuerpo.map((parrafo, i) => (
                  <p key={i} className={`whitespace-pre-line ${i === 0 ? 'first-letter:float-left first-letter:mr-2 first-letter:font-display first-letter:text-5xl first-letter:font-bold first-letter:leading-none first-letter:text-brand-wine' : ''}`}>
                    {parrafo}
                  </p>
                ))}
              </div>
            ) : (
              !noticia.resumen && (
                <p className="mt-6 text-sm text-brand-900/50">Toda la información está en la imagen.</p>
              )
            )}

            {(onAnterior || onSiguiente) && (
              <div className="mt-8 flex items-center justify-between gap-3 border-t border-brand-900/10 pt-4">
                <button
                  onClick={onAnterior}
                  disabled={!onAnterior}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-900/5 disabled:invisible"
                >
                  ← Más reciente
                </button>
                <button
                  onClick={onSiguiente}
                  disabled={!onSiguiente}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-brand-700 hover:bg-brand-900/5 disabled:invisible"
                >
                  Más antigua →
                </button>
              </div>
            )}
          </div>
        </article>
      </div>
    </div>
  );
}
