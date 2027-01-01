import { CampanasService } from 'src/app/campanas/campanas.service';
import { avisoIrPagandoConMontos, enPesos, subidaAlQuitarPrecioDeCampana } from '../aviso-ir-pagando-campana';
import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { Constants } from 'src/app/Constants';
import { Observable, Subject, of } from 'rxjs';
import { catchError, debounceTime, map, switchMap, takeUntil } from 'rxjs/operators';
import { IPedidoGenerico } from '../mis-pedidos/models/IPedidoGenerico.model';
import { environment } from 'src/environments/environment';
import { PedidosService } from '../pedidos.service';
import { GrupoPedidoService } from '../grupo-pedido.service';
import { GrupoPedidoComponent } from '../grupo-pedido/grupo-pedido.component';
import { AbonoService } from 'src/app/abonos/service/abono.service';
import { AbonoAnulado, AbonoDetalleItem, AbonoRequest, MetodoPago, PedidoDetalleItem, PedidoDetalleResponse } from 'src/app/abonos/models/abono.model';
import { AuthService } from 'src/app/auth/auth.service';
import { NegocioService } from 'src/app/negocio/negocio.service';
import { FloresService } from 'src/app/flores/service/flores.service';
import { onImagenError } from 'src/app/shared/imagen-placeholder';
import Swal from 'sweetalert2';
import { articuloDeDetalle, generarHtmlTicket, imprimirTicket, ITicketData, pagoParaReimprimir } from 'src/app/shared/ticket.util';

import { VarianteService } from 'src/app/variante/service/variante.service';
import { ClienteService } from 'src/app/clietes/cliente.service';
import { IVarianteResumen } from 'src/app/variante/models/variante.model';
import {
  CambiarTipoPedidoRequest,
  ModoCambio,
  OpcionesPromocion,
  TipoPedido
} from '../models/editar-pedido.model';

import { hoyIso } from '../../shared/fecha.util';
import { escaparHtml } from '../../shared/escapar-html.util';
import { ETIQUETA_O_SCRIPT } from '../../shared/sin-codigo.validator';
import { DestinoDeLaDiferencia, LineaADevolver } from '../models/devolucion.model';
import { DestinoDelDinero, DineroDevueltoService, preguntarDestinoDelDineroDeMas } from '../../shared/dinero-al-cancelar.util';
import { pedirDatosDelCliente } from '../datos-cliente-form.util';
import { preguntarYEntregar } from '../entrega/entrega';
import { GrupoPedidos } from '../models/grupo-pedido.model';


/** Un pedido del mismo grupo, para mostrar sus artículos debajo de los de este. */
interface OtroPedidoDelGrupo {
  pedidoId:  number;
  cliente:   string;
  esTitular: boolean;
  total:     number;
  estado:    string;
  /** Un ramo solo se cambia desde su configurador: aquí sus líneas no se editan. */
  esRamo:    boolean;
  lineas:    PedidoDetalleItem[];
  cargando:  boolean;
  error:     boolean;
}
@Component({
  selector: 'app-detalle-pedido',
  templateUrl: './detalle-pedido.component.html',
  styleUrls: ['./detalle-pedido.component.scss']
})
export class DetallePedidoComponent implements OnInit, OnDestroy {
  @Input() pedido!: IPedidoGenerico;
  @Output() regresarProductos = new EventEmitter<boolean>();
  /** Abrir otro pedido del grupo: la lista lo busca por número y abre su detalle. */
  @Output() abrirPedido = new EventEmitter<number>();
  /** Se anuló un pago: la lista de pedidos de atrás tiene que recargarse. */
  @Output() pagoAnulado = new EventEmitter<void>();
  /** Pide a la lista abrir el modal de entrega (dónde, lugar, fecha, mapa) de ese pedido: el mismo del botón «Dirección» de la card. */
  @Output() editarEntrega = new EventEmitter<number>();
  /** Contado sin cobrar: la lista abre su «💵 Cobrar» (el mismo de la card) con el pedido leído de nuevo. */
  @Output() cobrarContado = new EventEmitter<number>();
  /** Abrir el detalle ya en «🔁 Cambiar forma de cobro» con ese tipo elegido (Mis pedidos → Liquidar Apartado → «Cámbialo a Ir pagando»). */
  @Input() abrirCambioDeTipo: TipoPedido | null = null;

  /** El aviso de campaña al pasar a Ir pagando (el mismo texto que Mis pedidos). */
  /** R-C1: el aviso de campaña al pasar a Ir pagando dice cuánto sube el total y a cuánto queda. */
  get avisoIrPagandoCampana(): string {
    return avisoIrPagandoConMontos(this.totalGeneral, subidaAlQuitarPrecioDeCampana(this.detalle?.detalles));
  }

  // Base correcta del microservicio de imágenes: GET /v1/imagenes/{productoId}
  public env: string = environment.api_Url + '/v1/imagenes/';

  // ── Detalle rico (promoción, talla/color, fecha+hora, imagen) ────────
  detalle: PedidoDetalleResponse | null = null;
  cargandoDetalle = false;
  imprimiendoTicket = false;

  private qrTienda    = window.location.origin;
  private qrWhatsapp: string | null = null;
  private qrFacebook: string | null = null;
  private qrInstagram: string | null = null;
  private qrTiktok: string | null = null;

  // ── Abono inline ──────────────────────────────────────────────────
  mostrarFormAbono = false;
  registrandoAbono = false;
  idUsuario        = 0;
  readonly metodosAbono: MetodoPago[] = ['EFECTIVO', 'TRANSFERENCIA'];
  abonoForm: AbonoRequest = { monto: 0, fechaPago: this.hoy(), metodoPago: 'EFECTIVO', nota: '' };
  montoDado  = 0;
  enviarCorreo = false;

  get correoDisponible(): boolean {
    return !!this.pedido?.cliente?.correoElectronico;
  }

  get isAdmin(): boolean {
    return this.authService.isAdminService;
  }

  /**
   * Quién puede quitar artículos de un pedido ya confirmado.
   *
   * **Solo el admin.** Antes el botón "−" se le mostraba también al cliente, que podía reducir su
   * propio pedido después de confirmarlo — descuadrando lo que el taller va a preparar contra lo
   * que ya se cobró.
   *
   * ⚠️ **En un ramo de flores está bloqueado incluso para el admin**, y no es exceso de celo:
   * `eliminarDetalle` borra una línea suelta sin recalcular nada. En un ramo, quitar flores deja
   * el papel con los pliegos del tamaño viejo, la fecha con el plazo del tamaño viejo y el cargo
   * de urgencia sin revisar — el pedido queda internamente inconsistente y nadie se entera.
   * Editar un ramo de verdad exige rehacer la cotización, que hoy no existe (ver CLAUDE.md).
   */
  get puedeEditarLineas(): boolean {
    return this.isAdmin && !this.esPedidoDeFlores && this.authService.tieneAccion('pedidos/mis-pedidos', 'ajustar-cantidad');
  }

  /**
   * "✏️ Editar ramo" — la única forma correcta de cambiar un ramo ya vendido, porque reabre el
   * configurador y recotiza todo (`PUT .../editar-ramo`), a diferencia del botón "−" que borra
   * una línea suelta sin recalcular nada.
   *
   * Solo ADMIN (el back devuelve 403 a cualquier otro) y solo si el pedido es un ramo. No se
   * bloquea por estado del pedido: el dueño lo pidió explícito ("no importa en qué estado esté").
   * El back sí rechaza un pedido cancelado, y ese mensaje se muestra tal cual.
   */
  get puedeEditarRamo(): boolean {
    return this.isAdmin && this.esPedidoDeFlores && this.authService.tieneAccion('pedidos/mis-pedidos', 'editar-ramo');
  }

  get puedeImprimirTicketDetalle(): boolean {
    return this.isAdmin && this.authService.tieneAccion('pedidos/mis-pedidos', 'imprimir-ticket');
  }

  get puedeReenviarComprobante(): boolean {
    return this.isAdmin && this.authService.tieneAccion('pedidos/mis-pedidos', 'enviar-correo');
  }

  get puedeAbonar(): boolean {
    return this.authService.tieneAccion('pedidos/mis-pedidos', 'abonar');
  }

  // ── Editar un pedido ya creado (2026-09-22) ──────────────────────────────────────
  // Cada botón tiene su propia acción configurable: se le puede dar "agregar" a quien atiende
  // el mostrador sin darle "quitar promoción". Si la migración no corrió, `tieneAccion`
  // devuelve false y el botón ni aparece — mejor que mostrarlo y que el back conteste 403.

  /**
   * Cambiar la forma de cobro es una acción de dinero: mueve el pedido entre Normal, Apartado
   * e Ir pagando y, si el cliente paga en el momento, registra el abono. Por eso NO cuelga del
   * "Editar" general de la pantalla.
   *
   * Bloqueado en ramos por lo mismo que `puedeEditarLineas`: un ramo sin recotizar queda
   * internamente inconsistente.
   */
  get puedeCambiarTipo(): boolean {
    return this.isAdmin && !this.esPedidoDeFlores
        && this.authService.tieneAccion('pedidos/mis-pedidos', 'cambiar-tipo');
  }

  get puedeAgregarArticulo(): boolean {
    return this.isAdmin && !this.esPedidoDeFlores
        && this.authService.tieneAccion('pedidos/mis-pedidos', 'agregar-articulo');
  }

  get puedeCambiarArticulo(): boolean {
    return this.isAdmin && !this.esPedidoDeFlores
        && this.authService.tieneAccion('pedidos/mis-pedidos', 'cambiar-articulo');
  }

  get puedeQuitarPromocion(): boolean {
    return this.isAdmin && !this.esPedidoDeFlores
        && this.authService.tieneAccion('pedidos/mis-pedidos', 'quitar-promocion');
  }

  /** Un pedido entregado o cancelado no se edita — el back también lo rechaza. */
  get pedidoEstaCerrado(): boolean {
    const estado = (this.detalle?.estadoPedido ?? '').toUpperCase();
    return estado === 'ENTREGADO' || estado === 'CANCELADO';
  }

  /**
   * Cobrado de contado y entregado. Su forma de cobro SÍ se puede cambiar, pero solo a crédito:
   * el caso real es una promoción que se registró como efectivo cuando el cliente va pagando.
   */
  get esContadoEntregado(): boolean {
    const estado = (this.detalle?.estadoPedido ?? '').toUpperCase();
    const tipo = (this.tipoActual || 'NORMAL').toUpperCase();
    return estado === 'ENTREGADO' && tipo === 'NORMAL';
  }

  get puedeAbrirFormTipo(): boolean {
    return !this.pedidoEstaCerrado || this.esContadoEntregado;
  }

  /**
   * Unir pedidos: no cancelados ni cobrados de contado. Uno a crédito ya pagado sí se une: su
   * dinero pasa a ser del grupo y al separar se reparte.
   */
  get pedidoAbiertoParaUnir(): boolean {
    return !this.pedidoEstaCerrado;
  }

  /** Unir, abonar al grupo o deshacer cambian totales y observaciones: se recarga el detalle. */
  alCambiarGrupo(): void {
    this.cargarDetalleCompleto();
  }

  /** El grupo activo de este pedido. Con él, el encabezado muestra el total de todos. */
  grupo: GrupoPedidos | null = null;
  @ViewChild(GrupoPedidoComponent) private bloqueGrupo?: GrupoPedidoComponent;
  otrosPedidos: OtroPedidoDelGrupo[] = [];

  /**
   * Unidos se ven como uno: debajo de los artículos de este pedido van los de los demás, cada
   * bloque con su número. Por dentro siguen separados, por eso se editan abriendo su pedido.
   */
  alCargarGrupo(grupo: GrupoPedidos | null): void {
    this.grupo = grupo?.activo ? grupo : null;
    // Se abrió el abono de este pedido antes de saber que estaba unido: pasa al del grupo, si no desaparece.
    if (this.grupo && this.mostrarFormAbono) this.abrirFormAbono();
    const propio = this.pedido.pedido.id;
    this.otrosPedidos = (this.grupo?.pedidos ?? [])
      .filter(p => p.pedidoId !== propio)
      .map(p => ({ pedidoId: p.pedidoId, cliente: p.cliente, esTitular: p.esTitular, total: p.total,
                   estado: p.estadoPedido, esRamo: false, lineas: [], cargando: true, error: false }));
    for (const otro of this.otrosPedidos) {
      this.pedidosService.getDetallePedido(otro.pedidoId).subscribe({
        next: r => {
          otro.lineas = r?.data?.detalles ?? [];
          otro.esRamo = !!r?.data?.esRamoFlores;
          otro.cargando = false;
        },
        error: () => { otro.cargando = false; otro.error = true; }
      });
    }
  }

  /** Los pedidos unidos arrancan cerrados (una fila cada uno); se abren con clic. */
  private otrosAbiertos = new Set<number>();

  otroAbierto(o: OtroPedidoDelGrupo): boolean {
    return this.otrosAbiertos.has(o.pedidoId);
  }

  alternarOtro(o: OtroPedidoDelGrupo): void {
    if (this.otrosAbiertos.has(o.pedidoId)) this.otrosAbiertos.delete(o.pedidoId);
    else this.otrosAbiertos.add(o.pedidoId);
  }

  /** El pedido abierto tal como sale en la tabla del grupo (para darle la misma cabecera). */
  get esteEnGrupo() {
    return this.grupo?.pedidos.find(p => p.pedidoId === this.pedido.pedido.id) ?? null;
  }

  get piezasEste(): number {
    return (this.detalle?.detalles ?? []).reduce((s: number, l: any) => s + (l.cantidad ?? 0), 0);
  }

  piezasDe(o: OtroPedidoDelGrupo): number {
    return o.lineas.reduce((s, l) => s + (l.cantidad ?? 0), 0);
  }

  /**
   * Los artículos de los otros pedidos del grupo se editan desde aquí, pero el cambio se guarda
   * en su propio pedido: al separar, cada uno se lleva lo suyo con los cambios.
   */
  private otroEstaCerrado(o: OtroPedidoDelGrupo): boolean {
    const estado = (o.estado ?? '').toUpperCase();
    return estado === 'ENTREGADO' || estado === 'CANCELADO';
  }

  puedeQuitarDeOtro(o: OtroPedidoDelGrupo): boolean {
    return this.isAdmin && !o.esRamo && !this.otroEstaCerrado(o)
        && this.authService.tieneAccion('pedidos/mis-pedidos', 'ajustar-cantidad');
  }

  puedeCambiarDeOtro(o: OtroPedidoDelGrupo): boolean {
    return this.isAdmin && !o.esRamo && !this.otroEstaCerrado(o)
        && this.authService.tieneAccion('pedidos/mis-pedidos', 'cambiar-articulo');
  }

  /** «$» de un pedido unido: depende del estado de ESE pedido (Apartado o Ir pagando sin liquidar), no del que está abierto. */
  puedeCambiarPrecioDeOtro(o: OtroPedidoDelGrupo): boolean {
    const estado = (o.estado ?? '').toUpperCase();
    return this.isAdmin && !o.esRamo && (estado === 'APARTADO' || estado === 'FIADO');
  }

  /** Los pedidos a los que se les puede agregar: este y los del grupo que no estén cerrados. */
  private get destinosParaAgregar(): { pedidoId: number; cliente: string }[] {
    const propio = this.pedidoEstaCerrado || this.esPedidoDeFlores
      ? [] : [{ pedidoId: this.pedido.pedido.id, cliente: 'este pedido' }];
    const otros = this.otrosPedidos.filter(o => !o.esRamo && !this.otroEstaCerrado(o))
      .map(o => ({ pedidoId: o.pedidoId, cliente: o.cliente }));
    return [...propio, ...otros];
  }

  get sinDondeAgregar(): boolean {
    return this.destinosParaAgregar.length === 0;
  }

