import type { DestinoDelDinero } from 'src/app/shared/dinero-al-cancelar.util';

/** Cuántas piezas de una línea del pedido regresan: las buenas vuelven al stock y las dañadas son pérdida. */
export interface LineaADevolver {
  detalleId: number;
  buenas: number;
  danadas: number;
}

/** Cuerpo de POST /v1/devoluciones/pedido/{pedidoId} (R-G2, 2026-12-18). */
export interface DevolverArticulosRequest {
  lineas: LineaADevolver[];
  nota: string | null;
  /** Qué se hace si sobra dinero. Sin datos del cliente solo se puede regresar. */
  destinoDinero: DestinoDelDinero;
}

/** Cómo quedó el pedido. `destinoDinero` es null si no sobró dinero. */
export interface DevolucionResponse {
  pedidoId: number;
  piezasAlStock: number;
  piezasDanadas: number;
  perdida: number;
  totalAntes: number;
  totalNuevo: number;
  dineroDeMas: number;
  destinoDinero: DestinoDelDinero | null;
  mensaje: string;
}

/** Qué pasó con la diferencia al corregir el precio de un pedido ya cobrado. NO_SE_COBRO solo en contado (2026-12-22). */
export type DestinoDeLaDiferencia = DestinoDelDinero | 'NO_SE_COBRO';

/** Cuerpo de POST /v1/devoluciones/pedido/{pedidoId}/corregir-precio: solo baja el precio de una línea. */
export interface CorregirPrecioRequest {
  detalleId: number;
  precioUnitario: number;
  destinoDinero: DestinoDeLaDiferencia;
  nota: string | null;
}

/** Cómo quedó el pedido. `destinoDinero` es null si no sobró dinero. */
export interface CorreccionDePrecioResponse {
  pedidoId: number;
  precioAntes: number;
  precioNuevo: number;
  totalAntes: number;
  totalNuevo: number;
  diferencia: number;
  destinoDinero: DestinoDeLaDiferencia | null;
  mensaje: string;
}
