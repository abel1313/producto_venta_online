import ChartDataLabels from 'chartjs-plugin-datalabels';
import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ArcElement, Chart, PieController } from 'chart.js';
import { Subject, Subscription, EMPTY } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, switchMap } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { IConfigurarRifa, IConfigurarRifaVariante } from '../models/configurar-rifa.model';
import { IConcursante } from '../models/concursante.model';
import {
  IBoletoRifaDto,
  IGrupoBoletos,
  IResultadoSorteoPlataformas,
  PlataformaBoleto
} from '../models/boleto-rifa.model';
import {
  IGrupoBoletosPerfil,
  INuevaParticipacion,
  IFilaBoleto,
  IParticipacion,
  filasPorPublicacion,
  normalizarUrl
} from '../models/boleto-agrupado.model';
import { AuthService } from 'src/app/auth/auth.service';
import { motivoNoRifable, RifaService } from '../service/rifa.service';
import {
  IMedidasRuleta, aplicarLadoRuleta, colorRuleta, medidasRuleta, numerosDeParticipantes, numerosEnRuleta, revolverRuleta
} from '../ruleta-visual.util';
import { VarianteService } from 'src/app/variante/service/variante.service';
import { IVarianteImagenDto, IVarianteResumen } from 'src/app/variante/models/variante.model';

Chart.register(ArcElement, PieController, ChartDataLabels);

type PasoPlataformas = 'configurar' | 'boletos' | 'ruleta' | 'ganador';

const HORA_CIERRE_POR_DEFECTO = '20:00';
/** Tope de boletos iguales de una vez en la fila "agregar boleto" (el back valida lo mismo). */
const MAXIMO_BOLETOS_DE_UNA_VEZ = 50;

/** Tamaño de página del buscador de premios: se piden de 10 en 10 conforme se hace scroll. */
const TAM_PAGINA_BUSQUEDA = 10;
/** Píxeles antes del fondo de la lista a los que ya se pide la siguiente página. */
const MARGEN_SCROLL = 48;

@Component({
  selector: 'app-boletos-rifa',
  templateUrl: './boletos-rifa.component.html',
  styleUrls: ['./boletos-rifa.component.scss']
})
export class BoletosRifaComponent implements OnInit, OnDestroy {

  @ViewChild('ruletaCanvas') ruletaCanvas?: ElementRef<HTMLCanvasElement>;

  paso: PasoPlataformas = 'configurar';

  // ── Configuración ──────────────────────────────────────────────────
  rifas: IConfigurarRifa[] = [];
  rifaSeleccionada: IConfigurarRifa | null = null;
  cargandoRifas = false;
  configNombre = '';
  configFechaInicio = '';
  configFechaFin = '';
  configHoraCierre = HORA_CIERRE_POR_DEFECTO;
  guardandoRango = false;
  creandoRifa = false;
  cambiandoModoPrueba = false;
  cambiandoPublica = false;

  // ── Premios (variantes de la rifa) ─────────────────────────────────
  variantesRifa: IConfigurarRifaVariante[] = [];
  cargandoPremios = false;
  terminoBusca = '';
  variantesBusqueda: IVarianteResumen[] = [];
  buscandoVariante = false;
  /** Última página traída del buscador y cuántas hay en total, para el scroll infinito. */
  busqPagina = 1;
  busqTotalPaginas = 1;
  cargandoMasVariantes = false;
  varianteParaAgregar: IVarianteResumen | null = null;
  giroGanadorInput = 1;
  guardandoVariante = false;
  /** id del premio cuyo "gana al giro" se está editando en línea (null = ninguno). */
  premioEditandoId: number | null = null;
  premioEditandoGiro = 1;
  guardandoPremioEditado = false;
  private busqSubject = new Subject<string>();
  private busqSub?: Subscription;

  // ── Modal de producto con carrusel ─────────────────────────────────
  varianteModal: IConfigurarRifaVariante | null = null;
  imagenesModal: IVarianteImagenDto[] = [];
  errorImagenesModal = false;
  imagenIndex = 0;
  cargandoImagenes = false;

  // ── Participantes y boletos ────────────────────────────────────────
  concursantes: IConcursante[] = [];
  filtroNombre = '';
  cargandoConcursantes = false;
  /** El participante cuyo detalle se ve: sus redes, cada publicación y sus boletos. */
  concursanteSeleccionado: IConcursante | null = null;
  /** Con muchos participantes la lista empuja todo hacia abajo: se oculta al elegir a uno. */
  mostrarListaParticipantes = true;

  mostrarFormParticipante = false;
  /** id del participante en edición; null = el formulario está dando de alta uno nuevo. */
  participanteEditandoId: number | null = null;
  nuevoNombre = '';
  nuevoApellido = '';
  nuevoTelefono = '';
  guardandoParticipante = false;

  fechaMin = '';
  fechaMax = '';

  readonly plataformas: { valor: PlataformaBoleto; etiqueta: string; icono: string }[] = [
    { valor: 'FACEBOOK',  etiqueta: 'Facebook',  icono: '📘' },
    { valor: 'INSTAGRAM', etiqueta: 'Instagram', icono: '📸' },
    { valor: 'TIKTOK',    etiqueta: 'TikTok',    icono: '🎵' },
    { valor: 'OTRO',      etiqueta: 'Otra',      icono: '🌐' }
  ];

  // ── Ruleta ─────────────────────────────────────────────────────────
  boletosEnJuego: IBoletoRifaDto[] = [];
  boletosDescartados: IBoletoRifaDto[] = [];
  gruposEnJuego: IGrupoBoletos[] = [];
  gruposDescartados: IGrupoBoletos[] = [];
  // Cerrada: con cien boletos la lista empujaba los descartados hasta el fondo de la pantalla.
  enJuegoAbierto = false;
  varianteActual: any = null;
  varianteNumeroActual = 0;
  totalVariantes = 0;
  giroActual = 0;
  giroGanador = 0;
  rifaTerminada = false;
  sorteando = false;
  cargandoRuleta = false;
  descartadoActual: IBoletoRifaDto | null = null;
  ganadorActual: IResultadoSorteoPlataformas | null = null;
  confettiPieces: { left: string; color: string; delay: string; duration: string; size: string }[] = [];
  detalleGrupo: IGrupoBoletos | null = null;

  /** Número y color con los que cada participante aparece en la ruleta. */
  private numeros = new Map<number, number>();
  medidas: IMedidasRuleta = medidasRuleta(0, 1024);

  private chart?: Chart;
  private ruletaSlots: IBoletoRifaDto[] = [];
  private readonly DURACION_ANIMACION_MS = 4000;

  constructor(
    private readonly rifaService: RifaService,
    private readonly varianteService: VarianteService,
    private readonly authService: AuthService
  ) {}

  ngOnInit(): void {
    const rifaIdEstado = history.state?.rifaId as number | undefined;
    this.cargarRifas(rifaIdEstado);

    this.busqSub = this.busqSubject.pipe(
      debounceTime(400),
      distinctUntilChanged(),
      switchMap(t => {
        // Término nuevo = lista nueva: se tira lo acumulado por el scroll de la búsqueda anterior.
        this.variantesBusqueda = [];
        this.busqPagina = 1;
        this.busqTotalPaginas = 1;
        if (t.length < 3) { this.buscandoVariante = false; return EMPTY; }
        this.buscandoVariante = true;
        return this.rifaService.buscarPremios(t, this.authService.isAdminService, 1, TAM_PAGINA_BUSQUEDA).pipe(
          catchError(() => { this.buscandoVariante = false; return EMPTY; })
        );
      })
    ).subscribe({
      next: res => {
        this.variantesBusqueda = res.t ?? [];
        this.busqPagina = res.pagina ?? 1;
        this.busqTotalPaginas = res.totalPaginas ?? 1;
        this.buscandoVariante = false;
      }
    });
  }

  ngOnDestroy(): void {
    this.busqSub?.unsubscribe();
    this.chart?.destroy();
  }

  // ── Carga de rifas ─────────────────────────────────────────────────

  /**
   * Se listan TODAS las rifas de plataformas, no solo las activas.
   *
   * Antes esto pegaba a `/activas`, y una rifa se marca inactiva sola cuando pasa su
   * fecha límite (o cuando se sortea el último premio en modo real): al volver a la
   * pantalla la rifa simplemente ya no aparecía en el selector y no había forma de
   * abrirla otra vez para revisarla. `/buscar?tipo=PLATAFORMAS` las trae todas y aquí
   * se marcan las cerradas con una etiqueta.
   */
  private cargarRifas(seleccionarId?: number): void {
    this.cargandoRifas = true;
    this.rifaService.buscarConfiguraciones({ tipo: 'PLATAFORMAS' }).subscribe({
      next: res => {
        this.rifas = (res ?? []).sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
        this.cargandoRifas = false;
        const idPrevio = seleccionarId ?? this.rifaSeleccionada?.id;
        const inicial = idPrevio
          ? this.rifas.find(r => r.id === idPrevio)
          : (this.rifas.length === 1 ? this.rifas[0] : null);
        if (inicial) this.seleccionarRifa(inicial);
      },
      error: err => { this.cargandoRifas = false; this.error('No se pudieron cargar las rifas', err); }
    });
  }

  onRifaChange(id: number): void {
    const rifa = this.rifas.find(r => r.id === id) ?? null;
    if (rifa) this.seleccionarRifa(rifa);
  }

