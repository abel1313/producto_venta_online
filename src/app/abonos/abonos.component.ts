import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { DineroDevueltoService, preguntarDestinoDelDinero } from 'src/app/shared/dinero-al-cancelar.util';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, finalize, take, takeUntil } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { AuthService } from '../auth/auth.service';
import { IVarianteResumen } from '../variante/models/variante.model';
import { VarianteService } from '../variante/service/variante.service';
import {
  AbonoRequest, CancelarAbonoRequest, EstadoCuenta, MetodoPago,
  PedidoPagado, PedidoDetalleResponse, ReporteCancelado, TransferirAbonoRequest
} from './models/abono.model';
import { AbonoService } from './service/abono.service';
import { PedidosService } from '../pedidos/pedidos.service';
import { preguntarYEntregar } from '../pedidos/entrega/entrega';
import { articuloDeDetalle, generarHtmlTicket, imprimirTicket, ITicketData, ITicketArticulo } from '../shared/ticket.util';
import { htmlTicketParaCorreo } from '../shared/ticket-correo.util';
import { NegocioService } from '../negocio/negocio.service';
import { FloresService } from '../flores/service/flores.service';
import { avisoDePerdidaAlCancelar, motivoCancelacionSwalFragment, MOTIVOS_CANCELACION, IMotivoOpcion } from '../shared/motivo-cancelacion.util';

import { hoyIso } from '../shared/fecha.util';
import { Constants } from 'src/app/Constants';
import { escaparHtml } from 'src/app/shared/escapar-html.util';
type Tab = 'cuenta' | 'pagados' | 'cancelados';

@Component({
  selector: 'app-abonos',
  templateUrl: './abonos.component.html',
  styleUrls: ['./abonos.component.scss']
})
export class AbonosComponent implements OnInit, OnDestroy {

  tab: Tab = 'cuenta';

  // ── Estado de cuenta ──────────────────────────────────────────────
  estadoCuenta: EstadoCuenta[]  = [];
  cargandoCuenta                = false;

  // ── Pedidos pagados ───────────────────────────────────────────────
  pagados: PedidoPagado[]       = [];
  cargandoPagados               = false;

  // ── Cancelados ────────────────────────────────────────────────────
  cancelados: ReporteCancelado[] = [];
  cargandoCancelados             = false;

  // ── Modal abono ───────────────────────────────────────────────────
  modalAbierto                  = false;
  pedidoSeleccionado: EstadoCuenta | null = null;
  registrando                   = false;

  abonoForm: AbonoRequest = {
    monto:      0,
    fechaPago:  this.hoy(),
    metodoPago: 'EFECTIVO',
    nota:       ''
  };
  /** Apartado: el monto queda fijo en el saldo; el botón 🔒 explica por qué (QA 2026-10-08). */
  verPorqueMontoFijo = false;

  readonly metodos: MetodoPago[] = ['EFECTIVO', 'TRANSFERENCIA'];
  montoDado = 0;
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

  // ── Modal transferencia ───────────────────────────────────────────
  modalTransferenciaAbierto                 = false;
  pedidoCancelado: ReporteCancelado | null  = null;
  terminoTransferencia                      = '';
  resultadosTransferencia: IVarianteResumen[] = [];
  buscandoTransferencia                     = false;
  varianteElegida: IVarianteResumen | null  = null;
  precioEditable                            = 0;
  precioOriginal                            = 0;
  cantidadTransferir                        = 1;
  transfiriendo                             = false;
  private transferSub$ = new Subject<string>();

  // ── Detalle expandible ────────────────────────────────────────────
  expandidoId: number | null         = null;
  expandidoPagadoId: number | null   = null;
  expandidoCanceladoId: number | null = null;

  // ── Ticket ────────────────────────────────────────────────────────
  enviarCorreo     = false;
  correoDisponible = false;
  private detalleActual: PedidoDetalleResponse | null = null;
  // QR contactos del negocio
  private qrTienda    = window.location.origin;
  private qrWhatsapp: string | null = null;
  private qrFacebook: string | null = null;
  private qrInstagram: string | null = null;
  private qrTiktok: string | null = null;

