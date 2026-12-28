/**
 * Centro de aprobación: la bandeja única de quien califica.
 * Espejo de lo que devuelve /api/centro-aprobacion/*.
 */

export interface PermisosCentro {
  fichas: boolean;
  documentos: boolean;
  productos: boolean;
}

/** Si la lectura asistida está encendida y si le queda presupuesto este mes. */
export interface EstadoLecturaAsistida {
  habilitada: boolean;
  disponible: boolean;
  aviso: string | null;
}

export type PasoFicha = 'aprobada' | 'por_calificar' | 'rechazada' | 'incompleta';
export type PasoDocumentos = 'aprobada' | 'por_calificar' | 'rechazada' | 'sin_registrar' | 'vacia';
export type PasoProductos =
  | 'aprobado'
  | 'no_requiere'
  | 'en_calidad'
  | 'en_compras'
  | 'rechazados'
  | 'sin_enviar'
  | 'ninguno';

/** En manos de quién está el proveedor para poder quedar aprobado. */
export type Turno = 'revision' | 'compras' | 'proveedor';

export interface ProveedorPorAprobar {
  id_proveedor: number;
  proveedor: string;
  nombre_comercial: string | null;
  ruc: string | null;
  ciudad: string | null;
  pasos: { ficha: PasoFicha; documentos: PasoDocumentos; productos: PasoProductos };
  conteos: {
    porcentaje_ficha: number;
    documentos_total: number;
    documentos_por_revisar: number;
    documentos_rechazados: number;
    productos_en_calidad: number;
    productos_en_compras: number;
  };
  /** Todo lo que le falta está en la cola de revisión. */
  alcanzable: boolean;
  revisiones_para_aprobar: number | null;
  turno: Turno;
  falta_revision: string[];
  falta_proveedor: string[];
  en_espera_desde: string | null;
  dias_espera: number | null;
  pedidos_90_dias: number;
}

export interface Hito {
  clave: string;
  etiqueta: string;
  total: number;
}

export interface ResumenCentro {
  total: number;
  aprobados: number;
  por_aprobar: number;
  alcanzables: number;
  revisiones_minimas: number;
  con_pedidos_recientes: number;
  espera_maxima_dias: number;
  turno: Record<Turno, number>;
  hitos: Hito[];
  colas: {
    fichas: number;
    documentos: number;
    documentos_sin_registrar: number;
    productos: number;
    productos_compras: number;
  };
  ritmo: {
    revisiones_7_dias: number;
    revisiones_30_dias: number;
    en_cola: number;
    dias_para_vaciar: number | null;
  };
}

export interface Panorama {
  permisos: PermisosCentro;
  lectura_asistida: EstadoLecturaAsistida;
  resumen: ResumenCentro;
  proveedores: ProveedorPorAprobar[];
  /** Los ya aprobados, para el filtro "Aprobados" (28-dic-2026). */
  proveedores_ya_aprobados?: ProveedorPorAprobar[];
}

export type EstadoSenal = 'ok' | 'alerta' | 'duda' | 'dato';

/** Lo que Hana leyó en el documento, ya contrastado con la ficha. Nunca califica. */
export interface LecturaHana {
  estado: 'lista' | 'sin_lectura';
  sugerencia: 'aprobar' | 'rechazar' | 'revisar';
  resumen: string;
  tipo_detectado: string | null;
  senales: { estado: EstadoSenal; texto: string }[];
  observaciones: string[];
  motivo_sugerido: string | null;
  fecha_emision: string | null;
  fecha_caducidad_documento: string | null;
  fecha_caducidad_sugerida: string | null;
  leido_en: string | null;
}

export interface DocumentoEnCola {
  id_documento_proveedor: number;
  id_proveedor: number;
  proveedor: string;
  ruc: string | null;
  ciudad: string | null;
  proveedor_aprobado: boolean;
  documentacion_registrada: boolean;
  tipo: string;
  codigo_tipo: string | null;
  obligatorio: boolean;
  nombre_original: string;
  tamano_kb: number;
  fecha_caducidad: string | null;
  requiere_fecha_caducidad: boolean;
  /** Lo que impediría aprobarlo tal como está. */
  bloqueo: 'falta_fecha' | 'vencido' | null;
  en_cola_desde: string | null;
  dias_espera: number;
  datos_bancarios: { banco: string | null; tipo_cuenta: string | null; nro_cuenta: string | null } | null;
  lectura: LecturaHana | null;
}

export interface DocumentoDeProductoEnCola {
  id_documento_producto: number;
  nombre_documento: string;
  nombre_original: string;
  fecha_caducidad: string | null;
  requiere_fecha_caducidad: boolean;
  vencido: boolean;
}

export interface ProductoEnCola {
  id_producto: number;
  id_proveedor: number;
  proveedor: string;
  ruc: string | null;
  nombre_producto: string;
  clasificacion: string | null;
  codigo_barras: string | null;
  unidad_presentacion: string | null;
  precio: number | null;
  bloqueo: 'falta_fecha' | 'calificacion_registrada' | null;
  en_cola_desde: string | null;
  dias_espera: number;
  documentos: DocumentoDeProductoEnCola[];
}

export interface FichaEnCola {
  id_proveedor: number;
  proveedor: string;
  nombre_comercial: string | null;
  ruc: string | null;
  ciudad: string | null;
  correo: string | null;
  proveedor_aprobado: boolean;
  en_cola_desde: string | null;
  dias_espera: number;
}

export interface ResultadoLote {
  aprobados: number;
  no_aprobados: number;
  resultados: { id: number; aprobado: boolean; motivo: string | null }[];
  /** Proveedores que pasaron a Aprobado gracias a este lote. */
  proveedores_aprobados: { id_proveedor: number; proveedor: string }[];
}
