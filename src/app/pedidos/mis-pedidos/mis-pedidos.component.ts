import { Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { DineroDevueltoService, preguntarDestinoDelDinero } from 'src/app/shared/dinero-al-cancelar.util';
import { DetallePedidoComponent } from '../detalle-pedido/detalle-pedido.component';
import { Subject, Subscription, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, finalize, skip, switchMap, take, takeUntil } from 'rxjs/operators';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { PedidosService } from '../pedidos.service';
import { IPedidoGenerico } from './models/IPedidoGenerico.model';
import { ClienteService } from 'src/app/clietes/cliente.service';
import { AuthService } from 'src/app/auth/auth.service';
import { ResponseGeneric } from 'src/shared/generic-response.mode';
import { IPageable } from './models/IPageable.mode';
import { PagoService } from '../pago.service';
import { PagoTarjetaService } from '../pago-tarjeta.service';
import { IOpcionMesesDto, IOpcionPagoDto, ITerminalIniciarRequest } from './models/IPago.model';
import Swal from 'sweetalert2';
import * as L from 'leaflet';
import { articuloDeDetalle, generarHtmlTicket, imprimirTicket, ITicketData, pagoParaReimprimir } from 'src/app/shared/ticket.util';
import { NegocioService } from 'src/app/negocio/negocio.service';
import { PedidoDetalleResponse } from 'src/app/abonos/models/abono.model';
import { avisoDePerdidaAlCancelar, motivoCancelacionSwalFragment, MOTIVOS_CANCELACION } from 'src/app/shared/motivo-cancelacion.util';
import { LugarEntregaService } from 'src/app/lugares-entrega/service/lugar-entrega.service';
import { ILugarEntrega } from 'src/app/lugares-entrega/models/lugar-entrega.model';
import { UsuarioService } from 'src/app/shared/usuario.service';
import { FloresService } from 'src/app/flores/service/flores.service';
import { GrupoPedidoService } from '../grupo-pedido.service';
import { GrupoEnLista } from '../models/grupo-pedido.model';
import { EstadoPago, EtiquetaCard, etiquetaEntrega, etiquetaPago, preguntarYEntregar } from '../entrega/entrega';
import { PreferenciaFiltroService } from 'src/app/shared/preferencia-filtro.service';
import { SoloAtrasadosEnPantallaService } from 'src/app/shared/aviso-pedidos-atrasados/solo-atrasados-en-pantalla.service';
import {
  filtrosPedidosVacios, IFiltrosPedidos, IOpcionFiltro, IPedidosEncontrados,
  OPCIONES_DINERO, OPCIONES_ENTREGA, OPCIONES_ESTADO, OPCIONES_ESTADO_ENTREGA, OPCIONES_ESTADO_PAGO, ESTADOS_ANTERIORES, OPCIONES_FORMA, OPCIONES_MODO, OPCIONES_ORDEN, OPCIONES_UNIDOS
} from './models/filtros-pedidos.model';

/** Los cuatro formularios de cobro a crédito de la card (carpeta ../cobro). */
type FormaCobroCredito = 'liquidar' | 'abonar' | 'liquidar-grupo' | 'abonar-grupo';
/** Bloques del panel ⚙️ Filtros con una sola acción de Gestión de roles para todo el bloque. */
type AccionFiltroBloque = 'filtro-dinero' | 'filtro-fecha-entrega' | 'filtro-lugar'
  | 'filtro-unidos-otros' | 'filtro-registrado' | 'filtro-total';

// Leaflet calcula la URL de sus íconos por defecto en base a dónde quedó su propio bundle, y
// con Angular/webpack casi siempre la resuelve mal — el pin del mapa sale invisible, sin
// ningún error en consola. Fix estándar: apuntar a copias propias en assets/leaflet en vez de
// depender de esa resolución automática. Corre una sola vez al cargar el módulo.
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'assets/leaflet/marker-icon-2x.png',
  iconUrl:       'assets/leaflet/marker-icon.png',
  shadowUrl:     'assets/leaflet/marker-shadow.png',
});

// Tejupilco, Edo. México — centro por defecto del mapa cuando el pedido todavía no tiene
// ubicación guardada. Es el mismo punto que el back usó de ejemplo en su documentación, y
// corresponde a la zona real donde el negocio entrega.
const CENTRO_MAPA_DEFAULT: L.LatLngTuple = [18.916234, -100.143567];

/** El id del pedido en el servidor es un int: más de 9 dígitos ya no cabe (QA 2026-12-13, M4-7). */
const MAXIMO_DIGITOS_NUMERO_DE_PEDIDO = 9;
/** Pixeles antes del final de la lista en los que ya se piden más pedidos. */
const MARGEN_PARA_PEDIR_MAS = 40;

import { ReglasNegocioService } from 'src/app/services/reglas-negocio/reglas-negocio.service';
@Component({
  selector: 'app-mis-pedidos',
  templateUrl: './mis-pedidos.component.html',
  styleUrls: ['./mis-pedidos.component.scss']
})
export class MisPedidosComponent implements OnInit, OnDestroy {
  roles: string[] = [];
  isAdminUser: boolean = false;
  buscarProd: string = '';
  mostrarDetalle: boolean = false;
  pedidoGenerico: IPedidoGenerico[] = [];
  resposeGenericPedido: ResponseGeneric<IPageable<IPedidoGenerico[]>> = {
    code: 0,
    data: { list: [], totalPaginas: 0 },
    lista: [],
    mensaje: ''
  };
  idUsuario: number = 0;
  clienteId: number = 0;
  /** El usuario no tiene perfil de cliente — sin eso no hay pedidos que mostrarle. */
  sinPerfilCliente = false;

  // --- Diálogo de cobro ---
  mostrarDialogoCobro: boolean = false;

  // ── Pago en línea del cliente (módulo nuevo `/v1/pagos-tarjeta`, canal EN_LINEA) ──
  pagoEnLineaVisible = false;
  pagoEnLineaPedido: IPedidoGenerico | null = null;

  /**
   * El cliente puede pagar con tarjeta su propio pedido de CONTADO que sigue sin pagar. Apartado e Ir pagando no
   * aceptan tarjeta (se pagan en efectivo o transferencia). El back es quien decide en última instancia: si el
   * pedido no aplica, responde con el motivo y el diálogo lo muestra.
   */
  puedePagarEnLinea(item: IPedidoGenerico): boolean {
    // El cliente paga con tarjeta solo si está prendido en «⚙️ Reglas del negocio» (de fábrica apagado, como pidió el dueño 2026-11-04).
    if (!this.isAdminUser && !this.pagoEnLineaParaClientes) return false;
    const tp = item.pedido.tipoPedido;
    if (tp === 'APARTADO' || tp === 'FIADO') return false;
    if (item.pedido.grupo || this.esCancelado(item)) return false;
    return (item.pedido.estado_pedido ?? '').toLowerCase() === 'pendiente';
  }

  abrirPagoEnLinea(item: IPedidoGenerico): void {
    this.pagoEnLineaPedido = item;
    this.pagoEnLineaVisible = true;
  }

  cerrarPagoEnLinea(): void {
    this.pagoEnLineaVisible = false;
  }

  /** El pedido quedó pagado: se refresca la lista (el cliente ve «Pagado, falta entregar»). */
  alPagarEnLinea(): void {
    this.pagoEnLineaVisible = false;
    this.buscarPedidoAdmin(false);
  }

  get totalPagoEnLinea(): number {
    return (this.pagoEnLineaPedido?.pedido.detalles ?? []).reduce((suma, d) => suma + d.sub_total, 0);
  }
  pedidoACobrar: IPedidoGenerico | null = null;

  opcionesEstructuradas: IOpcionPagoDto[] = [];
  /** Cobrar pedido (R12, 2026-12-20): lo que sale del saldo a favor del cliente; 0 = no se usa. */
  montoConSaldoCobro = 0;
  private opcionesSinTarjeta: { de: IOpcionPagoDto[]; quedan: IOpcionPagoDto[] } = { de: [], quedan: [] };
  tipoPagoActivo: IOpcionPagoDto | null = null;
  mesesSeleccionado: IOpcionMesesDto | null = null;
  pagosYMesesId: number | null = null;

  // Terminal Mercado Pago
  estadoTerminal: 'idle' | 'procesando' | 'aprobado' | 'rechazado' | 'cancelado' | 'bloqueado' = 'idle';
  errorTerminal: string | null = null;
  intentId: string | null = null;
  /**
   * Módulo NUEVO de cobro con tarjeta (`/v1/pagos-tarjeta`): no cobra dos veces, reconcilia y devuelve. Se usa para
   * los pedidos de contado de un solo pedido. Los cobros de GRUPO y los ambientes donde el módulo está apagado
   * (el `GET .../meses` responde 404) siguen por el camino viejo (`/v1/mp`). 2026-10-28.
   */
  moduloTarjeta = false;
  /** Cobro con la terminal por el componente compartido `<app-cobro-tarjeta canal="TERMINAL">` (módulo nuevo, un solo pedido). */
  cobroTerminalVisible = false;
  private pollingInterval: ReturnType<typeof setInterval> | null = null;

  imprimiendoTicket: { [id: number]: boolean } = {};
  private qrTienda    = window.location.origin;
  private qrWhatsapp: string | null = null;
  private qrFacebook: string | null = null;
  private qrInstagram: string | null = null;
  private qrTiktok: string | null = null;

  // ── Filtro por lugar de entrega (autocomplete, solo admin) ──────────────
  lugares: ILugarEntrega[] = [];
  terminoLugar = '';
  lugaresFiltrados: ILugarEntrega[] = [];
  mostrarDropdownLugar = false;

  get lugarFiltroId(): number | null {
    return this.filtros.lugarEntregaId;
  }

  // ── Filtros de la lista del administrador (GET /v1/pedidos/buscar, 2026-10-06) ──────────
  // Reglas R1–R13 en el back: hexagonal/busquedapedido/README.md. Filtros distintos se combinan
  // con Y; las opciones de un mismo filtro, con O. Se guardan por persona (preferenciafiltro,
  // pantalla 'pedidos-mis-pedidos'); el texto buscado y la página no se guardan.
  filtros: IFiltrosPedidos = filtrosPedidosVacios();
  /** La lista está en la vista de inicio: sin los pedidos ya pagados y entregados. */
  vistaSinTerminados = false;
  readonly opcionesForma   = OPCIONES_FORMA;
  readonly opcionesEstado  = OPCIONES_ESTADO;
  readonly opcionesPago    = OPCIONES_ESTADO_PAGO;
  readonly opcionesEntregaEstado = OPCIONES_ESTADO_ENTREGA;
  readonly opcionesDinero  = OPCIONES_DINERO;
  readonly opcionesEntrega = OPCIONES_ENTREGA;
  readonly opcionesModo    = OPCIONES_MODO;
  /** Para el ⓘ de "Unidos y otros": los dos atajos sueltos también se explican. */
  readonly opcionesUnidosConAyuda = [
    ...OPCIONES_UNIDOS,
    { texto: '💐 Ramos de flores', ayuda: 'Solo los pedidos de Flores eternas (ramos).' },
    { texto: '🏷️ Con promoción',   ayuda: 'Solo los pedidos que llevan alguna promoción.' }
  ];
  readonly opcionesUnidos  = OPCIONES_UNIDOS;
  readonly opcionesOrden   = OPCIONES_ORDEN;

  /** Total de pedidos que cumplen los filtros (todas las páginas). */
  totalRegistros = 0;
  /** "Escribe al menos 3 letras…": el texto corto no sale al back (regla de buscadores). */
  avisoBusqueda: string | null = null;

  /** Los filtros ocupan media pantalla: siempre arrancan cerrados al entrar (el botón sigue
   *  mostrando cuántos filtros hay activos). */
  filtrosAbiertos = false;

  alternarFiltros(): void {
    this.filtrosAbiertos = !this.filtrosAbiertos;
  }

  /** Cada opción del panel pide su acción de Gestión de roles (Mis pedidos → Filtros). */
  puedeVerOpcion(o: IOpcionFiltro<unknown>): boolean {
    return !o.accion || this.puedeFiltro(o.accion);
  }

  /** Un bloque completo del panel (Dinero, Fecha de entrega, Dónde se entrega...). */
  puedeFiltro(accion: AccionFiltroBloque | string): boolean {
    return this.authService.tieneAccion('pedidos/mis-pedidos', accion);
  }

  /** Forma de cobro y Estado van opción por opción: el bloque se esconde si no queda ninguna. */
  algunaVisible(opciones: IOpcionFiltro<unknown>[]): boolean {
    return opciones.some(o => this.puedeVerOpcion(o));
  }

  estaMarcado(lista: 'formas' | 'estados' | 'dinero', valor: string): boolean {
    return (this.filtros[lista] as string[]).includes(valor);
  }

  /** Filtros de varias opciones (O entre ellas): prende o apaga una. */
  alternar(lista: 'formas' | 'estados' | 'dinero', valor: string): void {
    const actual = this.filtros[lista] as string[];
    (this.filtros as any)[lista] = actual.includes(valor) ? actual.filter(v => v !== valor) : [...actual, valor];
    this.alCambiarFiltros();
  }

  /** Filtros de una sola opción: tocar la que ya está la quita. */
  elegirUno(campo: 'entrega' | 'modoEntrega' | 'unidos', valor: string): void {
    (this.filtros as any)[campo] = this.filtros[campo] === valor ? null : valor;
    this.alCambiarFiltros();
  }

  alternarOtro(campo: 'soloRamos' | 'soloConPromocion'): void {
    this.filtros[campo] = !this.filtros[campo];
    this.alCambiarFiltros();
  }

