import { Injectable } from '@angular/core';
import type { DatosDelCliente } from './datos-cliente-form.util';
import { htmlTicketParaCorreo } from '../shared/ticket-correo.util';
import { CrudGenericService } from '../crud-generic.service';
import { IPedidos } from '../productos/producto/detalle-productos/models/pedidos.model';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { ResponseGeneric } from 'src/shared/generic-response.mode';
import { IPedidoGenerico } from './mis-pedidos/models/IPedidoGenerico.model';
import { IPageable } from './mis-pedidos/models/IPageable.mode';
import { IFiltrosPedidos, IPedidosEncontrados } from './mis-pedidos/models/filtros-pedidos.model';
import { PedidoDetalleResponse } from 'src/app/abonos/models/abono.model';
import {
  AgregarArticuloRequest,
  CambiarArticuloRequest,
  CambiarTipoPedidoRequest
} from './models/editar-pedido.model';
import { CorreccionDePrecioResponse, CorregirPrecioRequest, DevolucionResponse, DevolverArticulosRequest } from './models/devolucion.model';

@Injectable({
  providedIn: 'root'
})
export class PedidosService extends CrudGenericService<IPedidos> {

  constructor(http: HttpClient) {
    super(http, 'v1/pedidos')
  }

  getDataOnePedido(id: number, size: number, page: number): Observable<ResponseGeneric<IPageable<IPedidoGenerico[]>>> {
    return this.http.get<ResponseGeneric<IPageable<IPedidoGenerico[]>>>(`${this.url}/v1/pedidos/findPedido/${id}?size=${size}&page=${page}`);
  }
  getDataOnePedidoById(idPedido: number,idCliente: number, size: number, page: number): Observable<ResponseGeneric<IPageable<IPedidoGenerico[]>>> {
    return this.http.get<ResponseGeneric<IPageable<IPedidoGenerico[]>>>(`${this.url}/v1/pedidos/findPedido/${idPedido}/${idCliente}?size=${size}&page=${page}`);
  }

    // tiposPedido: filtro por tipo (APARTADO/FIADO) — param repetido `&tipoPedido=X&tipoPedido=Y`,
    // convención Spring @RequestParam List<String>. ⚠️ Pendiente de confirmar con el back si
    // este endpoint ya lo soporta (consulta anotada en el repo compartido, 2026-07-24).
    buscarPedidoPorCliente(buscar: string, size: number, page: number, lugarEntregaId?: number | null, tiposPedido?: string[], estadosPedido?: string[]): Observable<ResponseGeneric<IPageable<IPedidoGenerico[]>>> {
    const queryBuscar = buscar ? `&buscar=${encodeURIComponent(buscar)}` : '';
    const queryLugar  = lugarEntregaId ? `&lugarEntregaId=${lugarEntregaId}` : '';
    const queryTipo   = (tiposPedido ?? []).map(t => `&tipoPedido=${encodeURIComponent(t)}`).join('');
    // Repetible, OR entre valores (PAGADO/CANCELADO), AND contra tipo/lugar — confirmado con el back.
    const queryEstado = (estadosPedido ?? []).map(e => `&estadoPedido=${encodeURIComponent(e)}`).join('');
    return this.http.get<ResponseGeneric<IPageable<IPedidoGenerico[]>>>(`${this.url}/v1/pedidos/buscarClientePedido?size=${size}&page=${page}${queryBuscar}${queryLugar}${queryTipo}${queryEstado}`);
  }

  /**
   * La lista del administrador con todos los filtros (back GET /v1/pedidos/buscar, 2026-10-06).
   * Las listas van repetidas (`estado=A&estado=B`); lo vacío no se manda.
   */
  buscarPedidosAdmin(buscar: string, f: IFiltrosPedidos, pagina: number, tamano: number): Observable<ResponseGeneric<IPedidosEncontrados>> {
    let params = new HttpParams().set('pagina', String(pagina)).set('tamano', String(tamano)).set('orden', f.orden);
    if (buscar) params = params.set('buscar', buscar);
    f.formas.forEach(v => params = params.append('formaCobro', v));
    f.estados.forEach(v => params = params.append('estado', v));
    f.dinero.forEach(v => params = params.append('dinero', v));
    if (f.totalDesde != null) params = params.set('totalDesde', String(f.totalDesde));
    if (f.totalHasta != null) params = params.set('totalHasta', String(f.totalHasta));
    if (f.registroDesde) params = params.set('registroDesde', f.registroDesde);
    if (f.registroHasta) params = params.set('registroHasta', f.registroHasta);
    if (f.entrega) params = params.set('entrega', f.entrega);
    if (f.lugarEntregaId) params = params.set('lugarEntregaId', String(f.lugarEntregaId));
    if (f.modoEntrega) params = params.set('modoEntrega', f.modoEntrega);
    if (f.unidos) params = params.set('unidos', f.unidos);
    if (f.soloRamos) params = params.set('soloRamos', 'true');
    if (f.soloConPromocion) params = params.set('soloConPromocion', 'true');
    return this.http.get<ResponseGeneric<IPedidosEncontrados>>(`${this.url}/v1/pedidos/buscar`, { params });
  }

