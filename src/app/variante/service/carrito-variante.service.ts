import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { IDetalleVariante } from '../models/detalle-variante.model';
import { IVarianteResumen } from '../models/variante.model';
import { IItemPromoCarrito, IPromocion } from 'src/app/promociones/models/promocion.model';
import { AuthenticateService } from 'src/app/auth.service';
import { subTotalDeLinea } from '../models/partes-de-linea';

const LS_KEY = 'carritoVariante';
/**
 * '1' mientras todo lo que hay en el carrito se agregó SIN sesión; '0' en cuanto algo se agrega con sesión.
 * Al entrar se conserva solo el carrito armado sin sesión (QA 2026-12-12): un visitante que armó su
 * carrito, se registró o entró, ya no lo pierde. Un carrito de otra cuenta se sigue tirando al entrar.
 */
const LS_KEY_ARMADO_SIN_SESION = 'carritoVariante.armadoSinSesion';

@Injectable({ providedIn: 'root' })
export class CarritoVarianteService {

  constructor(private readonly sesionActual: AuthenticateService) {}

  // ── Variantes (con localStorage) ────────────────────────────────────
  private _carrito = new BehaviorSubject<IDetalleVariante[]>(this.leerStorage());
  carrito$ = this._carrito.asObservable();

  // ── Promociones (solo en memoria — sin localStorage) ─────────────────
  private _promos = new BehaviorSubject<IItemPromoCarrito[]>([]);
  promos$ = this._promos.asObservable();

  // ── Total combinado (variantes + combos) ─────────────────────────────
  get total(): number {
    const v = this._carrito.getValue().reduce((s, i) => s + i.cantidad, 0);
    const p = this._promos.getValue().reduce((s, i) => s + i.cantidadCombos, 0);
    return v + p;
  }

  // ── Variantes ─────────────────────────────────────────────────────────

  /**
   * Entra al precio al que se vende el artículo (`v.precio`): el normal, o el descuento si el admin
   * activó "Precio descuento" en el 💲 de la card; en ese caso la línea arranca con "Usar" marcado
   * y desmarcarlo cobra el normal solo en esta venta.
   *
   * El monto del descuento no llega en la lista (R9): si el admin lo quiere aplicar a una línea,
   * la pantalla se lo pide al back y llama a aplicarOtroPrecio().
   */
  agregar(v: IVarianteResumen): boolean {
    const actual = this._carrito.getValue();
    const idx = actual.findIndex(i => i.varianteId === v.id);

    if (idx !== -1) {
      if (actual[idx].cantidad >= (v.stock ?? 0)) return false;
      actual[idx].cantidad += 1;
      actual[idx].subTotal = subTotalDeLinea(actual[idx]);
    } else {
      if ((v.stock ?? 0) <= 0) return false;
      const precio = v.precio ?? 0;
      actual.push({
        varianteId:   v.id,
        nombreProducto: v.nombreProducto ?? null,
        productoId:   v.productoId ?? null,
        talla:        v.talla,
        color:        v.color,
        marca:        v.marca,
        presentacion: v.presentacion,
        stock:        v.stock ?? 0,
        precio,
        // Al cliente no le llega precioNormal: para él el precio de la card es el único.
        precioNormal: v.precioNormal ?? precio,
        usaOtroPrecio: !!v.usarDescuento,
        cantidad:     1,
        subTotal:     precio,
        imagenBase64: v.imagenBase64,
        imagenUrl:    v.imagenUrl,
        codigoBarras: v.codigoBarras
      });
    }

    this.emitir([...actual]);
    return true;
  }