  // ── Usuario ───────────────────────────────────────────────────────
  idUsuario = 0;
  private destroy$ = new Subject<void>();

  /** Dinero al cancelar (R-D1). Con inject() para no cambiar el constructor. */
  private readonly dineroDevuelto = inject(DineroDevueltoService);

  constructor(
    private readonly abonoService:    AbonoService,
    private readonly authService:     AuthService,
    private readonly varianteService: VarianteService,
    private readonly pedidosService:  PedidosService,
    private readonly negocioService:  NegocioService,
    private readonly floresService:   FloresService,
    private readonly route:           ActivatedRoute,
    private readonly router:          Router
  ) {}

  // El número de pedido en cada card era texto plano — sin forma de llegar a su detalle real
  // (con el historial completo, datos de entrega, etc.) sin ir a buscarlo a mano en
  // /pedidos/mis-pedidos. MisPedidosComponent ya sabe leer ?pedidoId=N y abrir el detalle solo.
  verPedido(pedidoId: number): void {
    this.router.navigate(['/pedidos/mis-pedidos'], { queryParams: { pedidoId } });
  }

  ngOnInit(): void {
    this.authService.userId$.pipe(takeUntil(this.destroy$)).subscribe(id => { this.idUsuario = id; });

    // Si se llega desde "Cobrar" en mis-pedidos con ?pedidoId=N, abrir directo esa
    // card en cuanto cargue la lista — evita que el admin tenga que buscarla a mano.
    this.route.queryParams.pipe(take(1), takeUntil(this.destroy$)).subscribe(params => {
      const pedidoId = params['pedidoId'] ? Number(params['pedidoId']) : null;
      this.cargarCuenta(pedidoId);
    });

    this.transferSub$.pipe(
      debounceTime(400),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(termino => {
      // Minimo de caracteres: con 1 o 2 la busqueda barre casi todo el catalogo.
      if (termino.trim().length < Constants.MIN_CARACTERES_BUSQUEDA) {
        this.resultadosTransferencia = [];
        this.buscandoTransferencia = false;
        return;
      }
      this.buscandoTransferencia = true;
      this.varianteService.buscar({ termino, pagina: 1, size: 20 }).subscribe({
        next: res => { this.resultadosTransferencia = res.t ?? []; this.buscandoTransferencia = false; },
        error: ()  => { this.buscandoTransferencia = false; }
      });
    });

    // Cargar URLs de contacto del negocio para QR en ticket (silencioso si falla)
    this.negocioService.getContactosPublicos().subscribe({
      next: c => { this.qrWhatsapp = c.whatsappUrl; this.qrFacebook = c.facebookUrl; this.qrInstagram = c.instagramUrl ?? null; this.qrTiktok = c.tiktokUrl ?? null; if (c.tiendaUrl) this.qrTienda = c.tiendaUrl; },
      error: () => {}
    });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  cambiarTab(t: Tab): void {
    this.tab = t;
    if (t === 'pagados'    && !this.pagados.length)    this.cargarPagados();
    if (t === 'cancelados' && !this.cancelados.length) this.cargarCancelados();
  }

  // ── Carga ─────────────────────────────────────────────────────────

  // pedidoIdAbrir: cuando se llega desde "Cobrar" en mis-pedidos (?pedidoId=N), abre
  // esa card automáticamente en cuanto termina de cargar la lista.
  cargarCuenta(pedidoIdAbrir?: number | null): void {
    this.cargandoCuenta = true;
    this.abonoService.reporteEstadoCuenta()
      .pipe(finalize(() => this.cargandoCuenta = false))
      .subscribe({
        next: res  => {
          this.estadoCuenta = res?.data ?? [];
          if (pedidoIdAbrir) {
            const match = this.estadoCuenta.find(ec => ec.pedidoId === pedidoIdAbrir);
            if (match) {
              this.abrirModal(match);
            } else {
              Swal.fire({
                icon: 'info',
                title: 'Ese pedido no está en cuentas por cobrar',
                text: `El pedido #${pedidoIdAbrir} no aparece aquí — puede que ya esté liquidado o cancelado. Revisa las otras pestañas.`
              });
            }
          }
        },
        error: err => {
          Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar el estado de cuenta.' });
        }
      });
  }

  cargarPagados(): void {
    this.cargandoPagados = true;
    this.abonoService.reportePagados()
      .pipe(finalize(() => this.cargandoPagados = false))
      .subscribe({
        next: res  => { this.pagados = res?.data ?? []; },
        error: err => {
          Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar los pedidos pagados.' });
        }
      });
  }

  cargarCancelados(): void {
    this.cargandoCancelados = true;
    this.abonoService.reporteCancelados()
      .pipe(finalize(() => this.cargandoCancelados = false))
      .subscribe({
        next: res  => { this.cancelados = res?.data ?? []; },
        error: err => {
          Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar los cancelados.' });
        }
      });
  }

  // ── Cancelar pedido ───────────────────────────────────────────────

  cancelarPedido(pedido: EstadoCuenta): void {
    const esFiado = pedido.tipoPedido === 'FIADO';
    // Uno que todavía no se llevan sí regresa existencias. Si el back no lo dice, se avisa la pérdida como antes.
    const yaSeLoLlevo = esFiado && pedido.entregado !== false;
    const msgDetalle = yaSeLoLlevo
      ? avisoDePerdidaAlCancelar(pedido.saldo)
      : `Pagó $${pedido.totalPagado.toFixed(2)} de $${pedido.totalPedido.toFixed(2)}. Se devolverá el stock.`;

    this.ejecutarCancelacion({
      pedidoId:          pedido.pedidoId,
      cliente:           pedido.cliente,
      totalPedido:       pedido.totalPedido,
      tituloPregunta:    `¿Cancelar ${esFiado ? 'el crédito (ir pagando)' : 'el apartado'} de ${pedido.cliente}?`,
      msgDetalle,
      confirmButtonText: yaSeLoLlevo ? 'Sí, registrar como incobrable' : 'Sí, cancelar y devolver stock',
      onListaRefrescar:  () => this.cargarCuenta()
    });
  }

  // Devolución — pedido de crédito ya LIQUIDADO (tab "Liquidados"). El back confirmó que ahora
  // sí se puede cancelar un pedido ya PAGADO (antes lo bloqueaba por completo), pero: exige que
  // quien cancele sea admin (toda /abonos ya es admin-only por guard de ruta, así que se cumple
  // solo con estar aquí) y no deja usar NO_SE_PRESENTO como motivo — el cliente sí cumplió,
  // solo se está devolviendo el producto. El stock siempre se regresa (ya está pagado).
  cancelarPedidoPagado(pedido: PedidoPagado): void {
    this.ejecutarCancelacion({
      pedidoId:          pedido.pedidoId,
      cliente:           pedido.cliente,
      totalPedido:       pedido.totalPedido,
      tituloPregunta:    `¿Cancelar (devolución) el pedido de ${pedido.cliente}?`,
      msgDetalle:        `Ya se pagó por completo ($${pedido.totalPedido.toFixed(2)}). Se devolverá el stock.`,
      confirmButtonText: 'Sí, cancelar y devolver stock',
      opcionesMotivo:    MOTIVOS_CANCELACION.filter(o => o.value !== 'NO_SE_PRESENTO'),
      onListaRefrescar:  () => this.cargarPagados()
    });
  }

  private ejecutarCancelacion(opts: {
    pedidoId: number;
    cliente: string;
    totalPedido: number;
    tituloPregunta: string;
    msgDetalle: string;
    confirmButtonText: string;
    opcionesMotivo?: IMotivoOpcion[];
    onListaRefrescar: () => void;
  }): void {
    // Grupo de botones (mismos 3 motivos que mis-pedidos) en vez del input de texto libre —
    // consistente entre ambas pantallas de cancelación. El back confirmó que motivo aquí usa
    // la misma columna/regla de score de rifa que /v1/pedidos/delete/{id}.
    const motivoFrag = motivoCancelacionSwalFragment(opts.opcionesMotivo);

    Swal.fire({
      title: opts.tituloPregunta,
      html:  `<p style="margin:0 0 12px">${opts.msgDetalle}</p>${motivoFrag.html}`,
      icon: 'warning',
      showCancelButton:    true,
      confirmButtonText:   opts.confirmButtonText,
      cancelButtonText:    'No',
      confirmButtonColor:  'var(--pk-danger)',
      didOpen:    motivoFrag.didOpen,
      preConfirm: motivoFrag.preConfirm
    }).then(async result => {
      if (!result.isConfirmed) return;
      const motivo = result.value as string;
      // R-D1: si el pedido tiene dinero, quien cancela elige si se le regresa o se queda a favor del cliente.
      const info = await this.dineroDevuelto.delPedidoOSinDatos(opts.pedidoId);
      const dinero = await preguntarDestinoDelDinero(info);
      if (!dinero.seguir) return;
      this.abonoService.cancelar(opts.pedidoId, { motivo, destinoDinero: dinero.destino }).subscribe({
        next: res => {
          const data     = res?.data;
          const stockMsg = data?.stockDevuelto ? ' El stock fue devuelto.' : '';
          opts.onListaRefrescar();
          this.cancelados = [];

          // Intentar obtener detalle para ticket
          this.pedidosService.getDetallePedido(opts.pedidoId).subscribe({
            next: detRes => {
              const det = detRes?.data;
              const htmlTicket = det ? generarHtmlTicket({
                tipo:      'cancelacion',
                numero:    opts.pedidoId,
                cliente:   opts.cliente,
                articulos: det.detalles.map(d => articuloDeDetalle(d)),
                total:     opts.totalPedido,
                metodoPago: 'N/A',
                motivo:    motivo ?? null,
                qrTienda:   this.qrTienda,
                qrWhatsapp: this.qrWhatsapp,
                qrFacebook: this.qrFacebook,
                qrInstagram: this.qrInstagram,
                qrTiktok:  this.qrTiktok
              }) : null;

              Swal.fire({
                icon:               'success',
                title:              'Cancelado',
                html:               `<p style="margin:0">${escaparHtml((data?.mensaje ?? 'Pedido cancelado.') + stockMsg)}</p>`,
                showConfirmButton:  !!htmlTicket,
                confirmButtonText:  '🖨️ Imprimir ticket',
                showCancelButton:   !!htmlTicket,
                cancelButtonText:   'Cerrar',
                timer:              htmlTicket || data?.destinoDinero ? undefined : 3500
              }).then(result => {
                if (result.isConfirmed && htmlTicket) imprimirTicket(htmlTicket);
              });
            },
            error: () => {
              Swal.fire({ icon: 'success', title: 'Cancelado', text: (data?.mensaje ?? 'Pedido cancelado.') + stockMsg,
                timer: data?.destinoDinero ? undefined : 3500, showConfirmButton: !!data?.destinoDinero });
            }
          });
        },
        error: err => {
          Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cancelar el pedido.' });
        }
      });
    });
  }

  // ── Modal abono ───────────────────────────────────────────────────

  abrirModal(ec: EstadoCuenta): void {
    this.pedidoSeleccionado = ec;
    // Un Apartado se paga completo: el monto ya viene con lo que debe.
    this.abonoForm = { monto: ec.tipoPedido === 'APARTADO' ? ec.saldo : 0, fechaPago: this.hoy(), metodoPago: 'EFECTIVO', nota: '' };
    this.verPorqueMontoFijo = false;
    this.montoDado = 0;
    this.montoConSaldo = 0;
    this.detalleActual = null;
    // EstadoCuenta no expone email — correoDisponible en false hasta que el back lo incluya
    this.correoDisponible = false;
    this.enviarCorreo     = false;
    this.modalAbierto = true;
    // Pre-cargar artículos para ticket (silencioso si falla)
    this.pedidosService.getDetallePedido(ec.pedidoId).subscribe({
      next: res => { this.detalleActual = res?.data ?? null; },
      error: () => {}
    });
  }

  cerrarModal(): void {
    this.modalAbierto = false;
    this.pedidoSeleccionado = null;
  }

  /**
   * Antes de cobrar hay que revalidar el reloj: si es un ramo urgente y el pago llega después de
   * la hora límite, el back agrega el cargo y el total sube — cobrar el monto viejo dejaría el
   * pedido corto.
   *
   * **Se llama en todos los pedidos, no solo de flores**: el back responde 200 sin cambios para
   * los demás (se pidió así justamente para no tener que adivinar antes cuál es cuál). Si la
   * llamada falla por red, se sigue con el cobro — no vale bloquear un abono normal por esto.
   */
  registrarAbono(): void {
    if (!this.pedidoSeleccionado || this.registrando) return;
    if (!this.abonoForm.monto || this.abonoForm.monto <= 0) {
      Swal.fire({ icon: 'warning', title: 'Monto inválido', text: 'El monto debe ser mayor a 0.' });
      return;
    }
    const ec = this.pedidoSeleccionado;
    if (ec.tipoPedido === 'APARTADO' && ec.saldo - this.abonoForm.monto > 0.01) {
      Swal.fire({
        icon: 'info',
        title: 'Un Apartado se paga completo',
        html: `<p>Un Apartado es un pedido sin dinero: el cliente lo paga completo
               (<b>$${ec.saldo.toFixed(2)}</b>) cuando lo recoge.</p>
               <p>Si te dejó un adelanto, primero cambia el pedido a <b>Ir pagando</b>
               (en su detalle, con 🔁 Cambiar forma de cobro) y ahí registra el abono.</p>`,
        showCancelButton: true,
        confirmButtonText: 'Ir al pedido',
        cancelButtonText: 'Cancelar'
      }).then(res => {
        if (!res.isConfirmed) return;
        this.cerrarModal();
        this.router.navigate(['/pedidos/mis-pedidos'], { queryParams: { pedidoId: ec.pedidoId } });
      });
      return;
    }

    this.registrando = true;
    this.floresService.revalidarAntesDePagar(this.pedidoSeleccionado.pedidoId).subscribe({
      next: r => {
        if (!r?.cargoRecienAplicado) { this.ejecutarAbono(); return; }
        // El total cambió: se avisa con el mensaje del back y se recarga la lista para que el
        // saldo en pantalla deje de ser el viejo. El admin decide si cobra ya con el monto nuevo.
        this.registrando = false;
        Swal.fire({
          icon: 'warning',
          title: 'El total de este pedido cambió',
          html: `<p>${r.mensaje ?? 'Se aplicó el cargo por entrega urgente porque el pago llegó después de la hora límite.'}</p>
                 <p>Nuevo total: <b>$${r.totalActual.toFixed(2)}</b></p>`,
          confirmButtonText: 'Entendido'
        }).then(() => { this.cerrarModal(); this.cargarCuenta(); });
      },
      error: () => { this.ejecutarAbono(); }
    });
  }

  private ejecutarAbono(): void {
    if (!this.pedidoSeleccionado) { this.registrando = false; return; }
    const montoDadoEfectivo = this.abonoForm.metodoPago === 'EFECTIVO' && this.montoACobrar > 0 && this.montoDado > 0
      ? this.montoDado : undefined;

    const body: AbonoRequest = {
      monto:         this.abonoForm.monto,
      montoConSaldo: this.montoConSaldo > 0 ? this.montoConSaldo : undefined,
      usuarioId:  this.idUsuario,
      fechaPago:  this.abonoForm.fechaPago  || undefined,
      metodoPago: this.abonoForm.metodoPago || undefined,
      nota:       this.abonoForm.nota       || undefined,
      montoDado:  montoDadoEfectivo
    };

    if (this.enviarCorreo && this.correoDisponible && this.detalleActual) {
      const tempTicket = this.buildTicketData(body, 'abono', this.pedidoSeleccionado);
      tempTicket.qrTienda   = this.qrTienda;
      tempTicket.qrWhatsapp = this.qrWhatsapp;
      tempTicket.qrFacebook = this.qrFacebook;
      tempTicket.qrInstagram = this.qrInstagram;
      tempTicket.qrTiktok  = this.qrTiktok;
      body.notificacion = {
        enviarCorreo: true,
        ticketHtml:   htmlTicketParaCorreo(generarHtmlTicket(tempTicket))
      };
    }

    // Capturar para el Swal de éxito (el modal se cierra antes)
    const pedidoSnap         = this.pedidoSeleccionado;
    const cambioSnap         = this.cambio;
    const detalleSnap        = this.detalleActual;
    const montoDadoSnap      = montoDadoEfectivo ?? 0;
    const metodoPagoSnap     = this.montoACobrar > 0 ? (this.abonoForm.metodoPago ?? 'EFECTIVO') : 'SALDO A FAVOR';

    this.abonoService.registrarAbono(pedidoSnap.pedidoId, body)
      .pipe(finalize(() => this.registrando = false))
      .subscribe({
        next: res => {
          const data = res?.data;

          // Saldo/total pagado SIEMPRE se calculan en local (saldo que ya teníamos,
          // cargado fresco al abrir el modal, menos el monto que se acaba de abonar) —
          // no se confía en `data.saldoRestante` para el número: visto en vivo, el back
          // podía devolverlo reflejando el saldo de ANTES de este abono en vez de
          // después, y el ticket impreso terminaba mostrando cifras que no cuadraban
          // con lo que el cliente acababa de pagar (ej. "ya pagó 100 + abonó 100 hoy"
          // pero "saldo pendiente 200" en vez de 100). Solo se usa `data.estadoPedido`
          // (categórico, no numérico) para saber si quedó liquidado.
          pedidoSnap.saldo       = +(pedidoSnap.saldo - body.monto).toFixed(2);
          pedidoSnap.totalPagado = +(pedidoSnap.totalPedido - pedidoSnap.saldo).toFixed(2);
          if (data) pedidoSnap.abonos.push(data);

          const esLiquidado = data?.estadoPedido === 'PAGADO' || pedidoSnap.saldo <= 0;
          const tipo: 'abono' | 'liquidado' = esLiquidado ? 'liquidado' : 'abono';
          this.cerrarModal();
          if (esLiquidado) this.cargarCuenta();

          // Construir ticket de impresión si tenemos los artículos
          const htmlTicket = detalleSnap
            ? generarHtmlTicket({ ...this.buildTicketDataFromDetalle(body, tipo, pedidoSnap, detalleSnap, montoDadoSnap, cambioSnap, metodoPagoSnap), qrTienda: this.qrTienda, qrWhatsapp: this.qrWhatsapp, qrFacebook: this.qrFacebook, qrInstagram: this.qrInstagram, qrTiktok: this.qrTiktok })
            : null;

          const txtSaldo  = body.montoConSaldo ? ` Del saldo a favor: $${body.montoConSaldo.toFixed(2)}.` : '';
          const txtCambio = txtSaldo + (cambioSnap > 0 ? ` Cambio al cliente: $${cambioSnap.toFixed(2)}.` : '');
          const titulo = esLiquidado ? '¡Pedido liquidado!' : 'Abono registrado';
          const texto  = esLiquidado
            ? `El pedido #${pedidoSnap.pedidoId} de ${escaparHtml(pedidoSnap.cliente)} ha sido liquidado.${txtCambio}`
            : `Saldo restante: $${pedidoSnap.saldo.toFixed(2)}.${txtCambio}`;

          // Envío de correo/WhatsApp — mostrar resultado si el back lo confirmó
          const lineasEnvio: string[] = [];
          if (data?.correoEnviado    === true)  lineasEnvio.push('✅ Correo enviado al cliente');
          if (data?.whatsappEnviado  === true)  lineasEnvio.push('✅ WhatsApp enviado al cliente');
          if (data?.erroresEnvio?.length)       lineasEnvio.push(...data.erroresEnvio.map(e => `⚠️ ${e}`));

          Swal.fire({
            icon:               'success',
            title:              titulo,
            html:               `<p style="margin:0 0 8px">${texto}</p>${lineasEnvio.map(l => `<p style="margin:0">${escaparHtml(l)}</p>`).join('')}`,
            showConfirmButton:  !!htmlTicket,
            confirmButtonText:  '🖨️ Imprimir ticket',
            showCancelButton:   !!htmlTicket,
            cancelButtonText:   'Cerrar',
            timer:              htmlTicket ? undefined : (esLiquidado ? 4000 : 2500)
          }).then(result => {
            if (result.isConfirmed && htmlTicket) imprimirTicket(htmlTicket);
            const seguir = () => {
              // Si el cliente no tiene correo registrado → preguntar si quiere recibir el ticket
              if (!this.correoDisponible && htmlTicket) {
                this.pedirCorreoPostTransaccion(pedidoSnap.pedidoId, htmlTicket);
              }
            };
            // E1: al liquidar se pregunta si ya se lo llevó. Se mira el detalle porque un Ir pagando
            // casi siempre ya está entregado y no hay que volver a preguntar.
            if (esLiquidado && this.authService.tieneAccion('pedidos/mis-pedidos', 'entregar')) {
              this.pedidosService.getDetallePedido(pedidoSnap.pedidoId).subscribe({
                next: d => d?.data?.entregado === false
                  ? preguntarYEntregar(() => this.pedidosService.entregar(pedidoSnap.pedidoId), seguir)
                  : seguir(),
                error: () => seguir()
              });
            } else {
              seguir();
            }
          });
        },
        error: err => {
          Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo registrar el abono.' });
        }
      });
  }

  pedirCorreoPostTransaccion(pedidoId: number, htmlTicket: string): void {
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
      if (!res.isConfirmed || !res.value) return;
      this.pedidosService.reenviarComprobante(pedidoId, { correo: res.value, ticketHtml: htmlTicket }).subscribe({
        next: (r: any) => Swal.fire({ title: '✅ Enviado', text: r?.data ?? `Ticket enviado a ${res.value}`, icon: 'success', timer: 2000, showConfirmButton: false }),
        error: err => Swal.fire({ title: 'Error al enviar', text: err?.error?.mensaje ?? 'No se pudo enviar el correo.', icon: 'error' })
      });
    });
  }

