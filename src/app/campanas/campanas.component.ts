import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, from, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, mergeMap, switchMap, takeUntil, toArray } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { ProductoService } from '../productos/service/producto.service';
import { FletesService, IViaje } from '../fletes/fletes.service';
import { CampanasService, ICampana, ICampanaProducto, IPersonaReporte, IReporteCampana } from './campanas.service';
import { AuthService } from '../auth/auth.service';

/** Una etiqueta HTML o un enlace javascript: (la misma regla que el back y el buscador). */
const ETIQUETA_O_SCRIPT = /<\s*[a-zA-Z!/?]|javascript\s*:/i;
/** Saltos de línea, tabuladores y demás caracteres de control: no van en el nombre. */
const CARACTER_DE_CONTROL = /[\u0000-\u001F\u007F]/;
/** En la descripción sí van saltos de línea y tabuladores; el resto de los caracteres de control no. */
const CARACTER_DE_CONTROL_SIN_SALTOS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
/** La pantalla en Gestión de roles: ✏️ Editar deja crear, cambiar, activar, apagar, duplicar y eliminar. */
const RUTA_DE_LA_PANTALLA = 'productos/campanas';

interface IProductoCatalogo { id: number; nombre: string; codigoBarras: string | null; precioVenta: number; precioRebaja: number; stock: number; categoria: string | null; }

/**
 * Campañas (solo administrador): un evento con nombre y fechas; se eligen los juguetes y se le pone a cada uno su precio de campaña.
 * Esta pantalla solo CONFIGURA: el precio de campaña se aplica en Venta directa en la siguiente entrega. Una sola campaña encendida a la vez.
 * A diferencia de los grupos, un producto puede estar en varias campañas (Reyes, roscas…): solo una está encendida.
 * Todo el color sale de los tokens del diseño (Personalización), de día y de noche.
 */
@Component({
  selector: 'app-campanas',
  templateUrl: './campanas.component.html',
  styleUrls: ['./campanas.component.scss']
})
export class CampanasComponent implements OnInit, OnDestroy {

  campanas: ICampana[] = [];
  cargando = false;
  error: string | null = null;

  /** La campaña que se está creando o editando; null = solo la lista. */
  edicion: ICampana | null = null;
  guardando = false;

  readonly porPagina = 12;
  catalogo: IProductoCatalogo[] = [];
  pagina = 1;
  totalPaginas = 1;
  totalRegistros = 0;
  filtro = '';
  cargandoCatalogo = false;
  errorCatalogo: string | null = null;
  private readonly buscador$ = new Subject<string>();
  /** Cada carga del catálogo pasa por aquí: switchMap descarta la respuesta vieja si llega después de una más nueva (escribir rápido, cambiar de página). */
  private readonly pedirCatalogo$ = new Subject<{ pagina: number; filtro: string; categoria: string }>();
  /** Categorías para elegir los juguetes (solo JUGUETES, o todas). Se cargan una vez; si falla, el selector no se muestra y se ve todo el catálogo. */
  categorias: string[] = [];
  /** Categoría del catálogo; '' = ninguna elegida todavía (el catálogo se ve vacío). */
  categoria = '';
  /** El texto con el que se pidió la última página del catálogo (para no repetir la misma búsqueda). */
  private filtroPedido = '';
  private readonly destroy$ = new Subject<void>();
  /** La campaña a la que se le está aplicando una acción (activar, apagar, duplicar, eliminar): evita el doble clic. */
  ocupadaId: number | null = null;

  /** Buscador de los juguetes que YA están en la campaña (por nombre o código de barras). Solo es una vista: no cambia la lista de la campaña. */
  filtroCampana = '';

  constructor(private readonly svc: CampanasService, private readonly productos: ProductoService, private readonly fletes: FletesService,
              private readonly authService: AuthService) {}

  /** ¿Puede crear, cambiar, activar, apagar, duplicar o eliminar? Admin, o ✏️ Editar de esta pantalla en Gestión de roles. Sin él solo ve la lista. */
  get puedeEditar(): boolean {
    return this.authService.isAdminService || this.authService.tieneEscritura(RUTA_DE_LA_PANTALLA);
  }

  /** El reporte trae datos de contacto de las personas: el back lo deja solo al administrador, así que el botón también. */
  get puedeVerReporte(): boolean {
    return this.authService.isAdminService;
  }

