/**
 * Ciudades/cantones principales de Ecuador para el dropdown de "Ciudad"
 * en la Ficha de Proveedor. "Quito" tiene que quedar escrito exactamente
 * así -> el backend compara contra este string (case-insensitive) para
 * decidir si el proveedor necesita el documento LUAE (solo aplica a
 * proveedores de Quito).
 */
export const CIUDADES_ECUADOR = [
  'Ambato',
  'Azogues',
  'Babahoyo',
  'Bahía de Caráquez',
  'Baños',
  'Cayambe',
  'Cuenca',
  'Daule',
  'Durán',
  'Esmeraldas',
  'Guaranda',
  'Guayaquil',
  'Ibarra',
  'Latacunga',
  'Loja',
  'Machala',
  'Manta',
  'Milagro',
  'Montecristi',
  'Nueva Loja (Lago Agrio)',
  'Otavalo',
  'Portoviejo',
  'Puyo',
  'Quevedo',
  'Quito',
  'Riobamba',
  'Rumiñahui (Sangolquí)',
  'Salinas',
  'Samborondón',
  'San Miguel de los Bancos',
  'Santa Elena',
  'Santa Rosa',
  'Santo Domingo',
  'Tena',
  'Tulcán',
  'Vinces',
  'Zamora',
] as const;
/**
 * "Exterior": la ciudad del proveedor INTERNACIONAL (pedido del usuario,
 * 09-dic-2026). Ciudad es obligatoria y la lista solo tenía ciudades del
 * país, así que un proveedor de afuera no podía pasar del primer paso.
 * Solo se le ofrece al que el personal interno marcó como internacional,
 * y el backend la rechaza para los demás (GuardarSeccion1Request): tiene
 * que escribirse EXACTAMENTE así en los dos lados.
 */
export const CIUDAD_EXTERIOR = 'Exterior';

/** Las opciones de "Ciudad" según el tipo de proveedor: el internacional ve "Exterior" primero. */
export function opcionesCiudad(internacional: boolean): readonly string[] {
  return internacional ? [CIUDAD_EXTERIOR, ...CIUDADES_ECUADOR] : CIUDADES_ECUADOR;
}
