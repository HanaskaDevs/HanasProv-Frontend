// Facturas del proveedor (15-dic-2026): lo que devuelve /api/facturas/*.

export type TipoDocumentoFactura = 'factura' | 'nota_credito';

/**
 * - pendiente: factura con saldo, todavía dentro de plazo.
 * - vencida: factura con saldo y la fecha de vencimiento ya pasó.
 * - por_aplicar: nota de crédito que todavía no se descontó de ninguna factura.
 * - pagada: factura sin saldo.
 * - aplicada: nota de crédito ya descontada.
 */
export type EstadoFactura = 'pendiente' | 'vencida' | 'por_aplicar' | 'pagada' | 'aplicada';

export interface DocumentoFactura {
  id: number;
  tipo: TipoDocumentoFactura;
  /** El número de la factura del proveedor, como va impreso: 001-004-000001570. */
  numero: string;
  /** Número con que Hanaska registró el documento: sirve para reclamar un pago. */
  referencia: string;
  /** Pedido de compra al que corresponde, si se conoce. */
  pedido: string | null;
  fecha_emision: string | null;
  fecha_registro: string | null;
  fecha_vencimiento: string | null;
  fecha_pago: string | null;
  moneda: string;
  /** La nota de crédito llega en negativo: resta de lo que hay por cobrar. */
  valor: number;
  pendiente: number;
  /** Retenciones, abonos y notas de crédito ya descontados del valor. */
  descontado: number;
  /** Negativo = días de atraso. null si no aplica (pagadas y notas de crédito). */
  dias_para_vencer: number | null;
  estado: EstadoFactura;
}

export interface ResumenFacturas {
  total_pendiente: number;
  total_vencido: number;
  total_por_vencer: number;
  total_notas_credito: number;
  cantidad_facturas: number;
  cantidad_vencidas: number;
  proximo_vencimiento: string | null;
  total_pagado: number;
  cantidad_pagadas: number;
}

export interface RespuestaFacturas {
  /**
   * - ok: hay respuesta (puede venir vacía).
   * - sin_registros: el proveedor todavía no tiene cuenta abierta con Hanaska.
   * - sin_verificar: falta confirmar el correo de la cuenta antes de mostrar nada.
   */
  estado: 'ok' | 'sin_registros' | 'sin_verificar';
  vista: 'pendientes' | 'pagadas';
  desde: string | null;
  hasta: string | null;
  actualizado_en: string;
  /** true = no se pudo consultar ahora y se muestra la última respuesta buena. */
  desactualizado: boolean;
  moneda: string;
  resumen: ResumenFacturas;
  documentos: DocumentoFactura[];
}
