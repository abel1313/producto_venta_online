import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter } from 'rxjs/operators';
import { AuthService } from 'src/app/auth/auth.service';
import { ClienteService } from 'src/app/clietes/cliente.service';
import { IClienteBusquedaDto } from 'src/app/productos/producto/detalle-productos/models/pedidos.model';
import { onImagenError } from 'src/app/shared/imagen-placeholder';
import Swal from 'sweetalert2';
import { PedidosService } from 'src/app/pedidos/pedidos.service';
import { preguntarYEntregar } from 'src/app/pedidos/entrega/entrega';
import { IDetalleVariante } from '../models/detalle-variante.model';
import { IParteDeLinea, partesDeLinea, piezasConOtroPrecio } from '../models/partes-de-linea';
import { IPedidoVarianteDTO } from '../models/pedido-variante.model';
import { CarritoVarianteService } from '../service/carrito-variante.service';
import { IItemPromoCarrito } from 'src/app/promociones/models/promocion.model';
import { VarianteService } from '../service/variante.service';
import { UsuarioService } from 'src/app/shared/usuario.service';
import { LugarEntregaService } from 'src/app/lugares-entrega/service/lugar-entrega.service';
import { ILugarEntrega } from 'src/app/lugares-entrega/models/lugar-entrega.model';

import { hoyIso, hoyMasDiasIso } from '../../shared/fecha.util';
import { escaparHtml } from 'src/app/shared/escapar-html.util';
import { PrecioCantidadService } from 'src/app/precio-cantidad/precio-cantidad.service';
/** El pago con tarjeta / meses sin intereses para el cliente (carrito y Mis pedidos) se apaga por ahora: solo el administrador (pedido del dueño 2026-11-04). */
const PAGO_EN_LINEA_PARA_CLIENTES = false;

@Component({
  selector: 'app-venta-variante',
  templateUrl: './venta-variante.component.html',
  styleUrls: ['./venta-variante.component.scss']
})
export class VentaVarianteComponent implements OnInit, OnDestroy {

  // ── Carrito ────────────────────────────────────────────────────────
  carrito: IDetalleVariante[] = [];
  promos:  IItemPromoCarrito[] = [];
  totalUnidades = 0;
  totalImporte  = 0;

  // ── Tipo de pedido (admin) ─────────────────────────────────────────
  tipoPedido: 'NORMAL' | 'APARTADO' | 'FIADO' = 'NORMAL';

  get tienePromos(): boolean { return this.promos.length > 0; }

  // ── Búsqueda de clientes (admin) ───────────────────────────────────
  isAdminUser = false;
  idUsuario   = 0;
  nombreBusqueda    = '';
  clientes: IClienteBusquedaDto[] = [];
  totalClientes     = 0;
  pageClientes      = 0;
  sizeClientes      = 10;
  cargandoClientes  = false;
  busquedaIniciada  = false;
  clienteSeleccionado: IClienteBusquedaDto | null = null;

  private inputBusqueda$ = new Subject<string>();
  private subBusqueda!: Subscription;

  constructor(
    private readonly carritoService: CarritoVarianteService,
    private readonly varianteService: VarianteService,
    private readonly authService: AuthService,
    private readonly clienteService: ClienteService,
    private readonly router: Router,
    private readonly usuarioService: UsuarioService,
    private readonly lugarEntregaService: LugarEntregaService,
    private readonly pedidosService: PedidosService,
    private readonly precioCantidad: PrecioCantidadService
  ) {}

  lugares: ILugarEntrega[] = [];
  lugarEntregaId: number | null = null;

  // Fecha de recogida (2026-09-04) — solo aplica cuando el lugar elegido es "recoger en tienda"
  // (ver `lugarEsRecogerEnTienda`). Opcional: si el cliente no elige nada, el back la deja en
  // hoy+3 días solo. `min`/`max` acotan el <input type="date"> al mismo rango que valida el back.
  fechaRecogida: string | null = null;
  readonly minFechaRecogida = hoyIso();
  readonly maxFechaRecogida = hoyMasDiasIso(3);

