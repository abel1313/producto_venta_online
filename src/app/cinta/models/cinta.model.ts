/**
 * Frase de la cinta de promociones que corre en la parte de arriba de la pantalla.
 *
 * Viene del catálogo `/v1/cinta` del backend (mismo patrón que `lugares-entrega`).
 */
export interface ICintaItem {
  id: number;
  /** El texto que se ve corriendo. Máx. 120 — el back responde 400 si se pasa o va vacío. */
  texto: string;
  /** Desactivado = se conserva en la lista del admin pero no sale en la cinta. */
  activo: boolean;
  /** Posición en la cinta. El back devuelve `/activos` ya ordenado por este campo. */
  orden: number;
  /** Lo que ve el cliente al darle clic (opcional, máx. 300). */
  explicacion?: string | null;
  /** Solo en la lista del admin: si trae valor, la frase solo se ve mientras ESA campaña esté activa. */
  campanaId?: number | null;
  /** Solo en la lista del admin: si trae valor, la frase solo se ve mientras ESE descuento por cantidad esté activo. */
  descuentoPorCantidadId?: number | null;
  /** Solo en `/activos`: la promoción ligada que vale hoy (null en frases sueltas). */
  promocion?: ICintaPromocion | null;
}

export type TipoDePromocion = 'CAMPANA' | 'DESCUENTO_POR_CANTIDAD';

/** La promoción de una frase ligada, como la manda `GET /v1/cinta/activos`. */
export interface ICintaPromocion {
  tipo: TipoDePromocion;
  /** Último día que vale (yyyy-mm-dd) o null si no tiene fin. */
  hasta: string | null;
  /** Solo en descuento por cantidad: piezas que hay que juntar. */
  piezasMinimas: number | null;
  /** Solo en descuento por cantidad: hasta 12 productos con su precio por pieza. */
  articulos: { nombre: string; precio: number }[];
  /** Cuántos productos más tiene el descuento y no se listan. */
  articulosDeMas: number;
}

/** Una opción del selector «Mostrar» (`GET /v1/cinta/promociones-para-ligar`). */
export interface IPromocionParaLigar {
  tipo: TipoDePromocion;
  id: number;
  nombre: string;
  activaHoy: boolean;
}

/** Lo que se manda en `save` / `update` (el `id` va en la URL, salvo en `update`). */
export interface ICintaRequest {
  texto: string;
  activo: boolean;
  orden: number;
  explicacion?: string | null;
  campanaId?: number | null;
  descuentoPorCantidadId?: number | null;
}

export const LARGO_MAXIMO_DEL_TEXTO = 120;
export const LARGO_MAXIMO_DE_LA_EXPLICACION = 300;

const ETIQUETA_O_SCRIPT = /<\s*[a-zA-Z!/?]|javascript\s*:/i;
const CONTROL_EN_TEXTO = /[\u0000-\u001F\u007F]/;
const CONTROL_EN_EXPLICACION = /[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/;

/** ¿Dice «grupo» o «grupos», con o sin acento? En la tienda no se usa esa palabra (pedido del dueño 2026-12-16). */
export function diceGrupo(texto: string | null | undefined): boolean {
  if (!texto) return false;
  const sinAcentos = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return /\bgrupos?\b/.test(sinAcentos);
}

/**
 * El primer problema de una frase, o null si se puede guardar. Mismas reglas que el back
 * (`ReglasDeLaCinta`): el back las vuelve a revisar al guardar.
 */
export function problemaDeLaFrase(texto: string, explicacion: string, ligadaADescuento: boolean): string | null {
  const t = (texto ?? '').trim();
  const e = (explicacion ?? '').trim();
  if (!t) return 'Escribe el texto de la frase.';
  if (t.length > LARGO_MAXIMO_DEL_TEXTO) return `El texto no puede pasar de ${LARGO_MAXIMO_DEL_TEXTO} caracteres.`;
  if (CONTROL_EN_TEXTO.test(t)) return 'El texto tiene caracteres no permitidos (saltos de línea o tabuladores).';
  if (ETIQUETA_O_SCRIPT.test(t)) return 'El texto no puede llevar código. Escribe solo la frase.';
  if (e.length > LARGO_MAXIMO_DE_LA_EXPLICACION) return `La explicación no puede pasar de ${LARGO_MAXIMO_DE_LA_EXPLICACION} caracteres.`;
  if (CONTROL_EN_EXPLICACION.test(e)) return 'La explicación tiene caracteres no permitidos (tabuladores u otros invisibles).';
  if (ETIQUETA_O_SCRIPT.test(e)) return 'La explicación no puede llevar código. Escribe solo el texto.';
  if (ligadaADescuento && (diceGrupo(t) || diceGrupo(e))) {
    return 'En la tienda no se usa la palabra «grupo». Escribe, por ejemplo, «Llevando 3 piezas, cada una a $99».';
  }
  return null;
}

/**
 * Frases sugeridas para arrancar.
 *
 * ⚠️ NO son datos de fábrica: el back dejó la tabla `cinta_promocion` **vacía** a propósito y
 * pidió que las diéramos de alta nosotros. La pantalla de administración ofrece cargarlas de
 * un jalón, pero **solo cuando la lista está vacía** — si el botón estuviera siempre visible,
 * un clic de más las duplicaría (cada carga hace `POST`, no reemplaza nada).
 */
export const CINTA_SUGERIDAS: string[] = [
  'Bolsas',
  'Blusas',
  'Pantalones',
  'Perfumes 10 ml',
  'Envíos a todo México',
  'Promos de temporada'
];