  /**
   * El admin le cambió el precio al artículo con 💲 y ya estaba en el carrito: la línea toma el
   * precio nuevo y lo que eligió en la card ("Precio venta" o "Precio descuento").
   */
  actualizarPrecios(varianteId: number, precioNormal: number, precioACobrar: number, usarDescuento: boolean): void {
    const actual = this._carrito.getValue();
    const item = actual.find(i => i.varianteId === varianteId);
    if (!item) return;
    item.precioNormal  = precioNormal;
    item.usaOtroPrecio = usarDescuento;
    item.precio        = precioACobrar;
    item.subTotal      = subTotalDeLinea(item);
    this.emitir([...actual]);
  }

  /** Cobra la línea con el descuento que la pantalla acaba de pedirle al back. */
  aplicarOtroPrecio(varianteId: number, descuento: number): void {
    const actual = this._carrito.getValue();
    const item = actual.find(i => i.varianteId === varianteId);
    if (!item || !(descuento > 0)) return;
    item.precio        = descuento;
    item.usaOtroPrecio = true;
    item.piezasConOtroPrecio = undefined;   // al marcar "Usar", todas; el admin puede bajar el número
    item.subTotal      = subTotalDeLinea(item);
    this.emitir([...actual]);
  }

  /** Regresa la línea a su precio normal, solo en esta venta. */
  quitarOtroPrecio(varianteId: number): void {
    const actual = this._carrito.getValue();
    const item = actual.find(i => i.varianteId === varianteId);
    if (!item) return;
    item.precio        = item.precioNormal ?? item.precio;
    item.usaOtroPrecio = false;
    item.piezasConOtroPrecio = undefined;
    item.subTotal      = subTotalDeLinea(item);
    this.emitir([...actual]);
  }

  /**
   * Hotfix 2026-12-16: con "Usar" marcado, cuántas piezas de la línea llevan el descuento (de 1 a
   * la cantidad); las demás se cobran al normal. Para quitarlo a todas se desmarca "Usar".
   */
  cambiarPiezasConOtroPrecio(varianteId: number, piezas: number): void {
    const actual = this._carrito.getValue();
    const item = actual.find(i => i.varianteId === varianteId);
    if (!item || !item.usaOtroPrecio || !Number.isInteger(piezas)) return;
    const acotadas = Math.max(1, Math.min(piezas, item.cantidad));
    item.piezasConOtroPrecio = acotadas === item.cantidad ? undefined : acotadas;
    item.subTotal = subTotalDeLinea(item);
    this.emitir([...actual]);
  }

  eliminar(varianteId: number): void {
    const actual = this._carrito.getValue();
    const idx = actual.findIndex(i => i.varianteId === varianteId);
    if (idx === -1) return;

    if (actual[idx].cantidad > 1) {
      actual[idx].cantidad -= 1;
      const elegidas = actual[idx].piezasConOtroPrecio;
      if (elegidas != null && elegidas > actual[idx].cantidad) actual[idx].piezasConOtroPrecio = actual[idx].cantidad;
      actual[idx].subTotal = subTotalDeLinea(actual[idx]);
    } else {
      actual.splice(idx, 1);
    }
    this.emitir([...actual]);
  }

  /**
   * Carritos guardados (2026-12-22): deja en el carrito solo estos artículos. Con [] lo vacía al
   * guardarlo; al retomar uno, carga sus líneas. Los combos no se tocan.
   */
  reemplazarArticulos(items: IDetalleVariante[]): void {
    this.emitir(items.map(item => ({ ...item, subTotal: subTotalDeLinea(item) })));
  }

  obtener(): IDetalleVariante[] {
    return this._carrito.getValue();
  }

  estaEnCarrito(varianteId: number): boolean {
    return this._carrito.getValue().some(i => i.varianteId === varianteId);
  }

  cantidadEnCarrito(varianteId: number): number {
    return this._carrito.getValue().find(i => i.varianteId === varianteId)?.cantidad ?? 0;
  }

  // ── Promociones ───────────────────────────────────────────────────────

