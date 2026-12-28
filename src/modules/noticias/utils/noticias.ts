import type { CategoriaNoticia, Noticia } from '../api/noticiasApi';

/**
 * Etiqueta y colores de cada categoría. La clave la guarda el backend; lo
 * que se ve vive solo acá, así cambiar un nombre no exige migrar nada.
 */
export const CATEGORIAS: Record<CategoriaNoticia, { etiqueta: string; chip: string; punto: string }> = {
  novedades: { etiqueta: 'Novedades del portal', chip: 'bg-brand-yellow text-brand-900', punto: 'bg-brand-yellow' },
  comunicados: { etiqueta: 'Comunicados', chip: 'bg-brand-wine text-white', punto: 'bg-brand-wine' },
  operacion: { etiqueta: 'Operación', chip: 'bg-brand-700 text-white', punto: 'bg-brand-700' },
  calidad: { etiqueta: 'Calidad', chip: 'bg-emerald-600 text-white', punto: 'bg-emerald-600' },
  eventos: { etiqueta: 'Eventos', chip: 'bg-brand-200 text-brand-900', punto: 'bg-brand-200' },
};

export const ORDEN_CATEGORIAS: CategoriaNoticia[] = ['novedades', 'comunicados', 'operacion', 'calidad', 'eventos'];

/** Las piezas sin categoría se muestran como "General". */
export function etiquetaCategoria(categoria: CategoriaNoticia | null): string {
  return categoria ? CATEGORIAS[categoria].etiqueta : 'General';
}

export function claseChip(categoria: CategoriaNoticia | null): string {
  return categoria ? CATEGORIAS[categoria].chip : 'bg-white/90 text-brand-900';
}

/**
 * Una pieza sin titular (las primeras del banner se subieron solo con la
 * imagen) no puede quedar como tarjeta muda: se le pone uno genérico según
 * su categoría hasta que Sistemas le escriba la nota.
 */
export function titularDe(noticia: Noticia): string {
  if (noticia.titulo?.trim()) return noticia.titulo;
  return noticia.categoria === 'comunicados' ? 'Comunicado de Hanaska' : 'Aviso de Hanaska';
}

/** "28 de diciembre de 2026". La fecha llega sin hora: se arma como local para no correrse un día. */
export function fechaLarga(fecha: string | null): string {
  if (!fecha) return '';
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Párrafos de la nota: se separan por líneas en blanco. */
export function parrafos(texto: string | null): string[] {
  return (texto ?? '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Minutos de lectura aproximados (200 palabras por minuto), mínimo 1. */
export function minutosDeLectura(noticia: Noticia): number {
  const palabras = `${noticia.resumen ?? ''} ${noticia.texto ?? ''}`.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(palabras / 200));
}
