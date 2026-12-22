/**
 * El aviso de campaña al cambiar un pedido a «Ir pagando» (regla del dueño 2026-11-10): con Ir pagando el precio es siempre el normal. Un solo texto
 * para Detalle del pedido y para Mis pedidos (Liquidar Apartado → «Cámbialo a Ir pagando»), así no se duplica ni se desfasa.
 *
 * R-C1 (docs/162 del back, 2026-12-20): antes de cambiar, el aviso dice con números cuánto sube el total, para que se le diga al cliente.
 */
export const AVISO_IR_PAGANDO_CAMPANA =
  '🎁 Con Ir pagando no entra el precio de campaña: los artículos regresan a su precio normal y el total se recalcula.';

/** Lo que el aviso necesita de una línea del pedido (las del detalle que manda el back). */
export interface LineaConPrecioDeCampana {
  cantidad: number;
  subTotal: number;
  /** Precio por pieza de antes del descuento; solo viene en líneas con precio de campaña. */
  precioNormal?: number | null;
  conPrecioDeCampana?: boolean | null;
}

/** Cuánto sube el total al quitarle el precio de campaña: por cada línea con campaña, (precio normal × piezas) − lo que se cobra hoy. */
export function subidaAlQuitarPrecioDeCampana(lineas: LineaConPrecioDeCampana[] | null | undefined): number {
  const subida = (lineas ?? [])
    .filter(linea => !!linea.conPrecioDeCampana && linea.precioNormal != null)
    .reduce((suma, linea) => suma + Math.max(0, linea.precioNormal! * linea.cantidad - (linea.subTotal ?? 0)), 0);
  return +subida.toFixed(2);
}

export function enPesos(monto: number): string {
  return monto.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
}

/**
 * El aviso con números: cuánto sube y de cuánto a cuánto pasa el total. Sin subida (no hay líneas con campaña) queda el texto general.
 * El precio por cantidad puede bajar un poco el total nuevo (el back vuelve a calcularlo al cambiar), por eso lo dice.
 */
export function avisoIrPagandoConMontos(totalActual: number, subida: number): string {
  if (!(subida > 0.005)) return AVISO_IR_PAGANDO_CAMPANA;
  return `🎁 Con Ir pagando no entra el precio de campaña: los artículos regresan a su precio normal. `
    + `El total sube ${enPesos(subida)}: pasa de ${enPesos(totalActual)} a ${enPesos(totalActual + subida)}. `
    + `Si algún artículo junta su precio por cantidad, puede quedar un poco menos. Avísale al cliente antes de cambiarlo.`;
}
