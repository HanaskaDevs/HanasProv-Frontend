import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import Spinner from '../../../shared/components/Spinner';
import * as noticiasApi from '../api/noticiasApi';
import type { CategoriaNoticia, Noticia } from '../api/noticiasApi';
import LectorNoticia from '../components/LectorNoticia';
import PortadaNoticia from '../components/PortadaNoticia';
import {
  CATEGORIAS,
  ORDEN_CATEGORIAS,
  claseChip,
  etiquetaCategoria,
  fechaLarga,
  minutosDeLectura,
  titularDe,
} from '../utils/noticias';

type Filtro = CategoriaNoticia | 'todas' | 'general';

/**
 * Noticias (pedido del usuario, 28-dic-2026): la revista del portal.
 *
 * Son las piezas del banner informativo, cada una con el contexto de una
 * nota (titular, bajada, texto, categoría y fecha), que Sistemas escribe en
 * Configuraciones → Banner informativo. La ven todos los roles menos el
 * Guardia (lo decide el backend: NoticiaService).
 *
 * Portada con la más reciente en grande y el resto en una grilla. Cada nota
 * se abre en un lector, y ?nota=ID la abre directamente: así se puede
 * mandar el enlace de una noticia puntual.
 */
export default function NoticiasPage() {
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [params, setParams] = useSearchParams();

  const consulta = useQuery({
    queryKey: ['noticias'],
    queryFn: noticiasApi.listarNoticias,
    staleTime: 5 * 60 * 1000,
  });

  const noticias = useMemo(() => consulta.data?.noticias ?? [], [consulta.data]);

  const visibles = useMemo(() => {
    if (filtro === 'todas') return noticias;
    if (filtro === 'general') return noticias.filter((n) => !n.categoria);
    return noticias.filter((n) => n.categoria === filtro);
  }, [noticias, filtro]);

  // Solo se ofrecen las categorías que tienen al menos una noticia.
  const filtros = useMemo(() => {
    const presentes: { clave: Filtro; etiqueta: string; total: number }[] = ORDEN_CATEGORIAS.map((c) => ({
      clave: c as Filtro,
      etiqueta: CATEGORIAS[c].etiqueta,
      total: noticias.filter((n) => n.categoria === c).length,
    })).filter((f) => f.total > 0);

    const sinCategoria = noticias.filter((n) => !n.categoria).length;
    if (sinCategoria > 0) presentes.push({ clave: 'general', etiqueta: 'General', total: sinCategoria });

    return presentes;
  }, [noticias]);

  const idAbierta = Number(params.get('nota')) || null;
  const indiceAbierta = visibles.findIndex((n) => n.id === idAbierta);
  // Si la nota del enlace no está en el filtro actual, se busca en todas.
  const abierta = indiceAbierta >= 0 ? visibles[indiceAbierta] : noticias.find((n) => n.id === idAbierta) ?? null;

  const abrir = useCallback(
    (noticia: Noticia | null) => {
      const siguientes = new URLSearchParams(params);
      if (noticia) siguientes.set('nota', String(noticia.id));
      else siguientes.delete('nota');
      setParams(siguientes, { replace: true });
    },
    [params, setParams]
  );

  const cerrar = useCallback(() => abrir(null), [abrir]);

  if (consulta.isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner className="h-7 w-7" />
      </div>
    );
  }

  if (consulta.isError) {
    const sinPermiso = isAxiosError(consulta.error) && consulta.error.response?.status === 403;
    return (
      <div className="mx-auto max-w-xl rounded-xl border border-brand-900/10 bg-white p-6 text-center text-sm text-brand-900/70">
        {sinPermiso
          ? 'La sección Noticias no está disponible para tu rol.'
          : 'No pudimos cargar las noticias en este momento. Intenta de nuevo en unos minutos.'}
      </div>
    );
  }

  const [destacada, ...resto] = visibles;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 animar-entrada-pagina">
      <Cabecera total={noticias.length} ultima={noticias[0]?.fecha ?? null} />

      {noticias.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-brand-900/15 bg-white px-6 py-14 text-center">
          <p className="font-display text-lg font-semibold text-brand-900">Todavía no hay noticias publicadas.</p>
          <p className="mt-1 text-sm text-brand-900/55">Cuando Hanaska publique un comunicado o una novedad, la vas a encontrar aquí.</p>
        </div>
      ) : (
        <>
          {filtros.length > 1 && (
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar por categoría">
              <BotonFiltro activo={filtro === 'todas'} onClick={() => setFiltro('todas')}>
                Todas <span className="opacity-60">({noticias.length})</span>
              </BotonFiltro>
              {filtros.map((f) => (
                <BotonFiltro key={f.clave} activo={filtro === f.clave} onClick={() => setFiltro(f.clave)}>
                  {f.etiqueta} <span className="opacity-60">({f.total})</span>
                </BotonFiltro>
              ))}
            </div>
          )}

          {destacada && <NoticiaDestacada noticia={destacada} onAbrir={() => abrir(destacada)} />}

          {resto.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-3">
                <h2 className="font-display text-lg font-bold text-brand-900">Más noticias</h2>
                <span className="h-px flex-1 bg-brand-900/10" />
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {resto.map((noticia, i) => (
                  <TarjetaNoticia
                    key={noticia.id}
                    noticia={noticia}
                    retraso={i * 50}
                    onAbrir={() => abrir(noticia)}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {abierta && (
        <LectorNoticia
          noticia={abierta}
          onCerrar={cerrar}
          onAnterior={indiceAbierta > 0 ? () => abrir(visibles[indiceAbierta - 1]) : undefined}
          onSiguiente={
            indiceAbierta >= 0 && indiceAbierta < visibles.length - 1 ? () => abrir(visibles[indiceAbierta + 1]) : undefined
          }
        />
      )}
    </div>
  );
}

/** El "nombre de la revista": fondo de la marca, fecha de la edición y total. */
function Cabecera({ total, ultima }: { total: number; ultima: string | null }) {
  const hoy = new Date().toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <header className="relative overflow-hidden rounded-2xl bg-brand-900 px-6 py-7 text-white sm:px-10 sm:py-9">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-200/15 blur-3xl"
      />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5 bg-brand-yellow" />

      <div className="relative flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/60">
        <span>Edición del {hoy}</span>
        <span>
          {total} {total === 1 ? 'noticia' : 'noticias'}
        </span>
      </div>

      <h1 className="relative mt-3 font-display text-4xl font-extrabold leading-none tracking-tight sm:text-6xl">
        Noticias <span className="text-brand-yellow">Hanaska</span>
      </h1>
      <p className="relative mt-3 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
        Lo nuevo del portal, los comunicados y todo lo que necesitas saber para trabajar con nosotros, en un solo lugar.
      </p>
      {ultima && (
        <p className="relative mt-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs text-white/80">
          <span className="h-2 w-2 rounded-full bg-brand-yellow" />
          Última publicación: {fechaLarga(ultima)}
        </p>
      )}
    </header>
  );
}

function BotonFiltro({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      role="tab"
      aria-selected={activo}
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
        activo ? 'bg-brand-900 text-white' : 'bg-white text-brand-900/75 ring-1 ring-brand-900/10 hover:bg-brand-900/5'
      }`}
    >
      {children}
    </button>
  );
}

function Etiquetas({ noticia }: { noticia: Noticia }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className={`rounded-full px-2.5 py-1 font-semibold ${claseChip(noticia.categoria)}`}>
        {etiquetaCategoria(noticia.categoria)}
      </span>
      {noticia.nueva && (
        <span className="rounded-full bg-brand-900 px-2.5 py-1 font-bold tracking-wider text-brand-yellow">NUEVO</span>
      )}
    </div>
  );
}

function Metadatos({ noticia }: { noticia: Noticia }) {
  return (
    <p className="text-xs text-brand-900/50">
      {fechaLarga(noticia.fecha)}
      {(noticia.texto || noticia.resumen) && ` · ${minutosDeLectura(noticia)} min de lectura`}
    </p>
  );
}

/** La portada: la noticia más reciente (del filtro elegido), en grande. */
function NoticiaDestacada({ noticia, onAbrir }: { noticia: Noticia; onAbrir: () => void }) {
  return (
    <button
      onClick={onAbrir}
      className="group grid w-full overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-brand-900/10 transition-shadow hover:shadow-xl md:grid-cols-5"
    >
      <PortadaNoticia noticia={noticia} className="h-72 md:col-span-2 md:h-full md:min-h-[420px]" />

      <div className="flex flex-col justify-center gap-4 p-6 sm:p-8 md:col-span-3">
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-wine">En portada</span>
          <span className="h-px flex-1 bg-brand-900/10" />
        </div>
        <Etiquetas noticia={noticia} />
        <h2 className="font-display text-3xl font-bold leading-tight text-brand-900 transition-colors group-hover:text-brand-700 sm:text-4xl">
          {titularDe(noticia)}
        </h2>
        {noticia.resumen && <p className="text-base leading-relaxed text-brand-900/70 sm:text-lg">{noticia.resumen}</p>}
        {noticia.texto && <p className="line-clamp-3 text-sm leading-relaxed text-brand-900/55">{noticia.texto}</p>}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
          <Metadatos noticia={noticia} />
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-900 px-4 py-2 text-sm font-semibold text-white transition-colors group-hover:bg-brand-700">
            Leer la nota
            <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">→</span>
          </span>
        </div>
      </div>
    </button>
  );
}

function TarjetaNoticia({ noticia, retraso, onAbrir }: { noticia: Noticia; retraso: number; onAbrir: () => void }) {
  return (
    <button
      onClick={onAbrir}
      style={{ animationDelay: `${retraso}ms` }}
      className="animar-entrada-pagina group flex flex-col overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-brand-900/10 transition-all hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="relative">
        <PortadaNoticia noticia={noticia} className="h-60" />
        <div className="absolute left-3 top-3">
          <Etiquetas noticia={noticia} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="font-display text-lg font-bold leading-snug text-brand-900 transition-colors group-hover:text-brand-700">
          {titularDe(noticia)}
        </h3>
        {noticia.resumen && <p className="line-clamp-3 text-sm leading-relaxed text-brand-900/65">{noticia.resumen}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-2">
          <Metadatos noticia={noticia} />
          <span className="shrink-0 whitespace-nowrap text-sm font-semibold text-brand-700">Leer más →</span>
        </div>
      </div>
    </button>
  );
}