  /** Cuántos pedidos atrasados hay para el aviso ⏰ (back GET /v1/pedidos/atrasados/conteo, 2026-12-17). */
  contarAtrasados(): Observable<ResponseGeneric<{ cantidad: number }>> {
    return this.http.get<ResponseGeneric<{ cantidad: number }>>(`${this.url}/v1/pedidos/atrasados/conteo`);
  }

    updateService(id:number,data: IPedidoGenerico): Observable<ResponseGeneric<IPedidoGenerico>> {
      return this.http.put<ResponseGeneric<IPedidoGenerico>>(`${this.url}/v1/pedidos/confirmar/${id}`, data);
    }

    /** `detalleId` = la línea exacta; sin él, el back quita la primera línea de ese modelo. */
    eliminarDetalle(pedidoId: number, productoId: number, detalleId?: number, cantidad: number = 1): Observable<ResponseGeneric<string>> {
      const linea = detalleId != null ? `&detalleId=${detalleId}` : '';
      return this.http.delete<ResponseGeneric<string>>(`${this.url}/v1/pedidos/${pedidoId}/detalle/${productoId}?cantidad=${cantidad}${linea}`);
    }

    /** `destinoDinero` (R-D1): qué pasa con lo que ya pagó el cliente; sin él, el back lo deja a su favor. */
    cancelarConMotivo(id: number, motivo: string, destinoDinero?: string): Observable<any> {
      const destino = destinoDinero ? `&destinoDinero=${encodeURIComponent(destinoDinero)}` : '';
      return this.http.delete<any>(`${this.url}/v1/pedidos/delete/${id}?motivo=${encodeURIComponent(motivo)}${destino}`);
    }

    /** 📦 Entregar: el cliente ya se lo llevó (si está unido, todo el grupo). Dominio entrega. */
    entregar(pedidoId: number): Observable<ResponseGeneric<{ pedidos: number[]; entregado: boolean }>> {
      return this.http.post<ResponseGeneric<{ pedidos: number[]; entregado: boolean }>>(`${this.url}/v1/pedidos/${pedidoId}/entrega`, {});
    }

    /** Regresa a "Falta entregar" (se marcó por error). Solo con la acción regresar-entrega. */
    regresarEntrega(pedidoId: number): Observable<ResponseGeneric<{ pedidos: number[]; entregado: boolean }>> {
      return this.http.delete<ResponseGeneric<{ pedidos: number[]; entregado: boolean }>>(`${this.url}/v1/pedidos/${pedidoId}/entrega`);
    }