  /** "➕ Agregar artículo": si el pedido está unido, primero pregunta a cuál de los pedidos va. */
  agregarArticulo(): void {
    const destinos = this.destinosParaAgregar;
    if (destinos.length <= 1) {
      this.abrirBuscadorArticulo(null, destinos[0]?.pedidoId ?? this.pedido.pedido.id);
      return;
    }
    const opciones: Record<string, string> = {};
    destinos.forEach(d => opciones[String(d.pedidoId)] =
      d.pedidoId === this.pedido.pedido.id ? `Pedido #${d.pedidoId} (este)` : `Pedido #${d.pedidoId} — ${d.cliente}`);
    Swal.fire({
      title: '¿A qué pedido lo agregas?',
      text: 'Cada pedido guarda sus artículos: si después se separan, el artículo se va con ese pedido.',
      input: 'select',
      inputOptions: opciones,
      inputValue: String(destinos[0].pedidoId),
      showCancelButton: true,
      confirmButtonText: 'Elegir artículo',
      cancelButtonText: 'Cancelar'
    }).then(res => {
      if (res.isConfirmed && res.value) this.abrirBuscadorArticulo(null, Number(res.value));
    });
  }

  editarRamo(): void {
    this.router.navigate(['/flores/configurar'], {
      queryParams: { pedidoId: this.detalle?.pedidoId ?? this.pedido?.pedido?.id }
    });
  }

  /**
   * Si el pedido es un ramo. Ahora lo dice el back con `esRamoFlores` (agregado a petición
   * nuestra el 2026-08-16); el parche de mirar el nombre del producto queda solo como respaldo
   * por si se consulta un pedido guardado antes de ese cambio.
   */
  get esPedidoDeFlores(): boolean {
    if (this.detalle?.esRamoFlores != null) return this.detalle.esRamoFlores;
    return (this.detalle?.detalles ?? []).some(d => (d.productoNombre ?? '').includes('[Flores eternas]'));
  }

  /**
   * Las líneas que se muestran. Al cliente **se le esconde el papel** (`esLineaInterna`): va
   * incluido en el ramo, no lo eligió y no lo puede quitar — verlo como renglón suelto solo
   * confunde. El admin sí ve todo, que para eso administra.
   */
  get lineasVisibles(): PedidoDetalleItem[] {
    const todas = this.detalle?.detalles ?? [];
    return this.isAdmin ? todas : todas.filter(d => !d.esLineaInterna);
  }

  /**
   * Se escondió alguna línea, así que el total es mayor que la suma de lo visible. Se avisa con
   * una nota en vez de dejar un descuadre sin explicación — que sería peor que mostrar el papel.
   */
  get hayLineasOcultas(): boolean {
    return (this.detalle?.detalles ?? []).length !== this.lineasVisibles.length;
  }

  /**
   * `[Flores eternas] Flor eternal0 - Roja` → `Flor eternal0 - Roja`.
   *
   * Ese prefijo es de uso interno (marca los productos sombra del módulo para excluirlos de los
   * buscadores) y no tiene por qué salirle al cliente en su pedido.
   */
  nombreVisible(nombre: string | null | undefined): string {
    return (nombre ?? '').replace('[Flores eternas]', '').trim();
  }

  get esCredito(): boolean {
    const tp = this.detalle?.tipoPedido ?? this.pedido?.pedido?.tipoPedido;
    return tp === 'APARTADO' || tp === 'FIADO';
  }

  get estadoPedido(): string {
    return this.detalle?.estadoPedido ?? this.pedido?.pedido?.estado_pedido ?? '';
  }

  // El back guarda 'cancelado' en minúscula.
  get estaCancelado(): boolean {
    return this.estadoPedido.toLowerCase() === 'cancelado';
  }

  // Para crédito, `estadoPedido` crudo del back es 'APARTADO'/'FIADO' (mismo valor que
  // tipoPedido) hasta liquidarlo — mostrarlo tal cual repite el badge de tipo que ya está
  // arriba ("📦 Apartado" seguido de "APARTADO"). Se reemplaza por el estado de pago real.
  get estadoPedidoLabel(): string {
    if (this.estaCancelado) return 'Cancelado';
    // Pago y entrega van aparte desde 2026-10-06: aquí solo el pago. Un contado cobrado se
    // guarda 'Entregado', que es el pago, no la entrega.
    if (this.esCredito) {
      return this.estadoPedido === 'PAGADO' ? 'Pagado' : 'Falta pagar';
    }
    return this.contadoCobrado ? 'Pagado' : 'Falta pagar';
  }

  /** Contado cobrado: 'Entregado'. Un crédito ya pagado que pasó a contado puede traer 'PAGADO' (2026-12-25). */
  private get contadoCobrado(): boolean {
    return this.estadoPedido === 'Entregado' || this.estadoPedido === 'PAGADO';
  }

  // ── Entrega (dominio entrega del back, 2026-10-06) ──────────────────────────────────
  /** null mientras el detalle no llega (no se pinta la etiqueta). */
  get entregadoDetalle(): boolean | null {
    const d = this.detalle?.entregado;
    if (d !== undefined && d !== null) return d;
    const l = this.pedido?.pedido?.entregado;
    return l === undefined ? null : l;
  }

  private get pagadoDetalle(): boolean {
    if (this.esCredito) return this.estadoPedido === 'PAGADO' || (this.detalle?.saldoPendiente ?? 1) <= 0.005;
    return this.contadoCobrado;
  }

  private get esIrPagandoDetalle(): boolean {
    return (this.detalle?.tipoPedido ?? this.pedido?.pedido?.tipoPedido) === 'FIADO';
  }

  /**
   * Pagado a crédito con pagos registrados: se regresa a «Falta pagar» anulando el pago (pide motivo).
   * Cobrado de contado (2026-12-22): se regresa directo, y queda como un pedido de contado sin cobrar ni entregar.
   */
  get puedePasarAFaltaPagar(): boolean {
    if (this.esContadoEntregado) return this.puedeRegresarContadoAFaltaPagar;
    return this.pagadoDetalle && this.esCredito && this.puedeAnularPago && (this.detalle?.abonos?.length ?? 0) > 0;
  }

  /** Solo el admin con el permiso de anular pagos, en un contado cobrado que no es ramo ni está unido con otros pedidos. */
  private get puedeRegresarContadoAFaltaPagar(): boolean {
    return this.esContadoEntregado && this.puedeAnularPago && !this.esPedidoDeFlores && !this.estaCancelado && !this.grupo;
  }

  regresandoContado = false;

  /** Contado cobrado por error: pide el motivo y lo deja en «Falta pagar» y «Falta entregar», como uno que nadie ha cobrado. */
  async regresarContadoAFaltaPagar(): Promise<void> {
    if (this.regresandoContado || !this.puedeRegresarContadoAFaltaPagar) return;
    const id = this.pedido.pedido.id;
    const r = await Swal.fire({
      icon: 'warning',
      title: `¿Regresar el pedido #${id} a «Falta pagar»?`,
      html: `<p>Úsalo si se marcó pagado por error. El pedido queda como uno que nadie ha cobrado: <b>Falta pagar</b> y <b>Falta entregar</b>,
             y su venta de ${this.totalGeneral.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' })} sale de las ventas.</p>
             <p>Después puedes cambiar artículos, bajar precios y cobrarlo otra vez con 💵 Cobrar. Las piezas siguen apartadas en el pedido.</p>
             <p>Si sí te pagó y vas a regresarle dinero, mejor usa «$» o «↩ Devolver artículos».</p>`,
      input: 'textarea',
      inputLabel: '¿Por qué se regresa? (obligatorio)',
      inputPlaceholder: 'Ej. no había pagado, me equivoqué de pedido…',
      inputAttributes: { maxlength: '200' },
      showCancelButton: true,
      confirmButtonText: 'Regresar a Falta pagar',
      cancelButtonText: 'No',
      inputValidator: v => (v ?? '').trim() ? null : 'Escribe el motivo: sin él no se puede regresar'
    });
    if (!r.isConfirmed) return;
    this.regresandoContado = true;
    this.pedidosService.regresarContadoAFaltaPagar(id, String(r.value).trim()).subscribe({
      next: () => {
        this.regresandoContado = false;
        this.cargarDetalleCompleto();
        this.pagoAnulado.emit();
        Swal.fire({ icon: 'success', title: 'Regresado a Falta pagar',
          text: `El pedido #${id} quedó en «Falta pagar» y «Falta entregar». Ya lo puedes corregir y cobrar otra vez.`, confirmButtonText: 'Listo' });
      },
      error: err => {
        this.regresandoContado = false;
        this.avisarError(err, 'No se pudo regresar el pedido a «Falta pagar».');
      }
    });
  }

  pasarAFaltaPagar(): void {
    if (this.esContadoEntregado) { this.regresarContadoAFaltaPagar(); return; }
    const abonos = this.detalle?.abonos ?? [];
    if (abonos.length === 1) { this.anularPago(abonos[0]); return; }
    document.querySelector('.dp-abono-historial')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    Swal.fire({ icon: 'info', title: 'Elige qué pago anular',
      text: 'Este pedido tiene varios pagos. Toca «✖ Anular» en el que se registró por error (en «Pagos registrados»).' });
  }

  get pagoOk(): boolean { return this.pagadoDetalle; }

  /**
   * «Pasar a Pagado» (2026-12-22): a crédito abre el formulario de abono de aquí; de contado no hay
   * formulario aquí (el de abono solo se pinta a crédito y el botón no hacía nada), así que la
   * lista abre su «💵 Cobrar», el mismo de la card. Cada uno con el permiso de su botón en la card.
   */
  get puedePasarAPagado(): boolean {
    return this.esCredito ? this.puedeAbonar : this.authService.tieneAccion('pedidos/mis-pedidos', 'cobrar');
  }

  pasarAPagado(): void {
    if (this.esCredito) { this.abrirFormAbono(); return; }
    this.cobrarContado.emit(this.pedido.pedido.id);
  }

  /** Contado sin cobrar donde el cliente deja solo una parte: se abre «🔁 Cambiar forma de cobro» ya en Ir pagando. */
  get puedeDarAbonoAContado(): boolean {
    return !this.esCredito && !this.pagoOk && this.puedeCambiarTipo && this.puedeAbrirFormTipo;
  }

  darAbonoAContado(): void {
    this.abrirFormTipo();
    this.seleccionarTipo('FIADO');
  }

  /** Qué hacer para mover el pago a la otra opción (o por qué no se puede). */
  get notaPago(): string {
    if (this.pagadoDetalle) {
      if (this.esCredito) return (this.detalle?.abonos?.length ?? 0) > 0
        ? 'Para regresarlo a «Falta pagar» se anula el pago (pide motivo); queda registrado en «Pagos anulados».'
        : 'Este pedido quedó pagado sin pagos registrados: no hay un pago que anular. Si fue un error, avísame para corregirlo.';
      return this.puedeRegresarContadoAFaltaPagar
        ? 'Se cobró de contado. Si fue por error, regrésalo: queda en «Falta pagar» y «Falta entregar», como un pedido sin cobrar.'
        : 'Se cobró de contado: para regresarlo a «Falta pagar» usa «🔁 Cambiar forma de cobro» (Apartado o Ir pagando).';
    }
    if (this.esCredito) return this.esApartado ? 'Un Apartado se paga completo de una vez.' : '';
    if (!this.esPedidoEnLinea) return '';
    return this.puedeDarAbonoAContado
      ? 'Cóbralo completo con «Pasar a Pagado». Si el cliente deja solo una parte, usa «Dar abono»: el pedido pasa a Ir pagando.'
      : 'Cóbralo completo con «Pasar a Pagado».';
  }

  get notaEntrega(): string {
    if (this.entregadoDetalle === true) return this.puedeRegresarEntregaDetalle ? 'Si se marcó por error, regrésalo.' : 'No tienes permiso para regresar la entrega.';
    if (this.puedeEntregarDetalle) return '';
    if (!this.authService.tieneAccion('pedidos/mis-pedidos', 'entregar')) return 'No tienes permiso para marcar entregas.';
    return 'Solo se entrega un pedido ya pagado. Solo «Ir pagando» puede entregarse debiendo. Págalo primero.';
  }

  get puedeEntregarDetalle(): boolean {
    return this.isAdmin && !this.estaCancelado && this.entregadoDetalle === false
      && this.authService.tieneAccion('pedidos/mis-pedidos', 'entregar')
      && (this.pagadoDetalle || this.esIrPagandoDetalle);
  }

  get puedeRegresarEntregaDetalle(): boolean {
    return this.isAdmin && !this.estaCancelado && this.entregadoDetalle === true
      && this.authService.tieneAccion('pedidos/mis-pedidos', 'regresar-entrega');
  }

  entregarDetalle(): void {
    const id = this.pedido.pedido.id;
    Swal.fire({ icon: 'question', title: '📦 Entregar', text: `¿El cliente ya se llevó el pedido #${id}${this.grupo ? ' (y los de su grupo)' : ''}?`,
      showCancelButton: true, confirmButtonText: 'Sí, entregado', cancelButtonText: 'No' }).then(r => {
      if (!r.isConfirmed) return;
      this.pedidosService.entregar(id).subscribe({
        next: () => { Swal.fire({ icon: 'success', title: 'Entregado', timer: 1500, showConfirmButton: false }); this.cargarDetalleCompleto(); },
        error: err => Swal.fire({ icon: 'error', title: 'No se pudo marcar como entregado', text: err?.error?.mensaje ?? 'Intenta de nuevo.' })
      });
    });
  }

  regresarEntregaDetalle(): void {
    const id = this.pedido.pedido.id;
    Swal.fire({ icon: 'warning', title: 'Regresar a "Falta entregar"', text: `El pedido #${id} quedará como "Falta entregar". ¿Seguro?`,
      showCancelButton: true, confirmButtonText: 'Sí, regresar', cancelButtonText: 'No' }).then(r => {
      if (!r.isConfirmed) return;
      this.pedidosService.regresarEntrega(id).subscribe({
        next: () => this.cargarDetalleCompleto(),
        error: err => Swal.fire({ icon: 'error', title: 'No se pudo regresar', text: err?.error?.mensaje ?? 'Intenta de nuevo.' })
      });
    });
  }

  // "Registrar abono" seguía apareciendo clickeable en un crédito ya liquidado — esCredito
  // solo mira tipoPedido (APARTADO/FIADO), que no cambia al pagarse; hacía falta chequear
  // también el estado. El historial de pagos sí se sigue mostrando (útil de consultar),
  // solo se oculta el botón de registrar uno nuevo.
  /**
   * Link que abre la app de mapas del teléfono con la ruta hacia la entrega, o `null` si no hay
   * a dónde ir.
   *
   * ⚠️ **Esto no usa ninguna API de mapas.** Es una URL normal: el celular la abre con Google
   * Maps o Waze y él pone la navegación. Por eso no cuesta, no pide llave ni cuenta de Google
   * Cloud, y funciona hoy sin nada del back.
   *
   * Hoy va con la **dirección escrita**, que es lo único que se captura — así que atina hasta
   * donde atine el buscador de mapas. Cuando el back agregue `latitud`/`longitud` (pedido el
   * 2026-08-22), aquí se antepone `dir/?api=1&destination={lat},{lng}` y pasa a ser el punto
   * exacto, sin tocar la pantalla.
   */
  // Si el pedido ya tiene ubicación exacta capturada (2026-08-22, ver "Editar Entrega" en
  // mis-pedidos), el botón apunta directo a ese punto con ruta trazada — más preciso que
  // buscar por texto, que depende de qué tan bien escrita quedó la dirección.
  get tieneUbicacionExacta(): boolean {
    return this.vaAlPuntoDeEncuentro
      || (this.detalle?.latitud != null && this.detalle?.longitud != null);
  }

  /**
   * El destino correcto de la ruta depende de quién entrega a quién.
   *
   * Cuando "Entregas por zona" ya programó el viaje, el cliente es quien se mueve: va al punto
   * de encuentro que puso el admin. Trazarle la ruta a `latitud`/`longitud` ahí estaba mal —
   * esas son las coordenadas de SU PROPIA casa, capturadas en el checkout, así que el botón le
   * daba indicaciones para llegar a donde ya está. Sin viaje programado (entrega a domicilio)
   * el destino sigue siendo su dirección, como siempre.
   */
  get vaAlPuntoDeEncuentro(): boolean {
    return this.detalle?.latitudEncuentro != null && this.detalle?.longitudEncuentro != null;
  }

  /** Ubicación del local, la misma que usa el "Cómo llegar" del login (config del negocio). */
  latLocal: number | null = null;
  lngLocal: number | null = null;
  private contactosCargados = false;