  private buildTicketData(
    body: AbonoRequest,
    tipo: 'abono' | 'liquidado',
    pedido: EstadoCuenta
  ): ITicketData {
    const det = this.detalleActual!;
    return this.buildTicketDataFromDetalle(
      body, tipo, pedido, det,
      body.montoDado ?? 0,
      body.montoDado ? +(body.montoDado - this.montoACobrar).toFixed(2) : 0,
      this.montoACobrar > 0 ? (body.metodoPago ?? 'EFECTIVO') : 'SALDO A FAVOR'
    );
  }

  private buildTicketDataFromDetalle(
    body: AbonoRequest,
    tipo: 'abono' | 'liquidado',
    pedido: EstadoCuenta,
    detalle: PedidoDetalleResponse,
    montoDado: number,
    cambio: number,
    metodoPago: string
  ): ITicketData {
    return {
      tipo,
      numero:         pedido.pedidoId,
      cliente:        pedido.cliente,
      articulos:      detalle.detalles.map(d => articuloDeDetalle(d)) as ITicketArticulo[],
      total:          pedido.totalPedido,
      totalPagado:    tipo === 'liquidado' ? pedido.totalPedido : pedido.totalPagado,
      saldoPendiente: tipo === 'liquidado' ? 0 : pedido.saldo,
      abonoHoy:       body.monto,
      // Historial completo con fecha por abono — detalle.abonos trae los previos (se
      // cargó al abrir el modal, antes de este registro); se le agrega el de hoy al
      // final para que el ticket muestre "Abono 1 (fecha)", "Abono 2 (fecha)"... en vez
      // de solo el acumulado.
      abonos: [
        ...(detalle.abonos ?? []).map(a => ({ monto: a.monto, fecha: a.fechaPago })),
        { monto: body.monto, fecha: body.fechaPago ?? hoyIso() }
      ],
      metodoPago:     metodoPago,
      pagoConSaldo:   body.montoConSaldo ?? null,
      montoDado:      montoDado > 0 ? montoDado : null,
      cambio:         cambio > 0 ? cambio : null
    };
  }

