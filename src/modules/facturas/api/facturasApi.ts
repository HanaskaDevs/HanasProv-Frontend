import apiClient from '../../../shared/api/apiClient';
import type { RespuestaFacturas } from '../types';

/** `actualizar` = el botón "Actualizar": pide la información otra vez en lugar de la guardada. */
export async function listarFacturasPendientes(actualizar = false): Promise<RespuestaFacturas> {
  const { data } = await apiClient.get<RespuestaFacturas>('/facturas/pendientes', {
    params: actualizar ? { actualizar: 1 } : undefined,
  });
  return data;
}

/** Por fecha de pago. Las fechas van como AAAA-MM-DD. */
export async function listarFacturasPagadas(desde: string, hasta: string, actualizar = false): Promise<RespuestaFacturas> {
  const { data } = await apiClient.get<RespuestaFacturas>('/facturas/pagadas', {
    params: { desde, hasta, ...(actualizar ? { actualizar: 1 } : {}) },
  });
  return data;
}
