import apiClient from '../../../shared/api/apiClient';
import type {
  DocumentoEnCola,
  FichaEnCola,
  LecturaHana,
  Panorama,
  ProductoEnCola,
  ResultadoLote,
} from '../types';

export async function obtenerPanorama(): Promise<Panorama> {
  const { data } = await apiClient.get<Panorama>('/centro-aprobacion/panorama');
  return data;
}

/** `incluirSinRegistrar`: también los de proveedores que todavía pueden cambiar sus archivos. */
export async function listarDocumentosEnCola(incluirSinRegistrar: boolean): Promise<DocumentoEnCola[]> {
  const { data } = await apiClient.get<{ documentos: DocumentoEnCola[] }>('/centro-aprobacion/documentos', {
    params: incluirSinRegistrar ? { incluir_sin_registrar: 1 } : undefined,
  });
  return data.documentos;
}

export async function listarProductosEnCola(): Promise<ProductoEnCola[]> {
  const { data } = await apiClient.get<{ productos: ProductoEnCola[] }>('/centro-aprobacion/productos');
  return data.productos;
}

export async function listarFichasEnCola(): Promise<FichaEnCola[]> {
  const { data } = await apiClient.get<{ fichas: FichaEnCola[] }>('/centro-aprobacion/fichas');
  return data.fichas;
}

/**
 * Aprueba varios de una vez. No es todo o nada: devuelve, uno por uno, cuál
 * se aprobó y por qué no los demás.
 */
export async function aprobarDocumentos(ids: number[]): Promise<ResultadoLote> {
  const { data } = await apiClient.post<ResultadoLote>('/centro-aprobacion/documentos/aprobar', { ids });
  return data;
}

export async function aprobarProductos(ids: number[]): Promise<ResultadoLote> {
  const { data } = await apiClient.post<ResultadoLote>('/centro-aprobacion/productos/aprobar', { ids });
  return data;
}

/** Pide la lectura de Hana (si ya existe, devuelve la guardada sin volver a leer). */
export async function leerDocumentoConHana(idDocumentoProveedor: number): Promise<LecturaHana> {
  const { data } = await apiClient.post<{ lectura: LecturaHana }>(
    `/centro-aprobacion/documentos/${idDocumentoProveedor}/lectura`
  );
  return data.lectura;
}
