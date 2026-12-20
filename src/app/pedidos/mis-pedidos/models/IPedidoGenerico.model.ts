import { IClienteQuery } from "./IClienteQuery.model";
import { IPedidoQuery } from "./IPedidoQuery.model";


export interface IPedidoGenerico{
    cliente: IClienteQuery;
    pedido: IPedidoQuery;
    pagosYMesesId?: number; // Agregado para almacenar el ID de pagos y meses
    /** Cobrar pedido (R12 del back, 2026-12-20): la parte del total que sale del saldo a favor del cliente. */
    montoConSaldo?: number;
}