  get lugarEsRecogerEnTienda(): boolean {
    return !!this.lugares.find(l => l.id === this.lugarEntregaId)?.esRecogerEnTienda;
  }

  // Link de Google Maps hacia el local -- usa el centro que el admin ya marcó para la fila
  // "recoger en tienda" en el catálogo (Lugares de entrega). Sin centro marcado ahí, no hay
  // nada que mostrar (el botón simplemente no aparece, ver *ngIf en el HTML).
  get linkComoLlegarLocal(): string | null {
    const local = this.lugares.find(l => l.id === this.lugarEntregaId);
    if (!local || local.latitud == null || local.longitud == null) return null;
    return `https://www.google.com/maps/dir/?api=1&destination=${local.latitud},${local.longitud}`;
  }


  // El png de reemplazo no existía: cada fallo encadenaba otro y no paraba. Ver imagen-placeholder.
  onImgError = onImagenError;

  ngOnInit(): void {
    this.authService.userRoles$.subscribe(roles => {
      this.isAdminUser = roles.includes('ROLE_ADMIN');
    });
    this.authService.userId$.subscribe(id => {
      const recienEntro = !this.idUsuario && !!id;
      this.idUsuario = id;
      // Sin sesión no se piden los precios de grupo; en cuanto hay sesión se piden.
      if (recienEntro) this.actualizarPreciosDeGrupo();
    });

    this.lugarEntregaService.getAll().subscribe({
      next: data => {
        this.lugares = data;
        // "Recoger en tienda" es el default implícito de siempre (nunca especificar lugar ya se
        // trataba como recoger en el local) — ahora que existe una fila explícita para eso, se
        // preselecciona sola en vez de dejar "Sin especificar".
        if (this.lugarEntregaId == null) {
          this.lugarEntregaId = data.find(l => l.esRecogerEnTienda)?.id ?? null;
        }
      },
      error: () => {}
    });

    this.carritoService.carrito$.subscribe(items => {
      this.carrito = items;
      this.recalcularTotales();
      this.actualizarPreciosDeGrupo();
    });
    this.carritoService.promos$.subscribe(promos => {
      this.promos = promos;
      this.recalcularTotales();
    });

    this.subBusqueda = this.inputBusqueda$.pipe(
      filter(v => v.trim().length >= 3),
      debounceTime(400),
      distinctUntilChanged()
    ).subscribe(() => {
      this.busquedaIniciada = true;
      this.pageClientes = 0;
      this.cargarClientes();
    });
  }

  ngOnDestroy(): void {
    this.subBusqueda?.unsubscribe();
    this.otroPrecioVisible.clear();
  }

  // ── Precio por cantidad (grupos de precio) ─────────────────────────
  // El back dice a qué productos del carrito les toca su precio de grupo (las piezas se suman dentro del grupo) y ESE cálculo es el que
  // cuenta al guardar el pedido. Gana el precio más bajo: el de grupo solo se usa si es menor al de la línea.

  /** Lo que cuesta cada pieza de la línea: el de grupo si le toca y es menor, si no el precio de la línea. */
  precioUnitarioDe(i: IDetalleVariante): number {
    return i.precioGrupo != null && i.precioGrupo < i.precio ? i.precioGrupo : i.precio;
  }

  conPrecioDeGrupo(i: IDetalleVariante): boolean {
    return i.precioGrupo != null && i.precioGrupo < i.precio;
  }

  /** Lo que cuesta cada pieza de una parte de la línea: el de grupo si le toca y es menor. */
  private precioDeParte(i: IDetalleVariante, parte: IParteDeLinea): number {
    return i.precioGrupo != null && i.precioGrupo < parte.precio ? i.precioGrupo : parte.precio;
  }

  /** Hotfix 2026-12-16: la línea puede llevar el descuento solo en algunas piezas; se suma por partes. */
  subTotalDe(i: IDetalleVariante): number {
    return partesDeLinea(i).reduce((suma, parte) => suma + this.precioDeParte(i, parte) * parte.cantidad, 0);
  }

