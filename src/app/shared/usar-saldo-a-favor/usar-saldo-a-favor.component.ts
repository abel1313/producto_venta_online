import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { DineroDevueltoService } from '../dinero-al-cancelar.util';

/**
 * «Usar el saldo a favor» en un cobro (R8 del back, `hexagonal/dinerodevuelto`, 2026-12-18).
 *
 * Si el cliente del pedido tiene dinero a favor (de un pedido que se canceló y no se le regresó), ofrece usarlo en este
 * pago. Se usa lo que alcance: si el saldo no cubre el monto, el resto se cobra en efectivo o transferencia.
 * Emite `montoConSaldo` (0 = no se usa). Si el pedido no tiene datos del cliente, no hay saldo o falla la consulta, no
 * se ve nada y el cobro sigue como siempre.
 *
 * Lo usan: 💳 Dar abono y 💵 Liquidar (card de Mis pedidos), Créditos / Abonos, el detalle del pedido, «Cobrar pedido» de
 * Mis pedidos y Venta directa de contado (R12, 2026-12-20). En Venta directa todavía no hay pedido: se pasa
 * `clienteSinRegistroId` en lugar de `pedidoId`.
 */
@Component({
  selector: 'app-usar-saldo-a-favor',
  templateUrl: './usar-saldo-a-favor.component.html',
  styleUrls: ['./usar-saldo-a-favor.component.scss']
})
export class UsarSaldoAFavorComponent implements OnChanges {
  @Input() pedidoId: number | null = null;
  /** Venta directa: el cliente sin registro elegido (solo se usa si no hay `pedidoId`). */
  @Input() clienteSinRegistroId: number | null = null;
  /** Lo que se paga en total con este cobro. */
  @Input() monto = 0;
  @Output() montoConSaldoChange = new EventEmitter<number>();

  saldoDelCliente = 0;
  nombreDelCliente = '';
  usarSaldo = false;

  constructor(private readonly dineroDevuelto: DineroDevueltoService) {}

  get montoConSaldo(): number {
    if (!this.usarSaldo || !(this.monto > 0)) return 0;
    return +Math.min(this.saldoDelCliente, this.monto).toFixed(2);
  }

  get restaPorCobrar(): number {
    return Math.max(0, +((this.monto || 0) - this.montoConSaldo).toFixed(2));
  }

  get saldoQueQueda(): number {
    return +(this.saldoDelCliente - this.montoConSaldo).toFixed(2);
  }

  ngOnChanges(cambios: SimpleChanges): void {
    if (cambios['pedidoId'] || cambios['clienteSinRegistroId']) {
      this.saldoDelCliente = 0;
      this.nombreDelCliente = '';
      this.cambiarUso(false);
      if (this.pedidoId) this.consultarSaldo(this.pedidoId);
      else if (this.clienteSinRegistroId) this.consultarSaldoDelCliente(this.clienteSinRegistroId);
    } else if (cambios['monto']) {
      this.avisar();
    }
  }

  cambiarUso(usar: boolean): void {
    this.usarSaldo = usar;
    this.avisar();
  }

  private consultarSaldo(pedidoId: number): void {
    this.dineroDevuelto.delPedidoOSinDatos(pedidoId).then(info => {
      if (pedidoId !== this.pedidoId) return;   // ya se abrió otro pedido
      const tieneSaldo = !!info && info.disponible && info.puedeDejarseAFavor && info.saldoAFavor > 0.005;
      this.saldoDelCliente = tieneSaldo ? info!.saldoAFavor : 0;
      this.nombreDelCliente = tieneSaldo ? (info!.duenoNombre ?? '') : '';
    });
  }

  private consultarSaldoDelCliente(clienteSinRegistroId: number): void {
    this.dineroDevuelto.delClienteSinRegistroOSinDatos(clienteSinRegistroId).then(info => {
      if (this.pedidoId || clienteSinRegistroId !== this.clienteSinRegistroId) return;   // ya se eligió otro cliente
      const tieneSaldo = !!info && info.disponible && info.saldoAFavor > 0.005;
      this.saldoDelCliente = tieneSaldo ? info!.saldoAFavor : 0;
      this.nombreDelCliente = tieneSaldo ? (info!.nombre ?? '') : '';
    });
  }

  private avisar(): void {
    this.montoConSaldoChange.emit(this.montoConSaldo);
  }
}
