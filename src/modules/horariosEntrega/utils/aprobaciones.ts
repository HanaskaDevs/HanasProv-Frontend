import axios from 'axios';
import type { ClasificacionHorario } from '../types';

/** Clave de React Query del panel de delegaciones. */
export const CLAVE_DELEGACIONES = ['arribo-delegaciones'];

/** Nombre de cada clasificación tal como se lee en pantalla. */
export const ETIQUETA_CLASIFICACION: Record<ClasificacionHorario, string> = {
  Perecibles: 'Perecibles',
  No_Perecibles: 'No perecibles',
  Fruver: 'Fruver',
};

export const ORDEN_CLASIFICACIONES: ClasificacionHorario[] = ['Perecibles', 'No_Perecibles', 'Fruver'];

/** "Perecibles y No perecibles". */
export function etiquetasClasificacion(clasificaciones: ClasificacionHorario[] = []): string {
  const nombres = ORDEN_CLASIFICACIONES.filter((c) => clasificaciones.includes(c)).map((c) => ETIQUETA_CLASIFICACION[c]);
  if (nombres.length <= 1) return nombres[0] ?? '';
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}

/** Fecha de hoy del equipo, en AAAA-MM-DD (lo que esperan los campos de fecha). */
export function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** AAAA-MM-DD -> DD/MM/AAAA. */
export function fechaCorta(iso: string): string {
  const [a, m, d] = iso.slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : iso;
}

/** "AAAA-MM-DD HH:MM" -> "HH:MM". */
export function soloHora(fechaHora?: string | null): string {
  return fechaHora ? fechaHora.slice(11, 16) : '';
}

/** El primer mensaje de error que mande el servidor, o uno genérico. */
export function mensajeDeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const datos = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    const primero = datos?.errors ? Object.values(datos.errors)[0]?.[0] : undefined;
    if (primero) return primero;
    if (datos?.message) return datos.message;
  }
  return 'No se pudo completar. Intenta de nuevo.';
}