  ngOnInit(): void {
    this.cargar();
    // Sin distinctUntilChanged: al abrir otra campaña el filtro vuelve a '' y escribir lo mismo que antes debe volver a buscar.
    // Se compara contra lo último que se PIDIÓ, no contra lo último que se escribió.
    this.buscador$.pipe(debounceTime(350), takeUntil(this.destroy$)).subscribe(t => { if (t !== this.filtroPedido) this.cargarCatalogo(1); });
    this.pedirCatalogo$.pipe(
      switchMap(({ pagina, filtro, categoria }) =>
        // adminFiltrar: nombre o código de barras + categoría; sin más filtros trae también los productos sin stock o deshabilitados (un juguete puede estar agotado hoy y entrar a la campaña).
        this.productos.adminFiltrar({ nombreOCodigo: filtro || undefined, categoria, stockPrimero: true }, pagina, this.porPagina).pipe(
          map(r => ({ pagina, r, error: null as HttpErrorResponse | null })),
          catchError((e: HttpErrorResponse) => of({ pagina, r: null, error: e })))),
      takeUntil(this.destroy$)
    ).subscribe(({ pagina, r, error }) => {
      this.cargandoCatalogo = false;
      if (error) {
        this.catalogo = [];
        this.totalPaginas = 1;
        this.totalRegistros = 0;
        // El back responde 404 cuando el filtro no encuentra nada: no es un error para el usuario.
        this.errorCatalogo = error.status === 404 ? null : 'No se pudo cargar el catálogo.';
        return;
      }
      this.catalogo = (r?.t ?? []).map(p => ({
        id: p.idProducto, nombre: p.nombre, codigoBarras: p.codigoBarras ?? null, precioVenta: p.precioVenta, precioRebaja: +(p.precioRebaja ?? 0),
        stock: p.stock, categoria: p.palabraClave?.nombre ?? this.categoria
      }));
      this.pagina = r?.pagina ?? pagina;
      this.totalPaginas = Math.max(1, r?.totalPaginas ?? 1);
      this.totalRegistros = r?.totalRegistros ?? this.catalogo.length;
    });
    // El catálogo arranca VACÍO: no se elige ninguna categoría sola; se ve lo de la categoría que se elija.
    this.productos.categoriasAdmin().pipe(catchError(() => of([] as string[])), takeUntil(this.destroy$)).subscribe(cs => this.categorias = cs);
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  private normalizar(t: string): string {
    return (t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  alEscribirEnCampana(texto: string): void {
    this.filtroCampana = texto;
    this.paginaCampana = 1;
  }

  limpiarFiltroCampana(): void {
    this.filtroCampana = '';
    this.paginaCampana = 1;
  }

  /** Los juguetes de la campaña que se ven: todos si no hay texto; si hay, los que coinciden en nombre o que el buscador del catálogo halló por nombre/código de barras. */
  get productosFiltrados(): ICampanaProducto[] {
    const lista = this.ordenados(this.edicion?.productos ?? []);
    const t = this.normalizar(this.filtroCampana);
    if (!t) return lista;
    return lista.filter(p => this.normalizar(p.nombre ?? '').includes(t) || this.normalizar(p.codigoBarras ?? '').includes(t));
  }

  /**
   * Un juguete con el precio de campaña IGUAL al precio de venta no tiene descuento real: se pinta la fila y esos juguetes salen primero para verlos de una vez.
   * El color se calcula en vivo; el ORDEN solo se refresca al abrir la campaña, al agregar un juguete o al terminar de editar un precio (así la fila no se
   * brinca de lugar mientras se escribe).
   */
  private idsSinDescuento = new Set<number>();

  esIgualAVenta(p: ICampanaProducto): boolean {
    return (p.precioVenta ?? 0) > 0 && Number.isFinite(+p.precio) && Math.abs(+p.precio - (p.precioVenta ?? 0)) < 0.005;
  }

  /** Los juguetes con precio de campaña MAYOR al de venta no dejan guardar: salen antes que todos para encontrarlos sin buscar página por página. */
  private idsMasCarosQueVenta = new Set<number>();

  refrescarOrden(): void {
    const productosDeLaCampana = this.edicion?.productos ?? [];
    this.idsSinDescuento = new Set(productosDeLaCampana.filter(p => this.esIgualAVenta(p)).map(p => p.productoId));
    this.idsMasCarosQueVenta = new Set(productosDeLaCampana.filter(p => this.esMayorQueVenta(p)).map(p => p.productoId));
  }

  private ordenados(lista: ICampanaProducto[]): ICampanaProducto[] {
    if (!this.idsSinDescuento.size && !this.idsMasCarosQueVenta.size) return lista;
    const masCaros = lista.filter(p => this.idsMasCarosQueVenta.has(p.productoId));
    const sinDescuento = lista.filter(p => !this.idsMasCarosQueVenta.has(p.productoId) && this.idsSinDescuento.has(p.productoId));
    const resto = lista.filter(p => !this.idsMasCarosQueVenta.has(p.productoId) && !this.idsSinDescuento.has(p.productoId));
    return [...masCaros, ...sinDescuento, ...resto];
  }

  /**
   * El precio de un juguete agotado no se cambia (ya no hay qué vender), salvo que esté más caro que su precio de venta:
   * ese precio no deja guardar la campaña, así que se tiene que poder bajar. Se usa la lista calculada al salir del campo
   * para que la casilla no se bloquee a media escritura.
   */
  precioBloqueado(p: ICampanaProducto): boolean {
    return (p.stock ?? 1) <= 0 && !this.idsMasCarosQueVenta.has(p.productoId);
  }

  get cuantosMasCarosQueVenta(): number { return (this.edicion?.productos ?? []).filter(p => this.esMayorQueVenta(p)).length; }

  get cuantosSinDescuento(): number { return (this.edicion?.productos ?? []).filter(p => this.esIgualAVenta(p)).length; }

  // ── Páginas de los juguetes de la campaña (en el navegador: la lista ya está completa en memoria) ──
  readonly porPaginaCampana = 12;
  paginaCampana = 1;

  get totalPaginasCampana(): number { return Math.max(1, Math.ceil(this.productosFiltrados.length / this.porPaginaCampana)); }
  /** La página que se ve: si se quitaron juguetes y la última página desapareció, se queda en la última que existe. */
  get paginaActualCampana(): number { return Math.min(Math.max(1, this.paginaCampana), this.totalPaginasCampana); }
  get productosDeLaPagina(): ICampanaProducto[] {
    const i = (this.paginaActualCampana - 1) * this.porPaginaCampana;
    return this.productosFiltrados.slice(i, i + this.porPaginaCampana);
  }
  get rangoCampana(): string {
    const n = this.productosFiltrados.length;
    if (!n) return '0';
    const i = (this.paginaActualCampana - 1) * this.porPaginaCampana;
    return `${i + 1}–${Math.min(i + this.porPaginaCampana, n)} de ${n}`;
  }
  irAPaginaCampana(p: number): void { this.paginaCampana = Math.min(Math.max(1, p), this.totalPaginasCampana); }

  /** Qué decir cuando el texto no coincide con ningún juguete de la campaña. */
  get mensajeSinCoincidencias(): string {
    return 'Ningún juguete de la campaña coincide con lo que escribiste.';
  }

  cargar(): void {
    this.cargando = true;
    this.error = null;
    this.svc.listar().subscribe({
      next: c => { this.campanas = c; this.cargando = false; },
      error: e => { this.error = this.mensaje(e, 'No se pudieron cargar las campañas.'); this.cargando = false; }
    });
  }

  // ── Lista ──────────────────────────────────────────────────────────────────

  estado(c: ICampana): string {
    if (!c.activa) return 'Apagada';
    return c.vigente ? 'Vigente' : 'Encendida, fuera de fechas';
  }

  claseEstado(c: ICampana): string {
    return !c.activa ? 'cp-estado--apagada' : c.vigente ? 'cp-estado--ok' : 'cp-estado--fuera';
  }

  fechas(c: ICampana): string { return `${this.fechaLegible(c.fechaInicio)} → ${this.fechaLegible(c.fechaFin)}`; }

  private static readonly MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  /**
   * «2027-01-05» → «5 ene 2027» SIN pasar por Date: `new Date('2027-01-05')` es medianoche UTC y en México (UTC-6) se pintaría el 4 de enero.
   * Las fechas de la campaña son días (LocalDate del back), no instantes.
   */
  fechaLegible(f: string | null | undefined): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f ?? '');
    if (!m) return f ?? '—';
    return `${+m[3]} ${CampanasComponent.MESES[+m[2] - 1] ?? m[2]} ${m[1]}`;
  }

  private avisarError(titulo: string, e: unknown): void {
    Swal.fire({ icon: 'error', titleText: titulo, text: this.mensaje(e, 'Intenta de nuevo.') });
  }

  /**
   * Aviso INFORMATIVO (no bloquea; regla 2026-11-10): las fechas de esta campaña se enciman con las de otra. Se calcula con la lista que ya se tiene
   * (fechas «AAAA-MM-DD»: se comparan como texto). Solo con texto plano (titleText), nunca html.
   */
  private avisarSiSeEncima(c: Pick<ICampana, 'id' | 'fechaInicio' | 'fechaFin'>): void {
    const ini = c.fechaInicio, fin = c.fechaFin;
    if (!ini || !fin) return;
    const otras = this.campanas.filter(x => x.id !== c.id && !!x.fechaInicio && !!x.fechaFin && ini <= x.fechaFin! && x.fechaInicio! <= fin);
    if (!otras.length) return;
    const lista = otras.slice(0, 3).map(x => `«${x.nombre}» (${this.fechas(x)})`).join(', ') + (otras.length > 3 ? '…' : '');
    Swal.fire({
      toast: true, position: 'top-end', icon: 'info', titleText: `Esta campaña se encima con ${lista}`,
      showConfirmButton: false, showCloseButton: true, timer: 8000, timerProgressBar: true
    });
  }

  async alternar(c: ICampana): Promise<void> {
    if (c.activa && c.vigente) {
      // Apagar una campaña vigente corta los descuentos en Venta directa desde ese momento: se confirma (regla 2026-11-10).
      const r = await Swal.fire({
        icon: 'warning', titleText: `¿Apagar «${c.nombre}»?`,
        text: 'Está vigente: al apagarla se cortan los descuentos de campaña en las ventas desde este momento (las ventas ya hechas no cambian).',
        showCancelButton: true, confirmButtonText: 'Sí, apagar', cancelButtonText: 'No', reverseButtons: true
      });
      if (!r.isConfirmed) return;
    }
    if (!c.activa) {
      const otra = this.campanas.find(x => x.activa && x.id !== c.id);
      if (otra) {
        const r = await Swal.fire({
          icon: 'question', titleText: `¿Activar «${c.nombre}»?`,
          text: `Solo puede haber una campaña encendida: «${otra.nombre}» se apaga.`,
          showCancelButton: true, confirmButtonText: 'Sí, activar', cancelButtonText: 'No'
        });
        if (!r.isConfirmed) return;
      }
    }
    if (this.ocupadaId !== null) return;
    this.ocupadaId = c.id!;
    const activando = !c.activa;
    (c.activa ? this.svc.apagar(c.id!) : this.svc.activar(c.id!)).subscribe({
      next: () => { this.ocupadaId = null; if (activando) this.avisarSiSeEncima(c); this.cargar(); },
      error: e => { this.ocupadaId = null; this.avisarError('No se pudo cambiar', e); }
    });
  }

  duplicar(c: ICampana): void {
    if (this.ocupadaId !== null) return;
    this.ocupadaId = c.id!;
    this.svc.duplicar(c.id!).subscribe({
      next: () => { this.ocupadaId = null; this.cargar(); },
      error: e => { this.ocupadaId = null; this.avisarError('No se pudo duplicar', e); }
    });
  }

  async eliminar(c: ICampana): Promise<void> {
    const r = await Swal.fire({
      icon: 'warning', titleText: `¿Eliminar «${c.nombre}»?`,
      text: 'Sus juguetes vuelven a su precio normal. No se puede deshacer.',
      showCancelButton: true, confirmButtonText: 'Sí, eliminar', cancelButtonText: 'No'
    });
    if (!r.isConfirmed || this.ocupadaId !== null) return;
    this.ocupadaId = c.id!;
    this.svc.eliminar(c.id!).subscribe({
      next: () => {
        this.ocupadaId = null;
        // Si su reporte estaba abierto, ya no existe: se cierra para no dejar datos de una campaña borrada.
        if (this.reporte?.campanaId === c.id) this.reporte = null;
        this.cargar();
      },
      error: e => {
        this.ocupadaId = null;
        if (e instanceof HttpErrorResponse && e.status === 409) { this.avisarNoSeElimina(c, e); return; }
        this.avisarError('No se pudo eliminar', e);
      }
    });
  }

  /**
   * El back ya no borra una campaña con compras ligadas (409): se muestra SU mensaje y se indica apagarla para conservar el historial. Si sigue
   * encendida se ofrece apagarla ahí mismo. Texto plano (titleText/text), nunca html.
   */
  private async avisarNoSeElimina(c: ICampana, e: HttpErrorResponse): Promise<void> {
    const delBack = this.mensaje(e, 'Esta campaña ya tiene compras ligadas.');
    const texto = /ap[aá]gala/i.test(delBack) ? delBack : `${delBack} Apágala para conservar el historial.`;
    const r = await Swal.fire({
      icon: 'info', titleText: `«${c.nombre}» no se puede eliminar`, text: texto,
      showCancelButton: !!c.activa, confirmButtonText: c.activa ? 'Apagarla' : 'Entendido', cancelButtonText: 'Cerrar', reverseButtons: true
    });
    if (r.isConfirmed && c.activa) this.alternar(c);
  }

  // ── Reporte ────────────────────────────────────────────────────────────────
  /** El reporte abierto (quién lleva cuánto y quién ya llegó a la meta); null = cerrado. */
  reporte: IReporteCampana | null = null;
  cargandoReporte = false;
  /** Fechas de la campaña del reporte abierto (lo pagado entre ellas es lo que cuenta para la meta). */
  fechasReporte = '';
  /** Persona cuyos datos se están borrando (evita el doble clic). */
  borrandoPersonaId: number | null = null;

  verReporte(c: ICampana): void {
    this.cargandoReporte = true;
    this.svc.reporte(c.id!).subscribe({
      next: r => {
        this.reporte = r; this.fechasReporte = this.fechas(c); this.cargandoReporte = false;
        this.llevarLaVistaAlReporte();
      },
      error: e => { this.cargandoReporte = false; this.avisarError('No se pudo cargar el reporte', e); }
    });
  }

  // QA 2026-12-24: el reporte se pinta arriba de la lista y el botón está en la tarjeta, más
  // abajo; sin esto parecía que no pasaba nada. setTimeout: esperar a que Angular lo pinte.
  private llevarLaVistaAlReporte(): void {
    setTimeout(() => document.querySelector('.cp-reporte')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  cerrarReporte(): void { this.reporte = null; }

  porIdDePersona(_: number, p: IPersonaReporte): number { return p.personaId; }

  async eliminarPersona(p: IPersonaReporte): Promise<void> {
    const r = await Swal.fire({
      icon: 'warning', titleText: `¿Eliminar los datos de ${p.nombre || 'esta persona'}?`,
      text: 'Se borran su código, su nombre, correo y teléfono y lo que llevaba en las campañas. Sus pedidos no se tocan. No se puede deshacer.',
      showCancelButton: true, confirmButtonText: 'Sí, eliminar', cancelButtonText: 'No'
    });
    if (!r.isConfirmed || !this.reporte || this.borrandoPersonaId !== null) return;
    const id = this.reporte.campanaId;
    this.borrandoPersonaId = p.personaId;
    this.svc.eliminarPersona(p.personaId).subscribe({
      next: () => {
        this.borrandoPersonaId = null;
        // Se quita de la tabla al momento y luego se vuelven a pedir los totales; si el refresco falla, se avisa (la persona ya se borró).
        if (this.reporte?.campanaId === id) this.reporte = { ...this.reporte, personas: this.reporte.personas.filter(x => x.personaId !== p.personaId) };
        this.svc.reporte(id).subscribe({
          next: rep => { if (this.reporte?.campanaId === id) this.reporte = rep; },
          error: e => this.avisarError('Se borraron los datos, pero no se pudo actualizar el reporte', e)
        });
      },
      error: e => { this.borrandoPersonaId = null; this.avisarError('No se pudo eliminar', e); }
    });
  }

  // ── Formulario ─────────────────────────────────────────────────────────────

  nuevo(): void {
    this.reporte = null;
    this.limpiarFiltroCampana();
    this.edicion = { nombre: '', fechaInicio: null, fechaFin: null, metaMonto: 0, productos: [] };
    this.abrirCatalogo();
  }

  editar(c: ICampana): void {
    this.reporte = null;
    this.limpiarFiltroCampana();
    this.edicion = { ...c, productos: c.productos.map(p => ({ ...p })) };
    this.refrescarOrden();
    this.abrirCatalogo();
  }

  cancelar(): void { this.limpiarFiltroCampana(); this.edicion = null; }

  get fechasAlReves(): boolean {
    const c = this.edicion;
    return !!c && !!c.fechaInicio && !!c.fechaFin && c.fechaInicio > c.fechaFin;
  }

  /**
   * ¿El precio de campaña sirve? Mayor a 0 YA redondeado a centavos (el back guarda 2 decimales: 0.004 pasaría «> 0» y quedaría en $0.00).
   * Vacío, negativo, 0 o algo que no es número: no.
   */
  precioValido(p: ICampanaProducto): boolean {
    const v = p.precio as unknown;
    if (v === null || v === undefined || v === '') return false;
    const n = Number(v);
    return isFinite(n) && Math.round(n * 100) / 100 > 0;
  }

  /** Por qué el nombre no sirve, o null. El largo ya lo limita el campo (100). */
  problemaDelNombre(nombre: string | null | undefined): string | null {
    const nombreRecortado = (nombre ?? '').trim();
    if (CARACTER_DE_CONTROL.test(nombreRecortado)) return 'El nombre tiene caracteres no permitidos.';
    if (ETIQUETA_O_SCRIPT.test(nombreRecortado)) return 'El nombre no puede llevar código. Escribe solo el nombre.';
    return null;
  }

  /** Por qué la descripción no sirve, o null. Es lo que el bot de WhatsApp le dice al cliente: no lleva código. */
  problemaDeLaDescripcion(descripcion: string | null | undefined): string | null {
    const descripcionRecortada = (descripcion ?? '').trim();
    if (CARACTER_DE_CONTROL_SIN_SALTOS.test(descripcionRecortada)) return 'La descripción tiene caracteres no permitidos.';
    if (ETIQUETA_O_SCRIPT.test(descripcionRecortada)) return 'La descripción no puede llevar código. Escribe solo el texto.';
    return null;
  }

  /** Un precio de campaña más caro que el de venta nunca se cobra (gana el más bajo): no se deja guardar. Sin precio de venta no se compara. */
  esMayorQueVenta(p: ICampanaProducto): boolean {
    const venta = p.precioVenta ?? 0;
    return venta > 0 && this.precioValido(p) && Math.round(Number(p.precio) * 100) > Math.round(venta * 100);
  }

  get metaValida(): boolean {
    const v = this.edicion?.metaMonto as unknown;
    if (v === null || v === undefined || v === '') return true;   // vacío = 0 = sin meta
    const n = Number(v);
    return isFinite(n) && n >= 0;
  }

  /** Juguetes de la campaña sin un precio válido (pueden estar ocultos por el buscador de la lista). */
  get sinPrecioValido(): ICampanaProducto[] { return (this.edicion?.productos ?? []).filter(p => !this.precioValido(p)); }

  /** Por qué no se puede guardar todavía, en palabras del dueño (el botón deshabilitado solo no lo dice). */
  get motivosParaNoGuardar(): string[] {
    const c = this.edicion;
    if (!c) return [];
    const m: string[] = [];
    if (!c.nombre.trim()) m.push('Ponle un nombre.');
    const problemaNombre = this.problemaDelNombre(c.nombre);
    if (problemaNombre) m.push(problemaNombre);
    const problemaDescripcion = this.problemaDeLaDescripcion(c.descripcion);
    if (problemaDescripcion) m.push(problemaDescripcion);
    if (!c.fechaInicio || !c.fechaFin) m.push('Elige la fecha de inicio y la de fin.');
    if (!this.metaValida) m.push('La meta no puede ser negativa.');
    if (!c.productos.length) m.push('Agrega al menos un juguete desde el catálogo.');
    const malos = this.sinPrecioValido;
    if (malos.length) {
      const nombres = malos.slice(0, 3).map(p => `«${p.nombre || 'Producto ' + p.productoId}»`).join(', ');
      m.push(`${malos.length === 1 ? 'Un juguete no tiene' : malos.length + ' juguetes no tienen'} precio de campaña mayor a $0: ${nombres}${malos.length > 3 ? '…' : ''}`
        + (this.filtroCampana.trim() ? ' (puede estar oculto por el buscador).' : '.'));
    }
    const masCaros = (c.productos ?? []).filter(p => this.esMayorQueVenta(p));
    if (masCaros.length) {
      const nombres = masCaros.slice(0, 3).map(p => `«${p.nombre || 'Producto ' + p.productoId}»`).join(', ');
      m.push(`${masCaros.length === 1 ? 'Un juguete tiene' : masCaros.length + ' juguetes tienen'} precio de campaña mayor que su precio de venta: ${nombres}${masCaros.length > 3 ? '…' : ''}.`);
    }
    return m;
  }

  get puedeGuardar(): boolean {
    const c = this.edicion;
    return !!c && !this.fechasAlReves && this.motivosParaNoGuardar.length === 0;
  }

  /** Marcadores que el back cambia por los datos reales de la campaña al contestar por WhatsApp. */
  readonly marcadores = [
    { clave: '#META_MONTO', ayuda: 'la meta de compras (ej. $500.00)' },
    { clave: '#FECHA_INICIO', ayuda: 'la fecha en que empieza' },
    { clave: '#FECHA_FIN', ayuda: 'la fecha en que termina' },
    { clave: '#NOMBRE', ayuda: 'el nombre de la campaña' },
  ];

  insertarMarcador(c: { descripcion?: string | null }, clave: string): void {
    const actual = c.descripcion || '';
    if ((actual + clave).length > 3000) { return; }
    c.descripcion = actual + clave;
  }

  /** Enter dentro del formulario NO guarda la campaña (el buscador del catálogo, un lector de código de barras o un precio lo mandan): solo el botón. */
  evitarEnvioConEnter(ev: Event): void {
    const t = ev.target as HTMLElement | null;
    if (t && t.tagName === 'INPUT') ev.preventDefault();
  }

  guardar(): void {
    const c = this.edicion;
    // `guardando`: el botón se deshabilita, pero ngSubmit también llega por otras vías; sin esto salían dos POST y se creaban dos campañas.
    if (!c || !this.puedeEditar || !this.puedeGuardar || this.guardando) return;
    this.guardando = true;
    const peticion = c.id ? this.svc.actualizar(c.id, c) : this.svc.crear(c);
    peticion.subscribe({
      next: guardada => { this.guardando = false; this.edicion = null; this.avisarSiSeEncima({ ...c, id: guardada?.id ?? c.id }); this.cargar(); },
      error: e => { this.guardando = false; this.avisarError('No se pudo guardar', e); }
    });
  }

  // ── Juguetes de la campaña ─────────────────────────────────────────────────

  private abrirCatalogo(): void {
    this.cargarViajes();
    this.avisoImportar = null;
    this.viajeElegido = '';
    this.filtro = '';
    this.categoria = '';
    this.viajeEnCatalogo = null;
    this.vaciarCatalogo();
  }

  private vaciarCatalogo(): void {
    this.catalogo = [];
    this.pagina = 1;
    this.totalPaginas = 1;
    this.totalRegistros = 0;
    this.cargandoCatalogo = false;
    this.errorCatalogo = null;
  }

  /** Cambió la categoría del catálogo: vuelve a la página 1 con ese filtro. */
  alCambiarCategoria(c: string): void {
    this.categoria = c;
    this.viajeEnCatalogo = null;
    this.cargarCatalogo(1);
  }

  alEscribir(texto: string): void {
    this.filtro = texto;
    this.buscador$.next(texto.trim());
  }

  cargarCatalogo(pagina: number): void {
    // Escribir o elegir categoría saca el catálogo del modo «viaje». Sin categoría no se muestra nada.
    this.viajeEnCatalogo = null;
    this.filtroPedido = this.filtro.trim();
    if (!this.categoria) { this.vaciarCatalogo(); return; }
    this.cargandoCatalogo = true;
    this.errorCatalogo = null;
    this.filtroPedido = this.filtro.trim();
    this.pedirCatalogo$.next({ pagina, filtro: this.filtroPedido, categoria: this.categoria });
  }

  irAPagina(p: number): void {
    if (p < 1 || p > this.totalPaginas || p === this.pagina) return;
    if (this.viajeEnCatalogo) { this.pagina = p; this.mostrarPaginaViaje(); return; }
    this.cargarCatalogo(p);
  }

  estaAgregado(p: IProductoCatalogo): boolean {
    return !!this.edicion?.productos.some(x => x.productoId === p.id);
  }

  /** El precio de campaña empieza igual al normal; el administrador lo baja uno por uno. */
  agregarProducto(p: IProductoCatalogo): void {
    const c = this.edicion;
    // Un juguete agotado no se agrega: al final no hay stock que vender.
    if (!c || this.estaAgregado(p) || p.stock <= 0) return;
    // Llega con el precio de DESCUENTO que ya tiene el producto (su «Precio con descuento»); si no tiene, el de su campaña más reciente; si tampoco,
    // el precio de venta. Sin ninguno llega vacío (no en 0): así se ve que falta ponerlo. Siempre se puede cambiar.
    const previo = this.precioPrevio(p.id);
    let precio: number; let origen: string | null;
    if (p.precioRebaja > 0) { precio = p.precioRebaja; origen = 'precio con descuento del producto'; }
    else if (previo) { precio = previo.precio; origen = `precio de «${previo.campana}»`; }
    else { precio = p.precioVenta > 0 ? p.precioVenta : (null as unknown as number); origen = null; }
    // Lo último que se agrega sale hasta arriba (los ya guardados conservan el orden que trae el back).
    c.productos = [{ productoId: p.id, nombre: p.nombre, codigoBarras: p.codigoBarras, precio, origen, precioVenta: p.precioVenta, precioRebaja: p.precioRebaja, stock: p.stock }, ...c.productos];
    this.paginaCampana = 1;
    this.refrescarOrden();
  }

  /** El último precio de campaña de un juguete en las OTRAS campañas (la más reciente primero por fecha de fin, luego por id); null si nunca estuvo en una. */
  private precioPrevio(productoId: number): { precio: number; campana: string } | null {
    const idEnEdicion = this.edicion?.id;
    const otras = this.campanas
      .filter(x => x.id !== idEnEdicion)
      .sort((a, b) => (b.fechaFin ?? '').localeCompare(a.fechaFin ?? '') || (b.id ?? 0) - (a.id ?? 0));
    for (const c of otras) {
      const p = c.productos.find(x => x.productoId === productoId);
      if (p && p.precio > 0) return { precio: +p.precio, campana: c.nombre };
    }
    return null;
  }

  /** Todos los de la página que se está viendo (por ejemplo, tras filtrar por «juguete»). */
  // ── Importar los productos de un viaje (flete) ──
  viajes: IViaje[] = [];
  viajeElegido: number | '' = '';
  importando = false;
  avisoImportar: string | null = null;

  /** Carga (una vez) la lista de viajes para el selector «Importar los productos de un viaje». Si falla, el selector no se muestra. */
  private cargarViajes(): void {
    if (this.viajes.length) return;
    this.fletes.listar().pipe(catchError(() => of([] as IViaje[])), takeUntil(this.destroy$)).subscribe(v => this.viajes = v.filter(x => x.productos?.length));
  }

  /** Los juguetes del viaje que se está viendo en el catálogo (null = el catálogo muestra una categoría). */
  viajeEnCatalogo: IProductoCatalogo[] | null = null;

  private mostrarPaginaViaje(): void {
    const todos = this.viajeEnCatalogo ?? [];
    this.totalRegistros = todos.length;
    this.totalPaginas = Math.max(1, Math.ceil(todos.length / this.porPagina));
    this.pagina = Math.min(Math.max(1, this.pagina), this.totalPaginas);
    this.catalogo = todos.slice((this.pagina - 1) * this.porPagina, this.pagina * this.porPagina);
  }

  /**
   * Trae al CATÁLOGO (no a la campaña) los juguetes del viaje elegido, con los de stock primero y los agotados al final. De ahí se agregan
   * uno por uno (o los de la página) a la campaña. Del viaje solo entran los de categoría JUGUETES.
   */
  importarViaje(): void {
    const v = this.viajes.find(x => x.id === this.viajeElegido);
    if (!this.edicion || !v || this.importando) return;
    this.importando = true; this.avisoImportar = null; this.errorCatalogo = null;
    this.categoria = ''; this.filtro = ''; this.filtroPedido = '';
    this.vaciarCatalogo();
    // El viaje solo guarda costo y flete: precio, stock y categoría de cada producto se piden aparte, de 4 en 4.
    from(v.productos).pipe(
      mergeMap(fp => this.productos.adminFiltrar({ nombreOCodigo: (fp.codigoBarras || fp.nombre || '').trim() || undefined, categoria: 'JUGUETES' }, 1, 10).pipe(
        map(r => (r?.t ?? []).find((x: any) => x.idProducto === fp.productoId)),
        catchError(() => of(undefined))), 4),
      toArray(),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      const juguetes: IProductoCatalogo[] = res.filter((h: any) => !!h).map((h: any) => ({
        id: h.idProducto, nombre: h.nombre, codigoBarras: h.codigoBarras ?? null, precioVenta: h.precioVenta,
        precioRebaja: +(h.precioRebaja ?? 0), stock: h.stock, categoria: h.palabraClave?.nombre ?? 'JUGUETES'
      }));
      juguetes.sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
      this.importando = false;
      if (!juguetes.length) { this.avisoImportar = `«${v.nombre}» no tiene juguetes.`; return; }
      this.viajeEnCatalogo = juguetes;
      this.pagina = 1;
      this.mostrarPaginaViaje();
      const noJuguetes = v.productos.length - juguetes.length;
      this.avisoImportar = `Del viaje «${v.nombre}»: ${juguetes.length} juguete(s) en el catálogo para agregar a la campaña`
        + (noJuguetes ? ` (${noJuguetes} producto(s) del viaje no son juguetes y no se muestran)` : '') + '.';
    });
  }

  agregarPagina(): void {
    this.catalogo.forEach(p => this.agregarProducto(p));
  }

  get faltanDeLaPagina(): number { return this.catalogo.filter(p => !this.estaAgregado(p) && p.stock > 0).length; }

  porIdDeCatalogo(_: number, p: IProductoCatalogo): number { return p.id; }

  quitarProducto(p: ICampanaProducto): void {
    if (this.edicion) this.edicion.productos = this.edicion.productos.filter(x => x.productoId !== p.productoId);
  }

  porIdDeProducto(_: number, p: ICampanaProducto): number { return p.productoId; }

  private mensaje(e: unknown, defecto: string): string {
    return (e instanceof HttpErrorResponse ? e.error?.mensaje : null) || defecto;
  }
}
