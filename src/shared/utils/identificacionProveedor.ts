/**
 * Identificación del proveedor: RUC (nacional) o número de identificación
 * de su país (internacional, proveedores de importaciones, 04-dic-2026).
 *
 * ESPEJO de App\Shared\IdentificacionProveedor del backend: si se cambia
 * una regla acá, cambiarla allá también. La del backend es la que manda;
 * esta solo evita que el formulario mande algo que igual se va a rechazar.
 *
 * - Nacional: exactamente 13 dígitos (como siempre).
 * - Internacional: de 5 a 50 caracteres (20 hasta el 08-dic-2026), letras y números, con guiones
 *   intermedios. Se guarda en mayúsculas y sin espacios.
 */

export const LARGO_RUC_NACIONAL = 13;
export const LARGO_MINIMO_INTERNACIONAL = 5;
export const LARGO_MAXIMO_INTERNACIONAL = 50;

const PATRON_NACIONAL = /^\d{13}$/;
const PATRON_INTERNACIONAL = /^[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?$/;

/** Como la guarda el backend: sin espacios y, si es internacional, en mayúsculas. */
export function normalizarIdentificacion(valor: string | null | undefined, internacional: boolean): string {
  const limpio = (valor ?? '').replace(/\s+/g, '');
  return internacional ? limpio.toUpperCase() : limpio;
}

export function identificacionValida(valor: string | null | undefined, internacional: boolean): boolean {
  const v = normalizarIdentificacion(valor, internacional);
  if (!internacional) return PATRON_NACIONAL.test(v);
  return v.length >= LARGO_MINIMO_INTERNACIONAL && v.length <= LARGO_MAXIMO_INTERNACIONAL && PATRON_INTERNACIONAL.test(v);
}

export function mensajeIdentificacion(internacional: boolean): string {
  return internacional
    // Sin el tope máximo a la vista (decisión del usuario, 08-dic-2026): el campo
    // ya no deja escribir más, así que solo hace falta avisar el mínimo.
    ? `El número de identificación debe tener al menos ${LARGO_MINIMO_INTERNACIONAL} caracteres, solo letras, números y guiones.`
    : 'El RUC debe tener exactamente 13 dígitos, solo números.';
}

/**
 * Lo que se deja escribir en el campo mientras se tipea: solo dígitos si
 * es nacional; letras, números y guiones si es internacional.
 */
export function filtrarAlEscribir(valor: string, internacional: boolean): string {
  return internacional
    ? valor.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, LARGO_MAXIMO_INTERNACIONAL)
    : valor.replace(/\D/g, '').slice(0, LARGO_RUC_NACIONAL);
}
