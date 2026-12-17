import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, of, timer } from 'rxjs';
import { catchError, exhaustMap, filter, map, takeUntil } from 'rxjs/operators';

import { AuthService } from 'src/app/auth/auth.service';
import { PedidosService } from 'src/app/pedidos/pedidos.service';
import { SoloAtrasadosEnPantallaService } from './solo-atrasados-en-pantalla.service';

/**
 * Aviso ⏰ de pedidos atrasados, junto al sobre ✉️ de WhatsApp (P-A1 del back, decisión del dueño 2026-12-17).
 *
 * Reglas (back `hexagonal/pedidoatrasado`, A1–A3):
 *  - Cuenta los pedidos Pendiente que todavía no se entregan y cuya fecha de entrega ya pasó, o que no tienen fecha y se
 *    hicieron hace 2 días o más. El número es el total de la misma lista que abre (`GET /v1/pedidos/atrasados/conteo`).
 *  - Es solo aviso: no cancela nada. Al tocarlo abre Mis pedidos con «Solo atrasados», que no se guarda en los filtros.
 *  - Solo para quien tiene la acción `aviso-atrasados` de Mis pedidos (ROLE_ADMIN; se da a otros desde Gestión de roles).
 *  - Con 0 atrasados no se ve. En Mis pedidos con «Solo atrasados» puesto tampoco: la lista ya está a la vista.
 *
 * Consulta cada minuto, solo con la pestaña visible y con una sola petición en vuelo; un error no muestra nada.
 */
@Component({
  selector: 'app-aviso-pedidos-atrasados',
  templateUrl: './aviso-pedidos-atrasados.component.html',
  styleUrls: ['./aviso-pedidos-atrasados.component.scss']
})
export class AvisoPedidosAtrasadosComponent implements OnInit, OnDestroy {

  private static readonly CADA_MS = 60000;
  private static readonly ACCION_DEL_AVISO = 'pedidos/mis-pedidos:aviso-atrasados';

  puedeVer = false;
  cantidad = 0;

  private destroy$ = new Subject<void>();

  constructor(
    private readonly auth: AuthService,
    private readonly pedidos: PedidosService,
    private readonly pantallaDePedidos: SoloAtrasadosEnPantallaService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.auth.pantallasAcciones$.pipe(
      map(acciones => (acciones || []).includes(AvisoPedidosAtrasadosComponent.ACCION_DEL_AVISO)),
      takeUntil(this.destroy$)
    ).subscribe(tieneLaAccion => {
      this.puedeVer = tieneLaAccion;
      if (!tieneLaAccion) this.cantidad = 0;
    });

    timer(4000, AvisoPedidosAtrasadosComponent.CADA_MS).pipe(
      takeUntil(this.destroy$),
      filter(() => this.puedeVer && !document.hidden),
      exhaustMap(() => this.pedidos.contarAtrasados().pipe(catchError(() => of(null))))
    ).subscribe(respuesta => {
      this.cantidad = respuesta?.data?.cantidad ?? 0;
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get seMuestra(): boolean {
    const yaEstaLaLista = this.router.url.startsWith('/pedidos/mis-pedidos') && this.pantallaDePedidos.mostrandoSoloAtrasados;
    return this.puedeVer && this.cantidad > 0 && !yaEstaLaLista;
  }

  abrirAtrasados(): void {
    this.router.navigate(['/pedidos/mis-pedidos'], { queryParams: { atrasados: 1 } });
  }

  get etiqueta(): string {
    return this.cantidad === 1
      ? 'Hay 1 pedido atrasado'
      : `Hay ${this.cantidad} pedidos atrasados`;
  }
}
