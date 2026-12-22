/**
 * Calendario de Horarios de Entrega de Proveedores. Las 3 clasificaciones
 * son fijas (así lo pidió el usuario, una por pestaña del CRUD) -> se
 * modelan como union type, no como catálogo editable.
 */
export type ClasificacionHorario = 'Perecibles' | 'No_Perecibles' | 'Fruver';

export const CLASIFICACIONES: { valor: ClasificacionHorario; etiqueta: string }[] = [
  { valor: 'Perecibles', etiqueta: 'Perecibles' },
  { valor: 'No_Perecibles', etiqueta: 'No Perecibles' },
  { valor: 'Fruver', etiqueta: 'Fruver' },
];

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo'] as const;

export type DiaSemana = (typeof DIAS_SEMANA)[number];

export interface HorarioEntrega {
  id_horario_entrega_proveedor: number;
  id_proveedor: number;
  /** Código BC del proveedor (BC_Ficha_Proveedor.Nro_Proveedor), resuelto
   *  en el backend -> null si el proveedor todavía no tiene ficha en BC. */
  codigo_proveedor: string | null;
  nombre_proveedor: string | null;
  clasificacion: ClasificacionHorario;
  dia_entrega: DiaSemana;
  anden_puerta: string | null;
  /** "HH:MM" */
  hora_llegada: string;
  /** Solo aplica a Fruver (arribo -> inicio de recepción). */
  tiempo_preparacion_min: number | null;
  /** Perecibles/No Perecibles: único tramo (llegada -> salida). Fruver:
   *  tramo de recepción (inicio de recepción -> salida). */
  tiempo_permanencia_min: number | null;
  /** "HH:MM" */
  hora_salida: string | null;
  /** Pedido fuera de planificación (19-nov-2026): turno suelto de una fecha
   *  concreta agendado en Business Central. 10 min de tolerancia para marcar
   *  el arribo y sin solicitud de aprobación. */
  fuera_planificacion?: boolean;
  /** "YYYY-MM-DD" del turno fuera de planificación; null en el calendario semanal. */
  fecha_fuera_planificacion?: string | null;
}

/** Horario del propio proveedor (GET /horarios-entrega/mios), con los pedidos de ese día. */
export interface HorarioPropio extends HorarioEntrega {
  /** Próxima fecha de ese día de la semana, desde hoy ("YYYY-MM-DD"). */
  proxima_fecha: string | null;
  /** Números de pedido abiertos con recepción esperada esa fecha. */
  pedidos: string[];
}

/**
 * Seguimiento en vivo de HOY (pedido explícito: "como funcionaría un
 * aeropuerto", revisión 26-ago-2026 con aprobación de arribos tardíos).
 *
 * Programado/Atrasado/Rechazado se calculan solos en el backend
 * comparando la hora actual (Rechazado: pasaron 30 min desde la hora
 * programada sin que el Guardia marque arribo). Arribo se marca a mano
 * (Guardia) o vía una Solicitud de Aprobación resuelta por Calidad si el
 * horario ya cayó en Rechazado. En_Recepcion y Recibido YA NO se marcan a
 * mano: los pone en automático el job que lee SIGH. Desde el 22-dic-2026 la
 * fila deja de aparecer en /horarios-entrega/hoy cuando el Guardia marca la
 * salida (antes, al quedar Recibido).
 */
// No_Llego solo sale en la sección de pedidos fuera de planificación: un
// turno de un día que ya pasó sin arribo.
// Sin_Pedido (04-dic-2026): tiene horario hoy pero ninguna orden de compra
// con entrega hoy; no se lo trata como atrasado, rechazado ni "no llegó".
export type EstadoHorario =
  | 'Programado'
  | 'Atrasado'
  | 'Rechazado'
  | 'Arribo'
  | 'En_Recepcion'
  | 'Recibido'
  | 'No_Llego'
  | 'Sin_Pedido';

export const ESTADOS_HORARIO: Record<EstadoHorario, { etiqueta: string }> = {
  Programado: { etiqueta: 'Programado' },
  Atrasado: { etiqueta: 'Atrasado' },
  Rechazado: { etiqueta: 'Rechazado' },
  Arribo: { etiqueta: 'Arribo' },
  En_Recepcion: { etiqueta: 'En recepción' },
  Recibido: { etiqueta: 'Recibido' },
  No_Llego: { etiqueta: 'No llegó' },
  Sin_Pedido: { etiqueta: 'Sin orden hoy' },
};

/** Una ventana de recepción de pedidos fuera de planificación. */
export interface VentanaFueraPlanificacion {
  dia: DiaSemana;
  /** "YYYY-MM-DD" de ese día en la semana en curso. */
  fecha: string | null;
  apertura: string;
  cierre: string;
}

export interface TurnoFueraPlanificacion extends HorarioEntrega {
  estado: EstadoHorario;
  hora_arribo_real: string | null;
}

