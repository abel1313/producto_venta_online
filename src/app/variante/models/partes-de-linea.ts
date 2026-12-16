import { IDetalleVariante } from './detalle-variante.model';

/**
 * Hotfix 2026-12-16 (pedido del dueño): en la venta el descuento se puede dar a SOLO ALGUNAS
 * piezas de una línea. Ej.: termo de $350 con 2 piezas → 1 a $320 y la otra a $350. En la tienda
 * se sigue viendo el normal; el descuento solo existe si el admin lo da en la venta.
 *
 * Una línea del carrito se cobra en hasta dos partes: las piezas con descuento (al `precio` de la
 * línea, que con "Usar" es el descuento) y el resto al normal (`precioNormal`). Al back viajan
 * como dos renglones del mismo artículo, cada uno con su precio; el back valida cada renglón
 * contra el catálogo y descuenta el stock de los dos.
 */
export interface IParteDeLinea {
  cantidad: number;
  /** Precio por pieza de esta parte (antes de precio por cantidad). */
  precio: number;
  /** true = estas piezas van con el precio con descuento. */
  conOtroPrecio: boolean;
}

/** Cuántas piezas de la línea van con descuento: 0 sin "Usar"; sin número elegido, todas (como antes). */
export function piezasConOtroPrecio(linea: IDetalleVariante): number {
  if (!linea.usaOtroPrecio) return 0;
  const elegidas = linea.piezasConOtroPrecio ?? linea.cantidad;
  return Math.max(0, Math.min(Math.floor(elegidas), linea.cantidad));
}

/** La línea partida en piezas con descuento y piezas al normal (sin partes vacías). */
export function partesDeLinea(linea: IDetalleVariante): IParteDeLinea[] {
  const conDescuento = piezasConOtroPrecio(linea);
  const alNormal = linea.cantidad - conDescuento;
  const partes: IParteDeLinea[] = [];
  if (conDescuento > 0) {
    partes.push({ cantidad: conDescuento, precio: linea.precio, conOtroPrecio: true });
  }
  if (alNormal > 0) {
    // Sin "Usar", `precio` ya es el normal. Con "Usar", el resto se cobra al normal.
    const precioNormal = linea.usaOtroPrecio ? (linea.precioNormal ?? linea.precio) : linea.precio;
    partes.push({ cantidad: alNormal, precio: precioNormal, conOtroPrecio: false });
  }
  return partes;
}

/** Subtotal de la línea sumando sus partes (sin precio por cantidad). */
export function subTotalDeLinea(linea: IDetalleVariante): number {
  return partesDeLinea(linea).reduce((suma, parte) => suma + parte.cantidad * parte.precio, 0);
}
