import apiClient from '../../../shared/api/apiClient';

/** Claves que guarda el backend (BannerInformativo::CATEGORIAS_NOTICIA). */
export type CategoriaNoticia = 'novedades' | 'comunicados' | 'operacion' | 'calidad' | 'eventos';

export interface Noticia {
  id: number;
  titulo: string | null;
  resumen: string | null;
  /** La nota completa. Los párrafos van separados por una línea en blanco. */
  texto: string | null;
  categoria: CategoriaNoticia | null;
  /** AAAA-MM-DD: la fecha de publicación (o la de subida, si no se puso). */
  fecha: string | null;
  /** Publicada en los últimos 14 días. */
  nueva: boolean;
  tipo_media: 'imagen' | 'video' | null;
  url_media: string | null;
}

export interface RespuestaNoticias {
  noticias: Noticia[];
  categorias: CategoriaNoticia[];
}

/** La revista completa, de la más reciente a la más antigua. */
export async function listarNoticias(): Promise<RespuestaNoticias> {
  const { data } = await apiClient.get<RespuestaNoticias>('/noticias');
  return data;
}