/** GET /horarios-entrega/fuera-planificacion: la semana en curso. */
export interface SemanaFueraPlanificacion {
  /** "YYYY-MM-DD HH:MM": sábado 01:00 en que empezó la semana. */
  inicio_ciclo: string;
  fin_ciclo: string;
  tolerancia_minutos: number;
  duraciones: number[];
  ventanas: Partial<Record<ClasificacionHorario, VentanaFueraPlanificacion[]>>;
  turnos: TurnoFueraPlanificacion[];
}

export interface HorarioHoy extends HorarioEntrega {
  estado: EstadoHorario;
  /** "HH:MM" real en que se registró el arribo (Guardia o aprobación de Calidad), null si aún no. */
  hora_arribo_real: string | null;
  /** "HH:MM" real en que SIGH confirmó el ingreso a recepción, null si aún no. */
  hora_recepcion_real: string | null;
  /** Nro_Pedido de SIGH (NroDocumentoBC) con el que se hizo el match automático, null hasta En_Recepcion. */
  nro_documento_bc: string | null;
  /** "HH:MM" real en que SIGH confirmó EstadoPedido = 'N' (Recibido), null si aún no. */
  hora_recibido_real: string | null;
  /** "HH:MM" en que el Guardia marcó la salida (22-dic-2026), null si todavía no se fue. */
  hora_salida_real: string | null;
  /** true si ya hay una Solicitud_Aprobacion_Arribo Pendiente para hoy (Rechazado esperando a Calidad). */
  tiene_solicitud_pendiente: boolean;
  /** ¿Tiene orden de compra con entrega hoy? null = no se pudo saber (04-dic-2026). */
  tiene_pedido_hoy?: boolean | null;
  /** Bodegas (CD-0001...) de sus órdenes con entrega hoy. */
  bodegas?: string[];
  /** Números de sus órdenes con entrega hoy. */
  pedidos_bc?: string[];
}

/** Bandeja de Calidad: solicitudes de arribo tardío pendientes de aprobar/rechazar. */
export interface SolicitudAprobacionArribo {
  id_solicitud_aprobacion_arribo: number;
  id_horario_entrega_proveedor: number;
  nombre_proveedor: string | null;
  hora_llegada: string;
  fecha: string;
  solicitado_por: string | null;
  fecha_solicitud: string;
  /** 18-dic-2026: deciden a qué aprobador de Bodega le llega. */
  clasificaciones?: ClasificacionHorario[];
  /** Si la ve por una delegación: de quién (vacío si es propia). */
  en_reemplazo_de?: string[];
  estado?: 'Pendiente' | 'Aprobada' | 'Rechazada';
  resuelto_por?: string | null;
  fecha_resolucion?: string | null;
  comentario_resolucion?: string | null;
}

/** Persona que puede aprobar o recibir una delegación (18-dic-2026). */
export interface PersonaAprobacion {
  id_usuario: number | null;
  nombre: string | null;
  correo: string;
  tiene_cuenta: boolean;
}

export interface DelegacionArribo {
  id_delegacion: number;
  titular: { id_usuario: number; nombre: string | null; correo: string };
  delegado: { id_usuario: number; nombre: string | null; correo: string };
  clasificaciones: ClasificacionHorario[];
  desde: string;
  hasta: string;
  vigente_hoy: boolean;
  creado_por: string | null;
  puede_anular: boolean;
}

export interface PanelDelegaciones {
  es_sistemas: boolean;
  mis_clasificaciones: ClasificacionHorario[];
  puede_delegar: boolean;
  max_dias: number;
  titulares: (PersonaAprobacion & { clasificaciones: ClasificacionHorario[] })[];
  candidatos: (PersonaAprobacion & { es_aprobador: boolean })[];
  delegaciones: DelegacionArribo[];
}

export interface ConfiguracionAprobadores {
  aprobadores: (PersonaAprobacion & { clasificacion: ClasificacionHorario; etiqueta: string })[];
  supervisores: PersonaAprobacion[];
}

/** Pedido que el proveedor debe entregar hoy (modal de seguimiento para Admin/Compras/Calidad). */
export interface PedidoDelDia {
  id_pedido_compra: number;
  nro_pedido: string;
  estado: string;
  estado_pedido_bc: string | null;
  fecha_recepcion_esperada: string | null;
}

export interface ProveedorParaHorario {
  id_proveedor: number;
  nombre: string;
  codigo_bc: string | null;
  /** Para buscar también por RUC en el selector. */
  ruc: string | null;
}

export interface DatosHorarioForm {
  id_proveedor: number | '';
  clasificacion: ClasificacionHorario;
  dia_entrega: DiaSemana | '';
  anden_puerta: string;
  hora_llegada: string;
  tiempo_preparacion_min: string;
  tiempo_permanencia_min: string;
  hora_salida: string;
}