  /** Total y fechas: se aplican al salir del campo o con Enter, no con cada tecla. */
  alCambiarRango(): void {
    const f = this.filtros;
    if (f.totalDesde != null && f.totalHasta != null && f.totalDesde > f.totalHasta) {
      Swal.fire({ icon: 'info', title: 'Revisa el total', text: 'El total "desde" es mayor que el "hasta".' });
      return;
    }
    if (f.registroDesde && f.registroHasta && f.registroDesde > f.registroHasta) {
      Swal.fire({ icon: 'info', title: 'Revisa las fechas', text: 'La fecha "desde" va después de la fecha "hasta".' });
      return;
    }
    this.alCambiarFiltros();
  }

  alCambiarFiltros(): void {
    this.guardarFiltros();
    this.buscarPedidoAdmin();
  }

  quitarFiltros(): void {
    this.filtros = filtrosPedidosVacios();
    this.terminoLugar = '';
    this.preferenciaFiltro.borrar('pedidos-mis-pedidos');
    this.buscarPedidoAdmin();
  }

  /** Cuántos filtros hay puestos, para verlo aunque el panel esté cerrado. El orden no cuenta. */
  get filtrosActivos(): number {
    const f = this.filtros;
    return f.formas.length + f.estados.length + f.dinero.length
      + (f.totalDesde != null ? 1 : 0) + (f.totalHasta != null ? 1 : 0)
      + (f.registroDesde ? 1 : 0) + (f.registroHasta ? 1 : 0)
      + (f.entrega ? 1 : 0) + (f.lugarEntregaId ? 1 : 0) + (f.modoEntrega ? 1 : 0) + (f.unidos ? 1 : 0)
      + (f.soloRamos ? 1 : 0) + (f.soloConPromocion ? 1 : 0);
  }

  private guardarFiltros(): void {
    // «Solo atrasados» es de un rato (lo abre el aviso ⏰): no pisa los filtros que la persona guardó.
    if (this.soloAtrasados) return;
    if (this.filtrosActivos === 0 && this.filtros.orden === 'RECIENTES') {
      this.preferenciaFiltro.borrar('pedidos-mis-pedidos');
    } else {
      this.preferenciaFiltro.guardar('pedidos-mis-pedidos', { ...this.filtros });
    }
  }

  // ── ⏰ Solo atrasados (aviso junto al sobre de WhatsApp; P-A1 del back, 2026-12-17) ───────
  // Lo abre el aviso con ?atrasados=1. No es un chip del panel, no se guarda y «Quitar» regresa a
  // los filtros que había antes (o a los guardados si se llegó directo desde el aviso).
  private filtrosAntesDeAtrasados: IFiltrosPedidos | null = null;

  get soloAtrasados(): boolean {
    return this.filtros.entrega === 'PENDIENTES_ATRASADOS';
  }

  private mostrarSoloAtrasados(): void {
    if (!this.soloAtrasados) this.filtrosAntesDeAtrasados = { ...this.filtros };
    this.filtros = { ...filtrosPedidosVacios(), entrega: 'PENDIENTES_ATRASADOS' };
    this.terminoLugar = '';
    this.buscarProd = '';
    // Se quita ?atrasados=1 de la dirección: así el siguiente toque del ⏰ vuelve a avisar a esta pantalla
    // y recargar la página no deja el filtro pegado.
    this.router.navigate([], { relativeTo: this.route, queryParams: { atrasados: null }, queryParamsHandling: 'merge', replaceUrl: true });
    this.buscarPedidoAdmin();
  }

  quitarSoloAtrasados(): void {
    const filtrosAnteriores = this.filtrosAntesDeAtrasados;
    this.filtrosAntesDeAtrasados = null;
    if (filtrosAnteriores) {
      this.filtros = filtrosAnteriores;
      this.terminoLugar = filtrosAnteriores.lugarEntregaId ? filtrosAnteriores.lugarNombre : '';
      this.buscarPedidoAdmin();
      return;
    }
    this.filtros = filtrosPedidosVacios();
    this.preferenciaFiltro.obtener('pedidos-mis-pedidos').pipe(take(1), takeUntil(this.destroy$)).subscribe(guardados => {
      this.aplicarFiltrosGuardados(guardados);
      this.buscarPedidoAdmin();
    });
  }

  /** Lo guardado se copia campo por campo: un valor raro o de otra versión no rompe la pantalla. */
  private aplicarFiltrosGuardados(g: Record<string, unknown> | null): void {
    if (!g) return;
    const base = filtrosPedidosVacios();
    const lista = <T>(v: unknown, validos: IOpcionFiltro<T>[]): T[] =>
      Array.isArray(v) ? (v as T[]).filter(x => validos.some(o => o.valor === x && this.puedeVerOpcion(o))) : [];
    const uno = <T>(v: unknown, validos: IOpcionFiltro<T>[]): T | null =>
      validos.some(o => o.valor === v && this.puedeVerOpcion(o)) ? v as T : null;
    // Un filtro guardado de un bloque que ya no se tiene permitido no se aplica: no se vería en
    // el panel y la persona no tendría cómo quitarlo.
    const numero = (v: unknown, accion: AccionFiltroBloque): number | null =>
      this.puedeFiltro(accion) && typeof v === 'number' && v >= 0 ? v : null;
    const fecha = (v: unknown): string =>
      this.puedeFiltro('filtro-registrado') && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    const lugar = this.puedeFiltro('filtro-lugar');
    const otros = this.puedeFiltro('filtro-unidos-otros');
    this.filtros = {
      ...base,
      formas: lista(g['formas'], OPCIONES_FORMA),
      // 🕓 Pendiente pasó de Forma de cobro a Pago (2026-10-13): un guardado viejo se pasa de bloque.
      estados: lista(Array.from(new Set([
        ...(Array.isArray(g['estados']) ? (g['estados'] as string[]).map(e => ESTADOS_ANTERIORES[e] ?? e) : []),
        ...(Array.isArray(g['formas']) && (g['formas'] as string[]).includes('PENDIENTE') ? ['PENDIENTE'] : [])
      ])), OPCIONES_ESTADO),
      dinero: lista(g['dinero'], OPCIONES_DINERO),
      totalDesde: numero(g['totalDesde'], 'filtro-total'),
      totalHasta: numero(g['totalHasta'], 'filtro-total'),
      registroDesde: fecha(g['registroDesde']),
      registroHasta: fecha(g['registroHasta']),
      entrega: uno(g['entrega'], OPCIONES_ENTREGA),
      lugarEntregaId: numero(g['lugarEntregaId'], 'filtro-lugar'),
      lugarNombre: lugar && typeof g['lugarNombre'] === 'string' ? g['lugarNombre'] as string : '',
      modoEntrega: uno(g['modoEntrega'], OPCIONES_MODO),
      unidos: uno(g['unidos'], OPCIONES_UNIDOS),
      soloRamos: otros && g['soloRamos'] === true,
      soloConPromocion: otros && g['soloConPromocion'] === true,
      orden: uno(g['orden'], OPCIONES_ORDEN) ?? 'RECIENTES'
    };
    this.terminoLugar = this.filtros.lugarEntregaId ? this.filtros.lugarNombre : '';
  }

  // Resumen visible de qué filtros están activos ahora mismo, para que no quede a la
  // adivinanza qué combinación se está usando.
  get descripcionBusqueda(): string | null {
    const f = this.filtros;
    const textos = <T>(valores: T[], opciones: IOpcionFiltro<T>[]) =>
      valores.map(v => opciones.find(o => o.valor === v)?.texto ?? String(v));
    const partes: string[] = [];
    if (this.buscarProd) partes.push(`"${this.buscarProd}"`);
    if (f.formas.length)  partes.push(textos(f.formas, OPCIONES_FORMA).join(' o '));
    const pago = f.estados.filter(e => OPCIONES_ESTADO_PAGO.some(o => o.valor === e));
    const entrega = f.estados.filter(e => OPCIONES_ESTADO_ENTREGA.some(o => o.valor === e));
    if (pago.length) partes.push(textos(pago, OPCIONES_ESTADO).join(' o '));
    if (entrega.length) partes.push(textos(entrega, OPCIONES_ESTADO).join(' o '));
    if (f.dinero.length)  partes.push(textos(f.dinero, OPCIONES_DINERO).join(' o '));
    if (f.totalDesde != null || f.totalHasta != null) {
      partes.push(`total ${f.totalDesde != null ? 'desde $' + f.totalDesde : ''}${f.totalDesde != null && f.totalHasta != null ? ' ' : ''}${f.totalHasta != null ? 'hasta $' + f.totalHasta : ''}`);
    }
    if (f.registroDesde || f.registroHasta) {
      partes.push(`registrado ${f.registroDesde ? 'desde ' + f.registroDesde : ''}${f.registroDesde && f.registroHasta ? ' ' : ''}${f.registroHasta ? 'hasta ' + f.registroHasta : ''}`);
    }
    if (this.soloAtrasados) partes.push('⏰ Solo atrasados');
    else if (f.entrega) partes.push(`entrega: ${textos([f.entrega], OPCIONES_ENTREGA)[0]}`);
    if (f.lugarEntregaId && this.terminoLugar) partes.push(`lugar "${this.terminoLugar}"`);
    if (f.modoEntrega) partes.push(textos([f.modoEntrega], OPCIONES_MODO)[0]);
    if (f.unidos) partes.push(textos([f.unidos], OPCIONES_UNIDOS)[0]);
    if (f.soloRamos) partes.push('💐 Ramos de flores');
    if (f.soloConPromocion) partes.push('🏷️ Con promoción');
    return partes.length > 0 ? `Buscando: ${partes.join(' + ')}` : null;
  }

  // Pedido pedido por url (ej. desde /abonos?pedidoId=93, "Ver el pedido") — se guarda al
  // arrancar y se limpia apenas se abre el detalle (o si no se encuentra), para que una
  // búsqueda posterior del usuario no se re-abra sola.
  private pedidoIdDesdeUrl: number | null = null;

  /** Solo quien tiene la pantalla de WhatsApp ve «Ver conversación» (ROLE_ADMIN la tiene; otros roles desde Gestión de roles). */
  puedeVerWhatsapp = false;

  /** El número del cliente sale del link del pedido (https://wa.me/52…), que el bot siempre guarda. */
  telefonoDeWhatsapp(item: IPedidoGenerico): string | null {
    const m = /wa\.me\/(\d{8,20})/.exec(item?.pedido?.urlFacebook ?? '');
    return m ? m[1] : null;
  }

  verConversacion(item: IPedidoGenerico): void {
    const telefono = this.telefonoDeWhatsapp(item);
    if (telefono) {
      this.router.navigate(['/admin/whatsapp'], { queryParams: { telefono } });
    }
  }

  constructor(
    private readonly pedidoService: PedidosService,
    private readonly clienteService: ClienteService,
    public  readonly authService: AuthService,
    private readonly pagoService: PagoService,
    private readonly pagoTarjetaService: PagoTarjetaService,
    private readonly negocioService: NegocioService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly pantallaDeAtrasados: SoloAtrasadosEnPantallaService,
    private readonly lugarEntregaService: LugarEntregaService,
    private readonly usuarioService: UsuarioService,
    private readonly floresService: FloresService,
    private readonly grupoService: GrupoPedidoService,
    private readonly preferenciaFiltro: PreferenciaFiltroService,
    private readonly reglasNegocio: ReglasNegocioService
  ) {}

  /** Pago con tarjeta para el cliente: «⚙️ Reglas del negocio» → «Clientes pagan en línea» (antes apagado en el código). */
  private pagoEnLineaParaClientes = false;

  /** Dinero al cancelar (R-D1). Con inject() para no cambiar el constructor. */
  private readonly dineroDevuelto = inject(DineroDevueltoService);
  private readonly destroy$ = new Subject<void>();
  /** Cada tecla del buscador pasa por aquí; se busca 400 ms después de la última. */
  private readonly texto$ = new Subject<void>();
  /** Lo que escribe el cliente en el buscador; se busca 400 ms después de la última tecla. */
  private readonly textoCliente$ = new Subject<string>();
  /** Lo último que se buscó: una tecla que no cambia el texto (flechas, Tab) no vuelve a buscar. */
  private ultimoTextoAdmin = '';
  /**
   * Toda búsqueda del administrador sale por aquí. switchMap descarta la respuesta de una búsqueda
   * vieja que llega tarde (antes se veía el resultado de lo que se escribió antes), y el
   * catchError va adentro para que un error no mate el buscador (regla de CLAUDE.md).
   */
  private readonly busquedaAdmin$ = new Subject<{ buscar: string; filtros: IFiltrosPedidos; pagina: number }>();

  ngOnDestroy(): void {
    this.pantallaDeAtrasados.mostrandoSoloAtrasados = false;
    this.destroy$.next();
    this.destroy$.complete();
  }

  private prepararBusquedaCliente(): void {
    this.textoCliente$.pipe(debounceTime(400), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(numeroEscrito => this.buscarComoCliente(numeroEscrito));
  }

  private prepararBusquedaAdmin(): void {
    this.texto$.pipe(debounceTime(400), takeUntil(this.destroy$)).subscribe(() => {
      if ((this.buscarProd ?? '').trim() !== this.ultimoTextoAdmin) this.buscarPedidoAdmin();
    });
    this.busquedaAdmin$.pipe(
      switchMap(c => this.pedidoService.buscarPedidosAdmin(c.buscar, c.filtros, c.pagina, this.size).pipe(
        catchError(err => {
          const mensaje = err?.error?.mensaje;
          if (err?.status === 400 && mensaje) Swal.fire({ icon: 'info', title: 'Revisa la búsqueda', text: mensaje });
          else console.error(err);
          return of(null);
        })
      )),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      this.cargando = false;
      if (!res) return;
      const data: IPedidosEncontrados | null | undefined = res.data;
      this.resposeGenericPedido = res;
      this.pedidoGenerico = data?.list || [];
      this.totalPaginas = data?.totalPaginas ?? 0;
      this.totalRegistros = data?.totalRegistros ?? 0;
      this.abrirSiVieneDeUrl();
      const alRecargar = this.alRecargar;
      this.alRecargar = null;
      alRecargar?.(this.pedidoGenerico);
    });
  }

