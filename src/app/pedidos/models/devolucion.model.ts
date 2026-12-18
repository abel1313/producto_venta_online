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
