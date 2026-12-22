import apiClient from '../../../shared/api/apiClient';
import type {
  ClasificacionHorario,
  ConfiguracionAprobadores,
  HorarioEntrega,
  HorarioHoy,
  HorarioPropio,
  PanelDelegaciones,
  PedidoDelDia,
  ProveedorParaHorario,
  SemanaFueraPlanificacion,
  SolicitudAprobacionArribo,
} from '../types';

export async function listar(clasificacion?: ClasificacionHorario): Promise<HorarioEntrega[]> {
  const { data } = await apiClient.get<HorarioEntrega[]>('/horarios-entrega', {
    params: clasificacion ? { clasificacion } : undefined,
  });
  return data;
}

/** Pedidos fuera de planificación de la semana en curso y sus ventanas (solo lectura). */
export async function fueraPlanificacion(clasificacion?: ClasificacionHorario): Promise<SemanaFueraPlanificacion> {
  const { data } = await apiClient.get<SemanaFueraPlanificacion>('/horarios-entrega/fuera-planificacion', {
    params: clasificacion ? { clasificacion } : undefined,
  });
  return data;
}

/** Calendario propio del proveedor logueado (sección Pedidos), con los pedidos de cada día. */
export async function misHorarios(): Promise<HorarioPropio[]> {
  const { data } = await apiClient.get<HorarioPropio[]>('/horarios-entrega/mios');
  return data;
}

/**
 * Seguimiento en vivo de hoy, ya con el estado calculado.
 *
 * `incluirRecibidos` lo manda SOLO el Modo TV: necesita ver la fila pasar a
 * "Recibido" para poder anunciar por voz que el proveedor entregó. Sin él
 * (Seguimiento de hoy) el backend sigue ocultando los recibidos, igual que
 * siempre -> una fila que desaparece no sirve para anunciar nada, porque
 * también desaparece al cambiar de franja horaria o al recargar.
 */
export async function listarHoy(
  clasificacion?: ClasificacionHorario,
  incluirRecibidos = false,
  // Solo el Modo TV (04-nov-2026): sin los proveedores que no tienen pedidos
  // registrados en los últimos 7 días.
  soloConPedidos = false
): Promise<HorarioHoy[]> {
  const { data } = await apiClient.get<HorarioHoy[]>('/horarios-entrega/hoy', {
    params: {
      ...(clasificacion ? { clasificacion } : {}),
      ...(incluirRecibidos ? { incluir_recibidos: 1 } : {}),
      ...(soloConPedidos ? { solo_con_pedidos: 1 } : {}),
    },
  });
  return data;
}

/**
 * ¿Están encendidos los anuncios por voz del Modo TV?
 *
 * Se lee de acá y no de /configuraciones porque quien tiene la TV abierta
 * suele ser el Guardia o Compras, que no tienen acceso a Configuraciones.
 * El interruptor lo cambia Sistemas desde Configuraciones -> Modo TV.
 */
export async function obtenerConfigAnuncios(): Promise<{ voz_activa: boolean }> {
  const { data } = await apiClient.get<{ voz_activa: boolean }>('/horarios-entrega/config-anuncios');
  return data;
}

/**
 * Audio (WAV) de una frase de anuncio, generado en el servidor con Piper:
 * para los navegadores sin voz propia, como el de las Smart TV (ver
 * anunciosVoz.ts).
 */
export async function obtenerAudioAnuncio(texto: string): Promise<ArrayBuffer> {
  const { data } = await apiClient.get<ArrayBuffer>('/horarios-entrega/anuncio-audio', {
    params: { texto },
    responseType: 'arraybuffer',
  });
  return data;
}

/** Pedidos que ese proveedor debe entregar hoy (modal de seguimiento). */
export async function pedidosDelDia(id: number): Promise<PedidoDelDia[]> {
  const { data } = await apiClient.get<PedidoDelDia[]>(`/horarios-entrega/${id}/pedidos-del-dia`);
  return data;
}

/** El Guardia (o Sistemas/Calidad) marca que el proveedor llegó. Falla si ya está Rechazado. */
export async function marcarArribo(id: number): Promise<HorarioHoy> {
  const { data } = await apiClient.post<HorarioHoy>(`/horarios-entrega/${id}/marcar-arribo`);
  return data;
}

/**
 * El Guardia (o Sistemas/Calidad) marca que el proveedor se fue (22-dic-2026).
 * Solo con el arribo registrado; en turnos seguidos queda en todo el bloque.
 */
export async function marcarSalida(id: number): Promise<HorarioHoy> {
  const { data } = await apiClient.post<HorarioHoy>(`/horarios-entrega/${id}/marcar-salida`);
  return data;
}

/** Deshace la salida de hoy marcada por error (después se vuelve a marcar). */
export async function deshacerSalida(id: number): Promise<HorarioHoy> {
  const { data } = await apiClient.post<HorarioHoy>(`/horarios-entrega/${id}/deshacer-salida`);
  return data;
}

/** El Guardia pide aprobación de un arribo tardío (horario ya Rechazado). */
export async function solicitarAprobacion(id: number): Promise<SolicitudAprobacionArribo> {
  const { data } = await apiClient.post<SolicitudAprobacionArribo>(`/horarios-entrega/${id}/solicitar-aprobacion`);
  return data;
}

