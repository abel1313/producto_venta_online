import { IDetalleVariante } from './detalle-variante.model';

/**
 * Carrito que el admin guardó sin cliente para venderlo después (2026-12-22). Mientras está
 * guardado, sus piezas están apartadas: el back ya las restó del stock y no caben en otro carrito.
 */
export interface ICarritoGuardado {
  id: number;
  nombre: string;
  nota: string | null;
  estado: 'GUARDADO' | 'RETOMADO' | 'DESCARTADO';
  usuarioId: number;
  creado: string;
  piezas: number;
  lineas: ILineaCarritoGuardado[];
}

export interface ILineaCarritoGuardado {
  varianteId: number;
  cantidad: number;
  /** La línea como estaba en el carrito (sin la foto en base64). */
  detalle: Partial<IDetalleVariante>;
  /** Solo al retomar: el stock libre del artículo, ya con sus piezas devueltas. */
  stockLibre: number | null;
}

export interface IGuardarCarritoRequest {
  nombre: string | null;
  nota: string | null;
  lineas: { varianteId: number; cantidad: number; detalle: Partial<IDetalleVariante> }[];
}