  seleccionarRifa(rifa: IConfigurarRifa): void {
    this.rifaSeleccionada = rifa;
    this.concursanteSeleccionado = null;
    this.filtroNombre = '';
    this.mostrarListaParticipantes = true;
    this.grupos = [];
    this.mostrarFormGrupo = false;
    this.cargarGrupos();
    this.cancelarFormParticipante();
    this.premioEditandoId = null;
    this.cargarFormularioDesdeRifa(rifa);
    this.calcularRangoFecha(rifa);
    this.cargarPremios();
    this.cargarConcursantes();
    // El estado del sorteo se carga desde el paso 1, no solo al abrir la ruleta: es lo
    // que permite avisar en los premios que la rifa ya se giró (ver `rifaYaEmpezo`).
    // Se limpia antes para que, mientras llega, no se tome por girada con el estado de otra rifa.
    this.boletosDescartados = [];
    this.rifaTerminada = false;
    this.cargarEstadoRuleta();
  }

  /** Vuelca la rifa guardada al formulario -- es la referencia contra la que se
   *  compara para saber si hay cambios sin guardar. */
  private cargarFormularioDesdeRifa(rifa: IConfigurarRifa): void {
    this.configNombre = rifa.descripcion ?? '';
    this.configFechaInicio = rifa.fechaInicioBoletos ?? '';
    this.configFechaFin = rifa.fechaFinBoletos ?? '';
    this.configHoraCierre = this.horaDe(rifa.fechaHoraLimite) || HORA_CIERRE_POR_DEFECTO;
  }

  /** "2026-09-30T20:00:00" → "20:00". Se corta el string en vez de usar Date para
   *  no arrastrar la conversión a UTC (restaría 6 horas en México). */
  private horaDe(fechaHora?: string | null): string {
    if (!fechaHora) return '';
    const t = fechaHora.indexOf('T');
    return t >= 0 ? fechaHora.substring(t + 1, t + 6) : '';
  }

  // ── Creación / edición de la rifa ──────────────────────────────────

  /**
   * Suelta la rifa que está abierta para volver al formulario de alta.
   *
   * El formulario de "nueva rifa" solo se pinta cuando no hay rifa seleccionada, y en
   * cuanto existía una sola se auto-seleccionaba al entrar: sin esto no quedaba ningún
   * camino de regreso y no se podía crear una segunda rifa.
   */
  nuevaRifa(): void {
    this.rifaSeleccionada = null;
    this.concursanteSeleccionado = null;
    this.mostrarListaParticipantes = true;
    this.variantesRifa = [];
    this.concursantes = [];
    this.cancelarFormParticipante();
    this.cancelarPremioNuevo();
    this.premioEditandoId = null;
    this.paso = 'configurar';
    this.configNombre = '';
    this.configHoraCierre = HORA_CIERRE_POR_DEFECTO;
    this.aplicarPreset('semana');
  }

  // La rifa nace siempre como PRUEBA: se activa como real desde el botón, y solo
  // después de avisar si todavía no termina el periodo.
  crearRifa(): void {
    const problema = this.problemaConLasFechas();
    if (problema) { this.avisar('Revisa las fechas', problema); return; }
    if (this.creandoRifa) return;

    this.creandoRifa = true;
    this.rifaService.configurarRifa({
      fechaHoraLimite: this.fechaHoraLimiteArmada(),
      activa: true,
      tipo: 'PLATAFORMAS',
      esPrueba: true
    }).subscribe({
      next: creada => {
        this.rifaService.actualizarConfiguracion(creada.id!, {
          fechaInicioBoletos: this.configFechaInicio,
          fechaFinBoletos: this.configFechaFin,
          descripcion: this.configNombre.trim()
        }).subscribe({
          next: rifa => {
            this.creandoRifa = false;
            this.rifas = [rifa, ...this.rifas];
            this.seleccionarRifa(rifa);
            this.avisarOk('Rifa creada', 'Ya puedes agregar los premios y los participantes.');
          },
          error: err => { this.creandoRifa = false; this.error('No se pudieron guardar las fechas', err); }
        });
      },
      error: err => { this.creandoRifa = false; this.error('No se pudo crear la rifa', err); }
    });
  }

  guardarRangoBoletos(): void {
    if (!this.rifaSeleccionada?.id || this.guardandoRango) return;
    const problema = this.problemaConLasFechas();
    if (problema) { this.avisar('Revisa las fechas', problema); return; }

    this.guardandoRango = true;
    this.rifaService.actualizarConfiguracion(this.rifaSeleccionada.id, {
      fechaHoraLimite: this.fechaHoraLimiteArmada(),
      fechaInicioBoletos: this.configFechaInicio,
      fechaFinBoletos: this.configFechaFin,
      descripcion: this.configNombre.trim()
    }).subscribe({
      next: res => {
        this.guardandoRango = false;
        this.aplicarRifaActualizada(res);
        this.avisarOk('Fechas guardadas', this.resumenDelRango);
      },
      error: err => { this.guardandoRango = false; this.error('No se pudo guardar el rango', err); }
    });
  }

  /** El backend guarda la hora de cierre dentro de fechaHoraLimite (fechaFinBoletos es
   *  solo la fecha). Antes esto iba fijo a las 23:59 y no había forma de cerrar la rifa
   *  a otra hora. */
  private fechaHoraLimiteArmada(): string {
    return `${this.configFechaFin}T${this.configHoraCierre || HORA_CIERRE_POR_DEFECTO}`;
  }

  private aplicarRifaActualizada(res: IConfigurarRifa): void {
    this.rifaSeleccionada = res;
    const idx = this.rifas.findIndex(r => r.id === res.id);
    if (idx >= 0) this.rifas[idx] = res;
    this.cargarFormularioDesdeRifa(res);
    this.calcularRangoFecha(res);
  }

  // ── Validación de fechas (lo que bloquea y explica por qué) ────────

  /** Devuelve el motivo por el que las fechas no sirven, o null si están bien. */
  problemaConLasFechas(): string | null {
    if (!this.configFechaInicio || !this.configFechaFin) {
      return 'Falta indicar desde y hasta cuándo se pueden juntar boletos.';
    }
    if (this.configFechaInicio > this.configFechaFin) {
      return 'La fecha de inicio no puede ser posterior a la fecha de fin.';
    }
    if (!this.configHoraCierre) {
      return 'Falta la hora a la que cierra la rifa el último día.';
    }
    return null;
  }

  get rangoConfigurado(): boolean {
    return !!this.rifaSeleccionada?.fechaInicioBoletos && !!this.rifaSeleccionada?.fechaFinBoletos;
  }

  /**
   * Compara el formulario contra lo que está realmente guardado en la rifa.
   *
   * Es la respuesta al caso "creí que había guardado la fecha, me dejó seguir y luego
   * nada cuadraba": ahora el paso 2 no se abre con cambios pendientes y el botón de
   * guardar queda marcado mientras haya diferencia.
   */
  get hayCambiosSinGuardar(): boolean {
    const r = this.rifaSeleccionada;
    if (!r) return false;
    return this.configNombre.trim() !== (r.descripcion ?? '')
        || this.configFechaInicio !== (r.fechaInicioBoletos ?? '')
        || this.configFechaFin !== (r.fechaFinBoletos ?? '')
        || this.configHoraCierre !== (this.horaDe(r.fechaHoraLimite) || HORA_CIERRE_POR_DEFECTO);
  }

  get diasDelRango(): number {
    if (!this.configFechaInicio || !this.configFechaFin) return 0;
    const a = this.aDate(this.configFechaInicio);
    const b = this.aDate(this.configFechaFin);
    if (!a || !b) return 0;
    return Math.round((b.getTime() - a.getTime()) / 86400000) + 1;
  }

  get resumenDelRango(): string {
    if (this.problemaConLasFechas()) return '';
    const dias = this.diasDelRango;
    return `Del ${this.enPalabras(this.configFechaInicio)} al ${this.enPalabras(this.configFechaFin)}`
         + ` · cierra a las ${this.configHoraCierre} · ${dias} día${dias === 1 ? '' : 's'}`;
  }

