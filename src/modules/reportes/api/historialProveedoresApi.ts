import apiClient from '../../../shared/api/apiClient';

const BASE = '/reportes/historial-proveedores';

/** Una entrega del historial: un proveedor, un día. */
export interface EntregaHistorial {
  /** Clave única de la fila (las rechazadas no tienen id de estado diario). */
  clave: string;
  id_horario_entrega_estado_diario: number | null;
  fecha: string | null;
  id_proveedor: number | null;
  proveedor: string | null;
  ruc: string | null;
  clasificacion: string | null;
  anden_puerta: string | null;
  hora_programada: string | null;
  hora_arribo: string | null;
  /** Positivo = llegó tarde, negativo = antes, null = sin arribo marcado. */
  minutos_atraso: number | null;
  /** Salida PROGRAMADA del calendario. La real es hora_salida_real. */
  hora_salida: string | null;
  /** Salida real, marcada por el Guardia (22-dic-2026). null = no se marcó. */
  hora_salida_real: string | null;
  /** Tiempo en planta: segundos de la llegada a la salida. null = falta alguna de las dos. */
  segundos_en_planta: number | null;
  /**
   * Recepción = primer producto registrado en bodega; hora_entregado =
   * cierre de la recepción (desde el 12-nov). Ver segundos_recepcion.
   */
  hora_recepcion: string | null;
  hora_entregado: string | null;
  /** Minutos desde que llegó hasta que lo recibieron. Negativo = el arribo se marcó tarde. */
  minutos_espera: number | null;
  /**
   * Tiempo de recepción (04-dic-2026): segundos del primer producto
   * registrado al cierre. Muchas veces es menos de un minuto porque se
   * registra todo al final del conteo. null = no se puede saber.
   */
  segundos_recepcion: number | null;
  /**
   * Tiempo en bodega (08-dic-2026): segundos desde la llegada (marca del
   * Guardia) hasta el cierre de la orden. Es el tiempo real que el proveedor
   * pasa en bodega. null = falta la llegada o el cierre.
   */
  segundos_en_bodega: number | null;
  nro_documento_bc: string | null;
  /**
   * Rechazado_No_Llego / Rechazado_Atrasado desde el 25-nov-2026: las citas
   * rechazadas, que antes no salían (ver HistorialEntregasService).
   */
  estado_final: 'Recibido' | 'En_Recepcion' | 'Arribo' | 'Sin_Arribo' | 'Rechazado_No_Llego' | 'Rechazado_Atrasado';
  /**
   * Solo en Rechazado_Atrasado: en qué quedó la solicitud de arribo tardío.
   * Sin_Solicitud = el Guardia no la pidió, pero su pedido se recibió en
   * bodega (llegó pasada la tolerancia; caso Finca Los Nonnos, 24-nov).
   */
  aprobacion: 'Pendiente' | 'Rechazada' | 'Sin_Solicitud' | null;
}

export interface ResumenProveedor {
  id_proveedor: number;
  proveedor: string | null;
  ruc: string | null;
  /** Todas sus citas del rango, también las rechazadas. */
  entregas: number;
  sin_arribo_marcado: number;
  /** Rechazados que no llegaron. */
  rechazados_no_llego: number;
  /** Rechazados que llegaron atrasados (aprobación pendiente o rechazada). */
  rechazados_atrasado: number;
  a_tiempo: number;
  tarde: number;
  atraso_promedio: number | null;
  atraso_maximo: number | null;
  recibidas: number;
  /** Promedio de minutos entre la llegada y la recepción (solo esperas >= 0). */
  espera_promedio: number | null;
  /** Promedio del tiempo de recepción, en minutos. */
  recepcion_promedio: number | null;
  /** Promedio del tiempo en bodega (llegada → cierre de la orden), en minutos. */
  en_bodega_promedio: number | null;
  /** Promedio del tiempo en planta (llegada → salida), en minutos. */
  en_planta_promedio: number | null;
  /**
   * Llegaron y se fueron sin que se marcara la salida (días cerrados desde
   * salidas_desde). null = todavía no se marcó ninguna salida en la empresa.
   */
  sin_salida_marcada: number | null;
}

export interface HistorialProveedores {
  desde: string;
  hasta: string;
  /** Tope de días que admite el backend (3 meses). */
  max_dias: number;
  /** Primer día con una salida marcada (22-dic-2026); null si no hay ninguna. */
  salidas_desde: string | null;
  entregas: EntregaHistorial[];
  por_proveedor: ResumenProveedor[];
}

export interface FiltrosHistorial {
  desde?: string;
  hasta?: string;
  id_proveedor?: number;
  clasificacion?: string;
}

export async function consultar(filtros: FiltrosHistorial = {}): Promise<HistorialProveedores> {
  const { data } = await apiClient.get<HistorialProveedores>(BASE, { params: filtros });
  return data;
}