  ngOnInit(): void {
    this.reglasNegocio.publicas$.subscribe(reglas => this.pagoEnLineaParaClientes = reglas.pagoEnLineaClientes);
    this.authService.pantallas$.pipe(take(1)).subscribe(p => this.puedeVerWhatsapp = (p ?? []).includes('admin/whatsapp'));
    this.pedidoIdDesdeUrl = Number(this.route.snapshot.queryParamMap.get('pedidoId')) || null;
    this.authService.userId$.subscribe(idUser => { this.idUsuario = idUser; });
    this.authService.userRoles$.subscribe(roles => {
      this.roles = roles;
      this.isAdminUser = roles.includes('ROLE_ADMIN');
    });

    this.negocioService.getContactosPublicos().subscribe({
      next: c => { this.qrWhatsapp = c.whatsappUrl || null; this.qrFacebook = c.facebookUrl || null; this.qrInstagram = c.instagramUrl || null; this.qrTiktok = c.tiktokUrl || null; if (c.tiendaUrl) this.qrTienda = c.tiendaUrl; },
      error: () => {}
    });

    // Catálogo de lugares — lo necesita cualquier usuario (admin filtra la lista, cualquiera
    // puede elegir lugar en el modal de "Entrega" de su propio pedido).
    this.lugarEntregaService.getAll().subscribe({
      next: data => { this.lugares = data; },
      error: () => {}
    });

    if (this.isAdminUser) {
      // Si se llegó con ?pedidoId=93 (ej. desde /abonos → "Ver el pedido"), precarga el buscador
      // con ese número — buscarPedidoAdmin() ya sabe buscar por id exacto (el back lo agregó
      // justo para esto), y su `next` abre el detalle solo si pedidoIdDesdeUrl sigue puesto.
      this.prepararBusquedaAdmin();
      if (this.pedidoIdDesdeUrl) {
        this.buscarProd = String(this.pedidoIdDesdeUrl);
        this.buscarPedidoAdmin();
      } else if (this.route.snapshot.queryParamMap.get('atrasados') === '1') {
        // Llegó desde el aviso ⏰: solo los atrasados, sin leer ni guardar los filtros de la persona.
        this.mostrarSoloAtrasados();
      } else {
        // Los filtros guardados de esta persona (si no hay o falla, la lista sale sin filtros).
        this.preferenciaFiltro.obtener('pedidos-mis-pedidos').pipe(takeUntil(this.destroy$)).subscribe(g => {
          this.aplicarFiltrosGuardados(g);
          this.buscarPedidoAdmin();
        });
      }
      // Tocar el ⏰ estando ya en Pedidos no vuelve a crear la pantalla: se escucha el cambio de dirección.
      this.route.queryParamMap.pipe(skip(1), takeUntil(this.destroy$)).subscribe(parametros => {
        if (parametros.get('atrasados') === '1') this.mostrarSoloAtrasados();
      });
    } else {
      this.prepararBusquedaCliente();
      // ⚠️ Antes esto usaba `getDataOneCliente(idUsuario)`, que pega a
      // `/v1/clientes/buscarPorIdCliente/{id}` — ese endpoint espera el id de **cliente**, no el
      // de usuario, y respondía "No autorizado". Como la llamada **no tenía manejo de error**, la
      // pantalla se quedaba vacía para siempre: sin pedidos, sin aviso, sin nada que explicara
      // por qué. No se había notado porque el dueño prueba como admin, y admin entra por la otra
      // rama (`buscarPedidoAdmin`).
      //
      // `buscarClientePorIdUsuario` es justo la traducción usuario → cliente, y es la que ya usan
      // venta-variante y el configurador de ramos para lo mismo.
      this.usuarioService.buscarClientePorIdUsuario(this.idUsuario).subscribe({
        next: (clienteId: any) => {
          if (!clienteId) { this.sinPerfilCliente = true; return; }
          this.clienteId = clienteId;
          this.page = 0;
          this.size = 10;
          if (this.pedidoIdDesdeUrl) {
            this.buscarProd = String(this.pedidoIdDesdeUrl);
            this.buscarClientePorId(this.pedidoIdDesdeUrl);
          } else {
            this.cargarMasPedidos();
          }
        },
        error: () => { this.sinPerfilCliente = true; }
      });
    }
  }

  // Si llegó ?pedidoId=N por la URL y la búsqueda lo encontró, abre su detalle automáticamente
  // y limpia el flag (para que la próxima búsqueda del usuario no se reabra sola). Si no lo
  // encontró, avisa — quedarse en silencio dejaría al usuario viendo una lista vacía sin saber
  // si el link estaba roto o el pedido ya no existe.
  private abrirSiVieneDeUrl(): void {
    if (!this.pedidoIdDesdeUrl) return;
    const encontrado = this.pedidoGenerico.find(p => p.pedido.id === this.pedidoIdDesdeUrl);
    const idBuscado = this.pedidoIdDesdeUrl;
    this.pedidoIdDesdeUrl = null;
    if (encontrado) {
      this.irDetalle(encontrado);
    } else {
      Swal.fire({ icon: 'warning', title: `No se encontró el pedido #${idBuscado}`, text: 'Puede que ya no exista o que no tengas acceso a él.' });
    }
  }

  item: IPedidoGenerico = {
    cliente: { id: 0, correoElectronico: '', nombreCliente: '', numeroTelefonico: '' },
    pedido: { detalles: [], estado_pedido: '', fecha_pedido: '', id: 0 }
  };

  irDetalle(item: IPedidoGenerico, abrirCambioDeTipo: 'FIADO' | null = null) {
    this.abrirCambioDeTipo = abrirCambioDeTipo;
    this.mostrarDetalle = true;
    this.item = item;
  }

  /** El detalle se abre ya en «🔁 Cambiar forma de cobro» con este tipo (con su aviso de campaña); null = detalle normal. */
  abrirCambioDeTipo: 'FIADO' | null = null;

  /**
   * Desde el detalle se abre otro pedido del grupo. Los que no son titulares no salen en la lista,
   * así que se buscan por número (el back sí los devuelve con el número exacto) y se abren solos.
   */
  /** Abre el modal de entrega (el del botón «Dirección») de un pedido por su número; lo usa el detalle al separar un pedido para otro cliente. */
  abrirEntregaDePedido(pedidoId: number): void {
    // Al guardar, el detalle que está abierto se recarga para que muestre lo nuevo.
    this.abrirInfoEntrega({ pedido: { id: pedidoId } } as unknown as IPedidoGenerico, () => this.detalleAbierto?.cargarDetalleCompleto());
  }

  @ViewChild(DetallePedidoComponent) detalleAbierto?: DetallePedidoComponent;

  /**
   * «Pasar a Pagado» en el detalle de un contado (2026-12-22): se cierra el detalle, se vuelve a leer
   * la card (en el detalle pudo cambiar un precio) y se abre el mismo «💵 Cobrar» de la card.
   */
  cobrarDesdeDetalle(pedidoId: number): void {
    this.mostrarDetalle = false;
    this.pedidoACobrarDesdeDetalle = pedidoId;
    this.buscarProd = String(pedidoId);
    this.alRecargar = lista => {
      this.pedidoACobrarDesdeDetalle = null;
      const card = lista.find(p => p.pedido.id === pedidoId);
      if (!card) {
        Swal.fire({ icon: 'warning', title: `No se encontró el pedido #${pedidoId}`, text: 'Búscalo en la lista y usa «Cobrar» en su tarjeta.' });
        return;
      }
      if (!this.pedidoYaCobrado(card)) this.cobrarAdmin(card);
    };
    this.buscarPedidoAdmin();
  }

  /** Mientras se busca el pedido que se va a cobrar desde el detalle, los filtros puestos no lo esconden. */
  private pedidoACobrarDesdeDetalle: number | null = null;

  abrirOtroPedido(pedidoId: number): void {
    this.mostrarDetalle = false;
    this.pedidoIdDesdeUrl = pedidoId;
    this.buscarProd = String(pedidoId);
    this.buscarPedidoAdmin();
  }