  /** true = la línea lleva unas piezas con descuento y otras al normal. */
  lineaPartida(i: IDetalleVariante): boolean {
    return partesDeLinea(i).length > 1;
  }

  /** «1 × $320.00 + 1 × $350.00» para la columna Precio/pza de una línea partida. */
  textoDePartes(i: IDetalleVariante): string {
    return partesDeLinea(i).map(parte => `${parte.cantidad} × $${this.precioDeParte(i, parte).toFixed(2)}`).join(' + ');
  }

  piezasConOtro(i: IDetalleVariante): number {
    return piezasConOtroPrecio(i);
  }

  /** Sube o baja cuántas piezas de la línea llevan el descuento (mínimo 1; para ninguna, se quita "Usar"). */
  cambiarPiezasConOtro(i: IDetalleVariante, cambio: number): void {
    this.carritoService.cambiarPiezasConOtroPrecio(i.varianteId, piezasConOtroPrecio(i) + cambio);
  }

  /** Lo que ahorra el carrito por precio de grupo. */
  ahorroGrupos = 0;
  private consultaPrecios = 0;

  private actualizarPreciosDeGrupo(): void {
    const consulta = ++this.consultaPrecios;
    // QA 2026-12-12: el cálculo del precio de grupo pide sesión en el back. Sin sesión respondía 401
    // y la app sacaba al visitante al login sin decir por qué, antes de que viera el aviso de
    // «Para generar un pedido es necesario registrarse». Sin sesión el carrito usa el precio normal.
    if (!this.idUsuario) return;
    const porProducto = new Map<number, number>();
    this.carrito.forEach(i => {
      const p = i.productoId ?? 0;
      if (p > 0) porProducto.set(p, (porProducto.get(p) ?? 0) + i.cantidad);
    });
    this.precioCantidad.calcular([...porProducto].map(([productoId, cantidad]) => ({ productoId, cantidad }))).subscribe(precios => {
      if (consulta !== this.consultaPrecios) return;   // llegó una respuesta vieja: ya hay otra consulta en camino
      const porId = new Map(precios.map(p => [p.productoId, p]));
      this.carrito.forEach(i => {
        const g = porId.get(i.productoId ?? 0);
        i.precioGrupo = g ? g.precioPromocion : null;
        i.grupoNombre = g ? g.grupo : null;
      });
      this.recalcularTotales();
    });
  }

  private recalcularTotales(): void {
    const unidadesV = this.carrito.reduce((s, i) => s + i.cantidad, 0);
    const unidadesP = this.promos.reduce((s, p) => s + p.cantidadCombos, 0);
    this.totalUnidades = unidadesV + unidadesP;
    this.ahorroGrupos = +this.carrito.reduce((s, i) =>
      s + partesDeLinea(i).reduce((a, parte) => a + (parte.precio - this.precioDeParte(i, parte)) * parte.cantidad, 0), 0).toFixed(2);
    const importeV = this.carrito.reduce((s, i) => s + this.subTotalDe(i), 0);
    const importeP = this.promos.reduce((s, p) => s + p.precioTotal * p.cantidadCombos, 0);
    this.totalImporte = importeV + importeP;
  }

  // ── Carrito ────────────────────────────────────────────────────────

  quitarUna(item: IDetalleVariante): void {
    this.carritoService.eliminar(item.varianteId);
  }

  // ── Otro precio (admin) ────────────────────────────────────────────
  // El descuento no se aplica solo: el admin lo elige por artículo. El monto no llega con la
  // lista (R9): 👁 lo pide al back para esa línea y 🙈 lo borra de la página; "Usar" lo pide al
  // marcarse. Así solo existe en el navegador el descuento que el admin destapó.

  /** Montos destapados: varianteId → descuento (0 = no tiene). Se borra al tapar o al salir. */
  otroPrecioVisible = new Map<number, number>();
  consultandoOtroPrecio = new Set<number>();

