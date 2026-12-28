import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import Modal from '../../../shared/components/Modal';
import Button from '../../../shared/components/Button';
import * as bannerApi from '../api/bannerApi';
import type { PiezaBanner } from '../api/bannerApi';
import type { CategoriaNoticia } from '../../noticias/api/noticiasApi';
import { CATEGORIAS, ORDEN_CATEGORIAS } from '../../noticias/utils/noticias';

const MAX_TEXTO = 4000;

function mensajeDeError(error: unknown): string {
  if (isAxiosError(error)) {
    const datos = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    return Object.values(datos?.errors ?? {})[0]?.[0] ?? datos?.message ?? 'No se pudo guardar la nota.';
  }
  return 'No se pudo guardar la nota.';
}

/**
 * La nota de una pieza del banner en Noticias (28-dic-2026).
 *
 * Nada de lo que se edita acá cambia el aviso que sale al iniciar sesión:
 * el titular y el resumen son propios de la revista, y guardarlos no hace
 * que el aviso le vuelva a aparecer a quien ya lo cerró (ver
 * ConfiguracionService::actualizarPiezaBanner).
 */
export default function ModalNotaNoticia({
  pieza,
  onCerrar,
  onGuardado,
}: {
  pieza: PiezaBanner;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const [enNoticias, setEnNoticias] = useState(pieza.en_noticias);
  const [titular, setTitular] = useState(pieza.noticia_titulo ?? '');
  const [resumen, setResumen] = useState(pieza.noticia_resumen ?? '');
  const [categoria, setCategoria] = useState<CategoriaNoticia | ''>(pieza.noticia_categoria ?? '');
  const [fecha, setFecha] = useState(pieza.noticia_fecha ?? '');
  const [texto, setTexto] = useState(pieza.noticia_texto ?? '');

  const guardar = useMutation({
    mutationFn: () =>
      bannerApi.actualizarPieza(pieza.id_banner_informativo, {
        en_noticias: enNoticias,
        noticia_titulo: titular.trim(),
        noticia_resumen: resumen.trim(),
        noticia_categoria: categoria,
        noticia_fecha: fecha,
        noticia_texto: texto.trim(),
      }),
    onSuccess: () => {
      onGuardado();
      onCerrar();
    },
  });

  const campo = 'w-full rounded-md border border-brand-900/15 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none';

  return (
    <Modal onClose={onCerrar} title="Nota para Noticias" maxWidth="max-w-3xl">
      <div className="grid gap-5 md:grid-cols-[180px_1fr]">
        <div className="flex items-start justify-center rounded-lg bg-brand-900/[0.04] p-2">
          {pieza.tipo_media === 'video' ? (
            <video src={pieza.url_media ?? undefined} className="max-h-64 w-auto max-w-full" muted />
          ) : (
            <img src={pieza.url_media ?? undefined} alt="" className="max-h-64 w-auto max-w-full object-contain" />
          )}
        </div>

        <div className="space-y-4">
          <label className="flex items-start gap-3 rounded-lg border border-brand-900/10 p-3">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 accent-brand-700"
              checked={enNoticias}
              onChange={(e) => setEnNoticias(e.target.checked)}
            />
            <span>
              <span className="block text-sm font-medium text-brand-900">Mostrar en Noticias</span>
              <span className="block text-xs text-brand-900/55">
                La ven todos los roles menos el Guardia, aunque la pieza esté oculta del aviso al iniciar sesión.
              </span>
            </span>
          </label>

          <div>
            <label className="text-sm font-medium text-brand-900">Titular</label>
            <input
              className={`mt-1 ${campo}`}
              value={titular}
              maxLength={200}
              onChange={(e) => setTitular(e.target.value)}
              placeholder={pieza.titulo || 'Ej. Ya puedes consultar tus facturas en el portal'}
            />
            <p className="mt-1 text-xs text-brand-900/45">Vacío, se usa el título de la pieza.</p>
          </div>

          <div>
            <label className="text-sm font-medium text-brand-900">Resumen</label>
            <textarea
              className={`mt-1 resize-none ${campo}`}
              rows={3}
              value={resumen}
              maxLength={500}
              onChange={(e) => setResumen(e.target.value)}
              placeholder={pieza.descripcion || 'Una o dos frases que cuenten de qué se trata.'}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-sm font-medium text-brand-900">Categoría</label>
              <select
                className={`mt-1 ${campo}`}
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaNoticia | '')}
              >
                <option value="">General</option>
                {ORDEN_CATEGORIAS.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORIAS[c].etiqueta}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium text-brand-900">Fecha de publicación</label>
              <input type="date" className={`mt-1 ${campo}`} value={fecha} onChange={(e) => setFecha(e.target.value)} />
              <p className="mt-1 text-xs text-brand-900/45">Vacía, se usa el día en que se subió.</p>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between">
              <label className="text-sm font-medium text-brand-900">Nota completa</label>
              <span className={`text-xs ${texto.length > MAX_TEXTO * 0.9 ? 'text-brand-wine' : 'text-brand-900/45'}`}>
                {texto.length} / {MAX_TEXTO}
              </span>
            </div>
            <textarea
              className={`mt-1 ${campo}`}
              rows={9}
              value={texto}
              maxLength={MAX_TEXTO}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="El contexto de la noticia: qué cambia, desde cuándo, a quién le aplica y qué tiene que hacer. Separa los párrafos con una línea en blanco."
            />
          </div>

          {guardar.isError && <p className="text-sm text-brand-wine">{mensajeDeError(guardar.error)}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={`/noticias?nota=${pieza.id_banner_informativo}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-medium text-brand-700 hover:underline"
            >
              Ver en Noticias ↗
            </a>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={onCerrar}>
                Cancelar
              </Button>
              <Button onClick={() => guardar.mutate()} isLoading={guardar.isPending}>
                Guardar nota
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
