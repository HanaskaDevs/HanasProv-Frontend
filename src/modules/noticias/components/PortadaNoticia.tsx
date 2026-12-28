import type { Noticia } from '../api/noticiasApi';

/**
 * La imagen (o el video) de una noticia.
 *
 * Las piezas del banner son afiches, casi siempre verticales. Recortarlas
 * para llenar una tarjeta apaisada se come el texto del afiche, y dejarlas
 * chicas en medio de un fondo gris parece un error de carga. Por eso van
 * enteras (object-contain) sobre la misma imagen agrandada y difuminada:
 * el espacio sobrante toma los colores del afiche y la tarjeta se ve llena.
 */
export default function PortadaNoticia({
  noticia,
  className = '',
  conControles = false,
}: {
  noticia: Noticia;
  className?: string;
  /** En el lector el video se reproduce; en las tarjetas solo se insinúa. */
  conControles?: boolean;
}) {
  const url = noticia.url_media ?? undefined;
  const esVideo = noticia.tipo_media === 'video';

  return (
    <div className={`relative overflow-hidden bg-brand-900 ${className}`}>
      {!esVideo && url && (
        <img
          src={url}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full scale-125 object-cover opacity-50 blur-2xl"
        />
      )}

      {esVideo ? (
        <video
          src={url}
          className="relative h-full w-full object-contain"
          controls={conControles}
          muted={!conControles}
          playsInline
          preload="metadata"
        />
      ) : (
        <img
          src={url}
          alt={noticia.titulo ?? 'Imagen de la noticia'}
          loading="lazy"
          className="relative h-full w-full object-contain drop-shadow-xl"
        />
      )}

      {esVideo && !conControles && (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/90 text-brand-900 shadow-lg">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
        </span>
      )}
    </div>
  );
}