  textoOtroPrecio(item: IDetalleVariante): string {
    if (!this.otroPrecioVisible.has(item.varianteId)) return '$ ••••';
    const monto = this.otroPrecioVisible.get(item.varianteId)!;
    return monto > 0 ? `$${monto.toFixed(2)}` : 'Sin descuento';
  }

  verOtroPrecio(item: IDetalleVariante): void {
    const id = item.varianteId;
    if (this.otroPrecioVisible.delete(id)) return;
    this.pedirDescuento(id, monto => this.otroPrecioVisible.set(id, monto));
  }

  alternarOtroPrecio(item: IDetalleVariante, event: Event): void {
    const check = event.target as HTMLInputElement;
    if (!check.checked) {
      this.carritoService.quitarOtroPrecio(item.varianteId);
      return;
    }
    // La casilla se queda marcada mientras el back contesta; se desmarca sola si no hay descuento.
    this.pedirDescuento(item.varianteId, monto => {
      if (monto > 0) {
        this.carritoService.aplicarOtroPrecio(item.varianteId, monto);
      } else {
        check.checked = false;
        Swal.fire({ icon: 'info', title: 'Este artículo no tiene precio con descuento', timer: 1800, showConfirmButton: false });
      }
    }, () => { check.checked = false; });
  }

