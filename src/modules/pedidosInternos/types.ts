export interface LineaPedidoInterno {
  nro_linea: number;
  nro_producto: string;
  descripcion: string | null;
  cantidad: number;
  cantidad_recibida: number;
  porcentaje_entrega: number;
}

export interface PedidoInterno {
  nro_pedido: string;
  proveedor: string | null;
  ruc_proveedor: string | null;
  fecha_registro_bc: string | null;
  fecha_recepcion_esperada: string | null;
  estado_pedido_bc: string | null;
  cod_almacen: string;
  porcentaje_entrega: number;
  lineas: LineaPedidoInterno[];
}

export interface BodegaPedidos {
  /** Calculado con TODOS los pedidos de la bodega, también los completos que no se muestran. */
  porcentaje_entrega: number;
  pedidos: PedidoInterno[];
  /** Cuántos pedidos entregados al 100% se ocultaron (04-nov-2026). */
  pedidos_completos_ocultos?: number;
}

/** Llave = código de bodega. */
export type PedidosPorBodega = Record<string, BodegaPedidos>;

/**
 * Las bodegas que maneja el portal. CD-0006 se sumó el 02-oct-2026.
 *
 * TIENE QUE COINCIDIR CON PedidoInternoService::BODEGAS en el backend. Es
 * la única copia que queda del lado del cliente, y se usa para dos cosas:
 * las pestañas de Pedidos Internos y las casillas con las que Sistemas le
 * asigna bodegas a un usuario de Compras. Si acá falta una que el backend
 * sí tiene, esa bodega no se puede asignar desde la pantalla aunque sus
 * pedidos ya se estén mostrando.
 */
export const BODEGAS_PEDIDOS_INTERNOS = ['CD-0001', 'CD-0002', 'CD-0003', 'CD-0006'] as const;

export interface FiltrosPedidosInternos {
  /**
   * Fecha de ENTREGA esperada ("YYYY-MM-DD"). La pantalla arranca en hoy y,
   * desde el 04-dic-2026 (pedido del usuario), se puede elegir otro día
   * para ver qué se recibió o qué se va a recibir. Es UNA fecha, no un
   * rango: los filtros «Desde» y «Hasta» que se quitaron el 1-sep-2026
   * miraban la fecha de REGISTRO en BC, no la de entrega.
   */
  fecha_recepcion_esperada?: string;
  proveedor?: string;
  producto?: string;
}