  /** Atajos para no tener que abrir el calendario dos veces en el caso más común. */
  aplicarPreset(preset: 'mes' | 'quincena' | 'semana'): void {
    const hoy = new Date();
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    let fin: Date;
    if (preset === 'mes') {
      fin = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
    } else {
      fin = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + (preset === 'quincena' ? 14 : 6));
    }
    this.configFechaInicio = this.aIso(inicio);
    this.configFechaFin = this.aIso(fin);
  }

  private enPalabras(iso: string): string {
    const d = this.aDate(iso);
    if (!d) return iso;
    const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                   'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    return `${d.getDate()} de ${meses[d.getMonth()]}`;
  }

  // ⚠️ Nunca `new Date(iso)` con el string completo: se parsea como UTC y en México
  // devuelve el día anterior.
  private aDate(iso: string): Date | null {
    const p = iso?.split('-').map(Number);
    if (!p || p.length !== 3 || p.some(isNaN)) return null;
    return new Date(p[0], p[1] - 1, p[2]);
  }

  private aIso(d: Date): string {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  // ── Modo prueba / real ─────────────────────────────────────────────

  get periodoTerminado(): boolean {
    const fin = this.rifaSeleccionada?.fechaFinBoletos;
    return !!fin && this.aIso(new Date()) > fin;
  }

  /**
   * Publica o despublica la rifa: es lo que decide cuál abre el link /ruleta/{id}.
   *
   * Antes bastaba con que la rifa existiera, así que con el link de una se entraba a
   * cualquier otra cambiando el número de la URL. Ahora hay que marcarla a mano, y
   * publicada hay una sola: al publicar esta, la que estuviera antes se apaga -- por eso
   * se avisa, para que no sorprenda que el link viejo deje de abrir.
   */
  togglePublica(): void {
    const rifa = this.rifaSeleccionada;
    if (!rifa?.id || this.cambiandoPublica) return;

    if (rifa.publica) { this.aplicarPublica(false); return; }

    const otraPublicada = this.rifas.find(r => r.publica && r.id !== rifa.id);
    if (!otraPublicada) { this.aplicarPublica(true); return; }

    Swal.fire({
      icon: 'warning',
      title: 'Ya hay otra rifa publicada',
      text: `La rifa #${otraPublicada.id} es la que se ve hoy en el link público. Si publicas esta, su link deja de abrir.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, publicar esta',
      cancelButtonText: 'Cancelar'
    }).then(r => { if (r.isConfirmed) this.aplicarPublica(true); });
  }

  private aplicarPublica(publica: boolean): void {
    const rifa = this.rifaSeleccionada;
    if (!rifa?.id) return;
    this.cambiandoPublica = true;
    this.rifaService.setPublica(rifa.id, publica).subscribe({
      next: res => {
        this.cambiandoPublica = false;
        // Publicar apaga las demás en el back; se refleja aquí para que el listado no
        // siga mostrando dos rifas publicadas hasta la próxima recarga.
        if (publica) this.rifas.forEach(r => { if (r.id !== res.id) r.publica = false; });
        this.aplicarRifaActualizada(res);
      },
      error: err => {
        this.cambiandoPublica = false;
        this.error('No se pudo cambiar la publicación', err);
      }
    });
  }

  /**
   * Cambia la rifa entre prueba y real.
   *
   * Hotfix 2026-12-15, pedido del dueño: "si ya caducó la rifa, solo se pueda activar si no se
   * ha realizado real; si ya se realizó no se va a poder, pero que avise y que quede claro".
   * - Real que ya se giró → no regresa a prueba (desde prueba, activarla en real borra los giros
   *   y la reabre, así que el sorteo real se perdería). El back también lo rechaza, y lo mismo
   *   «Reiniciar» (pedido del dueño: "sí, bloquéalo").
   * - Prueba de una rifa que ya caducó → se avisa qué pasa al activarla antes de hacerlo.
   */
  toggleModoPrueba(): void {
    const rifa = this.rifaSeleccionada;
    if (!rifa?.id || this.cambiandoModoPrueba) return;
    const pasarAReal = !!rifa.esPrueba;

    if (!pasarAReal && this.esRealYaSorteada) {
      this.avisarRifaYaSorteadaEnReal();
      return;
    }

    if (pasarAReal && this.periodoTerminado) {
      Swal.fire({
        icon: 'warning',
        title: 'Esta rifa ya caducó',
        html: `Los boletos se juntaron hasta el <b>${rifa.fechaFinBoletos ?? '—'}</b>. Como nunca se sorteó en real, sí se puede activar:`
          + '<ul style="text-align:left;margin:.6rem 0 0">'
          + '<li>La rifa se vuelve a abrir y todos los boletos regresan a juego.</li>'
          + '<li>Se borran los giros de práctica.</li>'
          + '<li>Sortéala hoy mismo: en la madrugada el sistema cierra otra vez las rifas vencidas.</li>'
          + '<li>Ya sorteada en real, no podrá regresar a prueba ni volver a activarse.</li>'
          + '</ul>',
        showCancelButton: true,
        confirmButtonText: 'Sí, activar rifa real',
        cancelButtonText: 'Cancelar'
      }).then(r => { if (r.isConfirmed) this.aplicarModoPrueba(false); });
      return;
    }

    if (pasarAReal && !this.periodoTerminado) {
      Swal.fire({
        icon: 'warning',
        title: 'Aún no es la fecha de la rifa',
        text: `El periodo para juntar boletos termina el ${rifa.fechaFinBoletos ?? '—'}. ¿Deseas activarla como rifa real de todas formas?`,
        showCancelButton: true,
        confirmButtonText: 'Sí, activar',
        cancelButtonText: 'Cancelar'
      }).then(r => { if (r.isConfirmed) this.aplicarModoPrueba(false); });
      return;
    }
    this.aplicarModoPrueba(!pasarAReal);
  }

  private aplicarModoPrueba(esPrueba: boolean): void {
    const rifa = this.rifaSeleccionada;
    if (!rifa?.id) return;
    this.cambiandoModoPrueba = true;
    this.rifaService.setEsPrueba(rifa.id, esPrueba).subscribe({
      next: res => {
        this.cambiandoModoPrueba = false;
        this.aplicarRifaActualizada(res);
        this.ganadorActual = null;
        if (this.paso === 'ruleta' || this.paso === 'ganador') this.cargarEstadoRuleta();
      },
      error: err => {
        this.cambiandoModoPrueba = false;
        // 400 al regresar a prueba = el back encontró giros reales: se avisa claro y sin "inténtalo de nuevo".
        if (esPrueba && err?.status === 400) { this.avisarRifaYaSorteadaEnReal(err); return; }
        this.error('No se pudo cambiar el modo', err);
      }
    });
  }

  /** Rifa real que ya se giró: su sorteo no se puede borrar (ni reiniciar ni regresar a prueba). */
  get esRealYaSorteada(): boolean {
    return !!this.rifaSeleccionada && !this.rifaSeleccionada.esPrueba && this.rifaYaEmpezo;
  }

  /** Un 400 al reiniciar una rifa real = el back encontró giros reales: mismo aviso claro. */
  private errorAlReiniciar(titulo: string, err: any): void {
    if (err?.status === 400 && !this.rifaSeleccionada?.esPrueba) { this.avisarRifaYaSorteadaEnReal(err); return; }
    this.error(titulo, err);
  }

  private avisarRifaYaSorteadaEnReal(err?: any): void {
    const id = this.rifaSeleccionada?.id;
    Swal.fire({
      icon: 'error',
      title: 'Esta rifa ya se sorteó en real',
      text: (err?.error?.mensaje ?? err?.error?.message)
        ?? `La rifa #${id ?? ''} ya tiene giros reales. No se puede reiniciar, regresar a prueba ni volver a activar, porque se borrarían los resultados reales.`
    });
  }

  // ── Premios ────────────────────────────────────────────────────────

  private cargarPremios(): void {
    if (!this.rifaSeleccionada?.id) return;
    this.cargandoPremios = true;
    this.rifaService.getVariantesRifa(this.rifaSeleccionada.id).subscribe({
      next: res => { this.variantesRifa = res ?? []; this.cargandoPremios = false; },
      error: err => { this.cargandoPremios = false; this.error('No se pudieron cargar los premios', err); }
    });
  }

  buscarVariante(): void { this.busqSubject.next(this.terminoBusca.trim()); }

  /** Quedan páginas por traer: lo usa la lista para saber si sigue pidiendo al hacer scroll. */
  get hayMasVariantes(): boolean { return this.busqPagina < this.busqTotalPaginas; }

  /**
   * Scroll infinito de los resultados: al acercarse al fondo se pide la página siguiente y se
   * concatena a lo que ya se ve, en vez de un botón "siguiente" que reemplaza la lista. Cuando
   * ya se trajo la última página deja de pedir -- por eso `hayMasVariantes` corta antes de la
   * petición y no después de recibir una respuesta vacía.
   */
  alScrollearResultados(evento: Event): void {
    const el = evento.target as HTMLElement;
    if (el.scrollTop + el.clientHeight < el.scrollHeight - MARGEN_SCROLL) return;
    this.cargarMasVariantes();
  }

  private cargarMasVariantes(): void {
    if (this.cargandoMasVariantes || this.buscandoVariante || !this.hayMasVariantes) return;
    const termino = this.terminoBusca.trim();
    if (termino.length < 3) return;

    const siguiente = this.busqPagina + 1;
    this.cargandoMasVariantes = true;
    this.rifaService.buscarPremios(termino, this.authService.isAdminService, siguiente, TAM_PAGINA_BUSQUEDA).subscribe({
      next: res => {
        this.variantesBusqueda = [...this.variantesBusqueda, ...(res.t ?? [])];
        this.busqPagina = res.pagina ?? siguiente;
        this.busqTotalPaginas = res.totalPaginas ?? this.busqTotalPaginas;
        this.cargandoMasVariantes = false;
      },
      error: () => { this.cargandoMasVariantes = false; }
    });
  }

  // La foto se resuelve con la URL del micro de imagenes, nunca con base64: el binario en base64
  // viaja dentro del JSON, pesa ~33% mas y el navegador no lo puede cachear, asi que una lista de
  // premios se le comia el plan de datos al celular.
  imageSrc(v?: { imagenUrl?: string | null } | null): string | null {
    return v?.imagenUrl ?? null;
  }

  /** Por qué un artículo no se puede rifar (null si sí se puede): el administrador ve todos los artículos y la pantalla lo explica. */
  motivoNoRifable(v: IVarianteResumen): string | null {
    return motivoNoRifable(v);
  }

  elegirVarianteBusqueda(v: IVarianteResumen): void {
    if (this.motivoNoRifable(v)) return;
    this.varianteParaAgregar = v;
    this.variantesBusqueda = [];
    this.terminoBusca = `${v.nombreProducto ?? ''} ${v.color ?? ''} ${v.talla ?? ''}`.trim();
  }

  cancelarPremioNuevo(): void {
    this.varianteParaAgregar = null;
    this.terminoBusca = '';
    this.variantesBusqueda = [];
    this.busqPagina = 1;
    this.busqTotalPaginas = 1;
    this.giroGanadorInput = 1;
  }

  /**
   * La rifa ya se giró al menos una vez.
   *
   * Los giros que ya se registraron no se recalculan: si se agrega un premio o se le
   * cambia el giro ganador a una rifa empezada, el cambio no entra al sorteo en curso
   * (y si ya salió el ganador del último premio, la ruleta queda sin nada que girar,
   * mostrando "giro 0" y el botón muerto). Reiniciar es lo que lo vuelve a abrir.
   */
  get rifaYaEmpezo(): boolean {
    return this.rifaTerminada || this.boletosDescartados.length > 0;
  }

  /** Corre `accion`, pero si la rifa ya se giró primero avisa y la reinicia. */
  private sobreRifaEmpezada(accion: () => void): void {
    if (!this.rifaYaEmpezo) { accion(); return; }
    if (this.esRealYaSorteada) { this.avisarRifaYaSorteadaEnReal(); return; }
    Swal.fire({
      icon: 'warning',
      title: 'Esta rifa ya se empezó a girar',
      text: 'Los giros que ya se hicieron no se recalculan, así que este cambio no entra al sorteo hasta reiniciar la rifa: los boletos vuelven a estar en juego y se borran los giros. Los participantes y sus boletos no se pierden.',
      showCancelButton: true,
      confirmButtonText: 'Reiniciar y guardar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed || !this.rifaSeleccionada?.id) return;
      this.rifaService.reiniciarPlataformas(this.rifaSeleccionada.id).subscribe({
        next: () => {
          this.ganadorActual = null;
          this.descartadoActual = null;
          this.cargarEstadoRuleta();
          accion();
        },
        error: err => this.errorAlReiniciar('No se pudo reiniciar la rifa', err)
      });
    });
  }

  agregarPremio(): void {
    if (!this.rifaSeleccionada?.id || !this.varianteParaAgregar?.id || this.guardandoVariante) return;
    if (!this.giroGanadorInput || this.giroGanadorInput < 1) {
      this.avisar('Falta el giro ganador', 'Indica en qué giro sale el ganador de este premio (1 o más).');
      return;
    }
    this.sobreRifaEmpezada(() => this.guardarPremioNuevo());
  }

  private guardarPremioNuevo(): void {
    if (!this.rifaSeleccionada?.id || !this.varianteParaAgregar?.id) return;
    this.guardandoVariante = true;
    this.rifaService.guardarVarianteRifa({
      configurarRifaId: this.rifaSeleccionada.id,
      varianteId: this.varianteParaAgregar.id,
      palabraClave: `PREMIO${this.variantesRifa.length + 1}`,
      giroGanador: this.giroGanadorInput,
      orden: this.variantesRifa.length + 1,
      permitirNuevos: false
    }).subscribe({
      next: () => {
        this.guardandoVariante = false;
        this.cancelarPremioNuevo();
        this.cargarPremios();
      },
      error: err => { this.guardandoVariante = false; this.error('No se pudo agregar el premio', err); }
    });
  }

  // ── Edición en línea del giro ganador de un premio ya guardado ─────
  // Antes el giro quedaba congelado al agregar el premio: para cambiarlo había que
  // eliminarlo y volverlo a crear.

  editarPremio(v: IConfigurarRifaVariante): void {
    if (!v.id) return;
    this.premioEditandoId = v.id;
    this.premioEditandoGiro = v.giroGanador;
  }

  cancelarEdicionPremio(): void {
    this.premioEditandoId = null;
  }

  guardarPremioEditado(): void {
    if (!this.premioEditandoId || this.guardandoPremioEditado) return;
    if (!this.premioEditandoGiro || this.premioEditandoGiro < 1) {
      this.avisar('Giro inválido', 'El giro ganador debe ser 1 o más.');
      return;
    }
    this.sobreRifaEmpezada(() => this.guardarCambioDeGiro());
  }

  private guardarCambioDeGiro(): void {
    if (!this.premioEditandoId) return;
    this.guardandoPremioEditado = true;
    this.rifaService.editarVarianteRifa(this.premioEditandoId, { giroGanador: this.premioEditandoGiro })
      .subscribe({
        next: actualizado => {
          this.guardandoPremioEditado = false;
          const idx = this.variantesRifa.findIndex(v => v.id === this.premioEditandoId);
          if (idx >= 0) this.variantesRifa[idx] = actualizado;
          this.premioEditandoId = null;
        },
        error: err => { this.guardandoPremioEditado = false; this.error('No se pudo guardar el cambio', err); }
      });
  }

  quitarPremio(v: IConfigurarRifaVariante): void {
    if (!v.id) return;
    Swal.fire({
      icon: 'warning',
      title: '¿Quitar este premio?',
      text: 'El stock reservado se devuelve al inventario.',
      showCancelButton: true, confirmButtonText: 'Quitar', cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed || !v.id) return;
      this.rifaService.eliminarVarianteRifa(v.id).subscribe({
        next: () => this.cargarPremios(),
        error: err => this.error('No se pudo quitar el premio', err)
      });
    });
  }

  abrirDetallePremio(v: IConfigurarRifaVariante): void {
    this.varianteModal = v;
    this.imagenesModal = [];
    this.errorImagenesModal = false;
    this.imagenIndex = 0;
    const varianteId = v.variante?.id;
    if (!varianteId) return;
    this.cargandoImagenes = true;
    this.varianteService.getImagenesVariante(varianteId).subscribe({
      next: res => {
        // Solo hace falta la URL: el back manda base64 en null desde que las imagenes se
        // resuelven contra el micro. Filtrar por base64 dejaba el carrusel diciendo "no tiene
        // imagenes cargadas" aunque la foto se viera bien en la lista y en la tienda.
        this.imagenesModal = (res ?? []).filter(i => !!i.urlImagen);
        this.cargandoImagenes = false;
      },
      error: () => { this.cargandoImagenes = false; this.errorImagenesModal = true; }
    });
  }

  reintentarImagenesModal(): void {
    if (this.varianteModal) this.abrirDetallePremio(this.varianteModal);
  }

  /**
   * Foto que no baja del micro: se saca del carrusel en vez de dejar el icono de imagen rota.
   * El navegador ya sabe cual no cargo, asi que el descarte sale gratis aca. Si se caen todas
   * queda el mensaje de "no tiene imagenes cargadas".
   */
  fotoRotaModal(url: string | null | undefined): void {
    if (!url) return;
    const i = this.imagenesModal.findIndex(img => img.urlImagen === url);
    if (i < 0) return;
    this.imagenesModal.splice(i, 1);
    if (this.imagenIndex >= this.imagenesModal.length) {
      this.imagenIndex = Math.max(0, this.imagenesModal.length - 1);
    }
  }

  cerrarDetallePremio(): void {
    this.varianteModal = null;
    this.imagenesModal = [];
    this.errorImagenesModal = false;
  }

  imagenAnterior(): void {
    if (!this.imagenesModal.length) return;
    this.imagenIndex = (this.imagenIndex - 1 + this.imagenesModal.length) % this.imagenesModal.length;
  }

  imagenSiguiente(): void {
    if (!this.imagenesModal.length) return;
    this.imagenIndex = (this.imagenIndex + 1) % this.imagenesModal.length;
  }

  // ── Participantes ──────────────────────────────────────────────────

  private cargarConcursantes(): void {
    if (!this.rifaSeleccionada?.id) return;
    this.cargandoConcursantes = true;
    this.rifaService.getConcursantesPorRifa(this.rifaSeleccionada.id).subscribe({
      next: res => { this.concursantes = res; this.cargandoConcursantes = false; },
      error: () => { this.cargandoConcursantes = false; }
    });
  }

  get concursantesFiltrados(): IConcursante[] {
    return this.filtrarConcursantes(this.filtroNombre);
  }

  private filtrarConcursantes(texto: string): IConcursante[] {
    const termino = texto.trim().toLowerCase();
    if (!termino) return this.concursantes;
    return this.concursantes.filter(c =>
      `${c.nombre} ${c.apellidoPaterno ?? ''}`.toLowerCase().includes(termino)
    );
  }

  /**
   * El buscador y el participante elegido van juntos: buscador vacío = nadie elegido. Elegir a
   * alguien pone su nombre en el buscador. "Nuevo" solo se usa con el buscador vacío, y vaciarlo
   * (a mano o con Limpiar) limpia todo sin tocar la base. Antes, borrar el texto no soltaba a
   * nadie y "Nuevo" se quedaba bloqueado hasta recargar la pantalla.
   */
  get nuevoBloqueado(): boolean {
    return !!this.filtroNombre.trim() || !!this.concursanteSeleccionado || !!this.participanteEditandoId;
  }

  get hayAlgoQueLimpiar(): boolean {
    return !!(this.filtroNombre.trim() || this.concursanteSeleccionado || this.mostrarFormParticipante);
  }

  cambioFiltroNombre(texto: string): void {
    this.mostrarListaParticipantes = true;
    if (!texto.trim()) this.limpiarParticipantes();
  }

  /** Vacía el buscador y suelta al participante elegido. No borra nada de la base. */
  limpiarParticipantes(): void {
    this.filtroNombre = '';
    this.cancelarFormParticipante();
    if (this.concursanteSeleccionado) this.cerrarParticipante();
    this.mostrarListaParticipantes = true;
  }

  abrirFormParticipante(): void {
    if (this.nuevoBloqueado) return;
    this.mostrarListaParticipantes = false;
    this.participanteEditandoId = null;
    this.nuevoNombre = ''; this.nuevoApellido = ''; this.nuevoTelefono = '';
    this.mostrarFormParticipante = true;
  }

  /** Faltaba por completo: solo se podía eliminar al participante, así que corregir
   *  un nombre mal escrito significaba borrarlo y perder sus boletos. */
  editarParticipante(c: IConcursante, evento?: Event): void {
    evento?.stopPropagation();
    if (!c.id) return;
    if (!this.filtroNombre.trim()) this.filtroNombre = this.nombreCompleto(c);
    this.participanteEditandoId = c.id;
    this.nuevoNombre = c.nombre ?? '';
    this.nuevoApellido = c.apellidoPaterno ?? '';
    this.nuevoTelefono = c.telefono ?? '';
    this.mostrarFormParticipante = true;
  }

  cancelarFormParticipante(): void {
    this.mostrarFormParticipante = false;
    this.participanteEditandoId = null;
    this.nuevoNombre = ''; this.nuevoApellido = ''; this.nuevoTelefono = '';
  }

  guardarParticipante(): void {
    if (!this.rifaSeleccionada?.id || this.guardandoParticipante) return;
    if (!this.nuevoNombre.trim()) {
      this.avisar('Falta el nombre', 'El nombre del participante es obligatorio.');
      return;
    }
    this.guardandoParticipante = true;

    if (this.participanteEditandoId) {
      const id = this.participanteEditandoId;
      this.rifaService.actualizarConcursante(id, {
        nombre: this.nuevoNombre.trim(),
        apellidoPaterno: this.nuevoApellido.trim(),
        telefono: this.nuevoTelefono.trim()
      }).subscribe({
        next: res => {
          this.guardandoParticipante = false;
          const idx = this.concursantes.findIndex(c => c.id === id);
          const actualizado = idx >= 0 ? { ...this.concursantes[idx], ...res } : res;
          if (idx >= 0) this.concursantes[idx] = actualizado;
          this.cancelarFormParticipante();
          // Se queda abierto el panel de boletos de esa persona, igual que al darla de
          // alta. Al lápiz de editar se le corta el clic de la fila (stopPropagation), así
          // que si se entraba a editar sin haber seleccionado antes al participante, al
          // guardar no quedaba nadie seleccionado y no aparecía dónde registrarle boletos.
          this.seleccionarConcursante(actualizado);
        },
        error: err => { this.guardandoParticipante = false; this.error('No se pudo guardar el participante', err); }
      });
      return;
    }

    this.rifaService.registrarConcursante({
      nombre: this.nuevoNombre.trim(),
      apellidoPaterno: this.nuevoApellido.trim(),
      telefono: this.nuevoTelefono.trim(),
      palabraClave: 'PLATAFORMAS',
      ordenDesde: 1,
      // Arranca en 0: aquí los boletos se ganan uno por uno con cada acción,
      // no se regala uno de entrada como en la rifa por compras.
      boletosBase: 0,
      boletos: 0,
      configurarRifa: { id: this.rifaSeleccionada.id }
    }).subscribe({
      next: res => {
        this.guardandoParticipante = false;
        this.concursantes = [...this.concursantes, res];
        this.cancelarFormParticipante();
        this.seleccionarConcursante(res);
        // Lo siguiente siempre es cargarle sus boletos: se abre el alta con él ya elegido.
        if (this.puedeCargarAgrupado) this.abrirFormGrupo();
      },
      error: err => { this.guardandoParticipante = false; this.error('No se pudo registrar al participante', err); }
    });
  }

  eliminarParticipante(c: IConcursante, evento?: Event): void {
    evento?.stopPropagation();
    if (!c.id) return;
    Swal.fire({
      icon: 'warning',
      title: `¿Eliminar a ${this.nombreCompleto(c)}?`,
      text: 'Se pierden también todos sus boletos de esta rifa.',
      showCancelButton: true, confirmButtonText: 'Eliminar', cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed || !c.id) return;
      this.rifaService.eliminarConcursante(c.id).subscribe({
        next: () => {
          this.concursantes = this.concursantes.filter(x => x.id !== c.id);
          if (this.concursanteSeleccionado?.id === c.id) this.cerrarParticipante();
          this.cargarGrupos();
          // Si se eliminó justo al que estaba abierto en el formulario, este deja de
          // apuntar a un id que ya no existe y se queda con lo escrito, pero como alta
          // nueva: darle "Guardar" lo vuelve a registrar. Antes seguía en modo edición y
          // el back respondía "Concursante no encontrado".
          if (this.participanteEditandoId === c.id) this.participanteEditandoId = null;
        },
        error: err => this.error('No se pudo eliminar al participante', err)
      });
    });
  }

  seleccionarConcursante(c: IConcursante): void {
    if (this.concursanteSeleccionado?.id !== c.id) this.cerrarEdicionesEnCurso();
    this.concursanteSeleccionado = c;
    if (!this.filtroNombre.trim()) this.filtroNombre = this.nombreCompleto(c);
    this.mostrarListaParticipantes = false;
  }

  cerrarParticipante(): void {
    this.cerrarEdicionesEnCurso();
    this.concursanteSeleccionado = null;
    this.mostrarListaParticipantes = true;
  }

  /** Sus perfiles (uno por red), cada uno con sus publicaciones y boletos. */
  get gruposDelParticipante(): IGrupoBoletosPerfil[] {
    const id = this.concursanteSeleccionado?.id;
    return id == null ? [] : this.grupos.filter(g => g.concursanteId === id);
  }

  /** Los íconos de sus redes, para distinguir a dos con el mismo nombre en redes distintas. */
  redesDe(c: IConcursante): string {
    const redes = new Set(this.grupos.filter(g => g.concursanteId === c.id).map(g => this.iconoPlataforma(g.plataforma)));
    return [...redes].join(' ');
  }

  /** Se cuenta desde los boletos cargados, que es lo que entra al sorteo. */
  boletosDe(c: IConcursante): number {
    return this.grupos
      .filter(g => g.concursanteId === c.id)
      .reduce((t, g) => t + (g.totalBoletos ?? 0), 0);
  }

  /** Links pegados sin https:// abrían como ruta de la propia app. */
  linkExterno(url?: string | null): string {
    const limpia = (url ?? '').trim();
    return /^https?:\/\//i.test(limpia) ? limpia : `https://${limpia}`;
  }

  private calcularRangoFecha(rifa: IConfigurarRifa): void {
    if (rifa.fechaInicioBoletos && rifa.fechaFinBoletos) {
      this.fechaMin = rifa.fechaInicioBoletos;
      this.fechaMax = rifa.fechaFinBoletos;
    } else {
      const hoy = new Date();
      this.fechaMin = this.aIso(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
      this.fechaMax = this.aIso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0));
    }
  }

  iconoPlataforma(p?: string | null): string {
    return this.plataformas.find(x => x.valor === p)?.icono ?? '🎟️';
  }

  // ── Navegación entre pasos ─────────────────────────────────────────
  // Cada bloqueo dice exactamente QUÉ falta y ofrece el arreglo, en vez de solo no
  // hacer nada o -- peor -- dejar pasar y fallar más adelante.

  /**
   * Suma de boletos de todos los participantes de la rifa. 0 = no se puede sortear.
   *
   * Se cuenta desde los boletos cargados (los grupos), igual que `boletosDe` y que el sorteo.
   * Antes sumaba `concursante.boletos`, un contador viejo que la carga agrupada de boletos
   * no actualiza: una rifa con 83 boletos cargados decía "Nadie tiene boletos" y no dejaba
   * entrar a la ruleta (hotfix 2026-12-14, rifa #7).
   */
  get totalDeBoletos(): number {
    return this.totalBoletosRifa;
  }

  irAPaso(paso: PasoPlataformas): void {
    if (paso === 'boletos') {
      if (!this.rangoConfigurado) {
        Swal.fire({
          icon: 'warning',
          title: 'Primero guarda las fechas',
          text: 'Esta rifa todavía no tiene guardado el periodo en el que se aceptan boletos. Sin eso no se puede registrar ninguno.',
          confirmButtonText: 'Ir a las fechas'
        }).then(() => { this.paso = 'configurar'; });
        return;
      }
      if (this.hayCambiosSinGuardar) {
        Swal.fire({
          icon: 'warning',
          title: 'Tienes cambios sin guardar',
          text: 'Cambiaste las fechas pero no las guardaste. Si sigues, los boletos se van a validar contra las fechas anteriores.',
          showCancelButton: true,
          confirmButtonText: 'Guardar y seguir',
          cancelButtonText: 'Volver a las fechas'
        }).then(r => {
          if (r.isConfirmed) this.guardarYContinuar();
          else this.paso = 'configurar';
        });
        return;
      }
    }

    if (paso === 'ruleta') {
      if (!this.variantesRifa.length) {
        Swal.fire({
          icon: 'warning',
          title: 'Falta el premio',
          text: 'Agrega al menos un premio antes de girar la ruleta.',
          confirmButtonText: 'Ir a los premios'
        }).then(() => { this.paso = 'configurar'; });
        return;
      }
      if (!this.concursantes.length) {
        Swal.fire({
          icon: 'warning',
          title: 'No hay participantes',
          text: 'Registra al menos un participante con boletos antes de girar.',
          confirmButtonText: 'Ir a los boletos'
        }).then(() => { this.paso = 'boletos'; });
        return;
      }
      // Tener participantes no basta: el sorteo reparte BOLETOS, así que con todos en cero no
      // hay de dónde sacar ganador y la ruleta se quedaba girando en vacío.
      // Mientras los boletos se están cargando el total vale 0: no se bloquea por eso.
      if (!this.cargandoGrupos && !this.totalDeBoletos) {
        Swal.fire({
          icon: 'warning',
          title: 'Nadie tiene boletos',
          html: 'Hay ' + this.concursantes.length + ' participante(s) registrado(s), pero ninguno '
              + 'tiene boletos. Entra a un participante y registra al menos un boleto antes de girar.',
          confirmButtonText: 'Ir a los boletos'
        }).then(() => { this.paso = 'boletos'; });
        return;
      }
      this.cargarEstadoRuleta();
    }

    this.paso = paso;
  }

  private guardarYContinuar(): void {
    if (!this.rifaSeleccionada?.id) return;
    const problema = this.problemaConLasFechas();
    if (problema) { this.avisar('Revisa las fechas', problema); this.paso = 'configurar'; return; }

    this.guardandoRango = true;
    this.rifaService.actualizarConfiguracion(this.rifaSeleccionada.id, {
      fechaHoraLimite: this.fechaHoraLimiteArmada(),
      fechaInicioBoletos: this.configFechaInicio,
      fechaFinBoletos: this.configFechaFin,
      descripcion: this.configNombre.trim()
    }).subscribe({
      next: res => {
        this.guardandoRango = false;
        this.aplicarRifaActualizada(res);
        this.paso = 'boletos';
      },
      error: err => {
        this.guardandoRango = false;
        this.paso = 'configurar';
        this.error('No se pudo guardar el rango', err);
      }
    });
  }

  // ── Ruleta ─────────────────────────────────────────────────────────

  cargarEstadoRuleta(): void {
    if (!this.rifaSeleccionada?.id) return;
    this.cargandoRuleta = true;
    this.rifaService.getEstadoPlataformas(this.rifaSeleccionada.id).subscribe({
      next: est => {
        this.cargandoRuleta = false;
        this.boletosEnJuego = est.boletosEnJuego ?? [];
        this.boletosDescartados = est.boletosDescartados ?? [];
        // Los números se reparten sobre TODOS los participantes, descartados incluidos: así
        // el número de cada quien no se recorre cuando alguien sale de la ruleta.
        this.numeros = numerosDeParticipantes(
          [...this.boletosEnJuego, ...this.boletosDescartados].map(b => b.concursanteId)
        );
        this.gruposEnJuego = this.agrupar(this.boletosEnJuego);
        this.gruposDescartados = this.agrupar(this.boletosDescartados);
        this.varianteActual = est.varianteActual;
        this.varianteNumeroActual = est.varianteNumeroActual;
        this.totalVariantes = est.totalVariantes;
        this.giroActual = est.giroActual;
        this.giroGanador = est.giroGanador;
        this.rifaTerminada = est.rifaTerminada;
        setTimeout(() => this.generarRuleta(), 150);
      },
      error: err => { this.cargandoRuleta = false; this.error('No se pudo cargar el estado de la rifa', err); }
    });
  }

  private agrupar(boletos: IBoletoRifaDto[]): IGrupoBoletos[] {
    const mapa = new Map<number, IGrupoBoletos>();
    boletos.forEach(b => {
      let g = mapa.get(b.concursanteId);
      if (!g) {
        g = { concursanteId: b.concursanteId, nombreCompleto: b.nombreCompleto, boletos: [], expandido: false };
        mapa.set(b.concursanteId, g);
      }
      g.boletos.push(b);
    });
    return Array.from(mapa.values()).sort((a, b) => b.boletos.length - a.boletos.length);
  }

  verDetalle(concursanteId: number): void {
    const todos = [...this.boletosEnJuego, ...this.boletosDescartados]
      .filter(b => b.concursanteId === concursanteId);
    if (!todos.length) return;
    this.detalleGrupo = {
      concursanteId,
      nombreCompleto: todos[0].nombreCompleto,
      boletos: todos,
      expandido: true
    };
  }

  cerrarDetalle(): void { this.detalleGrupo = null; }

  numeroDe(concursanteId: number): number { return this.numeros.get(concursanteId) ?? 0; }

  colorDe(concursanteId: number): string { return colorRuleta(this.numeroDe(concursanteId)); }

  /**
   * Al girar la pantalla o cambiar de tamaño la ventana hay que recalcular: la ruleta que
   * cabía en vertical no es la misma que cabe en horizontal. Se salta durante el giro para
   * no cortar la animación a media vuelta.
   */
  @HostListener('window:resize')
  alRedimensionar(): void {
    if (this.sorteando) return;
    this.generarRuleta();
  }

  private generarRuleta(): void {
    this.chart?.destroy();
    if (!this.boletosEnJuego.length || !this.ruletaCanvas) return;

    // Un slot por boleto: quien tiene más boletos ocupa más rebanadas, que es
    // exactamente su probabilidad de salir.
    this.ruletaSlots = revolverRuleta(this.boletosEnJuego, this.rifaSeleccionada?.id, b => b.id);
    this.medidas = medidasRuleta(this.ruletaSlots.length, window.innerWidth);
    const backgroundColor = this.ruletaSlots.map(b => this.colorDe(b.concursanteId));

    aplicarLadoRuleta(this.ruletaCanvas.nativeElement, this.medidas);

    this.chart = new Chart(this.ruletaCanvas.nativeElement, {
      type: 'pie',
      data: {
        // En la rebanada va el número del participante, no su nombre: el nombre completo
        // no cabe en cuanto hay más de un puñado de boletos. El nombre se lee en las tablas
        // de abajo, que traen el mismo número y el mismo color.
        labels: this.ruletaSlots.map(b => String(this.numeroDe(b.concursanteId))),
        datasets: [{ data: Array(this.ruletaSlots.length).fill(1), backgroundColor, borderWidth: 1 }]
      },
      options: {
        responsive: true,
        animation: false,
        onClick: (_evt, elementos) => {
          if (!elementos.length) return;
          const slot = this.ruletaSlots[elementos[0].index];
          if (slot) this.verDetalle(slot.concursanteId);
        },
        plugins: {
          legend: { display: false },
          // Los números los pinta numerosEnRuleta, acostados sobre su rebanada.
          datalabels: { display: false }
        }
      },
      plugins: [numerosEnRuleta(this.medidas)]
    });
  }

  sortear(): void {
    if (!this.rifaSeleccionada?.id || this.sorteando || !this.boletosEnJuego.length) return;
    this.sorteando = true;
    this.descartadoActual = null;

    this.rifaService.sortearPlataformas(this.rifaSeleccionada.id).subscribe({
      next: resultado => {
        const idx = this.ruletaSlots.findIndex(b => b.id === resultado.boleto.id);
        setTimeout(() => {
          this.girarAnimacionHacia(idx >= 0 ? idx : 0, () => {
            this.sorteando = false;
            if (resultado.esGanador) {
              this.ganadorActual = resultado;
              this.lanzarConfetti();
              this.paso = 'ganador';
              this.cargarEstadoRuleta();
            } else {
              this.descartadoActual = resultado.boleto;
              setTimeout(() => {
                this.descartadoActual = null;
                this.cargarEstadoRuleta();
              }, 2500);
            }
          });
        }, 100);
      },
      error: err => { this.sorteando = false; this.error('No se pudo realizar el sorteo', err); }
    });
  }

  private girarAnimacionHacia(index: number, onComplete: () => void): void {
    const canvas = this.ruletaCanvas?.nativeElement;
    if (!canvas) { onComplete(); return; }
    const segmentAngle = 360 / (this.ruletaSlots.length || 1);
    const finalRotation = 10 * 360 + (360 - (index * segmentAngle + segmentAngle / 2));
    canvas.style.transition = 'none';
    canvas.style.transform = 'rotate(0deg)';
    setTimeout(() => {
      canvas.style.transition = `transform ${this.DURACION_ANIMACION_MS}ms cubic-bezier(0.17,0.67,0.12,0.99)`;
      canvas.style.transform = `rotate(${finalRotation}deg)`;
      setTimeout(onComplete, this.DURACION_ANIMACION_MS + 100);
    }, 50);
  }

  reiniciar(): void {
    if (!this.rifaSeleccionada?.id) return;
    if (this.esRealYaSorteada) { this.avisarRifaYaSorteadaEnReal(); return; }
    Swal.fire({
      icon: 'question',
      title: '¿Reiniciar la rifa?',
      text: 'Todos los boletos vuelven a estar en juego y se borran los giros.',
      showCancelButton: true, confirmButtonText: 'Reiniciar', cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed || !this.rifaSeleccionada?.id) return;
      this.rifaService.reiniciarPlataformas(this.rifaSeleccionada.id).subscribe({
        next: () => {
          this.ganadorActual = null;
          this.descartadoActual = null;
          this.paso = 'ruleta';
          this.cargarEstadoRuleta();
        },
        error: err => this.errorAlReiniciar('No se pudo reiniciar', err)
      });
    });
  }

  private lanzarConfetti(): void {
    const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff922b', '#cc5de8', '#f06595'];
    this.confettiPieces = Array.from({ length: 100 }, () => ({
      left: `${Math.random() * 100}%`,
      color: colors[Math.floor(Math.random() * colors.length)],
      delay: `${(Math.random() * 1.5).toFixed(2)}s`,
      duration: `${(2.5 + Math.random() * 2).toFixed(2)}s`,
      size: `${8 + Math.floor(Math.random() * 8)}px`
    }));
    setTimeout(() => { this.confettiPieces = []; }, 6000);
  }

  /**
   * Las ligas de lo que hizo la persona (el like, el comentario, lo que compartió). Las
   * participaciones cargadas por perfil la guardan en urlSeguimiento; las de antes, en
   * urlsCompartido. Hay que leer las dos o la mitad de los boletos sale "sin liga".
   */
  ligasDeParticipacion(b?: IBoletoRifaDto | null): string[] {
    if (!b) return [];
    const todas = [b.urlSeguimiento, ...(b.urlsCompartido ?? [])]
      .map(u => (u ?? '').trim())
      .filter(u => !!u);
    return [...new Set(todas)];
  }

  etiquetaBoleto(b: IBoletoRifaDto): string {
    const partes = [b.plataforma, b.motivo].filter(p => !!p);
    return partes.length ? partes.join(' · ') : 'Sin detalle';
  }

  nombreCompleto(c?: { nombre?: string; apellidoPaterno?: string } | null): string {
    if (!c) return '';
    return [c.nombre, c.apellidoPaterno].filter(p => !!p).join(' ');
  }

  /** El nombre va primero: es lo que el dueño usa para distinguirlas. Sin nombre queda
   *  "Rifa #id" como antes. */
  etiquetaRifa(r: IConfigurarRifa): string {
    const nombre = r.descripcion?.trim() ? `${r.descripcion.trim()} · #${r.id}` : `Rifa #${r.id}`;
    const rango = r.fechaInicioBoletos ? ` · ${r.fechaInicioBoletos} a ${r.fechaFinBoletos}` : '';
    const estado = r.activa ? '' : ' · cerrada';
    return `${nombre}${rango}${estado}`;
  }

  // ════════════════════════════════════════════════════════════════════════════════
  //  Boletos agrupados por perfil (2026-09-22)
  //
  //  Resuelve los dos problemas de esta pantalla:
  //   1. Había que bajar hasta el final de la lista para agregar uno y volver a subir →
  //      los renglones arrancan COLAPSADOS y el alta queda siempre arriba.
  //   2. Cada participación obligaba a recargar nombre, plataforma y perfil → ahora la
  //      cabecera se carga una vez y se suman participaciones.
  //
  //  ⚠️ El sorteo NO cambia: por debajo sigue habiendo una fila por participación.
  // ════════════════════════════════════════════════════════════════════════════════

  grupos: IGrupoBoletosPerfil[] = [];
  cargandoGrupos = false;

  get puedeCargarAgrupado(): boolean {
    return this.authService.tieneAccion('rifas/boletos', 'cargar-boletos-agrupado');
  }

  /** Agregar y editar un boleto van con el mismo permiso: ninguno cambia la cabecera. */
  get puedeAgregarParticipacion(): boolean {
    return this.authService.tieneAccion('rifas/boletos', 'agregar-participacion');
  }

  get puedeQuitarParticipacion(): boolean {
    return this.authService.tieneAccion('rifas/boletos', 'quitar-participacion');
  }

  /** El total de boletos de toda la rifa, sumando los grupos. */
  get totalBoletosRifa(): number {
    return this.grupos.reduce((t, g) => t + (g.totalBoletos ?? 0), 0);
  }

  cargarGrupos(): void {
    const rifaId = this.rifaSeleccionada?.id;
    if (!rifaId) { this.grupos = []; return; }

    this.cargandoGrupos = true;
    this.rifaService.getBoletosAgrupados(rifaId).subscribe({
      next: gs => {
        // Colapsados a propósito: con muchos participantes, expandidos obligan a hacer scroll.
        // Los que ya estaban abiertos se quedan abiertos al recargar.
        const abiertos = new Set(this.grupos.filter(g => g.expandido).map(g => this.claveGrupo(g)));
        this.grupos = (gs ?? []).map(g => ({
          ...g,
          expandido: abiertos.has(this.claveGrupo(g)),
          filas: filasPorPublicacion(g.participaciones)
        }));
        this.cargandoGrupos = false;
      },
      error: () => { this.grupos = []; this.cargandoGrupos = false; }
    });
  }

  claveGrupo(g: IGrupoBoletosPerfil): string {
    return `${g.concursanteId}#${g.plataforma}|${normalizarUrl(g.urlPerfil)}`;
  }

  seguirGrupo(_: number, g: IGrupoBoletosPerfil): string { return `${g.concursanteId}#${g.plataforma}|${normalizarUrl(g.urlPerfil)}`; }

  seguirFila(_: number, f: IFilaBoleto): number { return f.boletoId; }

  etiquetaPlataforma(p?: string | null): string {
    return this.plataformas.find(x => x.valor === p)?.etiqueta ?? (p ?? '');
  }

  alternarGrupo(g: IGrupoBoletosPerfil): void {
    g.expandido = !g.expandido;
  }

  colapsarTodos(): void {
    this.grupos.forEach(g => g.expandido = false);
  }

  /** Desde la lista general: abre al participante arriba, que es donde se edita. */
  abrirParticipanteDelGrupo(g: IGrupoBoletosPerfil): void {
    const c = this.concursantes.find(x => x.id === g.concursanteId);
    if (!c) return;
    this.seleccionarConcursante(c);
    setTimeout(() => document.getElementById('bpDetalle')?.scrollIntoView({ block: 'start' }));
  }

  /** Limpia lo que estaba a medio escribir al cambiar de participante. */
  private cerrarEdicionesEnCurso(): void {
    this.mostrarFormGrupo = false;
    this.cancelarNuevaFila();
    this.cancelarEdicionFila();
  }

  // ── Agregar otra red social (cabecera: red + perfil, y sus primeras filas) ─────────

  mostrarFormGrupo   = false;
  grupoPlataforma: PlataformaBoleto | '' = '';
  grupoUrlPerfil     = '';
  /** Cada renglón es un boleto. Arranca con uno para que no haya que apretar "+" primero. */
  grupoParticipaciones: INuevaParticipacion[] = [{ urlParticipacion: '', motivo: '', modo: 'UNICA', cantidad: 1 }];
  guardandoGrupo     = false;

  abrirFormGrupo(): void {
    if (!this.concursanteSeleccionado?.id) return;
    this.cancelarNuevaFila();
    this.cancelarEdicionFila();
    this.grupoPlataforma      = '';
    this.grupoUrlPerfil       = '';
    this.grupoParticipaciones = [{ urlParticipacion: '', motivo: '', modo: 'UNICA', cantidad: 1 }];
    this.mostrarFormGrupo     = true;
  }

  cerrarFormGrupo(): void {
    this.mostrarFormGrupo = false;
  }

  agregarRenglonParticipacion(): void {
    // La fila nueva arranca con la URL de la anterior: lo común es otra acción en la misma
    // publicación (compartió y además comentó). Si es otra publicación, se reemplaza.
    const anterior = this.grupoParticipaciones[this.grupoParticipaciones.length - 1];
    const url = (anterior?.urlParticipacion ?? '').trim();
    this.grupoParticipaciones.push({ urlParticipacion: url, motivo: '', modo: url ? 'REPETIDA_PERMITIDA' : 'UNICA', cantidad: 1 });
  }

  quitarRenglonParticipacion(i: number): void {
    this.grupoParticipaciones.splice(i, 1);
    if (this.grupoParticipaciones.length === 0) {
      this.grupoParticipaciones.push({ urlParticipacion: '', motivo: '', modo: 'UNICA', cantidad: 1 });
    }
  }

  /** Si la URL ya está en una fila de arriba, se sugiere "Se repite"; si no, "Única". */
  sugerirModoEnRenglon(i: number): void {
    const fila = this.grupoParticipaciones[i];
    const clave = normalizarUrl(fila.urlParticipacion);
    const yaEstaArriba = !!clave && this.grupoParticipaciones
      .slice(0, i)
      .some(p => normalizarUrl(p.urlParticipacion) === clave);
    fila.modo = yaEstaArriba ? 'REPETIDA_PERMITIDA' : 'UNICA';
  }

  /** Cuántos boletos va a sumar este alta: los de cada renglón con URL (un número inválido cuenta 1). */
  get boletosDelFormulario(): number {
    return this.grupoParticipaciones
      .filter(p => (p.urlParticipacion ?? '').trim())
      .reduce((total, p) => total + (this.esCantidadValida(p.cantidad) ? Number(p.cantidad) : 1), 0);
  }

  private esCantidadValida(cantidad: number | null | undefined): boolean {
    const numero = Number(cantidad ?? 1);
    return Number.isInteger(numero) && numero >= 1 && numero <= MAXIMO_BOLETOS_DE_UNA_VEZ;
  }

  guardarGrupo(): void {
    const rifaId = this.rifaSeleccionada?.id;
    const concursanteId = this.concursanteSeleccionado?.id;
    if (!rifaId || !concursanteId || this.guardandoGrupo) return;

    if (!this.grupoPlataforma)         { this.avisar('Falta la red social', 'Elige en qué red participó.'); return; }
    if (!this.grupoUrlPerfil.trim())   { this.avisar('Falta el perfil', 'Pon el link del perfil del cliente en esa red.'); return; }
    if (this.boletosDelFormulario === 0) {
      this.avisar('No hay publicaciones',
        'Sin publicación no hay boleto. Agrega al menos la URL de una publicación donde participó.');
      return;
    }
    const sinQueHizo = this.grupoParticipaciones.findIndex(p =>
      (p.urlParticipacion ?? '').trim() && !(p.motivo ?? '').trim());
    if (sinQueHizo >= 0) {
      this.avisar('Falta qué hizo', `Escribe qué hizo en el boleto ${sinQueHizo + 1} (compartió, comentó…).`);
      return;
    }
    const conCantidadMala = this.grupoParticipaciones.findIndex(p =>
      (p.urlParticipacion ?? '').trim() && !this.esCantidadValida(p.cantidad));
    if (conCantidadMala >= 0) {
      this.avisar('Revisa cuántos boletos',
        `En el renglón ${conCantidadMala + 1} pon un número de 1 a ${MAXIMO_BOLETOS_DE_UNA_VEZ}.`);
      return;
    }
    const boletosQueSeSuman = this.boletosDelFormulario;

    this.guardandoGrupo = true;
    this.rifaService.cargarBoletosAgrupados(rifaId, {
      concursanteId,
      plataforma:      this.grupoPlataforma as PlataformaBoleto,
      urlPerfil:       this.grupoUrlPerfil.trim(),
      participaciones: this.grupoParticipaciones
        .filter(p => (p.urlParticipacion ?? '').trim())
        .map(p => ({
          urlParticipacion: p.urlParticipacion.trim(),
          motivo:           (p.motivo ?? '').trim() || null,
          modo:             p.modo ?? 'UNICA',
          cantidad:         Number(p.cantidad ?? 1)
        }))
    }).subscribe({
      next: () => {
        this.guardandoGrupo   = false;
        this.mostrarFormGrupo = false;
        this.avisarOk('Boletos cargados', `Se sumaron ${boletosQueSeSuman} boleto(s).`);
        this.cargarGrupos();
      },
      error: err => {
        this.guardandoGrupo = false;
        this.manejarErrorParticipacion(err, () => this.reintentarAltaComoRepetida(rifaId));
      }
    });
  }

  /**
   * "Sí, cargarla" de un 409 en el alta: las publicaciones que ese perfil ya tenía (o que vienen
   * dos veces en este mismo alta) pasan a "se repite" y se reenvía. Sin marcarlas, el reintento
   * mandaba lo mismo y el 409 volvía a salir sin fin.
   */
  private reintentarAltaComoRepetida(rifaId: number): void {
    this.rifaService.getBoletosAgrupados(rifaId).subscribe({
      next: gs => {
        const perfil = normalizarUrl(this.grupoUrlPerfil);
        const yaCargadas = new Set((gs ?? [])
          .filter(g => g.plataforma === this.grupoPlataforma && normalizarUrl(g.urlPerfil) === perfil)
          .flatMap(g => g.participaciones.map(p => normalizarUrl(p.urlParticipacion))));
        for (const p of this.grupoParticipaciones) {
          const clave = normalizarUrl(p.urlParticipacion);
          if (!clave) continue;
          if (yaCargadas.has(clave)) p.modo = 'REPETIDA_PERMITIDA';
          yaCargadas.add(clave);
        }
        this.guardarGrupo();
      },
      error: err => this.error('No se pudo revisar lo que ya estaba cargado', err)
    });
  }

  // ── Agregar un boleto en una red que ya tiene (fila en línea, debajo de las anteriores) ──

  /** `claveGrupo` de la red donde está abierta la fila nueva; null = ninguna. */
  agregandoEnGrupo: string | null = null;
  nuevaFila: INuevaParticipacion = { urlParticipacion: '', motivo: '', modo: 'UNICA', cantidad: 1 };
  guardandoFila = false;

  abrirNuevaFila(g: IGrupoBoletosPerfil): void {
    this.cancelarEdicionFila();
    this.mostrarFormGrupo = false;
    this.agregandoEnGrupo = this.claveGrupo(g);
    this.nuevaFila = { urlParticipacion: '', motivo: '', modo: 'UNICA', cantidad: 1 };
  }

  cancelarNuevaFila(): void {
    this.agregandoEnGrupo = null;
  }

  /** Si esa red ya tiene la publicación, se sugiere "Se repite"; si no, "Única". */
  sugerirModoNuevaFila(g: IGrupoBoletosPerfil): void {
    const clave = normalizarUrl(this.nuevaFila.urlParticipacion);
    const yaLaTiene = !!clave && (g.participaciones ?? []).some(p => normalizarUrl(p.urlParticipacion) === clave);
    this.nuevaFila.modo = yaLaTiene ? 'REPETIDA_PERMITIDA' : 'UNICA';
  }

  guardarNuevaFila(g: IGrupoBoletosPerfil): void {
    const url = (this.nuevaFila.urlParticipacion ?? '').trim();
    const motivo = (this.nuevaFila.motivo ?? '').trim();
    if (!url)    { this.avisar('Falta la publicación', 'Pega la URL de la publicación.'); return; }
    if (!motivo) { this.avisar('Falta qué hizo', 'Escribe qué hizo (compartió, comentó…).'); return; }
    const cantidad = Number(this.nuevaFila.cantidad ?? 1);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAXIMO_BOLETOS_DE_UNA_VEZ) {
      this.avisar('Revisa cuántos boletos', `Pon un número de 1 a ${MAXIMO_BOLETOS_DE_UNA_VEZ}.`);
      return;
    }
    this.enviarNuevaFila(g, { urlParticipacion: url, motivo, modo: this.nuevaFila.modo ?? 'UNICA', cantidad });
  }

  private enviarNuevaFila(g: IGrupoBoletosPerfil, data: INuevaParticipacion): void {
    const rifaId = this.rifaSeleccionada?.id;
    if (!rifaId || this.guardandoFila) return;

    this.guardandoFila = true;
    this.rifaService.agregarParticipacion(rifaId, g.plataforma, g.urlPerfil, data, g.concursanteId).subscribe({
      next: () => {
        this.guardandoFila = false;
        // La fila sigue abierta con la misma URL: lo siguiente suele ser otra acción en la
        // misma publicación. "Qué hizo" se limpia para no duplicar sin querer.
        this.nuevaFila = { urlParticipacion: data.urlParticipacion, motivo: '', modo: 'REPETIDA_PERMITIDA', cantidad: 1 };
        this.cargarGrupos();
      },
      error: err => {
        this.guardandoFila = false;
        this.manejarErrorParticipacion(err, () =>
          this.enviarNuevaFila(g, { ...data, modo: 'REPETIDA_PERMITIDA' }));
      }
    });
  }

  // ── Editar un boleto en su misma fila ───────────────────────────────────────────

  editandoBoletoId: number | null = null;
  edicionFila = { url: '', motivo: '' };
  guardandoEdicion = false;

  editarFila(f: IFilaBoleto): void {
    this.cancelarNuevaFila();
    this.editandoBoletoId = f.boletoId;
    this.edicionFila = { url: f.urlParticipacion ?? '', motivo: f.motivo ?? '' };
  }

  cancelarEdicionFila(): void {
    this.editandoBoletoId = null;
  }

  guardarEdicionFila(f: IFilaBoleto): void {
    const url = this.edicionFila.url.trim();
    const motivo = this.edicionFila.motivo.trim();
    if (!url)    { this.avisar('Falta la publicación', 'La URL de la publicación no puede quedar vacía.'); return; }
    if (!motivo) { this.avisar('Falta qué hizo', 'Escribe qué hizo (compartió, comentó…).'); return; }
    this.enviarEdicion(f.boletoId, { urlParticipacion: url, motivo, modo: 'UNICA' });
  }

  private enviarEdicion(boletoId: number, data: INuevaParticipacion): void {
    const rifaId = this.rifaSeleccionada?.id;
    if (!rifaId || this.guardandoEdicion) return;

    this.guardandoEdicion = true;
    this.rifaService.editarParticipacion(rifaId, boletoId, data).subscribe({
      next: () => {
        this.guardandoEdicion = false;
        this.editandoBoletoId = null;
        this.cargarGrupos();
      },
      error: err => {
        this.guardandoEdicion = false;
        this.manejarErrorParticipacion(err, () =>
          this.enviarEdicion(boletoId, { ...data, modo: 'REPETIDA_PERMITIDA' }));
      }
    });
  }

  /**
   * El **409**: ese mismo perfil ya tiene esa publicación. Otro participante con la misma
   * publicación no da 409 (en un sorteo por publicación todos pegan la misma URL).
   *
   * No es un error: casi siempre es que compartió y además comentó. Si es así, se reenvía
   * con `REPETIDA_PERMITIDA`.
   *
   * ⚠️ Se mira `err.status`, **no** el `code` del body: en los errores el envelope trae
   * `code: 404` sin importar el status real.
   */
  private manejarErrorParticipacion(err: any, reintentarComoRepetida: () => void): void {
    if (err?.status === 409) {
      Swal.fire({
        icon: 'question',
        title: '¿Es otra participación en la misma publicación?',
        text: (err?.error?.mensaje ?? err?.error?.data)
            ?? 'Este perfil ya tiene cargada esa publicación.',
        showCancelButton: true,
        confirmButtonText: 'Sí, cargarla como "se repite"',
        cancelButtonText: 'No, cancelar',
        reverseButtons: true
      }).then(res => { if (res.isConfirmed) reintentarComoRepetida(); });
      return;
    }

    if (err?.status === 403) {
      this.avisar('Sin permiso',
        'Si el permiso ya se dio de alta, cierra sesión y vuelve a entrar: los permisos viajan '
        + 'dentro del token y uno viejo no los trae.');
      return;
    }

    this.error('No se pudo guardar', err);
  }

  // ── Quitar un boleto ────────────────────────────────────────────────────────────

  quitandoBoleto: number | null = null;

  quitarParticipacion(g: IGrupoBoletosPerfil, p: IParticipacion): void {
    const rifaId = this.rifaSeleccionada?.id;
    if (!rifaId || this.quitandoBoleto) return;

    Swal.fire({
      icon: 'warning',
      title: '¿Quitar este boleto?',
      text: 'Le resta un boleto a ' + g.nombreConcursante + '.',
      showCancelButton: true,
      confirmButtonText: 'Quitar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    }).then(res => {
      if (!res.isConfirmed) return;

      this.quitandoBoleto = p.boletoId;
      this.rifaService.quitarParticipacion(rifaId, p.boletoId).subscribe({
        next: () => {
          this.quitandoBoleto = null;
          // La red puede quedar en 0 y eso está bien: el cliente sigue en la rifa por sus
          // otras redes. Se recarga y se dibuja vacía, no se trata como error.
          this.cargarGrupos();
        },
        error: err => {
          this.quitandoBoleto = null;
          this.error('No se pudo quitar el boleto', err);
        }
      });
    });
  }

  // ── Avisos ─────────────────────────────────────────────────────────

  private avisar(title: string, text: string): void {
    Swal.fire({ icon: 'warning', title, text, confirmButtonText: 'Entendido' });
  }

  private avisarOk(title: string, text: string): void {
    Swal.fire({ icon: 'success', title, text, timer: 1800, showConfirmButton: false });
  }

  private error(title: string, err: any): void {
    Swal.fire({
      icon: 'error',
      title,
      text: (err?.error?.mensaje ?? err?.error?.message) ?? 'Intenta de nuevo.'
    });
  }
}