  private pedirDescuento(varianteId: number, usar: (monto: number) => void, siFalla?: () => void): void {
    this.consultandoOtroPrecio.add(varianteId);
    this.varianteService.descuentoArticulo(varianteId).subscribe({
      next: d => {
        this.consultandoOtroPrecio.delete(varianteId);
        usar(d.tieneDescuento ? d.precioRebaja : 0);
      },
      error: err => {
        this.consultandoOtroPrecio.delete(varianteId);
        siFalla?.();
        Swal.fire({ icon: 'error', title: 'No se pudo consultar el descuento',
          text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
      }
    });
  }

  quitarPromo(promocionId: number): void {
    this.carritoService.quitarPromo(promocionId);
  }

  limpiar(): void {
    Swal.fire({
      title: '¿Limpiar carrito de artículos?', icon: 'warning',
      showCancelButton: true, confirmButtonColor: 'var(--pk-danger)',
      cancelButtonText: 'Cancelar', confirmButtonText: 'Limpiar'
    }).then(r => { if (r.isConfirmed) this.carritoService.limpiar(); });
  }

  // ── Clientes (admin) ───────────────────────────────────────────────

  onInputBusquedaCliente(): void { this.inputBusqueda$.next(this.nombreBusqueda); }

  buscarClientes(): void {
    if (!this.nombreBusqueda.trim()) return;
    this.busquedaIniciada = true;
    this.pageClientes = 0;
    this.cargarClientes();
  }

  cargarClientes(): void {
    this.cargandoClientes = true;
    this.clienteService.buscarClientes(this.nombreBusqueda, this.pageClientes, this.sizeClientes)
      .subscribe({
        next: res => {
          this.clientes      = res.data?.list ?? [];
          this.totalClientes = res.data?.totalElementos ?? 0;
          this.cargandoClientes = false;
        },
        error: () => { this.cargandoClientes = false; }
      });
  }

  onLazyLoadClientes(event: any): void {
    if (!this.busquedaIniciada) return;
    this.pageClientes = event.first / event.rows;
    this.sizeClientes = event.rows;
    this.cargarClientes();
  }

  seleccionarCliente(c: IClienteBusquedaDto): void { this.clienteSeleccionado = c; }
  limpiarCliente(): void { this.clienteSeleccionado = null; }

  // ── Generar pedido ─────────────────────────────────────────────────

  /**
   * QA 2026-12-13 (M3-8): el aviso de confirmar solo decía cuántos artículos y el total. Ahora lista
   * qué se pide y dónde se entrega. Todo va escapado porque el aviso se arma como HTML.
   */
  private resumenDelPedidoParaConfirmar(): string {
    const renglonesDeArticulos = this.carrito.slice(0, 5).map(articulo => {
      const nombre = articulo.nombreProducto || `Artículo #${articulo.varianteId}`;
      const detalle = [articulo.talla, articulo.color].filter(Boolean).join(' · ');
      return `<li>${articulo.cantidad} × ${escaparHtml(nombre)}${detalle ? ' (' + escaparHtml(detalle) + ')' : ''}</li>`;
    });
    if (this.carrito.length > 5) renglonesDeArticulos.push(`<li>y ${this.carrito.length - 5} más…</li>`);
    const lugarElegido = this.lugares.find(lugar => lugar.id === this.lugarEntregaId)?.nombre;
    const renglonDeEntrega = `<p class="small mb-1">Entrega: ${escaparHtml(lugarElegido || 'sin especificar')}</p>`;
    return `<ul class="text-start small mb-1">${renglonesDeArticulos.join('')}</ul>${renglonDeEntrega}`;
  }

  generarPedido(): void {
    if (!this.carrito.length) {
      Swal.fire({ icon: 'warning', title: 'Carrito vacío', text: 'Agrega artículos antes de generar el pedido.' });
      return;
    }

    if (this.clienteSeleccionado) {
      this.armarYConfirmar(this.clienteSeleccionado.id);
    } else {
      if (this.idUsuario === 0) {
        Swal.fire({
          title: 'Generar pedido',
          icon: 'info',
          html: '<p>Para poder generar un pedido es necesario registrarse.</p>',
          showCancelButton: true,
          confirmButtonText: 'Ir a registro',
          cancelButtonText: 'Cancelar',
          cancelButtonColor: '#d33'
        }).then(result => {
          if (result.isConfirmed) this.router.navigate(['/usuarios/registrar']);
        });
        return;
      }
      this.usuarioService.buscarClientePorIdUsuario(this.idUsuario).subscribe({
        next: (clienteId: any) => {
          if (!clienteId) {
            this.pedirCompletarRegistro();
            return;
          }
          // ⚠️ Que exista el vínculo Usuario→Cliente (id truthy) NO es lo mismo que "puede
          // comprar": al verificar su correo, todo usuario nuevo recibe un Cliente auto-creado
          // con id real pero nombre/apellido/teléfono vacíos (`datosCompletos=false` -- ver
          // `Cliente.recalcularDatosCompletos()` en el back), y el back rechaza el pedido en
          // ese caso.
          this.clienteService.getDataOneCliente(clienteId).subscribe({
            next: (res) => {
              if (res?.data?.datosCompletos) this.armarYConfirmar(clienteId);
              else this.pedirCompletarRegistro();
            },
            error: () => Swal.fire({ icon: 'error', title: 'Error', text: 'No se pudo obtener el cliente.' })
          });
        },
        error: () => Swal.fire({ icon: 'error', title: 'Error', text: 'No se pudo obtener el cliente.' })
      });
    }
  }

  /**
   * Faltan datos del cliente para hacer el pedido. Se manda a **Mis datos**, que edita el cliente
   * que ya tiene la cuenta (se crea solo al verificar el correo, con el correo ya verificado), y
   * al guardar regresa al carrito. Antes mandaba a "Nuevo cliente" (`/clientes/agregar`): pedía el
   * correo otra vez con el formulario vacío y no regresaba al carrito (2026-10-13).
   */
  private pedirCompletarRegistro(): void {
    Swal.fire({
      title: 'Completa tus datos',
      icon: 'info',
      html: '<p>Para hacer tu pedido necesitamos tu nombre, apellidos y teléfono. Tu correo ya está verificado.</p>',
      showCancelButton: true,
      confirmButtonText: 'Completar mis datos',
      cancelButtonText: 'Cancelar',
      cancelButtonColor: '#d33'
    }).then(result => {
      if (result.isConfirmed) this.irAMisDatos();
    });
  }

  private irAMisDatos(): void {
    this.router.navigate(['/clientes/mis-datos'], { queryParams: { volver: '/tienda/carrito' } });
  }

  private armarYConfirmar(clienteId: number): void {
    // Si hay promos, el pedido siempre es de contado
    const tipoPedidoFinal: 'NORMAL' | 'APARTADO' | 'FIADO' =
      this.tienePromos ? 'NORMAL' : (this.isAdminUser ? this.tipoPedido : 'NORMAL');
    const esCreditoPedido = this.isAdminUser && !this.tienePromos && this.tipoPedido !== 'NORMAL';

    // Hotfix 2026-12-16: una línea con descuento solo en algunas piezas viaja como dos renglones del
    // mismo artículo (uno con descuento y otro al normal); el back valida cada precio y el stock total.
    const detallesVariantes = this.carrito.flatMap(d => partesDeLinea(d).map(parte => ({
      producto:       { id: d.productoId ?? 0 },
      cantidad:       parte.cantidad,
      precioUnitario: this.precioDeParte(d, parte),
      subTotal:       this.precioDeParte(d, parte) * parte.cantidad,
      varianteId:     d.varianteId
    })));

    const detallesPromos = this.promos.flatMap(p =>
      p.detalles.map(d => ({
        producto:       { id: 0 },
        cantidad:       d.cantidad * p.cantidadCombos,
        precioUnitario: d.precioEnPromocion,
        subTotal:       d.precioEnPromocion * d.cantidad * p.cantidadCombos,
        varianteId:     d.varianteId,
        promocionId:    p.promocionId
      }))
    );

    const pedido: IPedidoVarianteDTO = {
      cliente:       { id: clienteId },
      tipoPedido:    tipoPedidoFinal,
      estadoPedido:  esCreditoPedido ? this.tipoPedido : 'Pendiente',
      fechaPedido:   hoyIso(),
      observaciones: '',
      lugarEntregaId: this.lugarEntregaId ?? undefined,
      fechaRecogida:  (!this.isAdminUser && this.lugarEsRecogerEnTienda) ? (this.fechaRecogida ?? undefined) : undefined,
      detalles:      [...detallesVariantes, ...detallesPromos]
    };

    const total = this.totalImporte.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

    Swal.fire({
      title: 'Confirmar pedido de artículos',
      icon: 'question',
      html: `
        <p>${this.carrito.length} artículo(s) — ${this.totalUnidades} unidad(es)</p>
        ${this.resumenDelPedidoParaConfirmar()}
        <p class="fw-bold fs-5">Total: ${total}</p>
      `,
      showCancelButton: true,
      confirmButtonText: 'Confirmar',
      cancelButtonText:  'Cancelar',
      cancelButtonColor:  '#d33'
    }).then(result => {
      if (!result.isConfirmed) return;
      const totalPedido = this.totalImporte; // el carrito se limpia al guardar
      this.varianteService.guardarPedidoVariante(pedido).subscribe({
        next: (res: any) => {
          if (res?.data != null) {
            this.carritoService.limpiar();
            this.varianteService.invalidarCache();
            if (esCreditoPedido) {
              const label = this.tipoPedido === 'APARTADO' ? 'Apartado' : 'Ir pagando';
              const mostrarRegistrado = () => Swal.fire({
                icon: 'success',
                title: 'Pedido registrado',
                html: `
                  <p>Pedido #${res.data.id} registrado como <strong>${label}</strong>.</p>
                  <p>Puedes agregar los abonos desde <strong>Créditos / Abonos</strong>.</p>
                `,
                confirmButtonText: '💳 Ir a Créditos / Abonos',
                showCancelButton: true,
                cancelButtonText: 'Cerrar',}).then(r => {
                if (r.isConfirmed) this.router.navigate(['/abonos']);
                else this.router.navigate(['/tienda/buscar']);
              });
              // E3: un Ir pagando casi siempre se lo lleva al hacerlo. Un Apartado nunca.
              if (this.tipoPedido === 'FIADO' && this.authService.tieneAccion('pedidos/mis-pedidos', 'entregar')) {
                preguntarYEntregar(() => this.pedidosService.entregar(res.data.id), () => mostrarRegistrado());
              } else {
                mostrarRegistrado();
              }
            } else if (!this.isAdminUser && PAGO_EN_LINEA_PARA_CLIENTES) {
              this.ofrecerPagoConTarjeta(res.data.id, totalPedido);
            } else {
              Swal.fire({
                icon: 'success',
                title: 'Pedido registrado',
                text: `Número de pedido: ${res.data.id}`,
              }).then(() => this.router.navigate(['/tienda/buscar']));
            }
          } else {
            Swal.fire({ icon: 'error', title: 'Error', text: res?.mensaje ?? 'No se pudo guardar el pedido.' });
          }
        },
        error: (err) => {
          const msg: string = err?.error?.mensaje ?? err?.error?.message ?? '';
          if (msg.toLowerCase().includes('verificar')) {
            this.flujoVerificacion(clienteId);
          } else if (msg.toLowerCase().includes('completar tus datos')) {
            Swal.fire({
              icon: 'info',
              title: 'Completa tu perfil',
              text: 'Necesitamos tu nombre, apellido paterno y teléfono antes de generar un pedido.',
              confirmButtonText: 'Completar datos',
              showCancelButton: true,
              cancelButtonText: 'Cancelar'
            }).then(result => {
              // Antes iba a '/mis-datos', que no existe: caía en la página 404.
              if (result.isConfirmed) this.irAMisDatos();
            });
          } else if (msg.toLowerCase().includes('no es valido') || msg.toLowerCase().includes('no es válido')) {
            Swal.fire({
              icon: 'warning',
              title: 'Precio desactualizado',
              html: `<p>${escaparHtml(msg)}</p><p>El precio de uno o más productos cambió mientras tenías el carrito abierto. <strong>Actualiza el catálogo y vuelve a intentarlo.</strong></p>`,
              confirmButtonText: '🔄 Ir al catálogo',
              showCancelButton: true,
              cancelButtonText: 'Cerrar'
            }).then(r => { if (r.isConfirmed) this.router.navigate(['/tienda/buscar']); });
          } else {
            Swal.fire({ icon: 'error', title: 'Error', text: msg || 'No se pudo guardar el pedido.' });
          }
        }
      });
    });
  }

  // ── Pagar con tarjeta al generar el pedido (solo clientes) ──
  pagoTarjetaVisible = false;
  pagoTarjetaPedidoId: number | null = null;
  pagoTarjetaTotal = 0;

  /** El pedido ya existe y queda Pendiente; si dice que no, lo paga al recogerlo o después en Mis pedidos. */
  private ofrecerPagoConTarjeta(pedidoId: number, total: number): void {
    Swal.fire({
      icon: 'success',
      title: `Pedido #${pedidoId} generado`,
      html: '<p>¿Quieres pagar ahora con tarjeta?</p><p class="small">Si prefieres, lo pagas cuando lo recojas.</p>',
      showCancelButton: true,
      confirmButtonText: '💳 Pagar ahora',
      cancelButtonText: 'No, pago al recoger',
      allowOutsideClick: false
    }).then(r => {
      if (r.isConfirmed) {
        this.pagoTarjetaPedidoId = pedidoId;
        this.pagoTarjetaTotal = total;
        this.pagoTarjetaVisible = true;
      } else {
        this.router.navigate(['/tienda/buscar']);
      }
    });
  }

  cerrarPagoTarjeta(): void {
    this.pagoTarjetaVisible = false;
    this.router.navigate(['/pedidos/mis-pedidos']);
  }

  private flujoVerificacion(clienteId: number): void {
    // Primero enviamos el código
    this.clienteService.enviarCodigoVerificacion(clienteId).subscribe({
      next: () => this.mostrarSwalCodigo(clienteId),
      error: () => this.mostrarSwalCodigo(clienteId) // mostrar igual aunque falle el envío
    });
  }

  private mostrarSwalCodigo(clienteId: number): void {
    Swal.fire({
      icon: 'info',
      title: 'Verifica tu correo',
      html: `
        <p style="margin-bottom:12px">Tu correo no está verificado.<br>
        Ingresa el código de <strong>6 dígitos</strong> que enviamos a tu correo electrónico.</p>
        <input id="swal-codigo" type="text" inputmode="numeric" maxlength="6"
               placeholder="123456"
               style="width:160px;text-align:center;font-size:1.4rem;letter-spacing:6px;
                      padding:8px 12px;border:2px solid var(--brand-1);border-radius:8px;outline:none">
        <div id="swal-resend" style="margin-top:12px;font-size:0.85rem;color:#64748b">
          ¿No llegó?
          <span id="swal-resend-btn" style="color:var(--brand-1);cursor:pointer;text-decoration:underline">
            Reenviar código
          </span>
        </div>
      `,
      confirmButtonText: 'Verificar',
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--brand-1)',
      didOpen: () => {
        const btn = document.getElementById('swal-resend-btn');
        if (btn) {
          btn.addEventListener('click', () => {
            btn.textContent = 'Enviando…';
            (btn as HTMLElement).style.pointerEvents = 'none';
            this.clienteService.enviarCodigoVerificacion(clienteId).subscribe({
              next: () => { btn.textContent = '¡Enviado!'; },
              error: () => { btn.textContent = 'Reintentar'; (btn as HTMLElement).style.pointerEvents = 'auto'; }
            });
          });
        }
      },
      preConfirm: async () => {
        const codigo = (document.getElementById('swal-codigo') as HTMLInputElement)?.value ?? '';
        if (codigo.length !== 6) {
          Swal.showValidationMessage('Ingresa los 6 dígitos del código');
          return false;
        }
        try {
          await this.clienteService.verificarCorreo(clienteId, codigo).toPromise();
          return true;
        } catch (err: any) {
          const msg = err?.error?.mensaje ?? err?.error?.message ?? 'Código incorrecto o expirado.';
          Swal.showValidationMessage(msg);
          return false;
        }
      }
    }).then(result => {
      if (!result.isConfirmed) {
        // Cerrar en silencio dejaba al cliente sin saber si su pedido se generó o no. NO se
        // generó: el back rechaza el guardado mientras el correo no esté verificado, así que no
        // quedó nada. Su carrito sí sigue en pantalla y puede reintentar.
        Swal.fire({
          icon: 'info',
          title: 'Tu pedido no se generó',
          html: `<p>Necesitamos verificar tu correo antes de tomarlo, así que
                 <b>no guardamos nada</b>.</p>
                 <p>Tu carrito sigue aquí — vuelve a pulsar el botón y te mandamos el código
                 otra vez.</p>`,
          confirmButtonText: 'Entendido'
        });
        return;
      }
      Swal.fire({
        icon: 'success',
        title: '¡Correo verificado!',
        text: 'Ahora generaremos tu pedido.',
        timer: 1800,
        showConfirmButton: false
      }).then(() => this.armarYConfirmar(clienteId));
    });
  }

  // ── Ir a Venta Directa (admin) ────────────────────────────────────

  irAVentaDirecta(): void {
    this.router.navigate(['/tienda/venta-directa']);
  }

  // ── Visor de imagen ────────────────────────────────────────────────

  mostrarVisor = false;
  imagenVisor  = '';
  nombreVisor  = '';

  verImagen(item: IDetalleVariante): void {
    if (!item.imagenUrl) return;
    this.imagenVisor  = item.imagenUrl;
    this.nombreVisor  = this.labelItem(item);
    this.mostrarVisor = true;
  }

  cerrarVisor(): void { this.mostrarVisor = false; }

  // ── Helper ─────────────────────────────────────────────────────────

  labelItem(item: IDetalleVariante): string {
    return [item.talla, item.color, item.marca].filter(Boolean).join(' · ') || `Artículo #${item.varianteId}`;
  }

  get carritoVacio(): boolean { return this.carrito.length === 0 && this.promos.length === 0; }

  // ── Columnas dinámicas del carrito ─────────────────────────────────

  get mostrarTalla(): boolean {
    return this.carrito.some(i => i.talla);
  }

  get mostrarColor(): boolean {
    return this.carrito.some(i => i.color);
  }

  get mostrarMarca(): boolean {
    return this.carrito.some(i => i.marca);
  }

  get mostrarPresentacion(): boolean {
    return this.carrito.some(i => i.presentacion);
  }
}