  // ── Modal transferencia ───────────────────────────────────────────

  abrirModalTransferencia(c: ReporteCancelado): void {
    this.pedidoCancelado           = c;
    this.varianteElegida           = null;
    this.terminoTransferencia      = '';
    this.resultadosTransferencia   = [];
    this.precioEditable            = 0;
    this.precioOriginal            = 0;
    this.cantidadTransferir        = 1;
    this.modalTransferenciaAbierto = true;
  }

  cerrarModalTransferencia(): void {
    this.modalTransferenciaAbierto = false;
    this.pedidoCancelado = null;
  }

  onInputTransferencia(): void {
    if (!this.terminoTransferencia.trim()) { this.resultadosTransferencia = []; return; }
    this.transferSub$.next(this.terminoTransferencia);
  }

  seleccionarVarianteTransferencia(v: IVarianteResumen): void {
    this.varianteElegida         = v;
    this.precioOriginal          = v.precio ?? 0;
    this.precioEditable          = this.precioOriginal;
    this.resultadosTransferencia = [];
    this.terminoTransferencia    = [v.nombreProducto, v.talla, v.color].filter(Boolean).join(' — ');
  }

  get totalNuevo(): number {
    return +(this.precioEditable * this.cantidadTransferir).toFixed(2);
  }

