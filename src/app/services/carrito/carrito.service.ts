import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { IDetalleProducto } from 'src/app/models';
import { IProductoDTO } from 'src/app/productos/producto/models';

/**
 * @deprecated 2026-10-14 — el carrito de PRODUCTO BASE ya no se usa: solo se vende por artículos
 * (carrito de artículos: CarritoVarianteService). Se deja marcado para decidir más adelante si se
 * elimina; sigue enlazado en el login, la sesión, el navbar y varias rutas, así que quitarlo
 * requiere cuidado. Ver PENDIENTES_HOMOLOGACION_2026-10-14.md, sección G.
 */
@Injectable({
  providedIn: 'root'
})
export class CarritoService {

  public carritoDetalle = new BehaviorSubject<any[]>([]);
  carritoDetalle$ = this.carritoDetalle.asObservable();

  public carritoProducto = new BehaviorSubject<any[]>([]);
  carritoProducto$ = this.carritoProducto.asObservable();

  public carritoEliminarDetalle = new BehaviorSubject<any[]>([]);
  carritoEliminarDetalle$ = this.carritoEliminarDetalle.asObservable();


  constructor() {
    const guardado = localStorage.getItem('carritoDetalle');
    if (guardado) {
      this.carritoDetalle.next(JSON.parse(guardado));
    }

    this.carritoDetalle$.subscribe(detalle => {
      localStorage.setItem('carritoDetalle', JSON.stringify(detalle));
    });
  }

  private claveUnica(item: IDetalleProducto): string {
    return item.varianteId != null ? `v_${item.varianteId}` : item.codigoBarras;
  }

  agregarProducto(producto: IDetalleProducto): boolean {
    const actual = this.carritoDetalle.getValue();
    const clave = this.claveUnica(producto);
    const index = actual.findIndex(p => this.claveUnica(p) === clave);

    if (index !== -1) {
      if (actual[index].cantidad >= producto.stock) {
        return false;
      }
      actual[index].cantidad += 1;
      actual[index].total = actual[index].cantidad * actual[index].precioVenta;
    } else {
      if (producto.stock <= 0) {
        return false;
      }
      producto.cantidad = 1;
      producto.total = producto.precioVenta;
      actual.push(producto);
    }

    this.carritoDetalle.next([...actual]);
    return true;
  }

  eliminarProducto(producto: IDetalleProducto) {
    const actual = this.carritoDetalle.getValue();
    const clave = this.claveUnica(producto);
    const index = actual.findIndex(p => this.claveUnica(p) === clave);

    if (index !== -1) {
      if (actual[index].cantidad > 1) {
        actual[index].cantidad -= 1;
        actual[index].total = actual[index].cantidad * actual[index].precioVenta;
      } else {
        actual.splice(index, 1);
      }

      this.carritoDetalle.next([...actual]);
    }
  }

  limpiarCarrito() {
    this.carritoDetalle.next([]);
    localStorage.removeItem('carritoDetalle');
  }

  obtenerCarrito(): IDetalleProducto[] {
    return this.carritoDetalle.getValue();
  }


  /**
   * Otra pestaña vació el carrito: se vacía aquí también, pero solo si aquí todavía tenía algo.
   * Si ya estaba vacío no se escribe nada en el almacén: cada escritura avisa a las demás pestañas,
   * y escribir siempre hacía que dos pestañas se avisaran sin fin (una se quedaba congelada, 2026-12-22).
   */
  validarCarrito() {
    const guardado = localStorage.getItem('carritoDetalle');
    const vacioEnElAlmacen = !guardado || guardado === '[]';
    const aquiTodaviaTieneArticulos = this.carritoDetalle.getValue().length > 0;
    if (vacioEnElAlmacen && aquiTodaviaTieneArticulos) {
      this.limpiarCarrito();
    }
  }

}