  agregarPromo(promo: IPromocion, cantidad: number): void {
    const actual = this._promos.getValue();
    const idx = actual.findIndex(p => p.promocionId === promo.id);
    const precioTotal = (promo.detalles ?? []).reduce((s, d) => s + d.precioEnPromocion * d.cantidad, 0);

    if (idx !== -1) {
      const nuevaCantidad = actual[idx].cantidadCombos + cantidad;
      const limite = promo.instanciasDisponibles ?? 999;
      actual[idx].cantidadCombos = Math.min(nuevaCantidad, limite);
    } else {
      actual.push({
        promocionId:            promo.id,
        descripcion:            promo.descripcion,
        cantidadCombos:         Math.min(cantidad, promo.instanciasDisponibles ?? 999),
        instanciasDisponibles:  promo.instanciasDisponibles ?? 0,
        precioTotal,
        detalles:               promo.detalles ?? []
      });
    }
    this._promos.next([...actual]);
  }

  eliminarPromo(promocionId: number): void {
    const actual = this._promos.getValue();
    const idx = actual.findIndex(p => p.promocionId === promocionId);
    if (idx === -1) return;

    if (actual[idx].cantidadCombos > 1) {
      actual[idx].cantidadCombos -= 1;
    } else {
      actual.splice(idx, 1);
    }
    this._promos.next([...actual]);
  }

  quitarPromo(promocionId: number): void {
    this._promos.next(this._promos.getValue().filter(p => p.promocionId !== promocionId));
  }

  obtenerPromos(): IItemPromoCarrito[] {
    return this._promos.getValue();
  }

  tienePromos(): boolean {
    return this._promos.getValue().length > 0;
  }

  cantidadPromoEnCarrito(promocionId: number): number {
    return this._promos.getValue().find(p => p.promocionId === promocionId)?.cantidadCombos ?? 0;
  }

  limpiarPromos(): void {
    this._promos.next([]);
  }

  // ── Global ────────────────────────────────────────────────────────────

  limpiar(): void {
    this._carrito.next([]);
    localStorage.removeItem(LS_KEY);
    localStorage.removeItem(LS_KEY_ARMADO_SIN_SESION);
    this._promos.next([]);
  }

  /**
   * Al iniciar sesión: si el carrito se armó sin sesión se queda (es del visitante que acaba de
   * entrar); si no, se vacía, porque puede ser de otra cuenta que usó este navegador.
   */
  limpiarAlEntrar(): void {
    const armadoSinSesion = localStorage.getItem(LS_KEY_ARMADO_SIN_SESION) === '1';
    if (armadoSinSesion && this._carrito.getValue().length) {
      localStorage.setItem(LS_KEY_ARMADO_SIN_SESION, '0');
      return;
    }
    this.limpiar();
  }

  // En localStorage solo va lo que se ve en la tabla: si la línea usa el descuento, ese precio ya
  // está a la vista. El descuento sin aplicar nunca pasa por aquí (R9).
  private emitir(items: IDetalleVariante[]): void {
    this._carrito.next(items);
    localStorage.setItem(LS_KEY, JSON.stringify(items));
    if (this.sesionActual.getAccessToken()) {
      localStorage.setItem(LS_KEY_ARMADO_SIN_SESION, '0');
    } else if (localStorage.getItem(LS_KEY_ARMADO_SIN_SESION) !== '0') {
      localStorage.setItem(LS_KEY_ARMADO_SIN_SESION, '1');
    }
  }

  private leerStorage(): IDetalleVariante[] {
    try {
      // Carritos guardados antes de R9 traían precioOtro: se tira al leerlos.
      const items: (IDetalleVariante & { precioOtro?: unknown })[] = JSON.parse(localStorage.getItem(LS_KEY) ?? '[]');
      return items.map(({ precioOtro, ...resto }) => ({
        ...resto,
        usaOtroPrecio: resto.usaOtroPrecio ?? (resto.precioNormal != null && resto.precio < resto.precioNormal)
      }));
    } catch { return []; }
  }
}