/** Solicitudes de arribo de hoy por resolver que le tocan a quien entra (Bodega por clasificación). */
export async function listarSolicitudesAprobacion(): Promise<SolicitudAprobacionArribo[]> {
  const { data } = await apiClient.get<SolicitudAprobacionArribo[]>('/horarios-entrega/aprobaciones');
  return data;
}

/** Las de hoy que ya resolvió alguien ("ya la aprobó X"). */
export async function listarSolicitudesResueltas(): Promise<SolicitudAprobacionArribo[]> {
  const { data } = await apiClient.get<SolicitudAprobacionArribo[]>('/horarios-entrega/aprobaciones/resueltas');
  return data;
}

export async function obtenerDelegaciones(): Promise<PanelDelegaciones> {
  const { data } = await apiClient.get<PanelDelegaciones>('/horarios-entrega/aprobaciones/delegaciones');
  return data;
}

export async function crearDelegacion(datos: {
  id_usuario_delegado: number;
  desde: string;
  hasta: string;
  id_usuario_titular?: number;
}): Promise<void> {
  await apiClient.post('/horarios-entrega/aprobaciones/delegaciones', datos);
}

export async function anularDelegacion(idDelegacion: number): Promise<void> {
  await apiClient.delete(`/horarios-entrega/aprobaciones/delegaciones/${idDelegacion}`);
}

export async function obtenerConfiguracionAprobadores(): Promise<ConfiguracionAprobadores> {
  const { data } = await apiClient.get<ConfiguracionAprobadores>('/horarios-entrega/aprobaciones/configuracion');
  return data;
}

export async function guardarConfiguracionAprobadores(datos: {
  aprobadores: Record<ClasificacionHorario, string>;
  supervisores: string[];
}): Promise<ConfiguracionAprobadores> {
  const { data } = await apiClient.put<ConfiguracionAprobadores>('/horarios-entrega/aprobaciones/configuracion', datos);
  return data;
}

export async function aprobarSolicitud(idSolicitud: number): Promise<SolicitudAprobacionArribo> {
  const { data } = await apiClient.post<SolicitudAprobacionArribo>(`/horarios-entrega/aprobaciones/${idSolicitud}/aprobar`);
  return data;
}

export async function rechazarSolicitud(idSolicitud: number, motivo?: string): Promise<SolicitudAprobacionArribo> {
  const { data } = await apiClient.post<SolicitudAprobacionArribo>(`/horarios-entrega/aprobaciones/${idSolicitud}/rechazar`, {
    motivo,
  });
  return data;
}

export async function listarProveedores(): Promise<ProveedorParaHorario[]> {
  const { data } = await apiClient.get<ProveedorParaHorario[]>('/horarios-entrega/proveedores');
  return data;
}

export interface PayloadHorario {
  id_proveedor: number;
  clasificacion: ClasificacionHorario;
  dia_entrega: string;
  anden_puerta: string | null;
  hora_llegada: string;
  tiempo_preparacion_min: number | null;
  tiempo_permanencia_min: number | null;
  hora_salida: string | null;
}

export async function crear(payload: PayloadHorario): Promise<HorarioEntrega> {
  const { data } = await apiClient.post<HorarioEntrega>('/horarios-entrega', payload);
  return data;
}

export async function actualizar(id: number, payload: PayloadHorario): Promise<HorarioEntrega> {
  const { data } = await apiClient.put<HorarioEntrega>(`/horarios-entrega/${id}`, payload);
  return data;
}

export async function eliminar(id: number): Promise<{ message: string }> {
  const { data } = await apiClient.delete<{ message: string }>(`/horarios-entrega/${id}`);
  return data;
}

// ---------------------------------------------------------------------------
// Carga masiva desde Excel (Sistemas y Admin)
// ---------------------------------------------------------------------------

export type IdentificadorCarga = 'codigo_bc' | 'ruc';

/** Una fila tal como se leyó del Excel (ver utils/excelCargaHorarios). */
export interface FilaCargaHorario {
  numero_fila: number;
  clasificacion: string;
  dia_entrega: string;
  identificador: string;
  anden_puerta: string;
  hora_llegada: string;
  tiempo_permanencia: string;
  tiempo_preparacion: string;
  hora_salida: string;
}

export interface ResultadoFilaCargaHorario {
  numero_fila: number;
  estado: 'crear' | 'actualizar' | 'error';
  mensaje: string | null;
  identificador: string | null;
  clasificacion: string | null;
  dia_entrega: string | null;
  nombre_proveedor: string | null;
  hora_llegada?: string;
  hora_salida?: string | null;
}

export interface ReporteCargaHorarios {
  aplicado: boolean;
  identificador: IdentificadorCarga;
  clasificaciones: string[];
  resumen: { total: number; crear: number; actualizar: number; errores: number; dar_de_baja: number };
  filas: ResultadoFilaCargaHorario[];
  bajas: { nombre_proveedor: string | null; clasificacion: string; dia_entrega: string; hora_llegada: string }[];
}

/**
 * confirmar = false: vista previa, no escribe nada. true: aplica. El archivo
 * REEMPLAZA el calendario de las clasificaciones que trae (ver
 * CargaMasivaHorariosService en el backend).
 */
export async function cargaMasiva(
  identificador: IdentificadorCarga,
  filas: FilaCargaHorario[],
  confirmar: boolean
): Promise<ReporteCargaHorarios> {
  const { data } = await apiClient.post<ReporteCargaHorarios>('/horarios-entrega/carga-masiva', {
    identificador,
    filas,
    confirmar,
  });
  return data;
}
