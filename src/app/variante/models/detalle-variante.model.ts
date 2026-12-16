export interface IDetalleVariante {
  varianteId: number;
  /** Nombre del producto, para que el carrito diga qué artículo es (QA 2026-12-13, M3-2). */
  nombreProducto?: string | null;
  productoId?: number | null;
  talla?: string | null;
  color?: string | null;
  marca?: string | null;
  presentacion?: string | null;
  stock: number;
  /** Lo que se cobra: `precioNormal`, o el descuento si `usaOtroPrecio`. */
  precio: number;
  precioNormal?: number;
  /**
   * true = la línea se cobra con el precio con descuento. El monto del descuento sin aplicar no
   * se guarda en ningún lado: se le pide al back al destaparlo o al marcar "Usar" (R9).
   */
  usaOtroPrecio?: boolean;
  /**
   * Hotfix 2026-12-16: con "Usar", cuántas piezas de la línea llevan el descuento; las demás se
   * cobran al normal. Sin número = todas (como antes). Ver `partes-de-linea.ts`.
   */
  piezasConOtroPrecio?: number;
  cantidad: number;
  subTotal: number;
  /** Precio por cantidad: el precio de grupo que le toca a esta línea según lo que lleva el carrito (no se guarda; se calcula). */
  precioGrupo?: number | null;
  grupoNombre?: string | null;
  imagenBase64?: string | null;
  imagenUrl?: string | null;
  codigoBarras?: string | null;
}