    getDetallePedido(pedidoId: number): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.get<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/detalle`);
    }

    // Editar nombreReceptor/direccionEntrega/fechaEntrega/observaciones después de creado el
    // pedido — todos los campos opcionales, solo se actualiza lo que se mande (null = no
    // tocar). No requiere ser admin. El back rechaza si el pedido está "cancelado".
    actualizarEntrega(pedidoId: number, body: {
      nombreReceptor?: string;
      direccionEntrega?: string;
      fechaEntrega?: string;
      observaciones?: string;
      lugarEntregaId?: number;
      urlFacebook?: string;
      // Ubicación exacta de la casa del cliente (2026-08-22) — distinto de LugarEntrega,
      // que es la zona/pueblo. `null` en cualquiera de los 3 = no se toca lo ya guardado;
      // el back todavía no soporta "borrar" latitud/longitud una vez capturadas.
      latitud?: number;
      longitud?: number;
      referencias?: string;
    }): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.put<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/entrega`, body);
    }

    reenviarComprobante(pedidoId: number, body: { correo: string; ticketHtml: string }): Observable<any> {
      // El ticket de la impresora usa clases CSS que un correo no tiene: se rehace con estilos en línea y los colores de la marca.
      return this.http.post<any>(`${this.url}/v1/pedidos/${pedidoId}/notificar`, { ...body, ticketHtml: htmlTicketParaCorreo(body.ticketHtml) });
    }

    // ── Editar un pedido ya creado (back 2026-09-22) ────────────────────────────────
    // Los 4 van detrás de permisos configurables: sin la migración corrida dan 403 a todos,
    // admin incluido, y después de correrla hay que volver a entrar (los permisos viajan
    // dentro del JWT).

    /**
     * Cambia la forma de cobro de un pedido ya creado (Normal / Apartado / Ir pagando).
     *
     * Si el cliente paga en el momento, el back registra el abono ANTES de cambiar el tipo
     * — por eso `montoCobrado` y `descripcion` van en el mismo request y no en dos llamadas.
     */
    /** Un contado cobrado por error regresa a «Falta pagar» y «Falta entregar» (solo admin). El motivo es obligatorio. */
    regresarContadoAFaltaPagar(pedidoId: number, motivo: string): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.put<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/regresar-a-falta-pagar`, { motivo });
    }

    cambiarTipoPedido(pedidoId: number, body: CambiarTipoPedidoRequest): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.put<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/tipo`, body);
    }

    /** Agrega un artículo al pedido, a precio de catálogo. */
    agregarArticulo(pedidoId: number, body: AgregarArticuloRequest): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.post<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/articulos`, body);
    }

    /**
     * Cambia una línea por otro artículo.
     *
     * ⚠️ Puede contestar **409** cuando el artículo nuevo rompe un combo de promoción. Eso NO
     * es un error: el body trae las dos salidas y hay que preguntarle al usuario cuál quiere,
     * para después reenviar el mismo request con `modo`.
     */
    cambiarArticulo(pedidoId: number, detalleId: number, body: CambiarArticuloRequest): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.put<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/articulos/${detalleId}`, body);
    }

    /** Pasa un artículo (o parte de sus piezas) a OTRO cliente en un pedido nuevo (administrador). Los abonos se quedan en este pedido. */
    pasarArticuloACliente(pedidoId: number, detalleId: number,
                          body: { cantidad?: number; clienteId?: number; clienteSinRegistroId?: number }): Observable<ResponseGeneric<{ pedidoNuevoId: number }>> {
      return this.http.post<ResponseGeneric<{ pedidoNuevoId: number }>>(`${this.url}/v1/pedidos/${pedidoId}/articulos/${detalleId}/pasar-a-cliente`, body);
    }

    /** Agrega los datos del cliente a un pedido que no los tiene (administrador): crea el cliente sin registro y lo liga al pedido. */
    agregarDatosCliente(pedidoId: number, datos: DatosDelCliente): Observable<ResponseGeneric<unknown>> {
      return this.http.post<ResponseGeneric<unknown>>(`${this.url}/v1/pedidos/${pedidoId}/datos-cliente`, datos);
    }

    /** Corrige los datos del cliente (sin registro) de un pedido (administrador). */
    editarDatosCliente(pedidoId: number, datos: DatosDelCliente): Observable<ResponseGeneric<unknown>> {
      return this.http.put<ResponseGeneric<unknown>>(`${this.url}/v1/pedidos/${pedidoId}/datos-cliente`, datos);
    }

    /** Elige cuál dato se muestra del pedido: el del cliente o el de quien recibe (administrador). */
    cambiarDatosVisibles(pedidoId: number, mostrar: 'CLIENTE' | 'RECEPTOR'): Observable<ResponseGeneric<unknown>> {
      return this.http.put<ResponseGeneric<unknown>>(`${this.url}/v1/pedidos/${pedidoId}/datos-visibles`, { mostrar });
    }

    /** Cambia SOLO el precio de una línea (administrador): el artículo y la cantidad no cambian y el total del pedido se recalcula. */
    cambiarPrecioArticulo(pedidoId: number, detalleId: number, precioUnitario: number): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.put<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/articulos/${detalleId}/precio`, { precioUnitario });
    }

    /** Quita una promoción completa del pedido — todas sus líneas de una vez. */
    quitarPromocion(pedidoId: number, promocionId: number): Observable<ResponseGeneric<PedidoDetalleResponse>> {
      return this.http.delete<ResponseGeneric<PedidoDetalleResponse>>(`${this.url}/v1/pedidos/${pedidoId}/promociones/${promocionId}`);
    }

    /** R-G2: devuelve piezas de un pedido ya cobrado. Las buenas regresan al stock y las dañadas quedan como pérdida. */
    devolverArticulos(pedidoId: number, peticion: DevolverArticulosRequest): Observable<ResponseGeneric<DevolucionResponse>> {
      return this.http.post<ResponseGeneric<DevolucionResponse>>(`${this.url}/v1/devoluciones/pedido/${pedidoId}`, peticion);
    }

    /** Baja el precio de una línea de un pedido ya cobrado y dice qué pasó con la diferencia (2026-12-22). */
    corregirPrecioCobrado(pedidoId: number, peticion: CorregirPrecioRequest): Observable<ResponseGeneric<CorreccionDePrecioResponse>> {
      return this.http.post<ResponseGeneric<CorreccionDePrecioResponse>>(`${this.url}/v1/devoluciones/pedido/${pedidoId}/corregir-precio`, peticion);
    }
}
