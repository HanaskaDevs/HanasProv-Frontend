import type { ReactNode } from 'react';
import type { PasoDocumentos, PasoFicha, PasoProductos, ProveedorPorAprobar } from '../types';
import { textoEspera, tonoEspera } from '../utils/formato';

/** Cuánto lleva esperando, con el color que marca la urgencia. */
export function ChipEspera({ dias, className = '' }: { dias: number | null | undefined; className?: string }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${tonoEspera(dias)} ${className}`}
      title={dias === null || dias === undefined ? 'No tiene nada esperando revisión' : `Espera revisión desde hace ${textoEspera(dias)}`}
    >
      {textoEspera(dias)}
    </span>
  );
}

type TonoPaso = 'listo' | 'nuestro' | 'compras' | 'proveedor' | 'rechazado';

const ESTILO_PASO: Record<TonoPaso, string> = {
  listo: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  nuestro: 'bg-brand-yellow/35 text-brand-900 border-brand-yellow',
  compras: 'bg-brand-200/60 text-brand-700 border-brand-200',
  proveedor: 'bg-white text-brand-900/45 border-brand-900/12',
  rechazado: 'bg-brand-wine/8 text-brand-wine border-brand-wine/25',
};

const PASO_FICHA: Record<PasoFicha, [TonoPaso, string]> = {
  aprobada: ['listo', 'Ficha aprobada'],
  por_calificar: ['nuestro', 'Ficha completa, falta calificarla'],
  rechazada: ['rechazado', 'Ficha devuelta: el proveedor debe corregirla'],
  incompleta: ['proveedor', 'El proveedor no terminó su ficha'],
};

const PASO_DOCUMENTOS: Record<PasoDocumentos, [TonoPaso, string]> = {
  aprobada: ['listo', 'Documentación aprobada'],
  por_calificar: ['nuestro', 'Documentos esperando revisión'],
  rechazada: ['rechazado', 'Tiene documentos rechazados por corregir'],
  sin_registrar: ['proveedor', 'Cargó documentos pero no los registró'],
  vacia: ['proveedor', 'Todavía no cargó su documentación'],
};

const PASO_PRODUCTOS: Record<PasoProductos, [TonoPaso, string]> = {
  aprobado: ['listo', 'Ya tiene un producto aprobado'],
  no_requiere: ['listo', 'Proveedor de servicios: no necesita producto'],
  en_calidad: ['nuestro', 'Productos esperando la revisión final'],
  en_compras: ['compras', 'Productos esperando la primera revisión'],
  rechazados: ['rechazado', 'Sus productos fueron devueltos'],
  sin_enviar: ['proveedor', 'Tiene productos sin enviar a revisión'],
  ninguno: ['proveedor', 'No registró ningún producto'],
};

function Paso({ tono, etiqueta, detalle }: { tono: TonoPaso; etiqueta: string; detalle: string }) {
  return (
    <span
      title={detalle}
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${ESTILO_PASO[tono]}`}
    >
      {tono === 'listo' ? (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      ) : (
        <span className={`h-1.5 w-1.5 rounded-full ${tono === 'proveedor' ? 'bg-brand-900/25' : 'bg-current'}`} aria-hidden />
      )}
      {etiqueta}
    </span>
  );
}

/** Los tres pasos del proveedor de un vistazo: ficha, documentos y productos. */
export function PasosProveedor({ pasos }: { pasos: ProveedorPorAprobar['pasos'] }) {
  const [tonoFicha, detalleFicha] = PASO_FICHA[pasos.ficha];
  const [tonoDocumentos, detalleDocumentos] = PASO_DOCUMENTOS[pasos.documentos];
  const [tonoProductos, detalleProductos] = PASO_PRODUCTOS[pasos.productos];

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Paso tono={tonoFicha} etiqueta="Ficha" detalle={detalleFicha} />
      <Paso tono={tonoDocumentos} etiqueta="Documentos" detalle={detalleDocumentos} />
      <Paso tono={tonoProductos} etiqueta="Productos" detalle={detalleProductos} />
    </div>
  );
}

/** Casilla de selección con el estilo del portal. */
export function Casilla({
  marcada,
  onCambiar,
  deshabilitada = false,
  titulo,
}: {
  marcada: boolean;
  onCambiar: (marcada: boolean) => void;
  deshabilitada?: boolean;
  titulo?: string;
}) {
  return (
    <input
      type="checkbox"
      checked={marcada}
      disabled={deshabilitada}
      title={titulo}
      aria-label={titulo ?? 'Seleccionar'}
      onChange={(e) => onCambiar(e.target.checked)}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 shrink-0 cursor-pointer rounded border-brand-900/30 accent-brand-700 disabled:cursor-not-allowed disabled:opacity-35"
    />
  );
}

/** Pie de lista: "1–25 de 377" con anterior y siguiente. */
export function PieDeLista({
  pagina,
  porPagina,
  total,
  onCambiar,
}: {
  pagina: number;
  porPagina: number;
  total: number;
  onCambiar: (pagina: number) => void;
}) {
  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  if (totalPaginas <= 1) return null;

  const desde = (pagina - 1) * porPagina + 1;
  const hasta = Math.min(total, pagina * porPagina);
  const boton =
    'rounded-md border border-brand-900/15 px-3 py-1.5 text-xs font-medium text-brand-900 hover:bg-brand-900/5 disabled:cursor-not-allowed disabled:opacity-35';

  return (
    <div className="flex items-center justify-between gap-3 border-t border-brand-900/8 px-4 py-2.5">
      <p className="text-xs text-brand-900/55 tabular-nums">
        {desde}–{hasta} de {total}
      </p>
      <div className="flex items-center gap-2">
        <button className={boton} disabled={pagina <= 1} onClick={() => onCambiar(pagina - 1)}>
          ‹ Anterior
        </button>
        <button className={boton} disabled={pagina >= totalPaginas} onClick={() => onCambiar(pagina + 1)}>
          Siguiente ›
        </button>
      </div>
    </div>
  );
}

/** Mensaje centrado para una lista vacía. */
export function ListaVacia({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="font-display text-base font-semibold text-brand-900">{titulo}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-sm text-brand-900/55">{children}</p>}
    </div>
  );
}

/** Opción de filtro tipo pastilla, con su cantidad. */
export function PastillaFiltro({
  activa,
  onClick,
  children,
  cantidad,
}: {
  activa: boolean;
  onClick: () => void;
  children: ReactNode;
  cantidad?: number;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={activa}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
        activa
          ? 'border-brand-700 bg-brand-700 text-white'
          : 'border-brand-900/15 bg-white text-brand-900/70 hover:border-brand-700/50 hover:text-brand-900'
      }`}
    >
      {children}
      {cantidad !== undefined && (
        <span className={`tabular-nums ${activa ? 'text-white/75' : 'text-brand-900/40'}`}>{cantidad}</span>
      )}
    </button>
  );
}
