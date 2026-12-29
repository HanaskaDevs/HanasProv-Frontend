/**
 * Convierte en Date un texto de fecha que llega de la API.
 *
 * Un 'YYYY-MM-DD' pelado `new Date(texto)` lo lee como medianoche UTC, y en
 * Ecuador (UTC-5) eso cae a las 19:00 del DÍA ANTERIOR: los pedidos se veían
 * con la fecha de registro y la esperada un día antes (29-dic-2026). Por eso
 * esa forma se arma con año/mes/día en la hora local. Cualquier otro texto
 * (fecha con hora, ISO con zona) se deja a `new Date`, que ya lo lee bien.
 */
export function leerFecha(texto: string): Date {
  const soloFecha = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim());
  if (soloFecha) {
    return new Date(Number(soloFecha[1]), Number(soloFecha[2]) - 1, Number(soloFecha[3]));
  }
  return new Date(texto);
}
