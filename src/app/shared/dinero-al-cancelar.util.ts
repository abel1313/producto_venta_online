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
  /**
   * Lo que le sobra a un Apartado o Ir pagando al que se le bajó el total después de pagarlo (R-E1, 2026-12-18); 0 = nada.
   * Un back viejo no lo manda.
   */
  dineroDeMas?: number;
}

/** `GET /v1/dinero-devuelto/cliente-sin-registro/{id}` (R12, 2026-12-20): saldo de un cliente antes de que exista su pedido. */
export interface SaldoDelCliente {
  clienteSinRegistroId: number;
  nombre: string;
  saldoAFavor: number;
  disponible: boolean;
}

/** `POST /v1/dinero-devuelto/pedido/{id}/dinero-de-mas`. */
export interface DineroDeMasResuelto {
  pedidoId: number;
  monto: number;
  destino: DestinoDelDinero;
  /** Frase lista para mostrar («Se le regresaron $X…» o «Quedan $X a favor de…»). */
  mensaje: string;
  saldoAFavor: number | null;
}

@Injectable({ providedIn: 'root' })
export class DineroDevueltoService {
  private readonly base = `${environment.api_Url}/v1/dinero-devuelto`;

  constructor(private readonly http: HttpClient) {}

  delPedido(pedidoId: number): Observable<ResponseGeneric<DineroDelPedido>> {
    return this.http.get<ResponseGeneric<DineroDelPedido>>(`${this.base}/pedido/${pedidoId}`);
  }

  /** R-E1: regresar o dejar a favor el dinero de más de un pedido que se editó. */
  resolverDineroDeMas(pedidoId: number, destino: DestinoDelDinero): Observable<ResponseGeneric<DineroDeMasResuelto>> {
    return this.http.post<ResponseGeneric<DineroDeMasResuelto>>(`${this.base}/pedido/${pedidoId}/dinero-de-mas`, null,
      { params: { destinoDinero: destino } });
  }

  /** R12: el saldo de un cliente sin registro, para Venta directa. Si falla (sin permiso, back viejo) da null y no se ofrece. */
  delClienteSinRegistroOSinDatos(clienteSinRegistroId: number): Promise<SaldoDelCliente | null> {
    return this.http.get<ResponseGeneric<SaldoDelCliente>>(`${this.base}/cliente-sin-registro/${clienteSinRegistroId}`).toPromise()
      .then((respuesta) => respuesta?.data ?? null)
      .catch(() => null);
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

/**
 * R-E1 (2026-12-18): al editar un pedido ya pagado su total quedó abajo de lo que pagó el cliente. Pregunta qué se hace con
 * la diferencia. Con datos del cliente solo hay dos salidas (dejarlo a favor o regresarlo) y no se puede cerrar sin elegir,
 * porque si nadie elige el dinero queda a favor. Sin datos del cliente solo se puede regresar, o dejarlo para después
 * (queda el aviso en «Estado del pedido»). Regresa null si no se eligió nada.
 */
export async function preguntarDestinoDelDineroDeMas(info: DineroDelPedido): Promise<DestinoDelDinero | null> {
  const sobra = info.dineroDeMas ?? 0;
  if (!(sobra > 0)) {
    return null;
  }
  const monto = `$${sobra.toFixed(2)}`;
  const titulo = `Sobran ${monto} de lo que pagó el cliente`;

  if (!info.puedeDejarseAFavor) {
    const soloRegresar = await Swal.fire({
      title: titulo,
      html: `<p style="margin:0">El pedido ahora cuesta menos de lo que ya pagó. Como no tiene datos del cliente, el dinero no se puede
             dejar a su favor: solo se le regresa y queda como salida de dinero de hoy.</p>
             <p style="margin:8px 0 0;color:var(--app-text-muted,#6b7280)">Para dejárselo a favor, primero usa «👤 Agregar datos del cliente».</p>`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Regresarle ${monto}`,
      cancelButtonText: 'Decidir después'
    });
    return soloRegresar.isConfirmed ? 'REGRESARLO' : null;
  }

  const nombre = info.duenoNombre?.trim() ? escaparHtml(info.duenoNombre.trim()) : 'el cliente';
  const eleccion = await Swal.fire({
    title: titulo,
    html: `<p style="margin:0">El pedido ahora cuesta menos de lo que ya pagó.</p>
           <p style="margin:8px 0 0"><b>Dejarlo a favor:</b> ${nombre} lo puede usar en su siguiente compra.</p>
           <p style="margin:8px 0 0"><b>Regresarlo:</b> se le da el dinero y queda como salida de dinero de hoy.</p>`,
    icon: 'question',
    showDenyButton: true,
    allowOutsideClick: false,
    allowEscapeKey: false,
    confirmButtonText: `Dejarle ${monto} a favor`,
    denyButtonText: `Regresarle ${monto}`
  });
  if (eleccion.isDenied) {
    return 'REGRESARLO';
  }
  return 'DEJARLO_A_FAVOR';
}