  private get tienePuntoEscrito(): boolean {
    return !!this.detalle?.puntoEncuentro?.trim();
  }

  /**
   * Pasa por él al local y el local no tiene ubicación configurada. Solo se avisa al admin (es
   * quien puede arreglarlo) y ya cargada la config: antes de eso lat/lng están en null y el aviso
   * parpadeaba en cada pedido.
   */
  get faltaUbicacionLocal(): boolean {
    return this.isAdmin && this.contactosCargados
      && !!this.detalle?.recogeEnLocal && !this.vaAlPuntoDeEncuentro && !this.tienePuntoEscrito
      && (this.latLocal == null || this.lngLocal == null);
  }

  /**
   * En orden: (1) punto del viaje marcado en el mapa; (2) punto del viaje solo escrito -- antes
   * se lo saltaba y mandaba a la casa del cliente; (3) recoge en el local -> el local;
   * (4) a domicilio -> coordenadas o dirección del cliente.
   */
  get linkComoLlegar(): string | null {
    const d = this.detalle;
    if (!d) return null;
    if (this.vaAlPuntoDeEncuentro) {
      return `https://www.google.com/maps/dir/?api=1&destination=${d.latitudEncuentro},${d.longitudEncuentro}`;
    }
    if (this.tienePuntoEscrito) {
      const punto = [d.puntoEncuentro, d.lugarEntregaNombre].map(p => (p ?? '').trim()).filter(p => p !== '');
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(punto.join(', '))}`;
    }
    if (d.recogeEnLocal) {
      return this.latLocal != null && this.lngLocal != null
        ? `https://www.google.com/maps/dir/?api=1&destination=${this.latLocal},${this.lngLocal}`
        : null;
    }
    if (d.latitud != null && d.longitud != null) {
      return `https://www.google.com/maps/dir/?api=1&destination=${d.latitud},${d.longitud}`;
    }
    const partes = [d.direccionEntrega, d.lugarEntregaNombre].map(p => (p ?? '').trim()).filter(p => p !== '');
    if (!partes.length) return null;

    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(partes.join(', '))}`;
  }

  get notaComoLlegar(): string {
    if (this.vaAlPuntoDeEncuentro) return 'Se abre en tu app de mapas con la ruta al punto donde te entregamos.';
    if (this.tienePuntoEscrito) return 'Se abre en tu app de mapas buscando el punto de encuentro.';
    if (this.detalle?.recogeEnLocal) return 'Se abre en tu app de mapas con la ruta al local.';
    return this.tieneUbicacionExacta
      ? 'Se abre en tu app de mapas con la ruta trazada al punto exacto.'
      : 'Se abre en tu app de mapas con la dirección escrita.';
  }

  get yaLiquidado(): boolean {
    return this.esCredito && this.estadoPedido === 'PAGADO';
  }

  // Solo se puede imprimir/reenviar el ticket si ya hay algo que cobrar: NORMAL
  // entregado, o crédito con al menos un abono registrado (o ya liquidado).
  get puedeGenerarTicket(): boolean {
    if (!this.detalle) return false;
    if (this.esCredito) {
      return this.estadoPedido === 'PAGADO' || (this.detalle.abonos?.length ?? 0) > 0;
    }
    return this.estadoPedido === 'Entregado' || this.estadoPedido === 'PAGADO';
  }

  get fechaCompra(): string | null {
    return this.detalle?.fechaHoraRegistro ?? this.detalle?.fechaPedido ?? null;
  }

  /** Parte del abono que sale del saldo a favor del cliente (`app-usar-saldo-a-favor`, R8 del back); 0 = no se usa. */
  montoConSaldo = 0;

  /** Lo que se cobra en efectivo o transferencia. */
  get montoACobrar(): number {
    return Math.max(0, +((this.abonoForm.monto || 0) - this.montoConSaldo).toFixed(2));
  }

  get cambio(): number {
    return this.montoDado > 0 && this.montoACobrar > 0 && this.montoDado > this.montoACobrar
      ? +(this.montoDado - this.montoACobrar).toFixed(2)
      : 0;
  }

  private destroy$ = new Subject<void>();

  constructor(
    private readonly pedidosService: PedidosService,
    private readonly abonoService:   AbonoService,
    private readonly authService:    AuthService,
    private readonly negocioService: NegocioService,
    private readonly floresService:  FloresService,
    private readonly varianteService: VarianteService,
    private readonly router:         Router,
    private readonly grupoPedidoService: GrupoPedidoService,
    private readonly campanasService: CampanasService,
    private readonly clienteService: ClienteService,
    private readonly dineroDevuelto: DineroDevueltoService
  ) {}

  ngOnInit(): void {
    this.authService.userId$.pipe(takeUntil(this.destroy$)).subscribe(id => { this.idUsuario = id; });

    this.negocioService.getContactosPublicos().subscribe({
      next: c => {
        this.qrWhatsapp = c.whatsappUrl || null; this.qrFacebook = c.facebookUrl || null; this.qrInstagram = c.instagramUrl || null; this.qrTiktok = c.tiktokUrl || null; if (c.tiendaUrl) this.qrTienda = c.tiendaUrl;
        this.latLocal = c.latitud ?? null;
        this.lngLocal = c.longitud ?? null;
        this.contactosCargados = true;
      },
      error: () => {}
    });

    if (this.isAdmin) {
      this.campanasService.activa().pipe(takeUntil(this.destroy$)).subscribe({ next: c => this.campanaVigente = !!c });
    }
    this.prepararBuscadorArticulo();
    this.cargarDetalleCompleto();
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  /** Vuelve a pedir el detalle del pedido (la lista lo usa después de guardar la entrega desde su modal). */
  cargarDetalleCompleto(): void {
    this.cargandoDetalle = true;
    this.cargarPagosAnulados();
    this.pedidosService.getDetallePedido(this.pedido.pedido.id).subscribe({
      next: r => {
        this.detalle = r?.data ?? null;
        this.cargandoDetalle = false;
        // Después de bajarle el total a un pedido ya pagado, se pregunta qué pasa con lo que sobra (R-E1).
        if (this.revisarDineroDeMas) {
          this.revisarDineroDeMas = false;
          if (this.dineroDeMasDelDetalle > 0 && this.puedeResolverDineroDeMas) this.decidirDineroDeMas(false);
        }
        // Se pidió entrar directo a cambiar la forma de cobro: una sola vez, ya con el detalle (el aviso de campaña depende de él).
        const tipo = this.abrirCambioDeTipo;
        if (tipo && this.puedeCambiarTipo && this.puedeAbrirFormTipo && tipo !== this.tipoVigente) {
          this.abrirCambioDeTipo = null;
          this.abrirFormTipo();
          this.seleccionarTipo(tipo);
        }
      },
      error: () => { this.cargandoDetalle = false; }
    });
  }

  // ── Dinero de más al editar un pedido ya pagado (R-E1, 2026-12-18) ─────────────────
  /** Lo pone una edición que pudo bajar el total; al llegar el detalle nuevo se pregunta qué hacer con lo que sobra. */
  private revisarDineroDeMas = false;
  decidiendoDineroDeMas = false;

  /** Lo que el cliente pagó de más en un Apartado o Ir pagando al que se le bajó el total; 0 = nada. */
  get dineroDeMasDelDetalle(): number {
    if (!this.detalle || !this.esCredito || this.estaCancelado) return 0;
    const sobra = (this.detalle.totalPagado ?? 0) - (this.detalle.totalPedido ?? 0);
    return sobra > 0.005 ? Math.round(sobra * 100) / 100 : 0;
  }

  /** Mismos permisos que el back: quien puede bajar el total (cambiar artículo, quitar promoción) o decidir el dinero al cancelar. */
  get puedeResolverDineroDeMas(): boolean {
    return this.isAdmin && (this.authService.tieneAccion('pedidos/mis-pedidos', 'cambiar-articulo')
        || this.authService.tieneAccion('pedidos/mis-pedidos', 'quitar-promocion')
        || this.authService.tieneAccion('pedidos/mis-pedidos', 'cancelar-pedido'));
  }

  /** Pregunta si el dinero de más se le regresa al cliente o se le deja a favor, y lo anota. */
  async decidirDineroDeMas(desdeElBoton: boolean): Promise<void> {
    if (this.decidiendoDineroDeMas) return;
    const pedidoId = this.pedido.pedido.id;
    this.decidiendoDineroDeMas = true;
    const info = await this.dineroDevuelto.delPedidoOSinDatos(pedidoId);
    if (!info || !info.disponible || !((info.dineroDeMas ?? 0) > 0)) {
      this.decidiendoDineroDeMas = false;
      if (desdeElBoton) {
        Swal.fire({ icon: 'info', title: 'No se pudo revisar', text: 'Todavía no se puede anotar el dinero de más de este pedido. Vuelve a entrar e inténtalo otra vez.' });
      }
      return;
    }
    const destino = await preguntarDestinoDelDineroDeMas(info);
    if (!destino) {
      this.decidiendoDineroDeMas = false;
      return;
    }
    this.dineroDevuelto.resolverDineroDeMas(pedidoId, destino).subscribe({
      next: r => {
        this.decidiendoDineroDeMas = false;
        Swal.fire({ icon: 'success', title: 'Listo', text: r?.data?.mensaje || 'Quedó anotado.' });
        this.cargarDetalleCompleto();
      },
      error: err => {
        this.decidiendoDineroDeMas = false;
        this.avisarError(err, 'No se pudo anotar el dinero de más.');
        this.cargarDetalleCompleto();
      }
    });
  }

  // ── Devolver artículos de un pedido ya cobrado (R-G2, 2026-12-18) ─────────────────────
  devolviendoArticulos = false;

  /**
   * Solo un pedido ya cobrado: de contado entregado o a crédito liquidado. Uno sin cobrar se edita o se cancela.
   * Los ramos no, porque llevan líneas internas (el papel) que no se devuelven solas.
   */
  get puedeDevolverArticulos(): boolean {
    if (!this.isAdmin || this.esPedidoDeFlores || this.estaCancelado
        || !this.authService.tieneAccion('pedidos/mis-pedidos', 'devolver-articulos')) {
      return false;
    }
    const estado = (this.detalle?.estadoPedido ?? '').toUpperCase();
    return this.esCredito ? estado === 'PAGADO' : this.esContadoEntregado;
  }

  /** La ventana: por cada línea cuántas piezas regresan buenas y cuántas dañadas, una nota y, si sobra dinero, qué se hace. */
  async devolverArticulos(): Promise<void> {
    if (this.devolviendoArticulos || !this.puedeDevolverArticulos || !this.detalle) return;
    const pedidoId = this.pedido.pedido.id;
    const lineasDelPedido = (this.detalle.detalles ?? []).filter(linea => linea.id != null && linea.cantidad > 0);
    if (!lineasDelPedido.length) return;

    this.devolviendoArticulos = true;
    const dineroDelPedido = await this.dineroDevuelto.delPedidoOSinDatos(pedidoId);
    const puedeDejarseAFavor = !!dineroDelPedido?.puedeDejarseAFavor;
    const nombreDelCliente = dineroDelPedido?.duenoNombre?.trim() ? escaparHtml(dineroDelPedido.duenoNombre.trim()) : 'el cliente';

    const renglones = lineasDelPedido.map((linea, posicion) => {
      const nombre = escaparHtml(this.nombreVisible(linea.productoNombre) + (linea.talla ? ` · ${linea.talla}` : '') + (linea.color ? ` · ${linea.color}` : ''));
      const deUnaPromocion = linea.promocionId ? '<br><small style="color:#6b7280">🏷️ De una promoción: se devuelve completa</small>' : '';
      return `<tr>
        <td style="text-align:left;padding:4px">${nombre}${deUnaPromocion}</td>
        <td style="padding:4px">${linea.cantidad}</td>
        <td style="padding:4px"><input id="dev-buenas-${posicion}" type="number" min="0" max="${linea.cantidad}" value="0" class="swal2-input" style="width:70px;margin:0"></td>
        <td style="padding:4px"><input id="dev-danadas-${posicion}" type="number" min="0" max="${linea.cantidad}" value="0" class="swal2-input" style="width:70px;margin:0"></td>
      </tr>`;
    }).join('');
    const queHacerConElDinero = puedeDejarseAFavor
      ? `<p style="margin:12px 0 4px;text-align:left"><b>Si sobra dinero de lo que pagó:</b></p>
         <label style="display:block;text-align:left"><input type="radio" name="dev-destino" value="DEJARLO_A_FAVOR" checked> Dejarlo a favor de ${nombreDelCliente}</label>
         <label style="display:block;text-align:left"><input type="radio" name="dev-destino" value="REGRESARLO"> Regresárselo (queda como salida de dinero de hoy)</label>`
      : `<p style="margin:12px 0 0;text-align:left;font-size:.85rem">Si sobra dinero de lo que pagó, se le regresa y queda como salida de dinero de hoy, porque el pedido no tiene datos del cliente para dejárselo a favor.</p>`;

    const respuesta = await Swal.fire<{ lineas: LineaADevolver[]; nota: string | null; destino: DestinoDelDinero }>({
      title: 'Devolver artículos',
      width: 640,
      html: `<p style="margin:0 0 8px;text-align:left;font-size:.9rem">Las piezas <b>buenas</b> regresan al stock. Las <b>dañadas</b> no regresan y se anotan como pérdida, a lo que costaron.</p>
        <table style="width:100%;border-collapse:collapse;font-size:.9rem">
          <thead><tr><th style="text-align:left">Artículo</th><th>Tiene</th><th>Buenas</th><th>Dañadas</th></tr></thead>
          <tbody>${renglones}</tbody>
        </table>
        <textarea id="dev-nota" class="swal2-textarea" maxlength="200" placeholder="Nota (opcional): por qué lo devolvió" style="margin:12px 0 0;width:100%"></textarea>
        ${queHacerConElDinero}`,
      showCancelButton: true,
      confirmButtonText: 'Devolver',
      cancelButtonText: 'Cerrar',
      focusConfirm: false,
      preConfirm: () => this.leerLaDevolucion(lineasDelPedido, puedeDejarseAFavor)
    });
    if (!respuesta.isConfirmed || !respuesta.value) {
      this.devolviendoArticulos = false;
      return;
    }

    const { lineas, nota, destino } = respuesta.value;
    this.pedidosService.devolverArticulos(pedidoId, { lineas, nota, destinoDinero: destino }).subscribe({
      next: resultado => {
        this.devolviendoArticulos = false;
        Swal.fire({ icon: 'success', title: 'Listo', text: resultado?.data?.mensaje || 'Se devolvieron los artículos.' });
        this.cargarDetalleCompleto();
      },
      error: err => {
        this.devolviendoArticulos = false;
        this.avisarError(err, 'No se pudieron devolver los artículos.');
        this.cargarDetalleCompleto();
      }
    });
  }

  // ── Corregir el precio de un pedido ya cobrado (pedido del dueño, 2026-12-22) ───────────
  corrigiendoPrecio = false;

  /** Las mismas condiciones que «Devolver artículos»: admin, pedido ya cobrado, no un ramo ni cancelado. */
  get puedeCorregirPrecioCobrado(): boolean {
    return this.puedeDevolverArticulos;
  }

  /** Baja el precio de una línea que ya se cobró (ej. $275 que eran $270) y pregunta qué pasó con la diferencia. */
  async corregirPrecioCobrado(item: PedidoDetalleItem): Promise<void> {
    if (this.corrigiendoPrecio || !this.puedeCorregirPrecioCobrado || item?.id == null || item.promocionId) return;
    const pedidoId = this.pedido.pedido.id;
    const precioActual = Number(item.precioUnitario) || 0;
    this.corrigiendoPrecio = true;
    const dineroDelPedido = await this.dineroDevuelto.delPedidoOSinDatos(pedidoId);
    const puedeDejarseAFavor = !!dineroDelPedido?.puedeDejarseAFavor;
    const nombreDelCliente = dineroDelPedido?.duenoNombre?.trim() ? escaparHtml(dineroDelPedido.duenoNombre.trim()) : 'el cliente';
    const opcion = (valor: DestinoDeLaDiferencia, texto: string) =>
      `<label style="display:block;text-align:left;margin:2px 0"><input type="radio" name="cp-destino" value="${valor}"> ${texto}</label>`;
    const opciones = [
      this.esCredito ? '' : opcion('NO_SE_COBRO', 'No se le cobró: solo corrijo lo que dice el pedido'),
      opcion('REGRESARLO', 'Se la regresé (queda como salida de dinero de hoy)'),
      puedeDejarseAFavor ? opcion('DEJARLO_A_FAVOR', `Le queda a favor de ${nombreDelCliente}`) : ''
    ].join('');

    const respuesta = await Swal.fire<{ precio: number; destino: DestinoDeLaDiferencia; nota: string | null }>({
      title: 'Corregir el precio',
      width: 560,
      html: `<p style="margin:0 0 8px;text-align:left;font-size:.9rem">«${escaparHtml(this.nombreVisible(item.productoNombre))}» se cobró a `
        + `<b>$${precioActual.toFixed(2)}</b> por pieza (${item.cantidad} pieza${item.cantidad === 1 ? '' : 's'}). Solo se puede bajar; `
        + 'no cambia el catálogo. El pedido y su venta se recalculan.</p>'
        + `<input id="cp-precio" type="number" min="0.01" step="0.01" class="swal2-input" style="margin:0 0 8px" placeholder="Precio correcto por pieza">`
        + '<p style="margin:8px 0 4px;text-align:left"><b>¿Qué pasó con la diferencia?</b></p>' + opciones
        + '<textarea id="cp-nota" class="swal2-textarea" maxlength="200" placeholder="Nota (opcional): por qué se corrige" style="margin:10px 0 0;width:100%"></textarea>',
      showCancelButton: true,
      confirmButtonText: 'Corregir precio',
      cancelButtonText: 'Cerrar',
      focusConfirm: false,
      preConfirm: () => this.leerLaCorreccionDePrecio(precioActual)
    });
    if (!respuesta.isConfirmed || !respuesta.value) {
      this.corrigiendoPrecio = false;
      return;
    }

    const { precio, destino, nota } = respuesta.value;
    this.pedidosService.corregirPrecioCobrado(pedidoId, { detalleId: item.id as number, precioUnitario: precio, destinoDinero: destino, nota })
      .subscribe({
        next: resultado => {
          this.corrigiendoPrecio = false;
          this.cargarDetalleCompleto();
          this.pagoAnulado.emit();   // la tarjeta de Mis pedidos vuelve a leer el total
          Swal.fire({ icon: 'success', title: 'Precio corregido', text: resultado?.data?.mensaje || 'Se corrigió el precio.' });
        },
        error: err => {
          this.corrigiendoPrecio = false;
          this.avisarError(err, 'No se pudo corregir el precio.');
        }
      });
  }

  /** Revisa la ventana igual que el back: precio mayor a 0 y menor al de ahora, una opción elegida y la nota sin código. */
  private leerLaCorreccionDePrecio(precioActual: number): { precio: number; destino: DestinoDeLaDiferencia; nota: string | null } | false {
    const precioEscrito = Number((document.getElementById('cp-precio') as HTMLInputElement | null)?.value ?? '');
    if (!Number.isFinite(precioEscrito) || precioEscrito <= 0) {
      Swal.showValidationMessage('Escribe el precio correcto, mayor a cero (usa punto para los decimales).');
      return false;
    }
    const precio = Math.round(precioEscrito * 100) / 100;
    if (Math.abs(precio - precioActual) < 0.005) {
      Swal.showValidationMessage('Es el mismo precio de ahora.');
      return false;
    }
    if (precio > precioActual) {
      Swal.showValidationMessage(`En un pedido ya cobrado el precio solo se puede bajar (ahora está en $${precioActual.toFixed(2)}).`);
      return false;
    }
    const destino = (document.querySelector('input[name="cp-destino"]:checked') as HTMLInputElement | null)?.value as DestinoDeLaDiferencia | undefined;
    if (!destino) {
      Swal.showValidationMessage('Elige qué pasó con la diferencia.');
      return false;
    }
    const notaEscrita = ((document.getElementById('cp-nota') as HTMLTextAreaElement | null)?.value ?? '').trim();
    if (notaEscrita.length > 200) {
      Swal.showValidationMessage('La nota puede tener hasta 200 letras.');
      return false;
    }
    if (ETIQUETA_O_SCRIPT.test(notaEscrita)) {
      Swal.showValidationMessage('La nota no puede llevar código. Escribe solo el texto.');
      return false;
    }
    return { precio, destino, nota: notaEscrita || null };
  }

  /** Lee la ventana y revisa lo mismo que el back antes de mandarlo. Regresa false y marca el error si algo no cuadra. */
  private leerLaDevolucion(lineasDelPedido: PedidoDetalleItem[], puedeDejarseAFavor: boolean)
      : { lineas: LineaADevolver[]; nota: string | null; destino: DestinoDelDinero } | false {
    const piezasDe = (idDelCampo: string): number => {
      const valor = Number((document.getElementById(idDelCampo) as HTMLInputElement | null)?.value ?? 0);
      return Number.isFinite(valor) ? Math.floor(valor) : 0;
    };
    const lineas: LineaADevolver[] = [];
    for (let posicion = 0; posicion < lineasDelPedido.length; posicion++) {
      const linea = lineasDelPedido[posicion];
      const buenas = piezasDe(`dev-buenas-${posicion}`);
      const danadas = piezasDe(`dev-danadas-${posicion}`);
      if (buenas < 0 || danadas < 0) {
        Swal.showValidationMessage('Las piezas no pueden ser negativas.');
        return false;
      }
      if (buenas + danadas > linea.cantidad) {
        Swal.showValidationMessage(`De «${this.nombreVisible(linea.productoNombre)}» solo hay ${linea.cantidad}.`);
        return false;
      }
      if (buenas + danadas > 0) {
        lineas.push({ detalleId: linea.id as number, buenas, danadas });
      }
    }
    if (!lineas.length) {
      Swal.showValidationMessage('Escribe cuántas piezas regresan.');
      return false;
    }
    const notaEscrita = ((document.getElementById('dev-nota') as HTMLTextAreaElement | null)?.value ?? '').trim();
    if (notaEscrita.length > 200) {
      Swal.showValidationMessage('La nota puede tener hasta 200 letras.');
      return false;
    }
    if (ETIQUETA_O_SCRIPT.test(notaEscrita)) {
      Swal.showValidationMessage('La nota no puede llevar código. Escribe solo el texto.');
      return false;
    }
    const destinoElegido = (document.querySelector('input[name="dev-destino"]:checked') as HTMLInputElement | null)?.value;
    const destino: DestinoDelDinero = puedeDejarseAFavor && destinoElegido === 'DEJARLO_A_FAVOR' ? 'DEJARLO_A_FAVOR' : 'REGRESARLO';
    return { lineas, nota: notaEscrita || null, destino };
  }

  // ── Anular un pago (2026-12-11) ──────────────────────────────────────────────────
  /** Los pagos que se anularon en este pedido, con su motivo. */
  pagosAnulados: AbonoAnulado[] = [];
  anulandoPago = false;

  get puedeAnularPago(): boolean {
    return this.isAdmin && this.authService.tieneAccion('pedidos/mis-pedidos', 'anular-abono');
  }

  private cargarPagosAnulados(): void {
    if (!this.isAdmin) { this.pagosAnulados = []; return; }
    this.abonoService.anulados(this.pedido.pedido.id).subscribe({
      next: r => this.pagosAnulados = r?.data ?? [],
      error: () => this.pagosAnulados = []      // sin permiso o sin migración: el detalle sigue igual
    });
  }

  /** Lo que pasa al anular: un pago mixto se anula completo y lo que salió del saldo regresa a favor del cliente. */
  private avisoDeAnularPago(pagoElegido: AbonoDetalleItem, esDelGrupo: boolean): string {
    const enPesos = (cantidad: number) => escaparHtml(cantidad.toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }));
    const partesDelPago = pagoElegido.pagoRef
      ? (this.detalle?.abonos ?? []).filter(abono => abono.pagoRef === pagoElegido.pagoRef)
      : [pagoElegido];
    const totalDelPago = partesDelPago.reduce((suma, parte) => suma + parte.monto, 0);
    const delSaldoAFavor = partesDelPago.filter(parte => parte.metodoPago === 'SALDO_A_FAVOR')
      .reduce((suma, parte) => suma + parte.monto, 0);
    const cobrado = totalDelPago - delSaldoAFavor;
    const fecha = escaparHtml(pagoElegido.fechaPago ?? '');
    const parrafo = (texto: string, chico = false) =>
      `<p style="${chico ? 'font-size:.85rem;' : ''}margin:0 0 .5rem">${texto}</p>`;

    if (esDelGrupo) {
      return parrafo(`Pago de <b>${enPesos(pagoElegido.monto)}</b> del ${fecha}.`)
        + parrafo('Es un pago del grupo: se anula <b>completo</b> (todas sus partes) y el grupo vuelve a deber ese dinero.', true);
    }
    if (delSaldoAFavor > 0 && cobrado > 0) {
      const formaDeCobro = this.nombreDeFormaDePago(partesDelPago.find(parte => parte.metodoPago !== 'SALDO_A_FAVOR')?.metodoPago);
      return parrafo(`Pago de <b>${enPesos(totalDelPago)}</b> del ${fecha}: <b>${enPesos(delSaldoAFavor)}</b> del saldo a favor`
          + ` y <b>${enPesos(cobrado)}</b> ${formaDeCobro}.`)
        + parrafo(`Se anulan <b>las dos partes</b>. El pedido vuelve a deber ${enPesos(totalDelPago)} y los`
          + ` <b>${enPesos(delSaldoAFavor)}</b> del saldo regresan a favor del cliente. Si ya estaba pagado, regresa a «Falta pagar».`, true);
    }
    if (delSaldoAFavor > 0) {
      return parrafo(`Pago de <b>${enPesos(totalDelPago)}</b> del ${fecha}, hecho con el saldo a favor.`)
        + parrafo(`El pedido vuelve a deber ese dinero y los ${enPesos(delSaldoAFavor)} regresan a favor del cliente.`
          + ' Si ya estaba pagado, regresa a «Falta pagar».', true);
    }
    return parrafo(`Pago de <b>${enPesos(pagoElegido.monto)}</b> del ${fecha}.`)
      + parrafo('El pedido vuelve a deber ese dinero. Si ya estaba pagado, regresa a «Falta pagar».', true);
  }

  private nombreDeFormaDePago(metodoPago: string | undefined): string {
    switch (metodoPago) {
      case 'TRANSFERENCIA': return 'por transferencia';
      case 'TARJETA':       return 'con tarjeta';
      default:              return 'en efectivo';
    }
  }

  /** Anula un pago dado por error. Sin motivo no se deja: queda en el historial de pagos anulados. */
  async anularPago(a: AbonoDetalleItem): Promise<void> {
    if (this.anulandoPago || !this.puedeAnularPago) return;
    const esDelGrupo = !!this.grupo || (a.nota ?? '').startsWith('Abono del grupo');
    const r = await Swal.fire({
      icon: 'warning',
      title: 'Anular este pago',
      html: this.avisoDeAnularPago(a, esDelGrupo),
      input: 'textarea',
      inputLabel: '¿Por qué se anula? (obligatorio)',
      inputPlaceholder: 'Ej. me equivoqué de cliente, no había pagado, era transferencia…',
      inputAttributes: { maxlength: '200' },
      showCancelButton: true,
      confirmButtonText: 'Anular el pago',
      cancelButtonText: 'No anular',
      inputValidator: v => (v ?? '').trim() ? null : 'Escribe el motivo: sin él no se puede anular el pago'
    });
    if (!r.isConfirmed) return;
    this.anulandoPago = true;
    this.abonoService.anular(a.id, String(r.value).trim()).subscribe({
      next: res => {
        this.anulandoPago = false;
        const filas = (res?.data?.pedidos ?? []).map(p =>
          `Pedido #${p.pedidoId}: ${p.estadoPedido === 'PAGADO' ? 'Pagado' : 'Falta pagar $' + p.saldo.toFixed(2)}`
          + (p.entregado ? ' · Entregado' : ' · Falta entregar')).join('<br>');
        this.cargarDetalleCompleto();
        this.pagoAnulado.emit();
        Swal.fire({ icon: 'success', title: res?.data?.mensaje ?? 'Pago anulado', html: filas, confirmButtonText: 'Listo' });
      },
      error: err => {
        this.anulandoPago = false;
        this.avisarError(err, 'No se pudo anular el pago.');
      }
    });
  }

  get totalGeneral(): number {
    return this.detalle?.totalPedido
      ?? this.pedido.pedido.detalles.reduce((sum, d) => sum + d.sub_total, 0);
  }

  eliminando = new Set<PedidoDetalleItem>();

  /**
   * El botón "−".
   *
   * ⚠️ **Cambio 2026-09-22:** una línea que es parte de una promoción ya no se puede quitar
   * sola. Antes se podía, y el resto del combo se quedaba a precio promocional — o sea que se
   * seguía cobrando un descuento por una condición que ya no se cumplía, en silencio. El back
   * ahora lo rechaza; acá lo interceptamos antes de mandarlo para ofrecer la salida correcta
   * en vez de mostrar un error.
   */
  reducirCantidad(item: PedidoDetalleItem, pedidoId: number = this.pedido.pedido.id): void {
    if (this.eliminando.has(item) || item.productoId == null) return;

    if (item.promocionId) {
      this.ofrecerQuitarPromocionCompleta(item, pedidoId);
      return;
    }

    this.eliminando.add(item);

    this.pedidosService.eliminarDetalle(pedidoId, item.productoId, item.id).subscribe({
      next: () => {
        if (pedidoId !== this.pedido.pedido.id || this.esCredito) {
          // Línea de otro pedido del grupo: se recarga todo para que el total del grupo cuadre.
          // Apartado / Ir pagando: al bajar el total puede quedar Pagado (lo abonado ya lo cubre);
          // sin recargar, el estado de arriba seguía diciendo que debía hasta salir y volver a entrar.
          this.eliminando.delete(item);
          this.revisarDineroDeMas = pedidoId === this.pedido.pedido.id;
          this.cargarDetalleCompleto();
          return;
        }
        item.cantidad -= 1;
        if (item.cantidad <= 0 && this.detalle) {
          this.detalle.detalles = this.detalle.detalles.filter(d => d !== item);
        } else {
          item.subTotal = item.cantidad * item.precioUnitario;
        }
        // El back ya recalcula totalPedido bien server-side, pero acá no se vuelve a pedir
        // el detalle completo (para no perder el estado de la pantalla) — se recalcula igual
        // localmente sumando los subtotales que quedan, así el total mostrado no se queda viejo.
        if (this.detalle) {
          this.detalle.totalPedido = this.detalle.detalles.reduce((sum, d) => sum + d.subTotal, 0);
        }
        this.eliminando.delete(item);
      },
      error: (err) => {
        this.eliminando.delete(item);
        Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo quitar el artículo.' });
      }
    });
  }

  // Ver `imagen-placeholder.ts`: apuntaba a un png inexistente y provocaba un bucle infinito de
  // peticiones (50+ vistas en vivo en un pedido de flores, cuyos productos no tienen imagen).
  onImgError = onImagenError;

  irPedido(): void {
    this.regresarProductos.emit(false);
  }

  // ── Abono inline ──────────────────────────────────────────────────

  /** Unido, el dinero es del grupo (regla 2026-10-01): se abre «Abonar al grupo», no el de este pedido. */
  abrirFormAbono(): void {
    if (this.grupo) {
      this.mostrarFormAbono = false;
      this.bloqueGrupo?.mostrarAbono();
      return;
    }
    this.abonoForm = { monto: this.esApartado ? this.saldoPendiente : 0, fechaPago: this.hoy(), metodoPago: 'EFECTIVO', nota: '' };
    this.montoDado = 0;
    this.montoConSaldo = 0;
    this.verPorqueMontoFijo = false;
    this.mostrarFormAbono = true;
    // El formulario queda debajo de los datos del cliente y de entrega: sin esto parece que no pasó nada.
    setTimeout(() => document.querySelector('.dp-abono-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }

  /** Apartado: el monto queda fijo en el total; este botón explica por qué (QA 2026-10-08). */
  verPorqueMontoFijo = false;

  pasarApartadoAIrPagando(): void {
    this.mostrarFormAbono = false;
    this.abrirFormTipo();
    this.seleccionarTipo('FIADO');
  }

  cancelarFormAbono(): void {
    this.mostrarFormAbono = false;
  }

  /**
   * Mismo patrón que `/abonos`: revalidar el reloj antes de cobrar. Si es un ramo urgente y el
   * pago llega tarde, el back agrega el cargo y el total sube — cobrar el monto viejo dejaría el
   * pedido corto. Se llama en **todos** los pedidos (el back responde 200 sin cambios para los
   * que no son de flores), y si falla por red se cobra igual.
   *
   * ⚠️ Este es el **segundo** punto de cobro de la app; el otro es `/abonos`. Lo que se toque
   * aquí hay que revisarlo allá y al revés.
   */
  /** Aviso debajo del monto, al escribir: así no se llenan los demás campos para nada. */
  get errorMontoAbono(): string | null {
    const monto = this.abonoForm.monto;
    if (!(monto > 0) || !this.detalle) return null;
    if (monto - this.saldoPendiente > 0.01) return `Es más de lo que se debe: el saldo es de $${this.saldoPendiente.toFixed(2)}.`;
    if (this.esApartado && this.saldoPendiente - monto > 0.01) return `Es un Apartado: se paga completo ($${this.saldoPendiente.toFixed(2)}).`;
    return null;
  }

  registrarAbono(): void {
    if (this.registrandoAbono) return;
    if (!this.abonoForm.monto || this.abonoForm.monto <= 0) {
      Swal.fire({ icon: 'warning', title: 'Monto inválido', text: 'El monto debe ser mayor a 0.' });
      return;
    }
    if (this.esApartado && this.saldoPendiente - this.abonoForm.monto > 0.01) {
      this.avisarApartadoSinAbonos(this.abonoForm.monto);
      return;
    }
    this.registrandoAbono = true;
    this.floresService.revalidarAntesDePagar(this.pedido.pedido.id).subscribe({
      next: r => {
        if (!r?.cargoRecienAplicado) { this.ejecutarAbono(); return; }
        this.registrandoAbono = false;
        this.mostrarFormAbono = false;
        Swal.fire({
          icon: 'warning',
          title: 'El total de este pedido cambió',
          html: `<p>${r.mensaje ?? 'Se aplicó el cargo por entrega urgente porque el pago llegó después de la hora límite.'}</p>
                 <p>Nuevo total: <b>$${r.totalActual.toFixed(2)}</b></p>`,
          confirmButtonText: 'Entendido'
        }).then(() => this.cargarDetalleCompleto());
      },
      error: () => { this.ejecutarAbono(); }
    });
  }

  private ejecutarAbono(): void {
    this.registrandoAbono = true;
    const body: AbonoRequest = {
      monto:         this.abonoForm.monto,
      montoConSaldo: this.montoConSaldo > 0 ? this.montoConSaldo : undefined,
      usuarioId:  this.idUsuario,
      fechaPago:  this.abonoForm.fechaPago  || undefined,
      metodoPago: this.abonoForm.metodoPago || undefined,
      nota:       this.abonoForm.nota       || undefined,
      montoDado:  this.abonoForm.metodoPago === 'EFECTIVO' && this.montoACobrar > 0 && this.montoDado > 0 ? this.montoDado : undefined
    };
    const correoDisponibleSnap = this.correoDisponible;
    const enviarCorreoSnap     = this.enviarCorreo;
    const pedidoId             = this.pedido.pedido.id;
    // Saldo ANTES de este abono — this.detalle todavía no se recarga (cargarDetalleCompleto()
    // es async, no resuelve a tiempo para el texto del Swal de abajo).
    const totalPedidoSnap      = this.detalle?.totalPedido ?? 0;
    const totalPagadoPrevio    = this.detalle?.totalPagado ?? 0;

    this.abonoService.registrarAbono(pedidoId, body).subscribe({
      next: res => {
        this.registrandoAbono = false;
        const data          = res?.data;
        const cambioMostrar = this.cambio;
        this.mostrarFormAbono = false;
        this.enviarCorreo   = false;
        this.cargarDetalleCompleto();
        // Saldo calculado en local (saldo previo - este abono), no `data.saldoRestante` —
        // visto en vivo, el back podía devolver ese campo reflejando el saldo de ANTES del
        // abono en vez de después, mostrando un mensaje que no cuadraba con lo recién pagado.
        const saldoCalculado = +(totalPedidoSnap - totalPagadoPrevio - body.monto).toFixed(2);
        const liquidado      = data?.estadoPedido === 'PAGADO' || saldoCalculado <= 0;
        const txtSaldo       = body.montoConSaldo ? ` Del saldo a favor: $${body.montoConSaldo.toFixed(2)}.` : '';
        const txtCambio      = txtSaldo + (cambioMostrar > 0 ? ` Cambio al cliente: $${cambioMostrar.toFixed(2)}.` : '');

        const titulo = liquidado ? '¡Pedido liquidado!' : 'Abono registrado';
        const texto  = liquidado
          ? `El pedido #${pedidoId} ha sido liquidado.${txtCambio}`
          : `Saldo restante: $${saldoCalculado.toFixed(2)}.${txtCambio}`;

        const preguntarEntrega = liquidado && this.entregadoDetalle === false
          && this.authService.tieneAccion('pedidos/mis-pedidos', 'entregar');
        Swal.fire({ icon: 'success', title: titulo, text: texto, timer: 3000, showConfirmButton: false }).then(async () => {
          if (preguntarEntrega) {
            // E1: al liquidar se pregunta si ya se lo llevó (si no, queda "Falta entregar").
            await preguntarYEntregar(() => this.pedidosService.entregar(pedidoId), () => this.cargarDetalleCompleto());
          }
          if (correoDisponibleSnap && enviarCorreoSnap) {
            // Cliente con correo y checkbox marcado → enviar automáticamente al correo registrado
            this.enviarTicketPorCorreo(pedidoId, this.pedido.cliente.correoElectronico);
          } else if (!correoDisponibleSnap) {
            // Sin correo registrado → preguntar
            this.pedirCorreoPostTransaccion(pedidoId);
          }
        });
      },
      error: err => {
        this.registrandoAbono = false;
        Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo registrar el abono.' });
      }
    });
  }

  private pedirCorreoPostTransaccion(pedidoId: number): void {
    Swal.fire({
      title: '📧 ¿Enviar ticket por correo?',
      input: 'email',
      inputPlaceholder: 'correo@ejemplo.com',
      showCancelButton: true,
      confirmButtonText: 'Enviar',
      cancelButtonText: 'No, gracias',
      reverseButtons: true,
      inputValidator: v => (v && !v.includes('@')) ? 'Ingresa un correo válido' : null
    }).then(res => {
      if (res.isConfirmed && res.value) this.enviarTicketPorCorreo(pedidoId, res.value);
    });
  }

  private enviarTicketPorCorreo(pedidoId: number, correo: string): void {
    this.pedidosService.getDetallePedido(pedidoId).subscribe({
      next: r => {
        const d = r?.data;
        if (d) this.enviarTicketConDetalle(pedidoId, d, correo);
      },
      error: () => {}
    });
  }

  // ── Reenviar ticket: confirma primero con el correo del cliente ────

  reenviarComprobanteManual(): void {
    const pedidoId = this.pedido.pedido.id;
    this.pedidosService.getDetallePedido(pedidoId).subscribe({
      next: r => {
        const d = r?.data;
        if (!d) return;
        const correoReg = d.clienteCorreo || this.pedido?.cliente?.correoElectronico || '';
        this.confirmarCorreoYEnviar(pedidoId, d, correoReg);
      },
      error: () => Swal.fire({ title: 'Error', text: 'No se pudo obtener el detalle del pedido.', icon: 'error' })
    });
  }

  private confirmarCorreoYEnviar(pedidoId: number, d: PedidoDetalleResponse, correoReg: string): void {
    if (correoReg) {
      const nombre = d.clienteNombre || this.pedido.cliente.nombreCliente;
      Swal.fire({
        title: '📧 Reenviar ticket',
        // Nombre y correo los escribe el cliente: se escapan antes de meterlos en HTML.
        html: `¿Enviar el ticket al correo de <b>${escaparHtml(nombre)}</b>:<br><b>${escaparHtml(correoReg)}</b>?`,
        icon: 'question',
        showCancelButton: true,
        showDenyButton: true,
        confirmButtonText: 'Sí, enviar',
        denyButtonText: 'Usar otro correo',
        cancelButtonText: 'Cancelar'
      }).then(res => {
        if (res.isConfirmed) this.enviarTicketConDetalle(pedidoId, d, correoReg);
        else if (res.isDenied) this.pedirCorreoManualYEnviar(pedidoId, d);
      });
    } else {
      this.pedirCorreoManualYEnviar(pedidoId, d);
    }
  }

  private pedirCorreoManualYEnviar(pedidoId: number, d: PedidoDetalleResponse): void {
    Swal.fire({
      title: '📧 Reenviar comprobante',
      input: 'email',
      inputPlaceholder: 'correo@ejemplo.com',
      showCancelButton: true,
      confirmButtonText: 'Enviar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      inputValidator: v => (!v || !v.includes('@')) ? 'Ingresa un correo válido' : null,
    }).then(res => {
      if (res.isConfirmed && res.value) this.enviarTicketConDetalle(pedidoId, d, res.value as string);
    });
  }

  private enviarTicketConDetalle(pedidoId: number, d: PedidoDetalleResponse, correo: string): void {
    const tipo: ITicketData['tipo'] = d.estadoPedido === 'PAGADO' ? 'liquidado'
      : d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO' ? 'abono' : 'venta';
    const html = generarHtmlTicket({
      tipo,
      numero:         d.pedidoId,
      fecha:          this.formatearFechaTicket(d),
      cliente:        d.clienteNombre || this.pedido.cliente.nombreCliente,
      ...pagoParaReimprimir(d),
      total:          d.totalPedido,
      totalPagado:    d.totalPagado ?? null,
      saldoPendiente: d.saldoPendiente > 0 ? d.saldoPendiente : null,
      abonos:         (d.abonos ?? []).map(a => ({ monto: a.monto, fecha: a.fechaPago })),
      articulos:      d.detalles.map(det => articuloDeDetalle(det)),
      qrTienda:   this.qrTienda,
      qrWhatsapp: this.qrWhatsapp,
      qrFacebook: this.qrFacebook,
      qrInstagram: this.qrInstagram,
      qrTiktok:  this.qrTiktok
    });
    this.pedidosService.reenviarComprobante(pedidoId, { correo, ticketHtml: html }).subscribe({
      next: (r2: any) => Swal.fire({ title: '✅ Enviado', text: r2?.data ?? `Ticket enviado a ${correo}`, icon: 'success', timer: 2000, showConfirmButton: false }),
      error: err => Swal.fire({ title: 'Error al enviar', text: err?.error?.mensaje ?? 'No se pudo enviar el correo.', icon: 'error' })
    });
  }

  // ── Imprimir ticket (junto a reenviar) ─────────────────────────────

  imprimirTicketDetalle(): void {
    if (this.imprimiendoTicket) return;
    this.imprimiendoTicket = true;
    const pedidoId = this.pedido.pedido.id;

    this.pedidosService.getDetallePedido(pedidoId).subscribe({
      next: r => {
        this.imprimiendoTicket = false;
        const d = r?.data;
        if (!d) {
          Swal.fire({ title: 'No se encontró el detalle del pedido', icon: 'warning' });
          return;
        }

        if (d.metodoPago || d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO') {
          Swal.fire({
            title: `Ticket pedido #${pedidoId}`,
            text: '¿Deseas imprimir el ticket?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: '🖨️ Imprimir ticket',
            cancelButtonText: 'Cancelar'
          }).then(res => {
            if (res.isConfirmed) this.imprimirConDetalle(d, null);
          });
          return;
        }

        // Pedido NORMAL antiguo sin metodoPago guardado en BD → preguntar forma de pago
        Swal.fire({
          title: `Ticket pedido #${pedidoId}`,
          text: '¿Cómo se pagó este pedido?',
          icon: 'question',
          input: 'radio',
          inputOptions: { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', TARJETA: 'Tarjeta' },
          inputValue: 'EFECTIVO',
          showCancelButton: true,
          confirmButtonText: 'Imprimir 🖨️',
          cancelButtonText: 'Cancelar',
          inputValidator: v => (!v ? 'Selecciona la forma de pago' : null)
        }).then(res => {
          if (res.isConfirmed) this.imprimirConDetalle(d, res.value);
        });
      },
      error: err => {
        this.imprimiendoTicket = false;
        Swal.fire({ title: 'Error al obtener el pedido', text: err?.error?.mensaje ?? 'No se pudo generar el ticket.', icon: 'error' });
      }
    });
  }

  private imprimirConDetalle(d: PedidoDetalleResponse, metodoElegido: string | null): void {
    const tipo: ITicketData['tipo'] = d.estadoPedido === 'Entregado' || d.estadoPedido === 'PAGADO' ? 'venta'
      : d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO' ? 'abono' : 'venta';
    const { metodoPago, montoDado, cambio } = pagoParaReimprimir(d, metodoElegido);
    imprimirTicket(generarHtmlTicket({
      tipo,
      numero:         d.pedidoId,
      fecha:          this.formatearFechaTicket(d),
      cliente:        d.clienteNombre || this.pedido.cliente.nombreCliente,
      metodoPago,
      total:          d.totalPedido,
      totalPagado:    d.totalPagado ?? null,
      saldoPendiente: d.saldoPendiente > 0 ? d.saldoPendiente : null,
      abonos:         (d.abonos ?? []).map(a => ({ monto: a.monto, fecha: a.fechaPago })),
      montoDado,
      cambio,
      articulos: d.detalles.map(det => articuloDeDetalle(det)),
      qrTienda:   this.qrTienda,
      qrWhatsapp: this.qrWhatsapp,
      qrFacebook: this.qrFacebook,
      qrInstagram: this.qrInstagram,
      qrTiktok:  this.qrTiktok
    }));
  }

  private formatearFechaTicket(d: PedidoDetalleResponse): string | undefined {
    const fecha = d.fechaHoraRegistro || d.fechaPedido;
    if (!fecha) return undefined;
    return new Date(fecha).toLocaleString('es-MX', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  private hoy(): string {
    return hoyIso();
  }

  // ════════════════════════════════════════════════════════════════════════════════
  //  Editar un pedido ya creado (2026-09-22)
  // ════════════════════════════════════════════════════════════════════════════════

  // ── 1. Cambiar la forma de cobro ────────────────────────────────────────────────

  mostrarFormTipo = false;
  cambiandoTipo   = false;
  // Arranca sin tipo elegido: preseleccionar uno hacía que el resaltado pareciera la forma de
  // cobro vigente, y la vigente (deshabilitada) pareciera bloqueada.
  tipoForm: { tipoPedido: TipoPedido | null; montoCobrado: number; descripcion: string } =
    { tipoPedido: null, montoCobrado: 0, descripcion: '' };

  readonly tiposPedido: { valor: TipoPedido; etiqueta: string; ayuda: string }[] = [
    { valor: 'NORMAL',   etiqueta: 'Normal (contado)', ayuda: 'Se paga completo ahora' },
    { valor: 'APARTADO', etiqueta: 'Apartado',         ayuda: 'Sin dinero: lo paga completo al recogerlo' },
    { valor: 'FIADO',    etiqueta: 'Ir pagando',       ayuda: 'Ya dio algo y va abonando' }
  ];

  get tipoActual(): string {
    return this.detalle?.tipoPedido ?? this.pedido?.pedido?.tipoPedido ?? '';
  }

  /** Pedidos viejos traen el tipo vacío: son de contado. */
  get tipoVigente(): TipoPedido {
    return (this.tipoActual || 'NORMAL').toUpperCase() as TipoPedido;
  }

  get saldoPendiente(): number {
    return this.detalle?.saldoPendiente ?? 0;
  }

  /**
   * El pedido que el cliente hizo desde su cuenta y nadie ha cobrado ni apartado (contado con estado
   * 'Pendiente'). Se pasa a Apartado o Ir pagando aquí; para cobrarlo completo está 💵 Cobrar de la card.
   */
  get esPedidoEnLinea(): boolean {
    return this.tipoVigente === 'NORMAL' && this.estadoPedido.toLowerCase() === 'pendiente';
  }

  /**
   * Lo que falta en un pedido a crédito que ya tiene abonos; `null` si no aplica. Se calcula
   * contra `totalGeneral` porque quitar un artículo recalcula el total aquí sin volver a pedir el
   * detalle, y `saldoPendiente` del back se quedaría con el total viejo.
   */
  get debeCredito(): number | null {
    const estado = this.estadoPedido.toUpperCase();
    if (!this.esCredito || estado === 'PAGADO' || estado === 'CANCELADO') return null;
    const pagado = this.detalle?.totalPagado ?? 0;
    if (pagado <= 0) return null;
    return Math.max(0, Math.round((this.totalGeneral - pagado) * 100) / 100);
  }

  /**
   * Pasar a contado exige que no quede saldo. Si queda, el monto arranca en el saldo completo
   * para que el admin no tenga que calcularlo de memoria — que es de donde salían los errores.
   */
  get cobroSugerido(): number {
    return this.tipoForm.tipoPedido === 'NORMAL' ? this.saldoPendiente : 0;
  }

  get cambioDejaSaldoSinCobrar(): boolean {
    return this.tipoForm.tipoPedido === 'NORMAL'
        && this.saldoPendiente > 0
        && (this.tipoForm.montoCobrado ?? 0) < this.saldoPendiente;
  }

  abrirFormTipo(): void {
    this.tipoForm = { tipoPedido: null, montoCobrado: 0, descripcion: '' };
    this.mostrarFormTipo = true;
  }

  /** Un Apartado es sin dinero: si el cliente ya dio algo, el pedido es Ir pagando. En un grupo cuenta lo de todos. */
  get tieneDinero(): boolean {
    if (this.grupo) return this.dineroDelCambio > 0;
    return !this.esContadoEntregado && (this.detalle?.totalPagado ?? 0) > 0;
  }

  /** Lo que ya dio el cliente: del grupo completo si el pedido está unido, si no del pedido. */
  get dineroDelCambio(): number {
    return this.grupo ? (this.grupo.pagadoGrupo ?? 0) : (this.detalle?.totalPagado ?? 0);
  }

  /** Los pedidos que cambian juntos: "#1159, #1160". */
  get pedidosDelGrupoTexto(): string {
    return (this.grupo?.pedidos ?? [])
      .filter(p => (p.estadoPedido ?? '').toLowerCase() !== 'cancelado')
      .map(p => `#${p.pedidoId}`).join(', ');
  }

  get esApartado(): boolean {
    return (this.detalle?.tipoPedido ?? this.pedido?.pedido?.tipoPedido) === 'APARTADO';
  }

  /** Un Apartado solo acepta el pago completo; para un adelanto hay que pasarlo a Ir pagando. */
  private avisarApartadoSinAbonos(monto: number): void {
    const puedeCambiar = this.puedeCambiarTipo && this.puedeAbrirFormTipo;
    Swal.fire({
      icon: 'info',
      title: 'Un Apartado se paga completo',
      html: `<p>Un Apartado es un pedido sin dinero: el cliente lo paga completo
             (<b>$${this.saldoPendiente.toFixed(2)}</b>) cuando lo recoge.</p>
             <p>Si te dejó un adelanto, primero cambia el pedido a <b>Ir pagando</b> y ahí registra el abono.</p>`,
      showCancelButton: puedeCambiar,
      confirmButtonText: puedeCambiar ? '🔁 Cambiar a Ir pagando' : 'Entendido',
      cancelButtonText: 'Cancelar'
    }).then(res => {
      if (!res.isConfirmed || !puedeCambiar) return;
      this.mostrarFormAbono = false;
      this.abrirFormTipo();
      this.seleccionarTipo('FIADO');
      this.tipoForm.montoCobrado = monto;
    });
  }

  private queSigueTrasCambiarTipo(tipo: TipoPedido): string {
    switch (tipo) {
      case 'APARTADO':
        return 'Un Apartado es sin dinero. Cuando el cliente venga a recogerlo, cobra el total con '
          + '<b>💳 Registrar abono</b>: se paga completo, en un solo pago.';
      case 'FIADO':
        return 'Cada vez que el cliente dé dinero, regístralo con <b>💳 Registrar abono</b>. '
          + 'Cuando complete el total, el pedido queda Pagado solo.';
      default:
        return 'El pedido queda cobrado de contado.';
    }
  }

  enviandoCodigoCampana = false;
  /** Hay una campaña vigente hoy: solo entonces el administrador puede mandar el código de cliente (QR) desde el pedido. */
  campanaVigente = false;

  /** Formato de un correo (el back lo vuelve a validar). */
  private static readonly CORREO_VALIDO = /^[A-Za-z0-9._%+'\-]+@[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

  /**
   * Manda por correo el código (QR) de campaña de este pedido, solo con campaña vigente. Pregunta el correo (ya viene el del cliente si lo tiene,
   * se puede escribir otro) y, si el pedido todavía no tiene código, también el nombre y el teléfono para crear a la persona. El correo se valida.
   */
  async enviarCodigoDeCampana(): Promise<void> {
    if (this.enviandoCodigoCampana) return;
    const yaTiene = !!this.detalle?.tieneCodigoDeCampana;
    const c = this.pedido?.cliente;
    const esc = (t: string | null | undefined) => escaparHtml(t ?? '');
    const r = await Swal.fire({
      title: yaTiene ? 'Enviar el código de campaña' : 'Crear y enviar el código de campaña',
      html: `<p style="font-size:.85rem;margin:0 0 .6rem">${yaTiene
        ? 'Se vuelve a mandar su código al correo que escribas. Déjalo como está para usar el que ya tiene.'
        : 'Este pedido todavía no tiene código. Se le crea a la persona, esta compra cuenta para su meta y se le manda su QR.'}</p>`
        + `<input id="qr-correo" class="swal2-input" type="email" placeholder="correo@ejemplo.com" value="${esc(c?.correoElectronico)}">`
        + (yaTiene ? '' : `<input id="qr-nombre" class="swal2-input" type="text" placeholder="Nombre de la persona" value="${esc(c?.nombreCliente)}">`
          + `<input id="qr-tel" class="swal2-input" type="tel" placeholder="Teléfono (opcional)" value="${esc(c?.numeroTelefonico)}">`),
      showCancelButton: true, confirmButtonText: 'Enviar código', cancelButtonText: 'Cancelar',
      focusConfirm: false,
      preConfirm: () => {
        const val = (id: string) => ((document.getElementById(id) as HTMLInputElement | null)?.value ?? '').trim();
        const correo = val('qr-correo'), nombre = val('qr-nombre'), telefono = val('qr-tel');
        if (correo && (correo.length > 254 || !DetallePedidoComponent.CORREO_VALIDO.test(correo))) { Swal.showValidationMessage('El correo no es válido: debe verse como nombre@dominio.com'); return false; }
        if (!yaTiene && !correo) { Swal.showValidationMessage('Escribe el correo al que se manda el código'); return false; }
        if (!yaTiene && !nombre) { Swal.showValidationMessage('Escribe el nombre de la persona'); return false; }
        return { correo: correo || undefined, nombre: nombre || undefined, telefono: telefono || undefined };
      }
    });
    if (!r.isConfirmed || !r.value) return;
    this.enviandoCodigoCampana = true;
    this.campanasService.reenviarCodigo(this.pedido.pedido.id, r.value as { correo?: string; nombre?: string; telefono?: string }).subscribe({
      next: () => {
        this.enviandoCodigoCampana = false;
        Swal.fire({ icon: 'success', title: 'Código enviado', timer: 1800, showConfirmButton: false });
        this.cargarDetalleCompleto();
      },
      error: err => {
        this.enviandoCodigoCampana = false;
        if (err?.status === 409) this.campanaVigente = false;      // la campaña venció con la pantalla abierta
        if (err?.status === 502) this.cargarDetalleCompleto();      // la persona ya quedó creada aunque el correo no salió
        this.avisarError(err, 'No se pudo enviar el código.');
      }
    });
  }

  guardandoDatosCliente = false;

  /** Agrega los datos del cliente a un pedido que no tiene cliente: el mismo formulario que «Cliente sin registro» de Venta directa. */
  async agregarDatosDelCliente(): Promise<void> {
    if (this.guardandoDatosCliente || this.guardandoArticulo) return;
    // Si el cliente ya es un «cliente sin registro» (solo con nombre), se corrige con el mismo formulario ya lleno: el PUT guarda todos los campos.
    if (this.detalle?.clienteSinRegistro) { await this.editarDatosDelCliente(); return; }
    // Si el pedido ya tiene un cliente con nombre pero sin correo ni teléfono, se parte de sus datos; si es la cuenta de quien vende (tiene correo propio) no se precarga nada.
    const c = this.pedido?.cliente;
    const solo = !c?.correoElectronico && !c?.numeroTelefonico;
    const datos = await pedirDatosDelCliente({
      titulo: 'Datos del cliente',
      aviso: 'Este pedido no tiene los datos de un cliente. Correo y teléfono son opcionales, pero sin correo no se le puede mandar su ticket ni su código de campaña.',
      textoBoton: 'Guardar datos',
      inicial: { nombre: solo ? (this.detalle?.clienteTitular ?? '') : '' }
    });
    if (!datos) return;
    this.guardarDatosCliente(this.pedidosService.agregarDatosCliente(this.pedido.pedido.id, datos), 'No se pudieron guardar los datos del cliente.', 'Datos del cliente guardados');
  }

  /** Corrige los datos del cliente (los que se capturaron en Venta directa o en el pedido): mismo formulario, ya lleno. */
  async editarDatosDelCliente(): Promise<void> {
    const p = this.detalle?.clienteSinRegistro;
    if (this.guardandoDatosCliente || this.guardandoArticulo || !p) return;
    const datos = await pedirDatosDelCliente({
      titulo: 'Editar datos del cliente',
      aviso: 'Corrige los datos de este cliente. Si cambias el correo, hay que volver a verificarlo.',
      textoBoton: 'Guardar cambios',
      inicial: { nombre: p.nombre, segundoNombre: p.segundoNombre, apellido: p.apellido, apellidoMaterno: p.apellidoMaterno,
        fechaNacimiento: p.fechaNacimiento, sexo: p.sexo, correo: p.correo, telefono: p.telefono }
    });
    if (!datos) return;
    this.guardarDatosCliente(this.pedidosService.editarDatosCliente(this.pedido.pedido.id, datos), 'No se pudieron guardar los cambios del cliente.', 'Datos del cliente actualizados');
  }

  /** El indicador de «guardando» se quita hasta que llega el detalle recargado (si no, se podría volver a pulsar con datos viejos en pantalla). */
  private guardarDatosCliente(llamada: Observable<unknown>, errorPorDefecto: string, exito = 'Datos guardados', alFallar?: () => void, alGuardar?: () => void): void {
    this.guardandoDatosCliente = true;
    llamada.subscribe({
      next: () => {
        alGuardar?.();
        if (!Swal.isVisible()) Swal.fire({ icon: 'success', title: exito, timer: 1500, showConfirmButton: false });
        this.guardandoDatosCliente = false;
        this.cargarDetalleCompleto();    // mientras llega el detalle nuevo, los botones de datos siguen apagados (cargandoDetalle)
      },
      error: err => { this.guardandoDatosCliente = false; alFallar?.(); this.avisarError(err, errorPorDefecto); }
    });
  }

  /** Datos de quien recibe: con permiso abre el formulario completo de entrega; sin él, solo se corrige el nombre. */
  async editarQuienRecibe(): Promise<void> {
    if (this.guardandoDatosCliente || this.guardandoArticulo) return;
    // Con permiso de editar entrega se abre el formulario completo de la card (quien recibe, dirección, referencias, lugar, fecha, mapa…), como en Venta directa.
    if (this.authService.tieneAccion('pedidos/mis-pedidos', 'editar-entrega')) { this.editarEntrega.emit(this.pedido.pedido.id); return; }
    const actual = this.detalle?.nombreReceptor ?? '';
    const r = await Swal.fire({
      title: actual ? 'Editar datos de quien recibe' : 'Datos de quien recibe',
      html: '<p style="font-size:.85rem;margin:0 0 .4rem">La persona que recibe el pedido, si no es el mismo cliente.</p>'
        + `<input id="qr-nombre" class="swal2-input" type="text" maxlength="150" placeholder="Nombre de quien recibe" aria-label="Nombre de quien recibe" value="${escaparHtml(actual)}">`,
      showCancelButton: true, confirmButtonText: 'Guardar', cancelButtonText: 'Cancelar', focusConfirm: false,
      preConfirm: () => {
        const n = ((document.getElementById('qr-nombre') as HTMLInputElement | null)?.value ?? '').trim();
        if (n.replace(/[^\p{L}]/gu, '').length < 3) { Swal.showValidationMessage('El nombre debe tener al menos 3 letras'); return false; }
        return n;
      }
    });
    if (!r.isConfirmed || !r.value) return;
    this.guardarDatosCliente(this.pedidosService.actualizarEntrega(this.pedido.pedido.id, { nombreReceptor: r.value as string }), 'No se pudo guardar el nombre de quien recibe.', 'Datos de quien recibe guardados');
  }

  /** Cuál dato se muestra del pedido en la card de Mis pedidos: el del cliente o el de quien recibe. Siempre tiene que haber uno (tickets y otras pantallas siguen igual por ahora). */
  get datosVisibles(): 'CLIENTE' | 'RECEPTOR' | null { return this.detalle?.datosVisibles ?? null; }
  get tieneNombreDeCliente(): boolean { return !!this.detalle?.tieneDatosDeCliente; }
  get tieneNombreDeReceptor(): boolean { return !!(this.detalle?.nombreReceptor ?? '').trim(); }

  mostrarDatosDe(quien: 'CLIENTE' | 'RECEPTOR', ev?: Event): void {
    if (this.guardandoDatosCliente || this.datosVisibles === quien) return;
    const radio = ev?.target as HTMLInputElement | undefined;
    // Si el back lo rechaza, el radio vuelve a quedar como estaba (el navegador ya lo había marcado).
    this.guardarDatosCliente(this.pedidosService.cambiarDatosVisibles(this.pedido.pedido.id, quien), 'No se pudo cambiar cuál dato se muestra.', 'Listo, se mostrarán esos datos',
      () => radio?.closest('fieldset')?.querySelectorAll<HTMLInputElement>('input[type=radio]').forEach(r => { r.checked = r.value === this.datosVisibles; }),
      () => { if (this.detalle) this.detalle.datosVisibles = quien; });
  }

  /**
   * Pasa un artículo (o parte de sus piezas) de este pedido a OTRO cliente, en un pedido nuevo con la misma forma de cobro. Lo ya pagado en este pedido se
   * queda aquí. Pasos: cuántas piezas y a qué tipo de cliente → buscar al cliente registrado, o capturar uno nuevo → confirmar.
   */
  async pasarACliente(item: PedidoDetalleItem): Promise<void> {
    if (this.guardandoArticulo || this.guardandoDatosCliente || item?.id == null) return;
    if (this.grupo) { Swal.fire({ icon: 'info', title: 'Pedido unido', text: 'Este pedido está unido a otros: sepáralo del grupo antes de pasar un artículo a otro cliente.' }); return; }
    if ((item as any).conPrecioDeCampana) { Swal.fire({ icon: 'info', title: 'Precio de campaña', text: 'Este artículo lleva el precio de campaña de este cliente y ese precio no se pasa a otro cliente. Cambia su precio con el botón «$» si quieres pasarlo.' }); return; }
    const total = Math.max(1, Number(item.cantidad) || 1);
    const unico = this.lineasVisibles.filter(d => !d.promocionId).length <= 1;
    // Si es el único artículo del pedido no se pueden pasar todas las piezas (el pedido no se deja vacío).
    const max = unico ? total - 1 : total;
    if (max < 1) { Swal.fire({ icon: 'info', title: 'No se puede', text: 'Es el único artículo del pedido y tiene una sola pieza: el pedido no se puede dejar vacío. Cancélalo o cambia su cliente.' }); return; }
    const nombre = escaparHtml(this.nombreVisible(item.productoNombre));
    const p1 = await Swal.fire({
      title: 'Pasar a otro cliente',
      html: `<p style="font-size:.85rem;margin:0 0 .6rem">Se crea un pedido nuevo para el otro cliente con «${nombre}». Lo que ya se pagó en este pedido se queda aquí.</p>`
        + `<label style="display:block;font-size:.85rem">Piezas a pasar (máximo ${max})<input id="pc-cant" class="swal2-input" type="number" min="1" max="${max}" step="1" value="${max}"></label>`
        + '<div style="text-align:left;margin:.5rem auto;max-width:18rem;font-size:.9rem">'
        + '<label style="display:block"><input type="radio" name="pc-tipo" value="registrado" checked> Cliente registrado</label>'
        + '<label style="display:block"><input type="radio" name="pc-tipo" value="nuevo"> Cliente nuevo (nombre y contacto)</label></div>',
      showCancelButton: true, confirmButtonText: 'Siguiente', cancelButtonText: 'Cancelar', focusConfirm: false,
      preConfirm: () => {
        const cant = Number((document.getElementById('pc-cant') as HTMLInputElement | null)?.value);
        const tipo = (document.querySelector('input[name="pc-tipo"]:checked') as HTMLInputElement | null)?.value ?? 'registrado';
        if (!Number.isInteger(cant) || cant < 1 || cant > max) { Swal.showValidationMessage(`Escribe de 1 a ${max} pieza(s)`); return false; }
        return { cant, tipo };
      }
    });
    if (!p1.isConfirmed || !p1.value) return;
    const { cant, tipo } = p1.value as { cant: number; tipo: string };

    let destino: { clienteId?: number; clienteSinRegistroId?: number } | null = null;
    let nuevoCliente: { n: string; ap: string; co: string; te: string } | null = null;
    let nombreDestino = '';
    try {
      if (tipo === 'registrado') {
        const t = await Swal.fire({ title: 'Buscar cliente', input: 'text', inputLabel: 'Escribe parte del nombre', inputPlaceholder: 'Nombre del cliente',
          showCancelButton: true, confirmButtonText: 'Buscar', cancelButtonText: 'Cancelar',
          inputValidator: v => (v ?? '').trim().length < 2 ? 'Escribe al menos 2 letras' : null });
        if (!t.isConfirmed) return;
        this.guardandoArticulo = true;
        let res: any;
        try { res = await this.clienteService.buscarClientes((t.value as string).trim(), 0, 10).toPromise(); } finally { this.guardandoArticulo = false; }
        const lista: any[] = res?.data?.list ?? [];
        if (!lista.length) { Swal.fire({ icon: 'info', title: 'Sin resultados', text: 'No hay clientes registrados con ese nombre. Prueba con «Cliente nuevo».' }); return; }
        const opciones = new Map<string, string>();   // lo que ve el select: ESCAPADO (Swal lo pone como HTML)
        const nombres = new Map<string, string>();    // para el texto de confirmación: sin escapar
        lista.forEach(c => {
          const etiqueta = `${c.nombrePersona ?? ''} ${c.apeidoPaterno ?? ''}`.trim() + (c.correoElectronico ? ' — ' + c.correoElectronico : '') + ` (#${c.id})`;
          opciones.set(String(c.id), escaparHtml(etiqueta));
          nombres.set(String(c.id), etiqueta);
        });
        const e = await Swal.fire({ title: 'Elige al cliente', input: 'select', inputOptions: opciones, inputPlaceholder: 'Selecciona…',
          showCancelButton: true, confirmButtonText: 'Elegir', cancelButtonText: 'Cancelar', inputValidator: v => v ? null : 'Elige un cliente' });
        if (!e.isConfirmed) return;
        destino = { clienteId: Number(e.value) };
        nombreDestino = nombres.get(String(e.value)) ?? '';
      } else {
        const f = await Swal.fire({
          title: 'Cliente nuevo',
          html: '<input id="cn-nombre" class="swal2-input" type="text" placeholder="Nombre" aria-label="Nombre">'
            + '<input id="cn-apellido" class="swal2-input" type="text" placeholder="Apellido (opcional)" aria-label="Apellido">'
            + '<input id="cn-correo" class="swal2-input" type="email" placeholder="correo@ejemplo.com (opcional)" aria-label="Correo">'
            + '<input id="cn-tel" class="swal2-input" type="tel" placeholder="Teléfono de 10 dígitos (opcional)" aria-label="Teléfono">',
          showCancelButton: true, confirmButtonText: 'Siguiente', cancelButtonText: 'Cancelar', focusConfirm: false,
          preConfirm: () => {
            const val = (id: string) => ((document.getElementById(id) as HTMLInputElement | null)?.value ?? '').trim();
            const n = val('cn-nombre'), ap = val('cn-apellido'), co = val('cn-correo'), te = val('cn-tel');
            if (n.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '').length < 3) { Swal.showValidationMessage('El nombre debe tener al menos 3 letras'); return false; }
            if (co && (co.length > 150 || !DetallePedidoComponent.CORREO_VALIDO.test(co))) { Swal.showValidationMessage('El correo no es válido: debe verse como nombre@dominio.com'); return false; }
            if (ap && ap.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '').length < 3) { Swal.showValidationMessage('El apellido debe tener al menos 3 letras (o déjalo vacío)'); return false; }
            if (te && !/^\d{10}$/.test(te.replace(/[\s()+-]/g, '').replace(/^52(?=\d{10}$)/, ''))) { Swal.showValidationMessage('El teléfono debe tener 10 dígitos (solo números)'); return false; }
            return { n, ap, co, te };
          }
        });
        if (!f.isConfirmed || !f.value) return;
        nuevoCliente = f.value as { n: string; ap: string; co: string; te: string };
        nombreDestino = `${nuevoCliente.n} ${nuevoCliente.ap}`.trim();
      }
    } catch (err) {
      this.avisarError(err, 'No se pudo preparar al cliente.');
      return;
    }
    if (!destino && !nuevoCliente) return;

    const ok = await Swal.fire({ icon: 'question', title: '¿Pasar el artículo?',
      html: `Se pasan <b>${cant}</b> pieza(s) de «${nombre}» a <b>${escaparHtml(nombreDestino)}</b> en un pedido nuevo. El total de este pedido baja.`,
      showCancelButton: true, confirmButtonText: 'Sí, pasarlo', cancelButtonText: 'Cancelar' });
    if (!ok.isConfirmed || this.guardandoArticulo) return;
    this.guardandoArticulo = true;
    // El cliente nuevo se crea hasta aquí (ya confirmado): si el usuario cancela antes, no queda ningún cliente huérfano.
    if (nuevoCliente) {
      try {
        const creado: any = await this.varianteService.crearClienteSinRegistro({
          nombre_persona: nuevoCliente.n, segundo_nombre: '', apeido_Paterno: nuevoCliente.ap, apeido_Materno: '', fecha_Nacimiento: '', sexo: '',
          correo_Electronico: nuevoCliente.co, numero_Telefonico: nuevoCliente.te
        }).toPromise();
        if (creado?.id == null) throw new Error('sin id');
        destino = { clienteSinRegistroId: creado.id };
      } catch (err) {
        this.guardandoArticulo = false;
        this.avisarError(err, 'No se pudo guardar al cliente nuevo.');
        return;
      }
    }
    this.pedidosService.pasarArticuloACliente(this.pedido.pedido.id, item.id, { cantidad: cant, ...destino! }).subscribe({
      next: r => {
        this.guardandoArticulo = false;
        const nuevo = (r?.data as any)?.pedidoNuevoId;
        this.cargarDetalleCompleto();
        if (!nuevo) { Swal.fire({ icon: 'success', title: 'Listo', text: 'El artículo se pasó al otro cliente.' }); return; }
        // El pedido nuevo nace sin entrega (es de otro cliente): se ofrece capturarla ya, con el mismo formulario de la card (quien recibe, dirección, lugar, fecha y mapa).
        const puedeEntrega = this.authService.tieneAccion('pedidos/mis-pedidos', 'editar-entrega');
        Swal.fire({
          icon: 'success', title: `Se creó el pedido #${nuevo}`,
          text: `Para ${nombreDestino}.` + (puedeEntrega ? ' ¿Quieres poner ahora dónde, a qué lugar y cuándo se le entrega?' : ''),
          showCancelButton: puedeEntrega, confirmButtonText: puedeEntrega ? 'Poner datos de entrega' : 'Aceptar', cancelButtonText: 'Más tarde'
        }).then(x => { if (x.isConfirmed && puedeEntrega) this.editarEntrega.emit(nuevo); });
      },
      error: err => { this.guardandoArticulo = false; this.avisarError(err, 'No se pudo pasar el artículo.'); }
    });
  }

  /** Solo el administrador cambia el precio de una línea del pedido (con o sin campaña). */
  get puedeCambiarPrecio(): boolean {
    // Solo sin cobrar: de contado sin cobrar (Pendiente), Apartado o Ir pagando sin liquidar. Uno cobrado usa «Corregir precio».
    const estado = (this.detalle?.estadoPedido ?? '').toUpperCase();
    return this.isAdmin && !this.esPedidoDeFlores && (estado === 'APARTADO' || estado === 'FIADO' || estado === 'PENDIENTE');
  }

  /** Cambia SOLO el precio de esta línea (el artículo y la cantidad quedan igual); el back recalcula el total del pedido. */
  async cambiarPrecioDeLinea(item: PedidoDetalleItem, pedidoId: number = this.pedido.pedido.id): Promise<void> {
    if (this.guardandoArticulo || this.guardandoDatosCliente || item?.id == null) return;
    const actual = Number(item.precioUnitario) || 0;
    const r = await Swal.fire({
      title: 'Cambiar el precio',
      html: `<p style="font-size:.85rem;margin:0 0 .4rem">Solo cambia el precio de «${escaparHtml(this.nombreVisible(item.productoNombre))}» en el pedido #${pedidoId}: `
        + 'no cambia el catálogo. El total y el saldo del pedido se recalculan.</p>',
      input: 'number', inputValue: actual.toFixed(2), inputLabel: `Precio por pieza (ahora $${actual.toFixed(2)})`,
      inputAttributes: { min: '0.01', max: '1000000', step: '0.01' },
      showCancelButton: true, confirmButtonText: 'Guardar precio', cancelButtonText: 'Cancelar',
      inputValidator: v => {
        const n = Number(v);
        if (!v || !(n > 0)) return 'Escribe un precio mayor a cero (usa punto para los decimales)';
        if (n > 1000000) return 'Ese precio es demasiado grande: revisa que no tenga un cero de más';
        if (Math.abs(n - actual) < 0.005) return 'Es el mismo precio de ahora';
        return null;
      }
    });
    if (!r.isConfirmed) return;
    this.guardandoArticulo = true;
    this.pedidosService.cambiarPrecioArticulo(pedidoId, item.id as number, Math.round(Number(r.value) * 100) / 100).subscribe({
      next: () => {
        this.guardandoArticulo = false;
        // La respuesta del back no tiene la forma del detalle: se vuelve a leer el detalle completo (no se reemplaza con ella).
        this.cargarDetalleCompleto();
        Swal.fire({ icon: 'success', title: 'Precio cambiado', timer: 1500, showConfirmButton: false });
      },
      error: err => {
        this.guardandoArticulo = false;
        this.avisarError(err, 'No se pudo cambiar el precio.');
      }
    });
  }

  cancelarFormTipo(): void {
    this.mostrarFormTipo = false;
  }

  /** Al elegir otro tipo se recalcula el monto sugerido: cambia según a dónde va el pedido. */
  seleccionarTipo(valor: TipoPedido): void {
    this.tipoForm.tipoPedido = valor;
    this.tipoForm.montoCobrado = this.cobroSugerido;
  }

  cambiarTipoPedido(): void {
    const tipoNuevo = this.tipoForm.tipoPedido;
    if (this.cambiandoTipo || !tipoNuevo) return;

    if (tipoNuevo === this.tipoVigente) {
      Swal.fire({ icon: 'info', title: 'Sin cambios', text: 'El pedido ya está en esa forma de cobro.' });
      return;
    }

    // Unido: la forma de cobro es de todo el grupo (antes salía "deshaz el grupo antes…", QA 2026-10-13).
    if (this.grupo && tipoNuevo !== 'NORMAL') {
      this.cambiarTipoDelGrupo(this.grupo.grupoId, tipoNuevo);
      return;
    }

    if (this.cambioDejaSaldoSinCobrar) {
      Swal.fire({
        icon: 'warning',
        title: 'Falta cobrar el saldo',
        text: `Para dejarlo en contado hay que cobrar los ${this.saldoPendiente.toFixed(2)} que quedan.`
      });
      return;
    }

    this.cambiandoTipo = true;
    const body: CambiarTipoPedidoRequest = {
      tipoPedido:   tipoNuevo,
      montoCobrado: this.tipoForm.montoCobrado || 0,
      descripcion:  (this.tipoForm.descripcion ?? '').trim() || undefined,
      usuarioId:    this.idUsuario || undefined
    };

    const teniaCampana = !!this.detalle?.tieneJuguetesConPrecioDeCampana;
    const totalAntes   = this.totalGeneral;
    this.pedidosService.cambiarTipoPedido(this.pedido.pedido.id, body).subscribe({
      next: r => {
        this.cambiandoTipo   = false;
        this.mostrarFormTipo = false;
        this.detalle = r?.data ?? this.detalle;
        // El total (y los precios de las líneas) se refrescan ya, no hasta cerrar el aviso: con Ir pagando el precio de campaña sale (2026-11-10).
        this.cargarDetalleCompleto();
        // Se queda hasta que lo cierren y dice qué sigue: con 3 segundos no se alcanzaba a leer (QA 2026-10-08).
        const cobro = body.montoCobrado ?? 0;
        const sinCampana = body.tipoPedido === 'FIADO' && teniaCampana;
        Swal.fire({
          icon: 'success',
          title: `Quedó como ${this.etiquetaTipo(body.tipoPedido)}`,
          html: (cobro > 0 ? `<p>Se registró el cobro de <b>$${cobro.toFixed(2)}</b>.</p>` : '')
            + (sinCampana ? `<p>Los artículos regresaron a su precio normal: el total pasó de <b>${enPesos(totalAntes)}</b> a <b>${enPesos(this.totalGeneral)}</b>.</p>` : '')
            + `<p>${this.queSigueTrasCambiarTipo(body.tipoPedido)}</p>`,
          confirmButtonText: 'Entendido'
        });
      },
      error: err => {
        this.cambiandoTipo = false;
        this.avisarError(err, 'No se pudo cambiar la forma de cobro.');
      }
    });
  }

  private cambiarTipoDelGrupo(grupoId: number, tipoNuevo: 'APARTADO' | 'FIADO'): void {
    this.cambiandoTipo = true;
    const monto = tipoNuevo === 'FIADO' ? (this.tipoForm.montoCobrado || 0) : 0;
    this.grupoPedidoService.cambiarFormaDeCobro(grupoId, {
      tipoPedido: tipoNuevo,
      monto:      monto || undefined,
      nota:       (this.tipoForm.descripcion ?? '').trim() || undefined
    }).subscribe({
      next: r => {
        this.cambiandoTipo   = false;
        this.mostrarFormTipo = false;
        const cambiados = (r?.data?.pedidosCambiados ?? []).map(id => `#${id}`).join(', ');
        const sigue = tipoNuevo === 'APARTADO'
          ? 'Un Apartado es sin dinero. Cuando el cliente venga a recogerlos, cobra el total con <b>💵 Pagar el grupo completo</b>.'
          : 'Cada vez que el cliente dé dinero, regístralo con <b>💵 Abonar al grupo</b>. Cuando complete el total, los pedidos quedan Pagados solos.';
        Swal.fire({
          icon: 'success',
          title: `El grupo quedó como ${this.etiquetaTipo(tipoNuevo)}`,
          html: `<p>Cambiaron los pedidos <b>${cambiados}</b>.</p>`
            + (monto > 0 ? `<p>Se registró el abono del grupo de <b>$${monto.toFixed(2)}</b>.</p>` : '')
            + `<p>${sigue}</p>`,
          confirmButtonText: 'Entendido'
        });
        this.cargarDetalleCompleto();       // el total se refresca ya (antes hasta cerrar el aviso)
      },
      error: err => {
        this.cambiandoTipo = false;
        this.avisarError(err, 'No se pudo cambiar la forma de cobro del grupo.');
      }
    });
  }

  etiquetaTipo(valor: string): string {
    return this.tiposPedido.find(t => t.valor === valor)?.etiqueta ?? valor;
  }

  // ── 2. Agregar un artículo ──────────────────────────────────────────────────────

  mostrarBuscadorArticulo = false;
  terminoArticulo         = '';
  resultadosArticulo: IVarianteResumen[] = [];
  buscandoArticulo        = false;
  guardandoArticulo       = false;

  /** La línea que se está reemplazando. `null` = se está agregando uno nuevo. */
  private lineaACambiar: PedidoDetalleItem | null = null;
  /** A qué pedido va el cambio: este, u otro de su grupo. */
  private pedidoDestino: number | null = null;

  private get destino(): number {
    return this.pedidoDestino ?? this.pedido.pedido.id;
  }

  private get destinoEsOtro(): boolean {
    return this.destino !== this.pedido.pedido.id;
  }

  get tituloBuscador(): string {
    const base = this.lineaACambiar ? 'Cambiar por otro artículo' : 'Agregar un artículo';
    return this.destinoEsOtro ? `${base} — pedido #${this.destino}` : base;
  }

  abrirBuscadorArticulo(linea: PedidoDetalleItem | null = null, pedidoId: number = this.pedido.pedido.id): void {
    this.lineaACambiar           = linea;
    this.pedidoDestino           = pedidoId;
    this.terminoArticulo         = '';
    this.resultadosArticulo      = [];
    this.mostrarBuscadorArticulo = true;
    // El buscador vive debajo del bloque del grupo: en celular quedaba una pantalla abajo del
    // botón que se tocó y parecía que no había pasado nada.
    setTimeout(() => {
      const input = document.querySelector<HTMLInputElement>('.dp-art-buscador__input');
      input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      input?.focus({ preventScroll: true });
    });
  }

  cerrarBuscadorArticulo(): void {
    this.mostrarBuscadorArticulo = false;
    this.lineaACambiar           = null;
    this.pedidoDestino           = null;
  }

  /** Cada tecla del buscador de ⇄ / ➕ pasa por aquí (skill `buscadores`). */
  private readonly terminoArticulo$ = new Subject<string>();

  /**
   * Reglas de buscadores (skill `buscadores`, CLAUDE.md):
   * - Se espera 400 ms después de la última tecla: antes salía una búsqueda por cada letra desde la
   *   3.ª ("blu", "blus", "blusa"…) y la lista brincaba (QA 2026-10-06).
   * - Menos de 3 letras no sale al back y limpia la lista. Vacío limpia de inmediato.
   * - switchMap descarta la respuesta de una búsqueda vieja que llega tarde, y el catchError va
   *   adentro: si fuera en el subscribe, un error mataría el buscador hasta recargar.
   * - Solo artículos que se pueden vender ahora: `GET /v1/variantes/para-pedido`.
   */
  private prepararBuscadorArticulo(): void {
    this.terminoArticulo$.pipe(
      debounceTime(400),
      map(t => t.trim()),
      switchMap(termino => {
        if (termino.length < Constants.MIN_CARACTERES_BUSQUEDA) {
          return of<IVarianteResumen[]>([]);
        }
        this.buscandoArticulo = true;
        return this.varianteService.buscarParaPedido({ termino, pagina: 1, size: 20 }).pipe(
          map(r => (r?.t ?? []) as IVarianteResumen[]),
          catchError(() => of<IVarianteResumen[]>([]))
        );
      }),
      takeUntil(this.destroy$)
    ).subscribe(lista => {
      this.resultadosArticulo = lista;
      this.buscandoArticulo   = false;
    });
  }

  /** El código llegó del celular (botón «📱»): se busca como si se hubiera escrito en el buscador. */
  alRecibirCodigoDelCelular(codigo: string): void {
    this.terminoArticulo = codigo.toUpperCase();
    this.buscarArticulo();
  }

  buscarArticulo(): void {
    const termino = (this.terminoArticulo ?? '').trim();
    // Vacío y corto se atienden aquí mismo: esperar los 400 ms dejaría en pantalla la lista anterior.
    if (termino.length < Constants.MIN_CARACTERES_BUSQUEDA) {
      this.resultadosArticulo = [];
      this.buscandoArticulo   = false;
    }
    this.terminoArticulo$.next(termino);
  }

  /**
   * "Otro precio" cobra el descuento; "Elegir" cobra el normal (hotfix 2026-09-29). El monto no
   * viene en la lista (R9): se le pide al back en el momento y no se muestra.
   *
   * El back solo acepta el normal o el descuento — cualquier otro número lo rechaza con 400, que
   * es justo lo que cierra el agujero de mandar el precio desde la pantalla.
   */
  elegirConOtroPrecio(v: IVarianteResumen): void {
    if (this.guardandoArticulo) return;
    this.guardandoArticulo = true;
    this.varianteService.descuentoArticulo(v.id).subscribe({
      next: d => {
        this.guardandoArticulo = false;
        if (!d.tieneDescuento) {
          Swal.fire({ icon: 'info', title: 'Este artículo no tiene precio con descuento', timer: 1800, showConfirmButton: false });
          return;
        }
        this.elegirArticulo(v, d.precioRebaja);
      },
      error: err => {
        this.guardandoArticulo = false;
        Swal.fire({ icon: 'error', title: 'No se pudo consultar el descuento',
          text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
      }
    });
  }

  /** El precio de la última elección, para repetirlo tal cual si el back pregunta por el combo. */
  private precioElegido = 0;
  /** Piezas de la línea que se cambian (1 a 1 por el artículo nuevo); el resto se queda. */
  private piezasACambiar = 1;

  /**
   * Al cambiar una línea con varias piezas se pregunta cuántas: cambiar 1 de 3 deja 2 del
   * artículo de antes y agrega 1 del nuevo. Una línea de promoción se cambia completa (el back
   * no deja partir un combo).
   */
  elegirArticulo(v: IVarianteResumen, precioOtro?: number): void {
    if (this.guardandoArticulo) return;
    const linea = this.lineaACambiar;
    const piezas = linea?.cantidad ?? 1;
    if (!linea || piezas <= 1 || linea.promocionId) {
      this.guardarArticulo(v, precioOtro, linea ? piezas : 1);
      return;
    }
    Swal.fire({
      icon: 'question',
      title: '¿Cuántas piezas cambias?',
      text: `En el pedido hay ${piezas} de "${this.nombreVisible(linea.productoNombre)}". `
          + `Las que cambies se reemplazan por "${v.nombreProducto ?? 'el artículo nuevo'}" `
          + 'y las demás se quedan como están.',
      input: 'number',
      inputValue: '1',
      inputAttributes: { min: '1', max: String(piezas), step: '1' },
      showCancelButton: true,
      confirmButtonText: 'Cambiar',
      cancelButtonText: 'Cancelar',
      inputValidator: valor => {
        const n = Number(valor);
        if (!Number.isInteger(n) || n < 1) return 'Escribe al menos 1 pieza';
        if (n > piezas) return `Solo hay ${piezas} pieza(s) en el pedido`;
        return null;
      }
    }).then(res => {
      if (res.isConfirmed) this.guardarArticulo(v, precioOtro, Number(res.value));
    });
  }

  private guardarArticulo(v: IVarianteResumen, precioOtro: number | undefined, piezas: number): void {
    if (this.guardandoArticulo) return;
    this.guardandoArticulo = true;

    const pedidoId = this.destino;
    this.precioElegido = precioOtro ?? v.precio ?? 0;
    this.piezasACambiar = piezas;
    const body     = { varianteId: v.id, cantidad: piezas, precioUnitario: this.precioElegido };

    const peticion = this.lineaACambiar
      ? this.pedidosService.cambiarArticulo(pedidoId, this.lineaACambiar.id!, body)
      : this.pedidosService.agregarArticulo(pedidoId, body);

    peticion.subscribe({
      next: r => {
        this.guardandoArticulo = false;
        const eraCambio = !!this.lineaACambiar;
        const quedan = (this.lineaACambiar?.cantidad ?? 0) - piezas;
        if (!this.destinoEsOtro) this.detalle = r?.data ?? this.detalle;
        this.revisarDineroDeMas = eraCambio && !this.destinoEsOtro;
        this.cerrarBuscadorArticulo();
        Swal.fire({
          icon: 'success',
          title: eraCambio ? 'Artículo cambiado' : (pedidoId !== this.pedido.pedido.id ? `Artículo agregado al pedido #${pedidoId}` : 'Artículo agregado'),
          text: eraCambio && quedan > 0 ? `Se cambiaron ${piezas} pieza(s); quedan ${quedan} del artículo de antes.` : undefined,
          timer: 1800,
          showConfirmButton: false
        }).then(() => this.cargarDetalleCompleto());
      },
      error: err => {
        this.guardandoArticulo = false;
        // 409 NO es un error: es la pregunta del combo.
        if (err?.status === 409) {
          this.preguntarQueHacerConElCombo(err, v);
          return;
        }
        this.avisarError(err, 'No se pudo guardar el artículo.');
      }
    });
  }

  // ── 3. El combo de promoción: el 409 ────────────────────────────────────────────

  /**
   * El back no elige entre romper el combo y conservarlo porque las dos son decisiones de
   * negocio válidas: contesta 409 con las dos salidas y pregunta.
   *
   * ⚠️ Se mira `err.status`, **no** el `code` del body: en los errores el envelope trae
   * `code: 404` sin importar el status real, por cómo se arma `ResponseGeneric` en el back.
   */
  private preguntarQueHacerConElCombo(err: any, articulo: IVarianteResumen): void {
    const opciones: OpcionesPromocion | null = err?.error?.data ?? null;
    const promo   = opciones?.promocionDescripcion ?? 'la promoción';
    const importe = opciones?.importeDelCombo ?? 0;
    const lineas  = opciones?.lineasDelCombo ?? [];

    const detalleCombo = lineas.length
      ? `<ul style="text-align:left;margin:.6rem 0 0;padding-left:1.1rem">${
          lineas.map(l => `<li>${escaparHtml(l.cantidad)} × ${escaparHtml(l.nombre)}</li>`).join('')
        }</ul>`
      : '';

    Swal.fire({
      icon: 'question',
      title: 'Ese artículo rompe la promoción',
      html: `<p><b>${escaparHtml(articulo.nombreProducto ?? 'El artículo nuevo')}</b> no es parte de `
          + `<b>${escaparHtml(promo)}</b>.</p>`
          + `<p style="margin-top:.5rem">Si se queda, el combo ya no se cumple `
          + `(${importe.toFixed(2)} en total):</p>${detalleCombo}`,
      showDenyButton:   true,
      showCancelButton: true,
      confirmButtonText: 'Quitar la promoción',
      denyButtonText:    'Conservarla y agregar aparte',
      cancelButtonText:  'Cancelar',
      reverseButtons: true
    }).then(res => {
      if (res.isConfirmed)   this.reintentarCambio(articulo, 'QUITAR_PROMOCION');
      else if (res.isDenied) this.reintentarCambio(articulo, 'CONSERVAR_PROMOCION');
    });
  }

  /** El mismo request de antes, ahora con la decisión del usuario adentro. */
  private reintentarCambio(v: IVarianteResumen, modo: ModoCambio): void {
    if (!this.lineaACambiar) return;
    this.guardandoArticulo = true;

    const esOtro = this.destinoEsOtro;
    this.pedidosService.cambiarArticulo(this.destino, this.lineaACambiar.id!, {
      varianteId:     v.id,
      cantidad:       this.piezasACambiar,
      precioUnitario: this.precioElegido,
      modo
    }).subscribe({
      next: r => {
        this.guardandoArticulo = false;
        if (!esOtro) this.detalle = r?.data ?? this.detalle;
        this.revisarDineroDeMas = !esOtro;
        this.cerrarBuscadorArticulo();
        Swal.fire({
          icon: 'success',
          title: modo === 'QUITAR_PROMOCION' ? 'Promoción quitada' : 'Se agregó aparte',
          text:  modo === 'QUITAR_PROMOCION'
            ? 'Salió el combo completo y entró el artículo nuevo.'
            : 'La promoción quedó intacta y el artículo se sumó aparte.',
          timer: 2600,
          showConfirmButton: false
        }).then(() => this.cargarDetalleCompleto());
      },
      error: err => {
        this.guardandoArticulo = false;
        this.avisarError(err, 'No se pudo aplicar el cambio.');
      }
    });
  }

  // ── 4. Quitar una promoción completa ────────────────────────────────────────────

  /**
   * Lo que se ofrece cuando alguien le da al "−" sobre una línea de promoción. Quitar una sola
   * dejaría el resto del combo a precio promocional sin que se cumpla la condición.
   */
  private ofrecerQuitarPromocionCompleta(item: PedidoDetalleItem, pedidoId: number = this.pedido.pedido.id): void {
    const promo = item.promocionDescripcion || 'esta promoción';

    if (!this.puedeQuitarPromocion) {
      Swal.fire({
        icon: 'info',
        title: 'Es parte de una promoción',
        text: `"${this.nombreVisible(item.productoNombre)}" viene dentro de ${promo} y no se puede `
            + 'quitar solo. Hay que quitar la promoción completa, y no tenés ese permiso.'
      });
      return;
    }

    Swal.fire({
      icon: 'warning',
      title: 'Es parte de una promoción',
      html: `<p>"<b>${escaparHtml(this.nombreVisible(item.productoNombre))}</b>" viene dentro de <b>${escaparHtml(promo)}</b>.</p>`
          + '<p style="margin-top:.5rem">Quitarlo solo dejaría el resto del combo a precio de '
          + 'promoción sin que se cumpla la condición. Hay que quitar <b>la promoción completa</b>.</p>',
      showCancelButton: true,
      confirmButtonText: 'Quitar la promoción completa',
      cancelButtonText:  'Cancelar',
      reverseButtons: true
    }).then(res => {
      if (res.isConfirmed && item.promocionId) this.quitarPromocion(item.promocionId, pedidoId);
    });
  }

  quitandoPromocion = false;

  quitarPromocion(promocionId: number, pedidoId: number = this.pedido.pedido.id): void {
    if (this.quitandoPromocion) return;
    this.quitandoPromocion = true;

    this.pedidosService.quitarPromocion(pedidoId, promocionId).subscribe({
      next: r => {
        this.quitandoPromocion = false;
        if (pedidoId === this.pedido.pedido.id) this.detalle = r?.data ?? this.detalle;
        this.revisarDineroDeMas = pedidoId === this.pedido.pedido.id;
        Swal.fire({
          icon: 'success',
          title: 'Promoción quitada',
          text: 'Salieron todas sus líneas y volvió su stock.',
          timer: 2200,
          showConfirmButton: false
        }).then(() => this.cargarDetalleCompleto());
      },
      error: err => {
        this.quitandoPromocion = false;
        this.avisarError(err, 'No se pudo quitar la promoción.');
      }
    });
  }

  /**
   * Un solo lugar para los errores de estos endpoints.
   *
   * El 403 se explica aparte porque su causa casi siempre es la misma y no se adivina: la
   * migración del permiso no corrió, o corrió pero el token es viejo — los permisos viajan
   * dentro del JWT, así que hay que volver a entrar.
   */
  private avisarError(err: any, porDefecto: string): void {
    if (err?.status === 403) {
      Swal.fire({
        icon: 'warning',
        title: 'Sin permiso',
        text: 'Si el permiso ya se dio de alta, cerrá sesión y volvé a entrar: los permisos '
            + 'viajan dentro del token y uno viejo no los trae.'
      });
      return;
    }
    Swal.fire({
      icon: 'error',
      title: 'Error',
      text: (err?.error?.mensaje ?? err?.error?.message) ?? porDefecto
    });
  }
}