  private static readonly DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  private static readonly MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
                                   'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  private static escaparHtml(texto: string | null | undefined): string {
    return (texto ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  private static dia(iso: string): Date {
    const [y, m, d] = iso.split('-').map(n => parseInt(n, 10));
    return new Date(y, m - 1, d);
  }

  /**
   * Espera entrega lo que no está cancelado y todavía no se lo lleva (`entregado`, back
   * 2026-10-06), igual que el filtro "Fecha de entrega" del back. Antes se miraba el estado del
   * pago: un pedido pagado que faltaba entregar escondía su fecha, aunque Entregas por zona ya se
   * la hubiera puesto (2026-10-13). La venta de mostrador que se lleva en el momento queda
   * entregada, así que no dice "Recoge en el local: hoy".
   */
  private static esperaEntrega(p: IPedidoGenerico['pedido']): boolean {
    if (p.grupo?.esTitular) return p.grupo.totalGrupo > 0 && p.grupo.entregadoGrupo !== true;
    const estado = (p.estado_pedido ?? '').toUpperCase();
    return estado !== 'CANCELADO' && p.entregado !== true;
  }

  /**
   * "sáb 4 oct, 10:00 · Zacazonapan", o null si ya no espera entrega. Un pedido de zona sin día
   * dice "Sin fecha todavía · Zacazonapan": así se ve cuáles faltan en Entregas por zona.
   */
  textoEntrega(p: IPedidoGenerico['pedido']): string | null {
    if (!MisPedidosComponent.esperaEntrega(p)) return null;
    if (!p.fechaEntrega) {
      return !p.recogeEnLocal && p.lugarEntregaNombre ? `Sin fecha todavía · ${p.lugarEntregaNombre}` : null;
    }
    const d = MisPedidosComponent.dia(p.fechaEntrega);
    let texto = `${MisPedidosComponent.DIAS[d.getDay()]} ${d.getDate()} ${MisPedidosComponent.MESES[d.getMonth()]}`;
    if (p.horaEntrega) texto += `, ${p.horaEntrega}`;
    if (!p.recogeEnLocal && p.lugarEntregaNombre) texto += ` · ${p.lugarEntregaNombre}`;
    return texto;
  }

  /** Días que lleva pasada la fecha de entrega sin entregarse. */
  diasAtraso(p: IPedidoGenerico['pedido']): number {
    if (!p.fechaEntrega || !MisPedidosComponent.esperaEntrega(p)) return 0;
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const dias = Math.round((hoy.getTime() - MisPedidosComponent.dia(p.fechaEntrega).getTime()) / 86_400_000);
    return dias > 0 ? dias : 0;
  }

  /** "#102, #105" */
  numerosDe(ids: number[] | null | undefined): string {
    return (ids ?? []).map(id => `#${id}`).join(', ');
  }

  esGrupoCredito(g: GrupoEnLista): boolean {
    const tipo = (g.tipoPedido ?? '').toUpperCase();
    return tipo === 'APARTADO' || tipo === 'FIADO';
  }

  cancelarPedido(item: IPedidoGenerico) {
    // El cliente va por otra puerta: `DELETE /v1/pedidos/delete/{id}` (lo de abajo) es ADMIN-only
    // y le respondía 403 mudo. El back abrió `DELETE /v1/flores/pedidos/{id}/cancelar` para que
    // cancele lo suyo — pero SOLO ramos y SOLO sin ningún pago registrado, así que hay que saber
    // primero si el pedido es un ramo, y eso no viene en la lista.
    if (!this.isAdminUser) {
      this.cancelarComoCliente(item);
      return;
    }

    // Ya pagado = devolución (el back ahora sí permite cancelar en este estado, pero solo
    // admin y sin NO_SE_PRESENTO como motivo — el cliente sí cumplió, solo se devuelve el
    // producto). Cuenta el contado cobrado ('Entregado') y el crédito liquidado ('PAGADO').
    const esDevolucion = this.estaPagadoElPedido(item);
    const opciones = esDevolucion ? MOTIVOS_CANCELACION.filter(o => o.value !== 'NO_SE_PRESENTO') : undefined;

    // Grupo de botones en vez del input:'radio' nativo de SweetAlert2 (se veía como checklist
    // feo) — mismos motivos, mismo patrón visual de pills que el resto del proyecto.
    const motivoFrag = motivoCancelacionSwalFragment(opciones);
    // Un Ir pagando que ya se llevaron no regresa existencias: se avisa antes de cancelar, igual que en Abonos.
    const seraPerdida = !esDevolucion && this.esIrPagando(item) && item.pedido.entregado === true;
    const avisoPerdida = seraPerdida
      ? `<p style="color:var(--pk-danger);margin:0 0 8px">${avisoDePerdidaAlCancelar(this.faltaDelPedido(item))}</p>` : '';

    Swal.fire({
      title: esDevolucion ? '¿Cancelar (devolución) este pedido ya pagado?' : '¿Por qué cancelas este pedido?',
      html: `<p style="color:var(--app-text-muted,#6b7280);margin:0 0 4px">Pedido #${item.pedido.id}</p>${avisoPerdida}${motivoFrag.html}`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Cancelar pedido',
      cancelButtonText: 'No cancelar',
      confirmButtonColor: 'var(--pk-danger)',
      didOpen: motivoFrag.didOpen,
      preConfirm: motivoFrag.preConfirm
    }).then(async result => {
      if (result.isConfirmed) {
        // R-D1: si el pedido tiene dinero, quien cancela elige si se le regresa o se queda a favor del cliente.
        const info = await this.dineroDevuelto.delPedidoOSinDatos(item.pedido.id);
        const dinero = await preguntarDestinoDelDinero(info);
        if (!dinero.seguir) {
          return;
        }
        this.pedidoService.cancelarConMotivo(item.pedido.id, result.value, dinero.destino).subscribe({
          next: (res) => {
            this.pedidoGenerico = this.pedidoGenerico.filter(p => p.pedido.id !== item.pedido.id);
            const mensaje: string = typeof res?.data === 'string' && res.data.trim() ? res.data : 'Pedido cancelado correctamente';
            const conDinero = !!dinero.destino;
            Swal.fire({ title: 'Pedido cancelado', text: mensaje, icon: 'success', timer: conDinero ? undefined : 1600,
              showConfirmButton: conDinero });
          },
          error: (err) => Swal.fire({ title: 'Error al cancelar el pedido', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cancelar el pedido.', icon: 'error' })
        });
      }
    });
  }

  /**
   * Cancelación pedida por el propio cliente. Solo existe para ramos y solo antes de cualquier
   * pago — el back lo valida, pero se comprueba antes para no mandarlo a un error inevitable.
   *
   * No pide motivo: ese endpoint no recibe body. El motivo es para que el admin registre por qué
   * canceló él un pedido ajeno; aquí el cliente cancela el suyo.
   */
  private cancelarComoCliente(item: IPedidoGenerico): void {
    const pedidoId = item.pedido.id;

    this.pedidoService.getDetallePedido(pedidoId).subscribe({
      next: r => {
        const d = r?.data;

        if (d?.esRamoFlores !== true) {
          Swal.fire({
            icon: 'info',
            title: 'Este pedido no lo puedes cancelar tú',
            text: 'Escríbenos y con gusto lo cancelamos por ti.'
          });
          return;
        }

        if ((d.totalPagado ?? 0) > 0) {
          Swal.fire({
            icon: 'info',
            title: 'Ya hay un pago registrado',
            text: 'Como ya abonaste algo, la cancelación la tiene que hacer un administrador. Escríbenos.'
          });
          return;
        }

        Swal.fire({
          icon: 'warning',
          title: '¿Cancelar tu ramo?',
          html: `<p style="margin:0;color:var(--app-text-muted,#6b7280)">Pedido #${pedidoId}</p>
                 <p style="margin:8px 0 0">Se cancela y ya no se prepara. Si lo quieres de nuevo, tendrás que armarlo otra vez.</p>`,
          showCancelButton: true,
          confirmButtonText: 'Sí, cancelar mi ramo',
          cancelButtonText: 'No, dejarlo así',
          confirmButtonColor: 'var(--pk-danger)',}).then(res => {
          if (!res.isConfirmed) return;

          this.floresService.cancelarPedidoFlores(pedidoId).subscribe({
            next: () => {
              this.pedidoGenerico = this.pedidoGenerico.filter(p => p.pedido.id !== pedidoId);
              Swal.fire({ icon: 'success', title: 'Tu ramo quedó cancelado', timer: 1800, showConfirmButton: false });
            },
            error: err => Swal.fire({
              icon: 'error',
              title: 'No se pudo cancelar',
              text: (err?.error?.mensaje ?? err?.error?.message) ?? 'Inténtalo de nuevo o escríbenos.'
            })
          });
        });
      },
      // Sin detalle no se puede saber si es un ramo — mejor decirlo que mandar una petición que
      // se sabe que va a fallar con 403.
      error: () => Swal.fire({
        icon: 'error',
        title: 'No pudimos abrir tu pedido',
        text: 'Revisa tu conexión e inténtalo de nuevo.'
      })
    });
  }

  // Modal (Swal) para capturar/editar nombreReceptor, direccionEntrega, fechaEntrega y
  // observaciones — PUT /v1/pedidos/{id}/entrega, no requiere admin (cualquiera puede editar
  // su propio pedido), el back solo lo rechaza si el pedido ya está "cancelado".
  /** «Qué datos se muestran» lo elige el administrador: a él se le oculta lo que no eligió; el cliente dueño del pedido ve siempre sus propios datos. */
  ocultaDatosDelCliente(item: IPedidoGenerico): boolean { return this.isAdminUser && item.pedido.datosVisibles === 'RECEPTOR'; }
  ocultaQuienRecibe(item: IPedidoGenerico): boolean { return this.isAdminUser && item.pedido.datosVisibles === 'CLIENTE'; }

  abrirInfoEntrega(item: IPedidoGenerico, alGuardar?: () => void): void {
    const pedidoId = item.pedido.id;

    this.pedidoService.getDetallePedido(pedidoId).subscribe({
      next: r => this.mostrarModalEntrega(pedidoId, r?.data ?? null, alGuardar),
      error: () => this.mostrarModalEntrega(pedidoId, null, alGuardar)
    });
  }

  private mostrarModalEntrega(pedidoId: number, actual: PedidoDetalleResponse | null, alGuardar?: () => void): void {
    // Lo escribe el cliente al hacer su pedido: se escapa porque va dentro del HTML del aviso, y
    // un nombre con `"><img onerror=…>` corría código en la sesión del administrador.
    const esc = MisPedidosComponent.escaparHtml;
    const nombreReceptor   = esc(actual?.nombreReceptor);
    const direccionEntrega = esc(actual?.direccionEntrega);
    const fechaEntrega     = esc(actual?.fechaRecogida);
    const observaciones    = esc(actual?.observaciones);
    const lugarEntregaId   = actual?.lugarEntregaId ?? null;
    const urlFacebook      = esc(actual?.urlFacebook);
    const referencias      = esc(actual?.referencias);

    // Ubicación exacta de la casa del cliente (2026-08-22) — distinto de LugarEntrega (la
    // zona/pueblo). Variables mutables capturadas por el `didOpen`/`preConfirm` del Swal de
    // abajo: se actualizan al hacer clic en el mapa o arrastrar el pin. Si el pedido ya tenía
    // ubicación guardada, arranca marcado; si no, arranca sin marcar y no se manda nada al
    // guardar salvo que el admin toque el mapa.
    let latActual: number | null = actual?.latitud ?? null;
    let lngActual: number | null = actual?.longitud ?? null;
    let ubicacionTocada = latActual != null && lngActual != null;
    // Referencia al mapa para destruirlo en `willClose` — sin esto, cada vez que se abre este
    // modal se crea una instancia de Leaflet nueva sin liberar la anterior (listeners y tiles
    // quedan colgando, aunque el DOM ya se haya borrado).
    let mapaLeaflet: L.Map | null = null;

    // Latitud/longitud numéricas son un dato interno (coordenadas exactas de la casa del
    // cliente) — solo el admin debe verlas. El cliente sigue pudiendo marcar/arrastrar el pin
    // en el mapa igual que siempre, solo que no se le muestra el texto con los números.
    const puedeVerCoordenadas = this.isAdminUser;

    const opcionesLugar = this.lugares.map(l =>
      `<option value="${l.id}" ${l.id === lugarEntregaId ? 'selected' : ''}>${esc(l.nombre)}</option>`
    ).join('');

    // En un ramo, fecha y lugar NO se editan desde aquí — ni el cliente ni el admin. Este campo
    // es libre y no valida nada: cambiar la fecha a mano se salta los plazos del taller y el
    // cargo por entrega urgente que sí calcula `fechas-disponibles`, y cambiar la zona altera un
    // costo de envío ya cobrado. La fecha del ramo se cambia con "✏️ Editar ramo" (detalle del
    // pedido), que sí recotiza. Mismo criterio que el botón "−" de quitar líneas.
    const esRamo = actual?.esRamoFlores === true;
    const bloqueo = esRamo ? 'disabled' : '';
    const avisoRamo = esRamo
      ? `<p class="mp-entrega-aviso">🌹 La fecha y el lugar de este ramo se cambian desde
           <b>«✏️ Editar ramo»</b> (dentro del detalle del pedido), para que se vuelvan a calcular
           los días que tarda el taller y el cargo por entrega urgente.</p>`
      : '';

    Swal.fire({
      title: `📍 Dirección y fecha de entrega — Pedido #${pedidoId}`,
      width: 480,
      html: `
        <style>
          .mp-entrega-form { text-align:left; display:flex; flex-direction:column; gap:12px; margin-top:4px; }
          .mp-entrega-row { display:flex; gap:10px; }
          .mp-entrega-row .mp-entrega-field { flex:1; min-width:0; }
          .mp-entrega-field { display:flex; flex-direction:column; gap:4px; }
          .mp-entrega-label {
            font-size:.78rem; font-weight:600; color:var(--app-text-muted,#6b7280);
            display:flex; align-items:center; gap:5px;
          }
          .mp-entrega-input, .mp-entrega-select, .mp-entrega-textarea {
            width:100%; margin:0; box-sizing:border-box;
            padding:9px 12px; border-radius:10px;
            border:1.5px solid var(--card-border,#e5e7eb);
            background:var(--card-bg,#fff); color:var(--app-text,#1f2937);
            font-size:.88rem; font-family:inherit; transition:border-color .15s;
          }
          .mp-entrega-textarea { resize:vertical; min-height:44px; }
          .mp-entrega-input:focus, .mp-entrega-select:focus, .mp-entrega-textarea:focus {
            outline:none; border-color:var(--app-accent,var(--brand-1));
            box-shadow:0 0 0 3px var(--app-accent-soft,rgba(var(--app-accent-rgb),.12));
          }
          .mp-entrega-input:disabled, .mp-entrega-select:disabled {
            opacity:.6; cursor:not-allowed;
            background:var(--app-surface-2,#f1f5f9);
          }
          /* El popup nativo de <option> no respeta background/color de autor via custom
             properties (mismo bug ya encontrado en venta-variante/gestion-lugares/
             entregas-zona/venta-directa) -- de noche el select queda ilegible aunque
             --card-bg/--app-text ya esten bien definidos para el resto del formulario. Mismo
             patron robusto (color-scheme forzado + colores fijos). Este bloque va dentro del
             <style> inyectado por Swal, asi que "body.theme-dark" real basta -- no hace falta
             :host-context aqui. */
          body.theme-dark .mp-entrega-select {
            color-scheme: light !important;
            background-color: #ffffff !important;
            color: #1f2937 !important;
            border-color: #e5e7eb !important;
          }
          .mp-entrega-aviso {
            margin:0; padding:9px 12px; border-radius:10px; font-size:.78rem; line-height:1.45;
            text-align:left; color:var(--app-text,#1f2937);
            background:var(--app-accent-soft,rgba(var(--app-accent-rgb),.12));
            border:1px solid var(--card-border,#e5e7eb);
          }
          .mp-mapa {
            width:100%; height:200px; border-radius:10px;
            border:1.5px solid var(--card-border,#e5e7eb);
          }
          .mp-mapa-hint { font-size:.74rem; color:var(--app-text-muted,#6b7280); margin:0; }
          .mp-mapa-row { display:flex; align-items:center; justify-content:space-between; gap:8px; }
          .mp-mapa-coords { font-size:.8rem; font-weight:600; color:var(--app-text,#1f2937); }
          .mp-mapa-geo {
            border:none; background:none; padding:0; cursor:pointer;
            font-size:.76rem; font-weight:700; color:var(--app-accent,var(--brand-1));
            flex-shrink:0;
          }
          .mp-mapa-geo:hover { text-decoration:underline; }
        </style>
        <div class="mp-entrega-form">
          <div class="mp-entrega-field">
            <label class="mp-entrega-label">👤 Nombre de quien recibe</label>
            <input id="sw-receptor" class="mp-entrega-input" placeholder="Opcional" value="${nombreReceptor}">
          </div>
          <div class="mp-entrega-field">
            <label class="mp-entrega-label">🏠 Dirección de entrega</label>
            <textarea id="sw-direccion" class="mp-entrega-textarea" placeholder="Opcional">${direccionEntrega}</textarea>
          </div>
          <div class="mp-entrega-field">
            <label class="mp-entrega-label">🗺️ Ubicación exacta (opcional)</label>
            <div id="sw-mapa" class="mp-mapa"></div>
            <div class="mp-mapa-row">
              ${puedeVerCoordenadas ? '<span id="sw-coords" class="mp-mapa-coords"></span>' : '<span></span>'}
              <button type="button" id="sw-geo" class="mp-mapa-geo">📡 Usar mi ubicación</button>
            </div>
            <p class="mp-mapa-hint">Toca el mapa (o arrastra el pin) para marcar la casa exacta del cliente.</p>
          </div>
          <div class="mp-entrega-field">
            <label class="mp-entrega-label">🧭 Referencias del lugar</label>
            <input id="sw-referencias" class="mp-entrega-input" placeholder="Ej. portón verde, junto a la tienda" value="${referencias}">
          </div>
          <div class="mp-entrega-row">
            <div class="mp-entrega-field">
              <label class="mp-entrega-label">📅 Fecha de entrega</label>
              <input id="sw-fecha" type="date" class="mp-entrega-input" value="${fechaEntrega}" ${bloqueo}>
            </div>
            <div class="mp-entrega-field">
              <label class="mp-entrega-label">📍 Lugar de entrega</label>
              <select id="sw-lugar" class="mp-entrega-select" ${bloqueo}>
                <option value="">Sin especificar</option>
                ${opcionesLugar}
              </select>
            </div>
          </div>
          ${avisoRamo}
          <div class="mp-entrega-field">
            <label class="mp-entrega-label">📘 Link de Facebook</label>
            <input id="sw-facebook" class="mp-entrega-input" placeholder="Opcional" value="${urlFacebook}">
          </div>
          <div class="mp-entrega-field">
            <label class="mp-entrega-label">📝 Observaciones</label>
            <textarea id="sw-obs" class="mp-entrega-textarea" placeholder="Opcional">${observaciones}</textarea>
          </div>
        </div>`,
      showCancelButton: true,
      confirmButtonText: '💾 Guardar',
      cancelButtonText: 'Cancelar',
      didOpen: () => {
        const centro: L.LatLngTuple = ubicacionTocada ? [latActual!, lngActual!] : CENTRO_MAPA_DEFAULT;
        const mapa = L.map('sw-mapa', { attributionControl: false }).setView(centro, ubicacionTocada ? 16 : 13);
        mapaLeaflet = mapa;
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          subdomains: 'abc'
        }).addTo(mapa);

        let marker: L.Marker | null = null;

        const textoCoords = document.getElementById('sw-coords');
        const actualizarTexto = () => {
          if (!textoCoords) return;
          textoCoords.textContent = ubicacionTocada
            ? `📍 ${latActual!.toFixed(6)}, ${lngActual!.toFixed(6)}`
            : 'Sin marcar todavía';
        };

        const colocar = (lat: number, lng: number) => {
          latActual = lat; lngActual = lng; ubicacionTocada = true;
          if (marker) {
            marker.setLatLng([lat, lng]);
          } else {
            marker = L.marker([lat, lng], { draggable: true }).addTo(mapa);
            marker.on('dragend', () => { const p = marker!.getLatLng(); colocar(p.lat, p.lng); });
          }
          actualizarTexto();
        };

        if (ubicacionTocada) colocar(latActual!, lngActual!);
        actualizarTexto();

        mapa.on('click', (e: L.LeafletMouseEvent) => colocar(e.latlng.lat, e.latlng.lng));

        document.getElementById('sw-geo')?.addEventListener('click', () => {
          if (!navigator.geolocation) return;
          navigator.geolocation.getCurrentPosition(
            pos => { colocar(pos.coords.latitude, pos.coords.longitude); mapa.setView([pos.coords.latitude, pos.coords.longitude], 17); },
            () => Swal.showValidationMessage('No se pudo obtener tu ubicación — revisa los permisos del navegador.')
          );
        });

        // Leaflet mide el contenedor al crearse; dentro de un modal que recién apareció puede
        // medir 0 y el mapa sale en blanco/recortado. invalidateSize() lo corrige una vez que
        // el layout del Swal ya está listo.
        setTimeout(() => mapa.invalidateSize(), 60);
      },
      willClose: () => {
        mapaLeaflet?.remove();
        mapaLeaflet = null;
      },
      preConfirm: () => ({
        nombreReceptor:   (document.getElementById('sw-receptor') as HTMLInputElement)?.value?.trim() || undefined,
        direccionEntrega: (document.getElementById('sw-direccion') as HTMLTextAreaElement)?.value?.trim() || undefined,
        referencias:      (document.getElementById('sw-referencias') as HTMLInputElement)?.value?.trim() || undefined,
        // Solo se mandan si el admin tocó el mapa (colocó o ya venía con un punto guardado) —
        // el back no soporta "borrar" latitud/longitud mandando null, así que nunca hay que
        // mandarlos en falso cuando nunca se marcó nada.
        latitud:          ubicacionTocada ? latActual! : undefined,
        longitud:         ubicacionTocada ? lngActual! : undefined,
        // En un ramo se omiten a propósito: el back interpreta ausente como "no tocar este campo".
        // Un <input disabled> igual devuelve su valor por JS, así que sin este guard se
        // reescribirían con lo mismo — inofensivo, pero mejor no mandarlos.
        fechaEntrega:     esRamo ? undefined : ((document.getElementById('sw-fecha') as HTMLInputElement)?.value || undefined),
        lugarEntregaId:   esRamo ? undefined : (Number((document.getElementById('sw-lugar') as HTMLSelectElement)?.value) || undefined),
        urlFacebook:      (document.getElementById('sw-facebook') as HTMLInputElement)?.value?.trim() || undefined,
        observaciones:    (document.getElementById('sw-obs') as HTMLTextAreaElement)?.value?.trim() || undefined
      })
    }).then(result => {
      if (!result.isConfirmed) return;
      this.pedidoService.actualizarEntrega(pedidoId, result.value).subscribe({
        next: () => { Swal.fire({ icon: 'success', title: 'Dirección y fecha guardadas', timer: 1800, showConfirmButton: false }); alGuardar?.(); },
        error: err => Swal.fire({ icon: 'error', title: 'Error', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo guardar la información de entrega.' })
      });
    });
  }

  cobrarAdmin(item: IPedidoGenerico) {
    const forma = this.formaCobroCredito(item);
    if (forma) {
      this.abrirCobroCredito(item, forma);
      return;
    }
    const grupo = item.pedido.grupo;
    if (grupo) {
      this.cobrarGrupo(item, grupo);
      return;
    }
    // APARTADO/FIADO no se cobran con este diálogo — el back rechaza
    // PUT /v1/pedidos/confirmar/{id} para esos tipos ("se liquidan mediante abonos").
    // ⚠️ `item.pedido.tipoPedido` viene de la LISTA (buscarClientePedido) — ese campo
    // nunca se confirmó en el spec del back para ese endpoint (solo para savePedido,
    // ventas/save y los reportes de abonos), así que puede llegar undefined aunque el
    // pedido SÍ sea crédito. Por eso el chequeo real se hace contra el DETALLE
    // (GET /{id}/detalle), que sí está confirmado — el de la lista solo se usa como
    // atajo optimista para no pedir el detalle en pedidos NORMAL (el caso más común).
    if (item.pedido.tipoPedido === 'APARTADO' || item.pedido.tipoPedido === 'FIADO') {
      this.irACobrarCredito(item, item.pedido.tipoPedido);
      return;
    }

    this.pedidoService.getDetallePedido(item.pedido.id).subscribe({
      next: r => {
        const tp = r?.data?.tipoPedido;
        if (tp === 'APARTADO' || tp === 'FIADO') {
          this.irACobrarCredito(item, tp);
        } else {
          this.abrirDialogoCobroNormal(item);
        }
      },
      // Si falla el detalle, no bloquear el cobro normal — se sigue con el flujo de
      // siempre; si en realidad era crédito, el back lo rechazará y el usuario lo verá.
      error: () => this.abrirDialogoCobroNormal(item)
    });
  }

  /**
   * Un grupo se cobra entero desde la card del titular. De contado: un solo cobro por lo que falte
   * de todos. A crédito: se abona al grupo en el detalle, que reparte del pedido más viejo al más nuevo.
   */
  private cobrarGrupo(item: IPedidoGenerico, grupo: GrupoEnLista): void {
    if (this.esGrupoCredito(grupo)) {
      this.abrirCobroCredito(item, (grupo.tipoPedido ?? '').toUpperCase() === 'APARTADO' ? 'liquidar-grupo' : 'abonar-grupo');
      return;
    }
    if (grupo.saldoGrupo <= 0) {
      Swal.fire({ icon: 'info', title: 'Ya está cobrado', text: 'Todos los pedidos de este grupo ya están cobrados o cancelados.' });
      return;
    }
    this.abrirDialogoCobroNormal(item);
  }

  /** El grupo que se está cobrando en el diálogo, si el pedido está unido. */
  get grupoACobrar(): GrupoEnLista | null {
    return this.pedidoACobrar?.pedido.grupo ?? null;
  }

  get tituloCobro(): string {
    const g = this.grupoACobrar;
    if (!g || !this.pedidoACobrar) return `Pedido #${this.pedidoACobrar?.pedido.id ?? ''}`;
    return `Pedidos ${this.numerosDe([this.pedidoACobrar.pedido.id, ...g.otrosPedidos])} (unidos)`;
  }

  // ── Cobro a crédito desde la card (2026-10-06) ──────────────────────────────────
  // Antes "Cobrar" mandaba a Créditos / Abonos y había que regresar a la lista. Ahora cada caso
  // abre su propio formulario ahí mismo (carpeta ../cobro, un formulario por caso).

  /** El formulario de cobro a crédito que está abierto, y de qué card. */
  cobroCredito: { forma: FormaCobroCredito; item: IPedidoGenerico } | null = null;

  /** Qué formulario le toca a la card; `null` = es de contado y va con "Cobrar". */
  formaCobroCredito(item: IPedidoGenerico): FormaCobroCredito | null {
    // Unido (sea la card del titular o un miembro abierto por su número): el dinero es del grupo.
    const g = item.pedido.grupo;
    if (g) {
      if (!this.esGrupoCredito(g)) return null;
      return (g.tipoPedido ?? '').toUpperCase() === 'APARTADO' ? 'liquidar-grupo' : 'abonar-grupo';
    }
    const tp = item.pedido.tipoPedido;
    if (tp === 'APARTADO') return 'liquidar';
    if (tp === 'FIADO') return 'abonar';
    return null;
  }

  textoBotonCobro(item: IPedidoGenerico): string {
    switch (this.formaCobroCredito(item)) {
      case 'liquidar':
      case 'liquidar-grupo': return 'Liquidar';
      case 'abonar': return 'Dar abono';
      case 'abonar-grupo': return 'Abonar al grupo';
      default: return 'Cobrar';
    }
  }

  /** Contado pide la acción "cobrar"; un Apartado o Ir pagando, "abonar" (la del detalle). */
  puedeCobrarCard(item: IPedidoGenerico): boolean {
    if (!this.isAdminUser) return false;
    const accion = this.formaCobroCredito(item) ? 'abonar' : 'cobrar';
    return this.authService.tieneAccion('pedidos/mis-pedidos', accion);
  }

  private abrirCobroCredito(item: IPedidoGenerico, forma: FormaCobroCredito): void {
    this.cobroCredito = { forma, item };
  }

  cerrarCobroCredito(): void {
    this.cobroCredito = null;
  }

  /** Ya se cobró: la card se vuelve a pedir y se queda en la misma página. */
  alCobrarCredito(): void {
    const id = this.cobroCredito?.item.pedido.id;
    this.cobroCredito = null;
    // Si con este cobro quedó pagado y no se lo ha llevado, se pregunta (E1/E3). Se decide con la
    // card recién leída: así cuenta igual un pedido suelto que un grupo.
    this.alRecargar = lista => {
      const card = lista.find(p => p.pedido.id === id);
      if (card) {
        if (this.debePreguntarEntrega(card)) this.preguntarEntregaDe(card);
        return;
      }
      // Con un filtro puesto (p. ej. «Falta pagar») o al cambiar de lugar en la lista, la card ya
      // no sale después de cobrar; sin esto no se preguntaba «¿Ya se lo llevó?» (hotfix 2026-12-23).
      if (id != null) this.preguntarEntregaSegunDetalle(id);
    };
    this.buscarPedidoAdmin(false);
  }

  /** La card ya no está en la lista: se decide con el detalle del pedido, recién leído. */
  private preguntarEntregaSegunDetalle(pedidoId: number): void {
    if (!this.puedeEntregarAccion()) return;
    this.pedidoService.getDetallePedido(pedidoId).subscribe({
      next: respuesta => {
        const detalle = respuesta?.data;
        if (!detalle || detalle.entregado !== false) return;
        const quedoPagado = (detalle.saldoPendiente ?? 0) <= 0.005;
        const cancelado = (detalle.estadoPedido ?? '').toUpperCase() === 'CANCELADO';
        if (!quedoPagado || cancelado) return;
        preguntarYEntregar(() => this.pedidoService.entregar(pedidoId), () => this.buscarPedidoAdmin(false));
      },
      error: () => {}
    });
  }

  /** "¿Dejó solo una parte?" en Liquidar: el detalle tiene 🔁 Cambiar forma de cobro. */
  irAlDetalleDesdeCobro(item: IPedidoGenerico): void {
    this.cobroCredito = null;
    // Directo al cambio a Ir pagando del detalle: ahí sale el mismo aviso de campaña y, al confirmar, el total se recalcula (regla 2026-11-10).
    this.irDetalle(item, 'FIADO');
  }

  /** El tipo se supo por el detalle (la card no lo traía): se abre el formulario que le toca. */
  private irACobrarCredito(item: IPedidoGenerico, tipo: 'APARTADO' | 'FIADO'): void {
    this.abrirCobroCredito(item, tipo === 'APARTADO' ? 'liquidar' : 'abonar');
  }

  private abrirDialogoCobroNormal(item: IPedidoGenerico): void {
    this.pedidoACobrar = item;
    this.resetDialogo();

    this.pagoService.getOpcionesEstructuradas().subscribe(res => {
      this.opcionesEstructuradas = res.data ?? [];
      // Un pedido suelto se cobra con el módulo nuevo si el back lo tiene; el grupo, siempre por el viejo.
      if (this.grupoACobrar) {
        this.mostrarDialogoCobro = true;
        return;
      }
      this.pagoTarjetaService.meses(item.pedido.id).subscribe({
        next: () => { this.moduloTarjeta = true; this.mostrarDialogoCobro = true; },
        error: () => { this.moduloTarjeta = false; this.mostrarDialogoCobro = true; }
      });
    });
  }

    seleccionarTipoPago(opcion: IOpcionPagoDto) {
    this.tipoPagoActivo = opcion;
    this.mesesSeleccionado = null;

    if (!opcion.mostrarMeses) {
      this.pagosYMesesId = opcion.pagosYMesesId;
    } else {
      this.pagosYMesesId = null;
    }
  }

  seleccionarMeses(opcion: IOpcionMesesDto) {
    this.mesesSeleccionado = opcion;
    this.pagosYMesesId = opcion.pagosYMesesId;
  }

  confirmarCobro() {
    if (!this.pedidoACobrar || this.cobrando) return;
    if (this.grupoACobrar) {
      this.confirmarCobroGrupo(this.grupoACobrar);
      return;
    }

    const item = this.pedidoACobrar;
    // Se manda una copia: la card solo cambia a «Pagado» cuando el servidor confirma el cobro.
    const pedidoCobrado: IPedidoGenerico = {
      ...item,
      pedido: { ...item.pedido, estado_pedido: 'Entregado' },
      pagosYMesesId: this.pagosYMesesId ?? 0,
      montoConSaldo: this.montoConSaldoCobro > 0 ? this.montoConSaldoCobro : undefined
    };
    this.cobrando = true;
    this.pedidoService.updateService(item.pedido.id, pedidoCobrado).pipe(finalize(() => this.cobrando = false)).subscribe(
      () => {
        this.mostrarDialogoCobro = false;
        item.pedido.estado_pedido = 'Entregado';
        // Ya no se quita de la lista: ahora queda "Pagado" y, si no se lo llevó, "Falta entregar" (E4).
        if (this.puedeEntregarAccion()) {
          this.preguntarEntregaDe(item, 'Pedido cobrado. ¿El cliente ya se lo llevó?');
        } else {
          Swal.fire({ title: 'Pedido cobrado correctamente', icon: 'success', draggable: true });
          this.buscarPedidoAdmin(false);
        }
      },
      (err) => {
        this.mostrarDialogoCobro = false;
        // Red de seguridad: si el back rechaza porque el pedido en realidad es
        // crédito (APARTADO/FIADO), ofrecer el mismo redirect a Abonos en vez del
        // error genérico — cubre el caso donde ni el campo de la lista ni el
        // detalle lo detectaron a tiempo.
        const msg: string = (err?.error?.mensaje ?? err?.error?.message ?? '').toLowerCase();
        if (msg.includes('abono') || msg.includes('apartado') || msg.includes('fiado')) {
          this.irACobrarCredito(item, item.pedido.tipoPedido === 'APARTADO' ? 'APARTADO' : 'FIADO');
          return;
        }
        Swal.fire({ title: 'Ocurrio un error al cobrar el pedido, intente de nuevo', text: err?.error?.mensaje ?? err?.error?.message ?? '', icon: 'error', draggable: true });
      }
    );
  }

  private confirmarCobroGrupo(grupo: GrupoEnLista): void {
    if (!this.pagosYMesesId) return;
    this.cobrando = true;
    this.grupoService.cobrarDeContado(grupo.grupoId, this.pagosYMesesId).pipe(finalize(() => this.cobrando = false)).subscribe({
      next: r => {
        this.mostrarDialogoCobro = false;
        const cobrados = r?.data?.pedidosCobrados ?? [];
        const texto = cobrados.length ? `Se cobraron los pedidos ${this.numerosDe(cobrados)}.` : 'Los pedidos del grupo quedaron cobrados.';
        if (this.puedeEntregarAccion() && this.pedidoACobrar) {
          this.preguntarEntregaDe(this.pedidoACobrar, `${texto} ¿Ya se los llevó?`);
        } else {
          Swal.fire({ icon: 'success', title: 'Pedidos cobrados', text: texto });
          this.buscarPedidoAdmin(false);
        }
      },
      error: err => {
        this.mostrarDialogoCobro = false;
        Swal.fire({ icon: 'error', title: 'No se pudo cobrar el grupo', text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
      }
    });
  }

  cancelarDialogo() {
    this.stopPolling();
    if (this.estadoTerminal === 'procesando' && this.intentId) {
      this.pagoService.cancelarPagoTerminal(this.intentId).subscribe();
    }
    this.mostrarDialogoCobro = false;
    this.resetDialogo();
  }

  private resetDialogo() {
    this.opcionesEstructuradas = [];
    this.tipoPagoActivo = null;
    this.mesesSeleccionado = null;
    this.pagosYMesesId = null;
    this.estadoTerminal = 'idle';
    this.errorTerminal = null;
    this.intentId = null;
    this.moduloTarjeta = false;
    this.montoConSaldoCobro = 0;
    this.formaElegidaPorElSaldo = false;
  }

  get esTarjeta(): boolean {
    return this.tipoPagoActivo != null && this.esFormaConTarjeta(this.tipoPagoActivo);
  }

  private esFormaConTarjeta(opcion: IOpcionPagoDto): boolean {
    if (opcion.requiereTerminal != null) return opcion.requiereTerminal;
    const f = (opcion.formaPago ?? '').toLowerCase();
    return f.includes('tarjeta') || f.includes('debito') || f.includes('débito')
        || f.includes('credito') || f.includes('crédito')
        || !!opcion.mostrarMeses;
  }

  /** Con saldo a favor el resto se cobra en efectivo o transferencia (R12): la tarjeta no se ofrece. Misma lista mientras no cambie. */
  get opcionesDelCobro(): IOpcionPagoDto[] {
    if (!(this.montoConSaldoCobro > 0)) return this.opcionesEstructuradas;
    if (this.opcionesSinTarjeta.de !== this.opcionesEstructuradas) {
      this.opcionesSinTarjeta = {
        de: this.opcionesEstructuradas,
        quedan: this.opcionesEstructuradas.filter(opcion => !this.esFormaConTarjeta(opcion))
      };
    }
    return this.opcionesSinTarjeta.quedan;
  }

  /** Lo que queda por cobrar en efectivo o transferencia después del saldo a favor. */
  get restoPorCobrar(): number {
    return Math.max(0, +(this.totalPedido - this.montoConSaldoCobro).toFixed(2));
  }

  alCambiarSaldoDelCobro(montoConSaldo: number): void {
    this.montoConSaldoCobro = montoConSaldo;
    if (montoConSaldo > 0 && this.esTarjeta) {
      this.tipoPagoActivo = null;
      this.mesesSeleccionado = null;
      this.pagosYMesesId = null;
    }
    if (this.todoSaleDelSaldo) {
      this.elegirFormaSinCobro();
    } else if (this.formaElegidaPorElSaldo) {
      // Ya no alcanza el saldo para todo: quien cobra elige con qué se paga el resto.
      this.formaElegidaPorElSaldo = false;
      this.tipoPagoActivo = null;
      this.pagosYMesesId = null;
    }
  }

  /** El saldo a favor cubre todo el pedido: no se cobra nada y no se pide forma de pago (QA 2026-12-20, prueba 33). */
  get todoSaleDelSaldo(): boolean {
    return !this.grupoACobrar && this.montoConSaldoCobro > 0 && this.restoPorCobrar === 0;
  }

  /** La forma de pago la eligió el cobro solo porque todo salió del saldo; si se quita el saldo se vuelve a preguntar. */
  private formaElegidaPorElSaldo = false;

  /**
   * La venta siempre guarda una forma de pago (el back la pide). Si todo sale del saldo no se cobra nada, así que se
   * usa Efectivo, que no lleva terminal ni comisión, sin preguntarle a quien cobra.
   */
  private elegirFormaSinCobro(): void {
    const opcionEfectivo = this.opcionesDelCobro.find(opcion => (opcion.formaPago ?? '').toLowerCase().includes('efectivo'));
    if (!opcionEfectivo) return;   // sin Efectivo en el catálogo se pide la forma como antes
    this.seleccionarTipoPago(opcionEfectivo);
    this.formaElegidaPorElSaldo = true;
  }

  get totalPedido(): number {
    if (this.grupoACobrar) return this.grupoACobrar.saldoGrupo;
    return (this.pedidoACobrar?.pedido.detalles ?? [])
      .reduce((sum, d) => sum + d.sub_total, 0);
  }

  get puedeEnviarTerminal(): boolean {
    if (!this.esTarjeta) return false;
    if (this.tipoPagoActivo?.mostrarMeses) return this.mesesSeleccionado !== null;
    return this.pagosYMesesId !== null;
  }

  /** El cobro ya se mandó y falta la respuesta: el botón se apaga para no cobrar dos veces. */
  cobrando = false;

  get puedeConfirmar(): boolean {
    if (this.esTarjeta || this.cobrando) return false;
    return this.pagosYMesesId !== null;
  }

  enviarATerminal(): void {
    if (!this.pedidoACobrar || !this.pagosYMesesId) return;
    this.estadoTerminal = 'procesando';

    const request: ITerminalIniciarRequest = {
      pedidoId:      this.pedidoACobrar.pedido.id,
      clienteId:     this.pedidoACobrar.cliente.id,
      pagosYMesesId: this.pagosYMesesId,
      cuotas:        this.mesesSeleccionado?.cuotas ?? 1,
      totalMonto:    this.totalPedido,
      descripcion:   this.grupoACobrar ? this.tituloCobro : `Pedido #${this.pedidoACobrar.pedido.id}`
    };

    this.pagoService.iniciarPagoTerminal(request).subscribe({
      next: res => {
        this.intentId = res.intentId;
        this.startPolling(res.intentId);
      },
      error: (err: HttpErrorResponse) => {
        const msg: string = err.error?.mensaje ?? err.error?.message ?? 'Error al conectar con la terminal.';
        this.errorTerminal = msg;
        this.estadoTerminal = err.status === 429 ? 'bloqueado' : 'rechazado';
      }
    });
  }

        /**
   * Con el módulo nuevo y un solo pedido, la tarjeta se cobra con el componente compartido (meses, enviar a la terminal,
   * preguntar el estado, reintentar o cancelar): el mismo de Venta directa. El grupo y los ambientes sin el módulo siguen
   * por el panel de abajo (camino anterior).
   */
  get usaCobroCompartido(): boolean {
    return this.moduloTarjeta && !this.grupoACobrar && this.esTarjeta;
  }

  abrirCobroTerminal(): void {
    this.mostrarDialogoCobro = false;
    this.cobroTerminalVisible = true;
  }

  alCerrarCobroTerminal(): void {
    this.cobroTerminalVisible = false;
    this.resetDialogo();
  }

  /** El back ya dejó el pedido pagado y entregado (terminal): aquí solo se avisa y se refresca la lista. */
  alAprobarseCobroTerminal(): void {
    this.cobroTerminalVisible = false;
    Swal.fire({ title: 'Pedido cobrado correctamente', icon: 'success', draggable: true });
    this.buscarPedidoAdmin(false);
  }

  cancelarTerminal(): void {
    this.stopPolling();
    if (this.intentId) {
      this.pagoService.cancelarPagoTerminal(this.intentId).subscribe();
    }
    this.estadoTerminal = 'cancelado';
    this.intentId = null;
  }

  private startPolling(intentId: string): void {
    this.stopPolling();
    this.pollingInterval = setInterval(() => {
      this.pagoService.getEstadoTerminal(intentId).subscribe({
        next: res => {
          if (res.estado === 'FINISHED') {
            this.stopPolling();
            this.estadoTerminal = 'aprobado';
            this.confirmarCobro();
          } else if (res.estado === 'CANCELED') {
            this.stopPolling();
            this.estadoTerminal = 'cancelado';
          }
        },
        error: () => { this.stopPolling(); this.estadoTerminal = 'rechazado'; }
      });
    }, 3000);
  }

  private stopPolling(): void {
    if (this.pollingInterval !== null) {
      clearInterval(this.pollingInterval);
      this.pollingInterval = null;
    }
  }

  page = 0;
  size = 10;
  cargando = false;

  onScroll(event: any): void {
    const element = event.target;
    // Con margen: en el celular o con zoom la resta casi nunca da exactamente 0.
    const cercaDelFinal = element.scrollHeight - element.scrollTop - element.clientHeight <= MARGEN_PARA_PEDIR_MAS;
    if (cercaDelFinal && this.hayMasPedidos) this.cargarMasPedidos();
  }

  totalPaginas: number = 0;
  /** La lista del cliente muestra lo que buscó por número, no todos sus pedidos. */
  private mostrandoBusqueda = false;
  private peticionDelCliente?: Subscription;

  /** Al cliente le faltan pedidos por ver: salen al bajar o con «Ver más pedidos» (en pantallas anchas la lista no se desliza). */
  get hayMasPedidos(): boolean {
    return !this.isAdminUser && !this.mostrandoBusqueda && this.page > 0 && this.page < this.totalPaginas;
  }

  cargarMasPedidos(): void {
    if (this.cargando) return;
    this.cargando = true;
    this.cargarPedidosDesdeBase();
  }

  /** Vuelve a la primera página de todos los pedidos del cliente (al borrar lo que buscó). */
  private recargarListaDelCliente(): void {
    this.dejarDeEsperarLaLista();
    this.mostrandoBusqueda = false;
    this.pedidoGenerico = [];
    this.page = 0;
    this.totalPaginas = 0;
    this.cargarMasPedidos();
  }

  /** Suelta la petición anterior: su respuesta ya no debe pintarse sobre lo nuevo. */
  private dejarDeEsperarLaLista(): void {
    this.peticionDelCliente?.unsubscribe();
    this.cargando = false;
  }

  cargarPedidosDesdeBase() {
    this.peticionDelCliente = this.pedidoService.getDataOnePedido(this.clienteId, this.size, this.page).subscribe(
      sus => {
        this.resposeGenericPedido = sus;
        this.totalPaginas = sus?.data?.totalPaginas ?? 0;
        // Un pedido nuevo recorre las páginas: el que ya se ve no se repite.
        const idsEnLista = new Set(this.pedidoGenerico.map(p => p.pedido.id));
        this.pedidoGenerico.push(...(sus?.data?.list || []).filter(p => !idsEnLista.has(p.pedido.id)));
        // Más reciente primero. El orden de cada página tal cual la devuelve el back no está
        // garantizado (no hay ORDER BY documentado), así que se ordena en el front por número
        // de pedido descendente sobre el acumulado completo cada vez que llega una página nueva.
        this.ordenarPedidosDescendente();
        this.page++;
        this.cargando = false;
      },
      err => { this.cargando = false; console.error(err); }
    );
  }

  // Mayor a menor por número de pedido (#id) — el más reciente arriba. Ver comentario en
  // cargarPedidosDesdeBase(): el back no garantiza el orden, se fuerza aquí.
  private ordenarPedidosDescendente(): void {
    this.pedidoGenerico.sort((a, b) => b.pedido.id - a.pedido.id);
  }

  buscarProductos(event: KeyboardEvent) {
    const texto = (event.target as HTMLInputElement).value;
    this.buscarProd = texto;

    if (this.isAdminUser) {
      this.texto$.next();
    } else {
      // QA 2026-12-13 (M4-7): antes se buscaba en cada tecla (11 dígitos = 11 búsquedas). Ahora
      // espera a que el cliente deje de escribir, como ya lo hace la búsqueda del administrador.
      this.textoCliente$.next(texto.trim());
    }
  }

  /**
   * El cliente busca solo por número de pedido, con cualquier cantidad de dígitos (#1 ya se
   * encuentra). Si escribe letras, el aviso va debajo del buscador, no en una ventana por tecla.
   */
  private buscarComoCliente(numeroEscrito: string): void {
    if (numeroEscrito === '') {
      this.avisoBusqueda = null;
      this.recargarListaDelCliente();
    } else if (!/^\d+$/.test(numeroEscrito) || Number(numeroEscrito) <= 0) {
      this.avisoBusqueda = 'Escribe solo el número de tu pedido (por ejemplo 15).';
    } else if (numeroEscrito.length > MAXIMO_DIGITOS_NUMERO_DE_PEDIDO) {
      // Un número tan largo no es un pedido: no se le pregunta al servidor (respondía con error).
      this.avisoBusqueda = null;
      this.dejarDeEsperarLaLista();
      this.mostrandoBusqueda = true;
      this.pedidoGenerico = [];
    } else {
      this.avisoBusqueda = null;
      this.buscarClientePorId(Number(numeroEscrito));
    }
  }

  // Extraído de buscarProductos() para poder llamarlo también desde ngOnInit cuando se llega
  // con ?pedidoId=N por la URL (ej. desde /abonos → "Ver el pedido").
  private buscarClientePorId(pedido: number): void {
    this.dejarDeEsperarLaLista();
    this.mostrandoBusqueda = true;
    this.cargando = true;
    this.peticionDelCliente = this.pedidoService.getDataOnePedidoById(pedido, this.clienteId, 10, 0).subscribe({
      next: sus => {
        this.resposeGenericPedido = sus;
        this.pedidoGenerico = sus.data?.list || [];
        this.ordenarPedidosDescendente();
        this.cargando = false;
        this.abrirSiVieneDeUrl();
      },
      error: err => { this.cargando = false; console.error(err); }
    });
  }

  mostrarProductos(mostrar: boolean): void {
    this.mostrarDetalle = mostrar;
    // En el detalle se cambia la forma de cobro, se abona o se agregan artículos: sin recargar,
    // la card seguía mostrando el tipo y el total de antes.
    if (!mostrar && this.isAdminUser) this.buscarPedidoAdmin(false);
  }

  // Admin: paginación real (Anterior/Siguiente), no infinite scroll — mismo patrón que
  // variante/buscar y el catálogo de lugares-entrega. `reset=true` (default) es una búsqueda/
  // filtro nuevo → vuelve a la página 0; `reset=false` lo usan paginaAnteriorAdmin()/
  // paginaSiguienteAdmin() para navegar sin perder los filtros activos.
  buscarPedidoAdmin(reset: boolean = true) {
    this.size = 10;
    if (reset) this.page = 0;

    const texto = (this.buscarProd ?? '').trim();
    this.ultimoTextoAdmin = texto;
    const esNumero = /^#?\s*\d+$/.test(texto);
    if (texto && !esNumero && texto.length < 3) {
      this.avisoBusqueda = 'Escribe al menos 3 letras para buscar por nombre, teléfono, correo o artículo.';
      return;
    }
    this.avisoBusqueda = null;
    this.cargando = true;
    this.pantallaDeAtrasados.mostrandoSoloAtrasados = this.soloAtrasados;
    // Abrir un pedido por su número (link desde Abonos o desde otro pedido del grupo) no debe
    // depender de los filtros puestos: con "Pagados" marcado, un Por cobrar no saldría nunca.
    const base = (this.pedidoIdDesdeUrl || this.pedidoACobrarDesdeDetalle) ? filtrosPedidosVacios() : this.filtros;
    // Al abrir (sin filtros ni búsqueda) no salen los que ya están pagados y entregados: ya no hay
    // nada que hacer con ellos. Con cualquier filtro o búsqueda sale lo que se pidió (QA 2026-10-13).
    this.vistaSinTerminados = !texto && !this.pedidoIdDesdeUrl && this.filtrosActivos === 0;
    const filtros: IFiltrosPedidos = this.vistaSinTerminados ? { ...base, estados: ['SIN_TERMINAR'] } : base;
    this.busquedaAdmin$.next({ buscar: texto, filtros, pagina: this.page });
  }

  paginaAnteriorAdmin(): void {
    if (this.page <= 0) return;
    this.page--;
    this.buscarPedidoAdmin(false);
  }

  paginaSiguienteAdmin(): void {
    if (this.page + 1 >= this.totalPaginas) return;
    this.page++;
    this.buscarPedidoAdmin(false);
  }

  // ── Filtro por lugar de entrega (autocomplete simple, catálogo pequeño → filtrado local) ──
  onBuscarLugar(): void {
    const t = this.terminoLugar.trim().toLowerCase();
    this.lugaresFiltrados = t
      ? this.lugares.filter(l => l.nombre.toLowerCase().includes(t))
      : this.lugares;
    this.mostrarDropdownLugar = true;
  }

  seleccionarLugar(l: ILugarEntrega): void {
    this.filtros.lugarEntregaId = l.id;
    this.filtros.lugarNombre = l.nombre;
    this.terminoLugar = l.nombre;
    this.mostrarDropdownLugar = false;
    this.alCambiarFiltros();
  }

  limpiarFiltroLugar(): void {
    this.filtros.lugarEntregaId = null;
    this.filtros.lugarNombre = '';
    this.terminoLugar = '';
    this.mostrarDropdownLugar = false;
    this.alCambiarFiltros();
  }

  // El (mousedown) de seleccionarLugar() necesita disparar ANTES que este (blur) — un delay
  // corto es el patrón estándar para que el clic en el dropdown no se pierda.
  cerrarDropdownLugarConDelay(): void {
    setTimeout(() => { this.mostrarDropdownLugar = false; }, 200);
  }

  // Para crédito el back guarda estado_pedido = 'APARTADO'/'FIADO' (el mismo valor que
  // tipoPedido) hasta liquidarlo — mostrar ese texto crudo en el badge de estado repite
  // exactamente lo que ya dice el badge de tipo ("📦 Apartado" + "APARTADO" abajo). Para
  // crédito se muestra el estado de pago en su lugar; NORMAL/Cancelado no cambian.
  estadoBadge(item: IPedidoGenerico): { icono: string; texto: string } {
    // La card del titular habla del grupo: un abono al grupo liquida primero al pedido más viejo,
    // así que el titular podía decir "Pagado" mientras la misma card decía "Falta $100".
    const g = item.pedido.grupo;
    if (g?.esTitular) {
      if (g.totalGrupo <= 0) return { icono: 'pi-times-circle', texto: 'Cancelado' };
      const credito = this.esGrupoCredito(g);
      return g.saldoGrupo > 0.005
        ? { icono: 'pi-clock', texto: credito ? 'Por cobrar' : 'Pendiente' }
        : { icono: 'pi-check-circle', texto: credito ? 'Pagado' : 'Entregado' };
    }
    // Cancelado va primero: un Ir pagando cancelado mostraba "Por cobrar" (2026-09-29).
    if (this.esCancelado(item)) {
      return { icono: 'pi-times-circle', texto: 'Cancelado' };
    }
    const tp = item.pedido.tipoPedido;
    if (tp === 'APARTADO' || tp === 'FIADO') {
      return item.pedido.estado_pedido === 'PAGADO'
        ? { icono: 'pi-check-circle', texto: 'Pagado' }
        : { icono: 'pi-clock', texto: 'Por cobrar' };
    }
    // Un crédito ya pagado que pasó a contado puede traer 'PAGADO' en lugar de 'Entregado' (2026-12-25).
    if (item.pedido.estado_pedido === 'PAGADO') return { icono: 'pi-check-circle', texto: 'Pagado' };
    const icono = item.pedido.estado_pedido === 'Entregado' ? 'pi-check-circle' : 'pi-clock';
    return { icono, texto: item.pedido.estado_pedido };
  }

  /** Lo que dice el estado de este pedido, sin mirar su grupo: a crédito 'PAGADO'; de contado 'Entregado' o 'PAGADO'. */
  private estaPagadoElPedido(item: IPedidoGenerico): boolean {
    const estado = (item.pedido.estado_pedido ?? '').toUpperCase();
    const tipo = item.pedido.tipoPedido;
    if (tipo === 'APARTADO' || tipo === 'FIADO') return estado === 'PAGADO';
    return estado === 'ENTREGADO' || estado === 'PAGADO';
  }

  /**
   * El pedido que el cliente hizo desde su cuenta y nadie ha cobrado ni apartado: contado
   * (`NORMAL`) con estado 'Pendiente'. Es la forma de cobro "🕓 Pendiente" de los filtros (2026-10-07).
   */
  esPedidoEnLinea(item: IPedidoGenerico): boolean {
    const tp = item.pedido.tipoPedido ?? 'NORMAL';
    return tp === 'NORMAL' && (item.pedido.estado_pedido ?? '').toLowerCase() === 'pendiente';
  }

  // El back guarda 'cancelado' en minúscula; comparar contra 'Cancelado' nunca coincidía, así
  // que la card no se enteraba y el botón Cancelar quedaba habilitado.
  /**
   * Por qué no se puede cancelar desde la card; null = sí se puede. Se escribe en la card porque el title no se ve en el celular.
   * Caso real (#139 unido con #138): el pedido que paga y recoge el grupo ya estaba cancelado y la card salía con el botón apagado sin
   * decir nada. Desde el hotfix del back del 2026-12-17 ya no queda así un grupo nuevo; los de antes se arreglan con su script.
   */
  motivoSinCancelar(item: IPedidoGenerico): string | null {
    if (this.esCancelado(item)) {
      const otros = item.pedido.grupo?.otrosPedidos ?? [];
      return otros.length
        ? `El pedido #${item.pedido.id} ya está cancelado. Del grupo sigue ${this.numerosDe(otros)}: `
          + 'hay que arreglar el grupo para que salga con su propia card.'
        : 'Este pedido ya está cancelado.';
    }
    if (!this.isAdminUser && item.pedido.estado_pedido === 'Entregado') {
      return 'Solo un administrador puede cancelar un pedido ya entregado.';
    }
    return null;
  }

  esCancelado(item: IPedidoGenerico): boolean {
    return (item.pedido.estado_pedido ?? '').toLowerCase() === 'cancelado';
  }

  // El botón "Cobrar" solo comparaba contra 'Entregado' (venta normal) — un crédito ya
  // liquidado (estado_pedido = 'PAGADO') o un pedido cancelado seguían mostrando el botón
  // clickeable, y al hacer clic el back lo rechazaba (o mandaba a Abonos, que a su vez decía
  // "ya está pagado"). Mismo criterio de tipoPedido que ya usan estadoBadge()/puedeGenerarTicket().
  pedidoYaCobrado(item: IPedidoGenerico): boolean {
    // Unido: lo que manda es el grupo, no el estado de este pedido (el titular puede estar
    // cancelado y quedar otros por cobrar).
    if (item.pedido.grupo) return item.pedido.grupo.saldoGrupo <= 0;
    return this.esCancelado(item) || this.estaPagadoElPedido(item);
  }

  /**
   * Lo que le falta pagar a un pedido a crédito que ya tiene abonos; `null` si no aplica (contado,
   * sin abonos, pagado o cancelado). La card mostraba solo el total, y un pedido recién separado de
   * un grupo parecía seguir debiendo todo aunque ya se le hubiera dejado parte de lo abonado.
   */
  // ── Pago y entrega (dominio entrega del back, 2026-10-06; skill reglas-pedidos 2.4) ─────
  // La card dice siempre dos cosas: Pagado / Falta pagar y Entregado / Falta entregar.

  /** Lo que se ejecuta una vez cuando llega la siguiente página de la lista. */
  private alRecargar: ((lista: IPedidoGenerico[]) => void) | null = null;

  pagoDeCard(item: IPedidoGenerico): EstadoPago {
    const g = item.pedido.grupo;
    if (g?.esTitular) {
      if (g.totalGrupo <= 0) return 'CANCELADO';
      return g.saldoGrupo > 0.005 ? 'FALTA_PAGAR' : 'PAGADO';
    }
    if (this.esCancelado(item)) return 'CANCELADO';
    return this.estaPagadoElPedido(item) ? 'PAGADO' : 'FALTA_PAGAR';
  }

  /** Cuánto falta, para "Falta pagar $X". */
  private faltaDeCard(item: IPedidoGenerico): number | null {
    const g = item.pedido.grupo;
    if (g?.esTitular) return g.saldoGrupo;
    return this.faltaDelPedido(item);
  }

  /** Lo que falta de este pedido solo, aunque esté unido con otros. */
  private faltaDelPedido(item: IPedidoGenerico): number | null {
    const total = item.pedido.detalles.reduce((s, d) => s + d.sub_total, 0);
    const falta = Math.round((total - (item.pedido.totalPagado ?? 0)) * 100) / 100;
    return falta > 0 ? falta : null;
  }

  entregadoDeCard(item: IPedidoGenerico): boolean {
    const g = item.pedido.grupo;
    if (g?.esTitular) return g.entregadoGrupo === true;
    return item.pedido.entregado === true;
  }

  etiquetaPagoCard(item: IPedidoGenerico): EtiquetaCard {
    return etiquetaPago(this.pagoDeCard(item), this.faltaDeCard(item));
  }

  etiquetaEntregaCard(item: IPedidoGenerico): EtiquetaCard {
    return etiquetaEntrega(this.entregadoDeCard(item));
  }

  /** Ir pagando (suelto o grupo) se puede entregar debiendo; lo demás, solo pagado (E8). */
  esIrPagando(item: IPedidoGenerico): boolean {
    const g = item.pedido.grupo;
    return (g?.tipoPedido ?? item.pedido.tipoPedido ?? '').toUpperCase() === 'FIADO';
  }

  puedeEntregarAccion(): boolean {
    return this.isAdminUser && this.authService.tieneAccion('pedidos/mis-pedidos', 'entregar');
  }

  /** 📦 Entregar en la card. */
  puedeEntregar(item: IPedidoGenerico): boolean {
    const pago = this.pagoDeCard(item);
    if (!this.puedeEntregarAccion() || pago === 'CANCELADO' || this.entregadoDeCard(item)) return false;
    return pago === 'PAGADO' || this.esIrPagando(item);
  }

  puedeRegresarEntrega(item: IPedidoGenerico): boolean {
    return this.isAdminUser && this.authService.tieneAccion('pedidos/mis-pedidos', 'regresar-entrega')
      && this.pagoDeCard(item) !== 'CANCELADO' && this.entregadoDeCard(item);
  }

  /** 🔁 Forma de cobro en la card: abre el detalle, donde está el formulario para corregirla. */
  puedeCorregirCobro(item: IPedidoGenerico): boolean {
    return this.isAdminUser && this.authService.tieneAccion('pedidos/mis-pedidos', 'cambiar-tipo')
      && this.pagoDeCard(item) !== 'CANCELADO';
  }

  /** Tras cobrar: preguntar solo si quedó pagado, no se lo ha llevado y se puede marcar. */
  private debePreguntarEntrega(item: IPedidoGenerico): boolean {
    return this.puedeEntregar(item) && this.pagoDeCard(item) === 'PAGADO';
  }

  private preguntarEntregaDe(item: IPedidoGenerico, texto?: string): void {
    preguntarYEntregar(() => this.pedidoService.entregar(item.pedido.id),
      () => this.buscarPedidoAdmin(false), texto);
  }

  entregar(item: IPedidoGenerico): void {
    const g = item.pedido.grupo;
    const quien = g ? `los pedidos ${this.numerosDe([item.pedido.id, ...g.otrosPedidos])}` : `el pedido #${item.pedido.id}`;
    Swal.fire({
      icon: 'question', title: '📦 Entregar',
      text: `¿El cliente ya se llevó ${quien}?`,
      showCancelButton: true, confirmButtonText: 'Sí, entregado', cancelButtonText: 'No'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.pedidoService.entregar(item.pedido.id).subscribe({
        next: () => {
          Swal.fire({ icon: 'success', title: 'Entregado', timer: 1500, showConfirmButton: false });
          this.buscarPedidoAdmin(false);
        },
        error: err => Swal.fire({ icon: 'error', title: 'No se pudo marcar como entregado', text: err?.error?.mensaje ?? 'Intenta de nuevo.' })
      });
    });
  }

  regresarEntrega(item: IPedidoGenerico): void {
    Swal.fire({
      icon: 'warning', title: 'Regresar a "Falta entregar"',
      text: `El pedido #${item.pedido.id}${item.pedido.grupo ? ' y los de su grupo' : ''} quedará como "Falta entregar". ¿Seguro?`,
      showCancelButton: true, confirmButtonText: 'Sí, regresar', cancelButtonText: 'No'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.pedidoService.regresarEntrega(item.pedido.id).subscribe({
        next: () => this.buscarPedidoAdmin(false),
        error: err => Swal.fire({ icon: 'error', title: 'No se pudo regresar', text: err?.error?.mensaje ?? 'Intenta de nuevo.' })
      });
    });
  }

  faltaDeCredito(item: IPedidoGenerico): number | null {
    const tp = item.pedido.tipoPedido;
    const estado = (item.pedido.estado_pedido ?? '').toUpperCase();
    if ((tp !== 'APARTADO' && tp !== 'FIADO') || estado === 'PAGADO' || estado === 'CANCELADO') return null;
    const pagado = item.pedido.totalPagado ?? 0;
    if (pagado <= 0) return null;
    const total = item.pedido.detalles.reduce((s, d) => s + d.sub_total, 0);
    const falta = Math.round((total - pagado) * 100) / 100;
    return falta > 0 ? falta : null;
  }

  // Pre-checa con lo que YA hay en la lista (sin pedir el detalle): para NORMAL basta con
  // estado_pedido; para crédito, el back confirmó (2026-07-24) que totalPagado ya viene en
  // este mismo objeto — antes se dejaba habilitado siempre porque no había forma de saberlo
  // de antemano. puedeImprimir() (con el detalle completo) sigue como red de seguridad al
  // hacer clic, por si este dato llegara desactualizado entre la carga y el clic.
  puedeGenerarTicket(item: IPedidoGenerico): boolean {
    const tp = item.pedido.tipoPedido;
    if (tp === 'APARTADO' || tp === 'FIADO') {
      return (item.pedido.totalPagado ?? 0) > 0;
    }
    return this.estaPagadoElPedido(item);
  }

  // Chequeo real, con el detalle completo — cubre el caso crédito sin abonos que
  // puedeGenerarTicket() no puede detectar de antemano.
  private puedeImprimir(d: PedidoDetalleResponse): boolean {
    const esCredito = d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO';
    if (esCredito) {
      return d.estadoPedido === 'PAGADO' || (d.totalPagado ?? 0) > 0 || (d.abonos?.length ?? 0) > 0;
    }
    return d.estadoPedido === 'Entregado' || d.estadoPedido === 'PAGADO';
  }

  imprimirTicketPedido(item: IPedidoGenerico): void {
    const pedidoId = item.pedido.id;
    if (this.imprimiendoTicket[pedidoId]) return;

    this.imprimiendoTicket[pedidoId] = true;
    this.pedidoService.getDetallePedido(pedidoId).subscribe({
      next: r => {
        this.imprimiendoTicket[pedidoId] = false;
        const d = r?.data;
        if (!d) {
          Swal.fire({ title: 'No se encontró el detalle del pedido', icon: 'warning' });
          return;
        }
        if (!this.puedeImprimir(d)) {
          Swal.fire({ icon: 'info', title: 'Todavía no hay ningún pago', text: 'Este pedido aún no se ha cobrado/recogido, o no tiene abonos registrados — no hay nada que imprimir todavía.' });
          return;
        }

        if (d.metodoPago || d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO') {
          // Se muestra un botón de confirmación dedicado y se imprime en su propio .then():
          // window.open() solo escapa al bloqueador de popups si ocurre síncrono a un
          // clic del usuario, no dentro del callback de una petición HTTP.
          Swal.fire({
            title: `Ticket pedido #${pedidoId}`,
            text: '¿Deseas imprimir el ticket?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: '🖨️ Imprimir ticket',
            cancelButtonText: 'Cancelar'
          }).then(swRes => {
            if (swRes.isConfirmed) this.buildAndPrintTicket(d, item, null);
          });
          return;
        }

        // Pedido NORMAL antiguo sin metodoPago guardado en BD → preguntar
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
        }).then(swRes => {
          if (swRes.isConfirmed) this.buildAndPrintTicket(d, item, swRes.value);
        });
      },
      error: err => {
        this.imprimiendoTicket[pedidoId] = false;
        Swal.fire({ title: 'Error al obtener el pedido', text: err?.error?.mensaje ?? 'No se pudo generar el ticket.', icon: 'error' });
      }
    });
  }

  private formatearFechaTicket(d: PedidoDetalleResponse): string | undefined {
    const fecha = d.fechaHoraRegistro || d.fechaPedido;
    if (!fecha) return undefined;
    return new Date(fecha).toLocaleString('es-MX', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  private buildAndPrintTicket(d: PedidoDetalleResponse, item: IPedidoGenerico, metodoElegido: string | null): void {
    const tipo: ITicketData['tipo'] = d.estadoPedido === 'Entregado' || d.estadoPedido === 'PAGADO' ? 'venta'
      : d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO' ? 'abono' : 'venta';
    const { metodoPago, montoDado, cambio } = pagoParaReimprimir(d, metodoElegido);
    imprimirTicket(generarHtmlTicket({
      tipo,
      numero:         d.pedidoId,
      fecha:          this.formatearFechaTicket(d),
      cliente:        d.clienteNombre || item.cliente.nombreCliente,
      metodoPago,
      total:          d.totalPedido,
      totalPagado:    d.totalPagado ?? null,
      saldoPendiente: d.saldoPendiente > 0 ? d.saldoPendiente : null,
      // Historial completo con fecha por abono (queda vacío en una venta normal sin
      // abonos — no cambia nada ahí, ticket.util.ts solo lo usa si viene con datos).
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

  enviarCorreoPedido(item: IPedidoGenerico): void {
    const pedidoId = item.pedido.id;

    // Carga el detalle primero para conocer correo/método de pago registrados
    this.pedidoService.getDetallePedido(pedidoId).subscribe({
      next: r => {
        const d = r?.data;
        if (!d) {
          Swal.fire({ title: 'No se encontró el detalle del pedido', icon: 'warning' });
          return;
        }
        if (!this.puedeImprimir(d)) {
          Swal.fire({ icon: 'info', title: 'Todavía no hay ningún pago', text: 'Este pedido aún no se ha cobrado/recogido, o no tiene abonos registrados — no hay nada que enviar todavía.' });
          return;
        }
        const correoDefault = d.clienteCorreo || item.cliente.correoElectronico || '';

        if (correoDefault) {
          Swal.fire({
            title: `Enviar comprobante #${pedidoId}`,
            html: `¿Enviar el ticket al correo de <b>${MisPedidosComponent.escaparHtml(item.cliente.nombreCliente)}</b>:<br><b>${MisPedidosComponent.escaparHtml(correoDefault)}</b>?`,
            icon: 'question',
            showCancelButton: true,
            showDenyButton: true,
            confirmButtonText: 'Sí, enviar',
            denyButtonText: 'Usar otro correo',
            cancelButtonText: 'Cancelar'
          }).then(res => {
            if (res.isConfirmed) this.pedirMetodoYEnviar(pedidoId, item, d, correoDefault);
            else if (res.isDenied) this.pedirCorreoManualYEnviar(pedidoId, item, d);
          });
        } else {
          this.pedirCorreoManualYEnviar(pedidoId, item, d);
        }
      },
      error: err => Swal.fire({ title: 'Error al obtener el pedido', text: err?.error?.mensaje ?? 'No se pudo generar el comprobante.', icon: 'error' })
    });
  }

  private pedirMetodoYEnviar(pedidoId: number, item: IPedidoGenerico, d: PedidoDetalleResponse, correo: string): void {
    if (d.metodoPago) {
      this.enviarComprobanteConDatos(pedidoId, item, d, correo, d.metodoPago);
      return;
    }
    Swal.fire({
      title: 'Forma de pago',
      input: 'select',
      inputOptions: { EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', TARJETA: 'Tarjeta' },
      inputValue: 'EFECTIVO',
      showCancelButton: true,
      confirmButtonText: 'Enviar correo 📧',
      cancelButtonText: 'Cancelar'
    }).then(res => {
      if (res.isConfirmed) this.enviarComprobanteConDatos(pedidoId, item, d, correo, res.value);
    });
  }

  private pedirCorreoManualYEnviar(pedidoId: number, item: IPedidoGenerico, d: PedidoDetalleResponse): void {
    const metodoPagoKnown = d.metodoPago ?? null;
    const selectHtml = metodoPagoKnown ? '' : `
      <select id="sw-metodo" class="swal2-select" style="margin-top:8px">
        <option value="EFECTIVO">Efectivo</option>
        <option value="TRANSFERENCIA">Transferencia</option>
        <option value="TARJETA">Tarjeta</option>
      </select>`;

    Swal.fire({
      title: `Enviar comprobante #${pedidoId}`,
      html: `<input id="sw-correo" type="email" class="swal2-input" placeholder="correo@ejemplo.com">${selectHtml}`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Enviar correo 📧',
      cancelButtonText: 'Cancelar',
      preConfirm: () => {
        const correo = (document.getElementById('sw-correo') as HTMLInputElement)?.value?.trim();
        if (!correo || !correo.includes('@')) { Swal.showValidationMessage('Ingresa un correo válido'); return false; }
        const metodo = metodoPagoKnown ?? (document.getElementById('sw-metodo') as HTMLSelectElement)?.value ?? 'EFECTIVO';
        return { correo, metodo };
      }
    }).then(swRes => {
      if (!swRes.isConfirmed || !swRes.value) return;
      const { correo, metodo } = swRes.value as { correo: string; metodo: string };
      this.enviarComprobanteConDatos(pedidoId, item, d, correo, metodo);
    });
  }

  private enviarComprobanteConDatos(pedidoId: number, item: IPedidoGenerico, d: PedidoDetalleResponse, correo: string, metodo: string): void {
    const { metodoPago, montoDado, cambio } = pagoParaReimprimir(d, metodo);
    const tipo: ITicketData['tipo'] = d.estadoPedido === 'Entregado' || d.estadoPedido === 'PAGADO' ? 'venta'
      : d.tipoPedido === 'APARTADO' || d.tipoPedido === 'FIADO' ? 'abono' : 'venta';

    const html = generarHtmlTicket({
      tipo,
      numero:         d.pedidoId,
      fecha:          this.formatearFechaTicket(d),
      cliente:        d.clienteNombre || item.cliente.nombreCliente,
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
    });

    this.pedidoService.reenviarComprobante(pedidoId, { correo, ticketHtml: html }).subscribe({
      next: (res: any) => Swal.fire({
        title: '¡Correo enviado!',
        text: res?.data ?? `Comprobante enviado a ${correo}`,
        icon: 'success', timer: 2500, showConfirmButton: false
      }),
      error: err => Swal.fire({ title: 'Error al enviar correo', text: err?.error?.mensaje ?? 'No se pudo enviar el comprobante.', icon: 'error' })
    });
  }
}
