import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import Swal from 'sweetalert2';
import { environment } from 'src/environments/environment';
import { ResponseGeneric } from 'src/shared/generic-response.mode';
import { escaparHtml } from './escapar-html.util';

/**
 * Dinero al cancelar (regla R-D1, back 2026-12-17): quien cancela un pedido con dinero elige si se le regresa al
 * cliente o se queda a su favor. Contrato en el back: docs/018_CAMBIOS_FRONT.md.
 */
export type DestinoDelDinero = 'REGRESARLO' | 'DEJARLO_A_FAVOR';

/** `GET /v1/dinero-devuelto/pedido/{id}`. */
export interface DineroDelPedido {
  pedidoId: number;
  /** Lo que se regresa o queda a favor si se cancela hoy; 0 = no hay nada que elegir. */
  dineroAlCancelar: number;
  /** A nombre de quién quedaría el saldo; null si el pedido no tiene datos del cliente. */
  duenoNombre: string | null;
  puedeDejarseAFavor: boolean;
  saldoAFavor: number;
  /** false = falta la migración en ese ambiente: no se pregunta y el back lo deja como antes. */
  disponible: boolean;
}

@Injectable({ providedIn: 'root' })
export class DineroDevueltoService {
  private readonly base = `${environment.api_Url}/v1/dinero-devuelto`;

  constructor(private readonly http: HttpClient) {}

  delPedido(pedidoId: number): Observable<ResponseGeneric<DineroDelPedido>> {
    return this.http.get<ResponseGeneric<DineroDelPedido>>(`${this.base}/pedido/${pedidoId}`);
  }

  /** Lo mismo como promesa; si falla (sin permiso, sin red) da null y la cancelación sigue como antes. */
  delPedidoOSinDatos(pedidoId: number): Promise<DineroDelPedido | null> {
    return this.delPedido(pedidoId).toPromise()
      .then((respuesta) => respuesta?.data ?? null)
      .catch(() => null);
  }
}

/** Respuesta de {@link preguntarDestinoDelDinero}: `seguir = false` es que ya no quiso cancelar. */
export interface EleccionDelDinero {
  seguir: boolean;
  /** undefined = no había nada que elegir (el back decide: sin dinero no guarda nada). */
  destino?: DestinoDelDinero;
}

/**
 * Pregunta qué pasa con el dinero. Si no hay dinero en juego (o falta la migración), no pregunta nada.
 * Sin datos del cliente solo se puede regresar, así que solo se ofrece eso.
 */
export async function preguntarDestinoDelDinero(info: DineroDelPedido | null): Promise<EleccionDelDinero> {
  if (!info || !info.disponible || !(info.dineroAlCancelar > 0)) {
    return { seguir: true };
  }
  const monto = `$${info.dineroAlCancelar.toFixed(2)}`;
  const nombre = info.duenoNombre?.trim() ? escaparHtml(info.duenoNombre.trim()) : 'el cliente';

  if (!info.puedeDejarseAFavor) {
    const soloRegresar = await Swal.fire({
      title: `¿Le regresas ${monto} al cliente?`,
      html: `<p style="margin:0">Este pedido no tiene datos del cliente, así que el dinero no se puede dejar a su favor: solo se le regresa
             y queda como salida de dinero de hoy.</p>
             <p style="margin:8px 0 0;color:var(--app-text-muted,#6b7280)">Para dejárselo a favor, primero usa «👤 Agregar datos del cliente» en el detalle.</p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Regresarle ${monto}`,
      cancelButtonText: 'No cancelar'
    });
    return soloRegresar.isConfirmed ? { seguir: true, destino: 'REGRESARLO' } : { seguir: false };
  }

  const eleccion = await Swal.fire({
    title: `¿Qué pasa con los ${monto} que pagó?`,
    html: `<p style="margin:0"><b>Dejarlo a favor:</b> ${nombre} lo puede usar en su siguiente compra.</p>
           <p style="margin:8px 0 0"><b>Regresarlo:</b> se le da el dinero y queda como salida de dinero de hoy.</p>`,
    icon: 'question',
    showCancelButton: true,
    showDenyButton: true,
    confirmButtonText: `Dejarle ${monto} a favor`,
    denyButtonText: `Regresarle ${monto}`,
    cancelButtonText: 'No cancelar'
  });
  if (eleccion.isConfirmed) {
    return { seguir: true, destino: 'DEJARLO_A_FAVOR' };
  }
  if (eleccion.isDenied) {
    return { seguir: true, destino: 'REGRESARLO' };
  }
  return { seguir: false };
}