  get saldoPendienteTransfer(): number {
    return Math.max(0, +(this.totalNuevo - (this.pedidoCancelado?.saldoAFavor ?? 0)).toFixed(2));
  }

  get precioEditado(): boolean {
    return this.varianteElegida !== null && this.precioEditable !== this.precioOriginal;
  }

  aplicarTransferencia(): void {
    if (!this.pedidoCancelado || !this.varianteElegida || this.transfiriendo) return;
    this.transfiriendo = true;
    const body: TransferirAbonoRequest = {
      nuevaVarianteId: this.varianteElegida.id,
      cantidad:        this.cantidadTransferir,
      precioUnitario:  this.precioEditable,
      usuarioId:       this.idUsuario
    };
    this.abonoService.transferir(this.pedidoCancelado.pedidoId, body)
      .pipe(finalize(() => this.transfiriendo = false))
      .subscribe({
        next: res => {
          const t = res?.data;
          if (!t) { this.cerrarModalTransferencia(); return; }
          const msg = t.estadoNuevoPedido === 'PAGADO'
            ? `Pedido #${t.nuevoPedidoId} quedó liquidado con el saldo.`
            : `Pedido #${t.nuevoPedidoId} creado. Saldo pendiente: $${t.saldoPendiente.toFixed(2)}`;
          // El back avisa si sobró dinero y dónde elegir qué hacer con él: se queda en pantalla hasta que lo lean.
          const sobroDinero = t.montoTransferido - t.totalNuevo > 0.005;
          Swal.fire({
            icon: 'success', title: 'Transferencia aplicada', text: sobroDinero && t.mensaje ? t.mensaje : msg,
            timer: sobroDinero ? undefined : 3000, showConfirmButton: sobroDinero
          });
          this.cerrarModalTransferencia();
          this.cancelados = [];
          if (t.estadoNuevoPedido !== 'PAGADO') this.cargarCuenta();
        },
        error: err => {
          Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo aplicar la transferencia.' });
        }
      });
  }

  // ── Helpers ───────────────────────────────────────────────────────

  toggleDetalle(id: number): void {
    this.expandidoId = this.expandidoId === id ? null : id;
  }

  toggleDetallePagado(id: number): void {
    this.expandidoPagadoId = this.expandidoPagadoId === id ? null : id;
  }

  toggleDetalleCancelado(id: number): void {
    this.expandidoCanceladoId = this.expandidoCanceladoId === id ? null : id;
  }

  porcentajePagado(ec: EstadoCuenta): number {
    if (!ec.totalPedido) return 0;
    return Math.min(100, Math.round((ec.totalPagado / ec.totalPedido) * 100));
  }

  private hoy(): string {
    return hoyIso();
  }
}
