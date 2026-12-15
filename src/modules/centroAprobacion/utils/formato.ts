import axios from 'axios';

/** "hoy", "1 día", "27 días". */
export function textoEspera(dias: number | null | undefined): string {
  if (dias === null || dias === undefined) return '—';
  if (dias <= 0) return 'hoy';
  return dias === 1 ? '1 día' : `${dias} días`;
}

/**
 * Color de la espera: a partir de un mes es urgente, a partir de dos semanas
 * ya conviene mirarlo. Mismo criterio en toda la pantalla.
 */
export function tonoEspera(dias: number | null | undefined): string {
  if (dias === null || dias === undefined) return 'bg-brand-900/6 text-brand-900/55';
  if (dias >= 30) return 'bg-brand-wine/10 text-brand-wine';
  if (dias >= 14) return 'bg-amber-100 text-amber-800';
  return 'bg-brand-900/6 text-brand-900/70';
}

/** AAAA-MM-DD -> dd/mm/aaaa, sin pasar por Date (que corre la fecha un día por la zona horaria). */
export function fechaCorta(fecha: string | null | undefined): string {
  if (!fecha) return '—';
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  return anio && mes && dia ? `${dia}/${mes}/${anio}` : fecha;
}

export function numero(valor: number): string {
  return new Intl.NumberFormat('es-EC').format(valor);
}

/** "unos 9 meses", "unas 3 semanas", "unos 12 días": para decir cuánto tardaría la cola. */
export function duracionAproximada(dias: number): string {
  if (dias >= 60) return `unos ${Math.round(dias / 30)} meses`;
  if (dias >= 21) return `unas ${Math.round(dias / 7)} semanas`;
  return dias <= 1 ? 'un día' : `unos ${dias} días`;
}

/** El mensaje que mandó el servidor, o uno genérico. */
export function mensajeDeError(error: unknown, porDefecto: string): string {
  if (axios.isAxiosError(error)) {
    const datos = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    const primero = datos?.errors ? Object.values(datos.errors)[0]?.[0] : undefined;
    return primero ?? datos?.message ?? porDefecto;
  }
  return porDefecto;
}

/** Búsqueda sin tildes ni mayúsculas. */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}
