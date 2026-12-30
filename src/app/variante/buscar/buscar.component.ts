import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, map, shareReplay, takeUntil } from 'rxjs/operators';
import { IScannerControls } from '@zxing/browser';
import { iniciarEscanerConAutofoco } from '../../shared/barcode-scanner.util';
import { AuthService } from 'src/app/auth/auth.service';
import Swal from 'sweetalert2';
import { IDetalleVariante } from '../models/detalle-variante.model';
import { IFiltrosDisponibles, IVarianteResumen, IVarianteResumenPaginable } from '../models/variante.model';
import { CarritoVarianteService } from '../service/carrito-variante.service';
import { IPreciosArticulo, VarianteService } from '../service/variante.service';
import { CompartirService } from 'src/app/shared/compartir.service';
import { PromocionService } from 'src/app/promociones/service/promocion.service';
import { FavoritoService } from 'src/app/favoritos/service/favorito.service';
import { NegocioService, mezclarConPorDefecto, opcionDeLista, valoresParaPantalla } from 'src/app/negocio/negocio.service';
import { PreferenciaFiltroService } from 'src/app/shared/preferencia-filtro.service';
import { AceptaMsiService } from 'src/app/shared/acepta-msi.service';

@Component({
  selector: 'app-buscar',
  templateUrl: './buscar.component.html',
  styleUrls: ['./buscar.component.scss']
})
export class BuscarComponent implements OnInit, OnDestroy {

  @ViewChild('videoScanner') videoScanner!: ElementRef<HTMLVideoElement>;

  // La lista pasa por un setter para pedir, solo a quien administra, qué artículos aceptan meses sin
  // intereses (chip «MSI»). Ese dato no viene en la lista; ver AceptaMsiService.
  private _variantes: IVarianteResumen[] = [];
  get variantes(): IVarianteResumen[] { return this._variantes; }
  set variantes(valor: IVarianteResumen[]) {
    this._variantes = valor;
    this.cargarMsi();
  }

  /** Valor efectivo (con herencia) de «acepta meses sin intereses» por artículo; vacío si no aplica o no hay permiso. */
  msiEfectivo: Record<number, boolean> = {};

  private cargarMsi(): void {
    if (!this.esVistaAdmin || !this._variantes.length) return;
    const ids = this._variantes.map(v => v.id).filter(id => !(id in this.msiEfectivo)).slice(0, 500);
    if (!ids.length) return;
    this.aceptaMsiService.efectivos(ids).subscribe(m => { this.msiEfectivo = { ...this.msiEfectivo, ...m }; });
  }
  paginaActual    = 1;
  totalPaginas    = 0;

  /**
   * Artículos que se piden en cada vuelta del scroll infinito (pedido del dueño, 2026-12-22: «que el scroll por default en pc sea
   * de 12 para que se vea completa»). La cuadrícula pone 1, 2 o 3 columnas según el ancho, y 12 se reparte parejo en las tres:
   * con 10 quedaba una tarjeta sola en la última fila.
   */
  static readonly ARTICULOS_POR_CARGA = 12;
  /** Al refrescar lo que ya se ve se pide todo de una vez; el back no da más de 200 por página (16 × 12 = 192). */
  private static readonly CARGAS_QUE_SE_REFRESCAN = 16;
  /** Hay una carga de «más artículos» en camino: el scroll no pide la misma página dos veces. */
  cargandoMas = false;
  private observadorDelFinal?: IntersectionObserver;
  private marcaDelFinal?: HTMLElement;

  /** Marca al final de la lista: cuando le faltan 600 px para entrar a la pantalla se agregan más artículos. */
  @ViewChild('finDeLista') set finDeLista(marca: ElementRef<HTMLElement> | undefined) {
    this.observadorDelFinal?.disconnect();
    this.marcaDelFinal = marca?.nativeElement;
    if (!this.marcaDelFinal || typeof IntersectionObserver === 'undefined') return;
    this.observadorDelFinal = new IntersectionObserver(entradas => {
      if (entradas.some(entrada => entrada.isIntersecting)) this.zona.run(() => this.cargarMas());
    }, { rootMargin: '0px 0px 600px 0px' });
    this.observadorDelFinal.observe(this.marcaDelFinal);
  }
  terminoBusqueda = '';
  // R-06 (QA 2026-12-12): empezaba en false y, mientras llegaba la primera página, se veía
  // «No se encontraron productos». Empieza en true: cada camino de carga lo apaga al responder.
  buscando        = true;
  sinResultados   = false;
  // Cada checkbox es independiente (no excluyente entre si). Si ambos de un par estan marcados
  // (o ninguno), no se filtra por esa dimension (se traen ambos casos) — solo cuando queda
  // marcado exactamente uno de los dos se manda el booleano al back.
  mostrarConStock = false;
  mostrarSinStock = false;
  mostrarConImagenes = false;
  mostrarSinImagenes = false;
  mostrarHabilitados = false;
  mostrarNoHabilitados = false;
  mostrarCodigoGenerado = false;
  mostrarCodigoReal = false;
  // Rango de fecha de creacion — inputs de fecha, no checkboxes tri-estado (2026-08-24).
  fechaDesde = '';
  fechaHasta = '';

  // Filtros públicos del catálogo (talla/color/marca/precio) — visibles para cualquier usuario,
  // combinables entre sí con AND. Independientes de los filtros admin de arriba (endpoints
  // distintos en el back, no se combinan entre ellos).
  filtrosDisponibles: IFiltrosDisponibles | null = null;
  filtroTalla = '';
  filtroColor = '';
  filtroMarca = '';
  /** Categoría (en mayúsculas). Vacío = todas. Los filtros por defecto configurados (Configuración → Filtros por defecto) aplican a todos (ver arrancarConFiltrosGuardados). */
  filtroCategoria = '';
  filtroPrecioMin: number | null = null;
  filtroPrecioMax: number | null = null;

  detalle: IDetalleVariante[] = [];
  escaneando       = false;
  seleccionados    = new Set<number>();
  procesandoLote   = false;
  private controlesEscaner: IScannerControls | null = null;

  private productoId = 0;
  get modoPorProducto(): boolean { return this.productoId > 0; }
  private reqId             = 0;
  /**
   * Minimo de caracteres para que un termino salga a buscar. Con 1 o 2 el LIKE '%x%' del back
   * barre casi todo el catalogo y el resultado no le sirve a nadie.
   */
  private static readonly MIN_CARACTERES_BUSQUEDA = 3;

  /**
   * El termino tal como debe salir al back: vacio si no alcanza el minimo. Los filtros
   * (admin y publicos) lo usan en vez de terminoBusqueda para que un termino corto no se les
   * cuele -- antes onBuscar() se saltaba el minimo cuando habia filtros activos y con 1 sola
   * letra ya se disparaba la busqueda (reportado en QA).
   */
  private get terminoParaBackend(): string {
    const t = this.terminoBusqueda.trim();
    return t.length >= BuscarComponent.MIN_CARACTERES_BUSQUEDA ? t : '';
  }

  /**
   * La categoría viaja SIEMPRE, junto con el texto y los demás filtros (se combinan: todo tiene que cumplirse).
   * Regla del dueño (2026-11-10): «bolsa» con JUGUETES elegido solo muestra lo que sea bolsa Y juguete.
   */
  private get categoriaParaBackend(): string | undefined {
    return this.filtroCategoria || undefined;
  }

  /** id del modelo que se esta dando de baja, para no disparar dos veces. */
  dandoDeBajaId: number | null = null;

  private busquedaSubject = new Subject<string>();
  private filtrosDisponibles$?: Observable<IFiltrosDisponibles | null>;
  /** $ mín / $ máx: buscan cuando terminas de escribir, no con cada tecla (con "100" salían 1, 10 y 100). */
  private precioSubject = new Subject<void>();
  private destroy$        = new Subject<void>();

  hayPromos = false;

  // Favoritos — solo usuarios logueados (con perfil de cliente completo, lo valida el back)
  private roles: string[] = [];
  get isAnonymous(): boolean { return !this.roles || this.roles.length === 0; }

  favoritosIds = new Set<number>();
  /** Se apaga si el back dice que al usuario le falta perfil de cliente — ver `ngOnInit`. */
  favoritosDisponibles = true;

  constructor(
    private readonly varianteService: VarianteService,
    private readonly authService: AuthService,
    private readonly carritoVariante: CarritoVarianteService,
    private readonly route: ActivatedRoute,
    readonly router: Router,
    private readonly compartirSvc: CompartirService,
    private readonly promoService: PromocionService,
    private readonly favoritoService: FavoritoService,
    private readonly preferenciaFiltro: PreferenciaFiltroService,
    private readonly aceptaMsiService: AceptaMsiService,
    private readonly negocioService: NegocioService,
    private readonly zona: NgZone
  ) {}

  /** Artículos cuya imagen no cargó: no se ofrece "Compartir imagen" (no hay nada que compartir). */
  private readonly imagenesFallidas = new Set<number>();
  marcarImagenFallida(v: { id: number }): void { this.imagenesFallidas.add(v.id); }
  imagenFallo(v: { id: number }): boolean { return this.imagenesFallidas.has(v.id); }

  compartirImagen(v: IVarianteResumen): void {
    if (!v.imagenUrl) return;
    this.compartirSvc.compartirImagen({
      titulo:    [v.nombreProducto, v.talla, v.color].filter(Boolean).join(' · '),
      precio:    v.precio ?? 0,
      imagenUrl: v.imagenUrl
    });
  }

  ngOnInit(): void {
    this.promoService.getActivas(1, 1).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => { this.hayPromos = (res?.data?.totalRegistros ?? 0) > 0; },
      error: () => { this.hayPromos = false; }
    });

    this.authService.userRoles$.pipe(takeUntil(this.destroy$)).subscribe(roles => {
      this.roles = roles;
      if (!this.isAnonymous) {
        this.favoritoService.listarIds().pipe(takeUntil(this.destroy$)).subscribe({
          next: res => { this.favoritosIds = new Set(res?.data ?? []); this.favoritosDisponibles = true; },
          error: err => {
            this.favoritosIds = new Set();
            // Si el back dice que le falta perfil de cliente, favoritos no le sirve de nada:
            // se esconde el corazón en vez de dejarle un botón que solo puede darle error.
            // Cualquier otro fallo (red, etc.) NO lo esconde — puede ser pasajero.
            const msg: string = err?.error?.mensaje ?? err?.error?.message ?? '';
            if (msg.toLowerCase().includes('perfil de cliente')) this.favoritosDisponibles = false;
          }
        });
      }
    });

    this.carritoVariante.carrito$.pipe(takeUntil(this.destroy$)).subscribe(d => { this.detalle = d; });

    // Una sola petición a filtros-disponibles: la comparten el selector y el arranque (que espera las categorías para validar los de por defecto).
    this.filtrosDisponibles$ = this.varianteService.filtrosDisponibles().pipe(catchError(() => of(null)), shareReplay(1));
    this.filtrosDisponibles$.pipe(takeUntil(this.destroy$)).subscribe(f => { this.filtrosDisponibles = f; });

    this.busquedaSubject.pipe(debounceTime(1500), takeUntil(this.destroy$))
      .subscribe(() => this.aplicarFiltros(1));

    this.precioSubject.pipe(debounceTime(600), takeUntil(this.destroy$))
      .subscribe(() => { this.seleccionados.clear(); this.aplicarFiltros(1); });

    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.productoId = Number(params['productoId']) || 0;
      if (this.productoId > 0) {
        this.cargarResumen(1);
      } else {
        if (this.varianteService.initialized) {
          this.terminoBusqueda = this.varianteService.terminoCache;
          this.variantes       = [...this.varianteService.variantesCache];
          this.totalPaginas    = this.varianteService.totalPaginasCache;
          this.paginaActual    = this.varianteService.paginaCache;
          // Restaura los filtros que produjeron este resultado cacheado -- sin esto, la lista
          // volvía filtrada pero los checkboxes se veían todos apagados (2026-09-02: "si
          // selecciono filtro y me voy a otros lados... quiero que se mantenga").
          const f = this.varianteService.filtrosCache as Record<string, any> | null;
          if (f) this.restaurarFiltros(f);
          // Se muestra al instante lo guardado, pero el STOCK cambia al vender o cancelar en otras pantallas: se vuelve a consultar la
          // misma búsqueda para que no se quede el número de la última vez (reportado en QA 2026-11-05).
          this.refrescarResultadosRestaurados();
        } else {
          this.arrancarConFiltrosGuardados();
        }
      }
    });
  }

  /** Vuelve a pedir la búsqueda que se restauró de la memoria (mismo término, página y filtros), sin vaciar la lista mientras llega. */
  private refrescarResultadosRestaurados(): void {
    const pagina = this.paginaActual || 1;
    if (this.hayFiltrosAdminActivos || this.hayFiltrosPublicosActivos) {
      this.aplicarFiltros(pagina, true);
    } else {
      this.varianteService.invalidarCache();   // sin esto, buscarPagina ve «ya lo tengo en memoria» y no consulta
      this.buscarPagina(this.terminoBusqueda.trim(), pagina, true);
    }
  }

  private restaurarFiltros(f: Record<string, any>): void {
    this.mostrarConStock      = !!f['mostrarConStock'];
    this.mostrarSinStock      = !!f['mostrarSinStock'];
    this.mostrarConImagenes   = !!f['mostrarConImagenes'];
    this.mostrarSinImagenes   = !!f['mostrarSinImagenes'];
    this.mostrarHabilitados   = !!f['mostrarHabilitados'];
    this.mostrarNoHabilitados = !!f['mostrarNoHabilitados'];
    this.mostrarCodigoGenerado = !!f['mostrarCodigoGenerado'];
    this.mostrarCodigoReal    = !!f['mostrarCodigoReal'];
    this.fechaDesde = f['fechaDesde'] ?? '';
    this.fechaHasta = f['fechaHasta'] ?? '';
    this.filtroTalla = f['filtroTalla'] ?? '';
    this.filtroColor = f['filtroColor'] ?? '';
    this.filtroMarca = f['filtroMarca'] ?? '';
    this.filtroCategoria = f['filtroCategoria'] ?? '';
    this.filtroPrecioMin = f['filtroPrecioMin'] ?? null;
    this.filtroPrecioMax = f['filtroPrecioMax'] ?? null;
  }

  /**
   * Sin memoria (recién recargado o en otra sesión): el personal arranca con los filtros que dejó
   * guardados. Para un cliente o un visitante `obtener` responde null al instante y todo sigue
   * como antes. Los filtros de admin solo se aplican si todavía tiene permiso de verlos.
   */
  private arrancarConFiltrosGuardados(): void {
    // Se esperan las preferencias, las opciones disponibles Y los filtros por defecto configurados (Configuración → Filtros por defecto).
    forkJoin([
      this.preferenciaFiltro.obtener('tienda-buscar'),
      this.filtrosDisponibles$ ?? this.varianteService.filtrosDisponibles().pipe(catchError(() => of(null))),
      this.filtrosPorDefecto$()
    ]).pipe(takeUntil(this.destroy$)).subscribe(([f, disponibles, porDefecto]) => {
      if (disponibles) this.filtrosDisponibles = disponibles;
      // Lo guardado manda; el por defecto solo llena lo vacío (ej. la categoría si no tiene una guardada).
      this.restaurarFiltros(mezclarConPorDefecto(f, this.validarPorDefecto(porDefecto, disponibles)));
      // Las casillas del panel son del administrador: al cliente nunca se le ponen.
      if (!this.puedeVerAlgunFiltro) this.apagarFiltrosAdmin();
      this.aplicarFiltros(1);
    });
  }

  /** Filtros por defecto configurados para esta pantalla. Si falla, sin ninguno. */
  private filtrosPorDefecto$(): Observable<Record<string, string | number | boolean>> {
    return this.negocioService.getFiltrosPorDefecto().pipe(
      map(f => valoresParaPantalla(f, 'tienda')),
      catchError(() => of({} as Record<string, string | number | boolean>)));
  }

  /** Talla, color, marca y categoría solo si esa opción existe hoy (una que se acabó se ignora). Si no se pudo leer la lista, se confía en el valor. */
  private validarPorDefecto(v: Record<string, string | number | boolean>, d: IFiltrosDisponibles | null): Record<string, string | number | boolean> {
    const salida = { ...v };
    // Con la ortografía de la lista (ej. «Juguetes»), no la del guardado (MAYÚSCULAS). Sin lista (no cargó) se confía en el valor.
    const poner = (clave: string, lista?: string[]) => {
      if (!d || v[clave] === undefined) return;
      const op = opcionDeLista(v[clave], lista);
      if (op === undefined) delete salida[clave]; else salida[clave] = op;
    };
    poner('filtroTalla', d?.tallas); poner('filtroColor', d?.colores); poner('filtroMarca', d?.marcas); poner('filtroCategoria', d?.categorias);
    return salida;
  }

  ngOnDestroy(): void {
    this.observadorDelFinal?.disconnect();
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Búsqueda ───────────────────────────────────────────────────────

  onBuscar(event: KeyboardEvent): void {
    const valor = (event.target as HTMLInputElement).value;
    this.terminoBusqueda = valor;
    const termino = valor.trim();
    const hayFiltros = this.hayFiltrosAdminActivos || this.hayFiltrosPublicosActivos;
    if (termino.length === 0 && !hayFiltros) { this.buscarPagina('', 1); return; }
    // Con filtros activos si se sigue adelante (hay que reaplicarlos), pero el termino corto no
    // viaja: los aplicarFiltros* usan terminoParaBackend, que lo deja vacio.
    if (termino.length > 0 && termino.length < BuscarComponent.MIN_CARACTERES_BUSQUEDA && !hayFiltros) return;
    this.busquedaSubject.next(termino);
  }

  private buscarPagina(termino: string, pagina: number, refrescar = false): void {
    // Antes del return de la caché: así una búsqueda con filtros que llegue tarde ya no pisa la lista.
    const id = ++this.reqId;
    if (
      this.varianteService.initialized &&
      this.varianteService.terminoCache === termino &&
      this.varianteService.paginaCache  === pagina
    ) { this.buscando = false; this.cargandoMas = false; return; }

    const { paginaParaBack, tamanio } = this.empezarCarga(pagina, refrescar);
    const params = { termino, pagina: paginaParaBack, size: tamanio };

    this.varianteService.buscar(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        if (this.reqId !== id) return;
        this.recibirArticulos(res, pagina, refrescar);
        this.varianteService.setCache(this.variantes, this.paginaActual, this.totalPaginas, termino);
      },
      error: (err) => {
        if (this.reqId !== id) return;
        if (this.terminarCargaDeMasConError(pagina, refrescar)) return;
        this.buscando = false;
        if (err.status === 404) {
          this.variantes    = [];
          this.totalPaginas = 0;
          this.sinResultados = true;
          this.varianteService.setCache([], pagina, 0, termino);
        }
      }
    });
  }

  /** Los filtros ocupan media pantalla en celular: arrancan cerrados y cada navegador recuerda si los dejó abiertos. */
  filtrosAbiertos = BuscarComponent.leerFiltrosAbiertos();

  private static leerFiltrosAbiertos(): boolean {
    try { return localStorage.getItem('tienda-buscar:filtros-abiertos') === '1'; } catch { return false; }
  }

  alternarFiltros(): void {
    this.filtrosAbiertos = !this.filtrosAbiertos;
    try { localStorage.setItem('tienda-buscar:filtros-abiertos', this.filtrosAbiertos ? '1' : '0'); } catch { /* sin almacenamiento */ }
  }

  get hayFiltrosQueMostrar(): boolean {
    return this.puedeVerAlgunFiltro || (!this.modoPorProducto && !!this.filtrosDisponibles);
  }

  /** Cuántos filtros están aplicados, para verlo aunque el panel esté cerrado. */
  get filtrosActivos(): number {
    return [this.mostrarConStock, this.mostrarSinStock, this.mostrarConImagenes, this.mostrarSinImagenes,
            this.mostrarHabilitados, this.mostrarNoHabilitados, this.mostrarCodigoGenerado, this.mostrarCodigoReal,
            !!this.fechaDesde, !!this.fechaHasta,
            !!this.filtroTalla, !!this.filtroColor, !!this.filtroMarca, !!this.filtroCategoria,
            this.filtroPrecioMin !== null, this.filtroPrecioMax !== null].filter(Boolean).length;
  }

  get hayFiltrosAdminActivos(): boolean {
    return this.mostrarConStock || this.mostrarSinStock
        || this.mostrarConImagenes || this.mostrarSinImagenes
        || this.mostrarHabilitados || this.mostrarNoHabilitados
        || this.mostrarCodigoGenerado || this.mostrarCodigoReal
        || !!this.fechaDesde || !!this.fechaHasta;
  }

  // Barra de filtros de Tienda -- antes dependía solo de isAdminUser (todo o nada). Se sumó al
  // sistema de acciones por pantalla (2026-08-28, mismo cambio que en Modelos) para poder darle
  // a un rol, por ejemplo, solo "Con stock" sin el resto -- ver migration_filtros_granulares.sql.
  get puedeFiltroConStock(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-con-stock');
  }

  get puedeFiltroSinStock(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-sin-stock');
  }

  get puedeFiltroConImagenes(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-con-imagenes');
  }

  get puedeFiltroSinImagenes(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-sin-imagenes');
  }

  get puedeFiltroHabilitados(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-habilitados');
  }

  get puedeFiltroNoHabilitados(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-no-habilitados');
  }

  get puedeFiltroCodigoGenerado(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-codigo-generado');
  }

  get puedeFiltroCodigoReal(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-codigo-real');
  }

  get puedeFiltroFecha(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-fecha-creacion');
  }

  get puedeVerAlgunFiltro(): boolean {
    return this.puedeFiltroConStock || this.puedeFiltroSinStock
        || this.puedeFiltroConImagenes || this.puedeFiltroSinImagenes
        || this.puedeFiltroHabilitados || this.puedeFiltroNoHabilitados
        || this.puedeFiltroCodigoGenerado || this.puedeFiltroCodigoReal
        || this.puedeFiltroFecha;
  }

  // Acciones de Fase 3 extendidas a "tienda/buscar" (2026-09-04) -- ver
  // migration_accion_tienda_habilitar_compartir.sql. "habilitar" tiene back real
  // (accion("tienda/buscar", "habilitar") en SecurityConfig); "compartir-imagen" es solo
  // frontend, CompartirService no llama ningún endpoint propio.
  get puedeHabilitar(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'habilitar');
  }

  // Dar de baja un modelo (boton ✕ de la tarjeta). Accion propia, igual que el "eliminar" de
  // Modelos: se puede otorgar sin otorgar "habilitar". Ver migration_accion_tienda_eliminar.sql.
  get puedeEliminar(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'eliminar');
  }

  // Botón 💲: cambia precio normal / con descuento del producto sin armar una promoción.
  // Ver migration_accion_tienda_cambiar_precio.sql.
  get puedeCambiarPrecio(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'cambiar-precio');
  }

  get puedeCompartirImagen(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'compartir-imagen');
  }

  // Pedido explicito del dueño (2026-09-05): TODO lo que tiene la pantalla debe tener su propio
  // permiso separado, sin excepciones -- incluye el escaner. A diferencia de Modelos (100%
  // admin), Tienda es publica: un visitante SIN sesion sigue viendo el boton siempre (isAnonymous
  // en la plantilla) -- este permiso solo aplica a cuentas CON sesion (cualquier rol, incluido
  // ROLE_ADMIN). Ver migration_accion_tienda_escanear.sql.
  /**
   * Escáner (📷 y 📱), foto del celular / «Agregar foto» y el chip «MSI»: por ahora SOLO el administrador (pedido del dueño 2026-11-04; más adelante
   * se abren por permiso desde Gestión de roles). Antes el escáner lo veía hasta un visitante sin sesión.
   */
  get soloAdminPorAhora(): boolean {
    return this.authService.isAdminService;
  }

  get puedeEscanear(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'escanear-codigo');
  }

  // Mismo criterio que puedeEscanear -- los 4 filtros públicos del catálogo (Talla/Color/Marca/
  // Precio) también quedan divididos (2026-09-05). Visitantes SIN sesión los siguen viendo
  // siempre (isAnonymous en la plantilla); el permiso solo aplica a cuentas con sesión. Ver
  // migration_accion_tienda_filtros_publicos.sql.
  get puedeFiltroTalla(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-talla');
  }

  get puedeFiltroColor(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-color');
  }

  get puedeFiltroMarca(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-marca');
  }

  get puedeFiltroPrecio(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'filtro-precio');
  }

  // Mismo criterio que puedeEscanear/puedeFiltroXxx -- los botones de carrito de la tarjeta
  // (Agregar/Quitar/Ver) y el ícono de carrito del encabezado eran los únicos elementos de la
  // pantalla sin permiso propio (2026-09-05). Visitantes SIN sesión los siguen viendo siempre
  // (isAnonymous en la plantilla); el permiso solo aplica a cuentas con sesión. Ver
  // migration_accion_tienda_carrito.sql.
  get puedeAgregarCarrito(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'agregar-carrito');
  }

  get puedeQuitarCarrito(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'quitar-carrito');
  }

  get puedeVerCarrito(): boolean {
    return this.authService.tieneAccion('tienda/buscar', 'ver-carrito');
  }

  // Reemplaza el viejo isAdminUser (roles.includes('ROLE_ADMIN') a secas) para lo puramente
  // informativo de esta pantalla (badge "Deshabilitado", atenuar la tarjeta) -- mismo cambio ya
  // hecho en Modelos (esVistaAdmin), no requiere ninguna acción puntual, solo poder VER la
  // pantalla (2026-09-05).
  get esVistaAdmin(): boolean {
    return this.authService.tienePantalla('tienda/buscar');
  }

  // El botón ✏️ "Editar" vive en la tarjeta de ESTA pantalla (tienda/buscar) -- hasta 2026-09-08
  // dependía "prestado" del permiso de "tienda/venta" (otra pantalla), porque "tienda/update"
  // (destino real de editarVariante()) todavía no tiene fila propia en el catálogo de submenus.
  // Reportado por el usuario con capturas: marcar el checkbox "Editar" de Tienda en Gestión de
  // roles no hacía nada -- el botón seguía sin aparecer para un rol con Editar en tienda/buscar
  // pero no en tienda/venta. Se cambió a tieneEscritura('tienda/buscar') -- el propio permiso de
  // esta pantalla -- y SecurityConfig.pantallaEscribir ahora también acepta "tienda/buscar" para
  // el guardado real (POST /tienda/v1/guardarConImagenes), así el checkbox y el botón ya
  // coinciden con lo mismo.
  get puedeActualizarVariante(): boolean {
    return this.authService.tieneEscritura('tienda/buscar');
  }

  // Ambos marcados o ninguno de un par = no se filtra por esa dimension (se traen los dos casos).
  private get paramConStock(): boolean | undefined {
    return this.mostrarConStock === this.mostrarSinStock ? undefined : this.mostrarConStock;
  }
  private get paramConImagenes(): boolean | undefined {
    return this.mostrarConImagenes === this.mostrarSinImagenes ? undefined : this.mostrarConImagenes;
  }
  private get paramHabilitado(): boolean | undefined {
    return this.mostrarHabilitados === this.mostrarNoHabilitados ? undefined : this.mostrarHabilitados;
  }
  private get paramCodigoGenerado(): boolean | undefined {
    return this.mostrarCodigoGenerado === this.mostrarCodigoReal ? undefined : this.mostrarCodigoGenerado;
  }
  // Las dos casillas de código marcadas = traer generados (BRD-) y reales. Sin esto el back,
  // al no recibir codigoGenerado, escondía los generados (QA 2026-12-24).
  private get paramTodosLosCodigos(): boolean | undefined {
    return this.mostrarCodigoGenerado && this.mostrarCodigoReal ? true : undefined;
  }

  toggleFiltroAdmin(campo: 'mostrarConStock' | 'mostrarSinStock' | 'mostrarConImagenes'
      | 'mostrarSinImagenes' | 'mostrarHabilitados' | 'mostrarNoHabilitados'
      | 'mostrarCodigoGenerado' | 'mostrarCodigoReal'): void {
    if (!this.puedeVerAlgunFiltro) return;
    this[campo] = !this[campo];
    this.seleccionados.clear();
    this.aplicarFiltros(1);
  }

  // Rango de fecha — se dispara con (change) del <input type="date">, no con toggleFiltroAdmin
  // (ese es solo para los pares booleanos tri-estado).
  onFechaFiltroChange(): void {
    if (!this.puedeVerAlgunFiltro) return;
    this.seleccionados.clear();
    this.aplicarFiltros(1);
  }

  private apagarFiltrosAdmin(): void {
    this.mostrarConStock = false;
    this.mostrarSinStock = false;
    this.mostrarConImagenes = false;
    this.mostrarSinImagenes = false;
    this.mostrarHabilitados = false;
    this.mostrarNoHabilitados = false;
    this.mostrarCodigoGenerado = false;
    this.mostrarCodigoReal = false;
    this.fechaDesde = '';
    this.fechaHasta = '';
  }

  /** Quita los de admin; si quedan talla/color/marca/precio, se vuelve a buscar con esos. */
  limpiarFiltrosAdmin(): void {
    this.apagarFiltrosAdmin();
    this.seleccionados.clear();
    this.aplicarFiltros(1);
  }

  /**
   * Una sola búsqueda con TODOS los filtros activos (QA 2026-10-08). Antes los de admin (stock,
   * habilitadas, imágenes, código, fechas) y los del catálogo (talla, color, marca, precio) iban por
   * dos búsquedas y cada una ignoraba a la otra; al quitar un filtro se volvía a buscar con la de
   * admin aunque solo quedaran filtros del catálogo. Ahora:
   * - quien puede ver los filtros de admin → todo junto en admin/filtrar (ve también sin stock,
   *   deshabilitados y sin foto, igual que su lista sin filtros);
   * - un cliente (solo talla/color/marca/precio) → buscar-filtrado (catálogo público);
   * - sin filtros → la lista normal.
   */
  private aplicarFiltros(pagina: number, refrescar = false): void {
    if (this.avisoRangoPrecio) return;
    if (this.hayFiltrosAdminActivos || (this.puedeVerAlgunFiltro && this.hayFiltrosPublicosActivos)) {
      this.aplicarFiltrosAdmin(pagina, refrescar);
    } else if (this.hayFiltrosPublicosActivos) {
      this.aplicarFiltrosPublicos(pagina, refrescar);
    } else {
      // Sin filtros: la caché de la lista puede tener el resultado filtrado de antes con el mismo
      // término y página, y buscarPagina la reusaría tal cual.
      this.varianteService.invalidarCache();
      this.varianteService.setFiltrosCache(null);
      // Regla del dueño (2026-11-10): «Todas» NO se recuerda entre recargas; al recargar abre con los filtros por defecto configurados.
      this.preferenciaFiltro.borrar('tienda-buscar');
      // terminoParaBackend y no el termino crudo: un termino de 1-2 letras no sale a buscar.
      this.buscarPagina(this.terminoParaBackend, pagina, refrescar);
    }
  }

  /** Todos los filtros juntos, para recordarlos al volver a la pantalla y entre sesiones. */
  private get filtrosActuales(): Record<string, unknown> {
    return {
      mostrarConStock: this.mostrarConStock,
      mostrarSinStock: this.mostrarSinStock,
      mostrarConImagenes: this.mostrarConImagenes,
      mostrarSinImagenes: this.mostrarSinImagenes,
      mostrarHabilitados: this.mostrarHabilitados,
      mostrarNoHabilitados: this.mostrarNoHabilitados,
      mostrarCodigoGenerado: this.mostrarCodigoGenerado,
      mostrarCodigoReal: this.mostrarCodigoReal,
      fechaDesde: this.fechaDesde,
      fechaHasta: this.fechaHasta,
      filtroTalla: this.filtroTalla,
      filtroColor: this.filtroColor,
      filtroMarca: this.filtroMarca,
      filtroCategoria: this.filtroCategoria,
      filtroPrecioMin: this.filtroPrecioMin,
      filtroPrecioMax: this.filtroPrecioMax
    };
  }

  private aplicarFiltrosAdmin(pagina: number, refrescar = false): void {
    const { paginaParaBack, tamanio } = this.empezarCarga(pagina, refrescar);
    this.varianteService.invalidarCache();
    // Solo cuenta la última respuesta: si una búsqueda vieja llega después, se ignora.
    const id = ++this.reqId;
    this.varianteService.adminFiltrar({
      nombreOCodigo: this.terminoParaBackend || undefined,
      conStock: this.paramConStock,
      conImagenes: this.paramConImagenes,
      habilitado: this.paramHabilitado,
      codigoGenerado: this.paramCodigoGenerado,
      todosLosCodigos: this.paramTodosLosCodigos,
      fechaDesde: this.fechaDesde || undefined,
      fechaHasta: this.fechaHasta || undefined,
      talla: this.filtroTalla || undefined,
      color: this.filtroColor || undefined,
      marca: this.filtroMarca || undefined,
      categoria: this.categoriaParaBackend,
      precioMin: this.filtroPrecioMin ?? undefined,
      precioMax: this.filtroPrecioMax ?? undefined
    }, paginaParaBack, tamanio).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        if (this.reqId !== id) return;
        this.recibirArticulos(res, pagina, refrescar);
        this.varianteService.setCache(this.variantes, this.paginaActual, this.totalPaginas, this.terminoBusqueda);
        if (pagina > 1 && !refrescar) return;   // «cargar más» no cambia los filtros: no se vuelven a guardar en cada vuelta del scroll
        const filtros = this.filtrosActuales;
        this.varianteService.setFiltrosCache(filtros);
        this.preferenciaFiltro.guardar('tienda-buscar', filtros);
      },
      error: (err) => {
        if (this.reqId !== id) return;
        if (this.terminarCargaDeMasConError(pagina, refrescar)) return;
        this.buscando = false;
        if (err.status === 404) { this.variantes = []; this.totalPaginas = 0; this.sinResultados = true; }
        else Swal.fire({ icon: 'error', title: 'Error al filtrar', text: err?.error?.mensaje ?? 'No se pudo aplicar el filtro.' });
      }
    });
  }

  // ── Filtros públicos del catálogo (talla / color / marca / precio) ───

  get hayFiltrosPublicosActivos(): boolean {
    return !!this.filtroTalla || !!this.filtroColor || !!this.filtroMarca || !!this.filtroCategoria
        || this.filtroPrecioMin !== null || this.filtroPrecioMax !== null;
  }

  onFiltroPublicoChange(): void {
    this.seleccionados.clear();
    this.aplicarFiltros(1);
  }

  /** QA 2026-12-13 (M2-5): un rango al revés o negativo no se manda; se dice por qué. */
  get avisoRangoPrecio(): string {
    const minimo = this.filtroPrecioMin;
    const maximo = this.filtroPrecioMax;
    if ((minimo !== null && minimo < 0) || (maximo !== null && maximo < 0)) {
      return 'Los precios no pueden ser negativos.';
    }
    if (minimo !== null && maximo !== null && minimo > maximo) {
      return 'El precio mínimo no puede ser mayor que el máximo.';
    }
    return '';
  }

  /** $ mín / $ máx: espera a que termines de escribir. */
  onPrecioChange(): void {
    this.precioSubject.next();
  }

  /** Quita talla/color/marca/precio; si quedan filtros de admin, se vuelve a buscar con esos. */
  limpiarFiltrosPublicos(): void {
    this.filtroTalla = '';
    this.filtroColor = '';
    this.filtroMarca = '';
    this.filtroCategoria = '';
    this.filtroPrecioMin = null;
    this.filtroPrecioMax = null;
    this.seleccionados.clear();
    this.aplicarFiltros(1);
  }

  private aplicarFiltrosPublicos(pagina: number, refrescar = false): void {
    const { paginaParaBack, tamanio } = this.empezarCarga(pagina, refrescar);
    this.varianteService.invalidarCache();
    const id = ++this.reqId;
    this.varianteService.buscarFiltrado({
      termino: this.terminoParaBackend || undefined,
      precioMin: this.filtroPrecioMin ?? undefined,
      precioMax: this.filtroPrecioMax ?? undefined,
      talla: this.filtroTalla || undefined,
      color: this.filtroColor || undefined,
      marca: this.filtroMarca || undefined,
      categoria: this.categoriaParaBackend,
    }, paginaParaBack, tamanio).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        if (this.reqId !== id) return;
        this.recibirArticulos(res, pagina, refrescar);
        this.varianteService.setCache(this.variantes, this.paginaActual, this.totalPaginas, this.terminoBusqueda);
        if (pagina > 1 && !refrescar) return;   // «cargar más» no cambia los filtros: no se vuelven a guardar en cada vuelta del scroll
        const filtros = this.filtrosActuales;
        this.varianteService.setFiltrosCache(filtros);
        this.preferenciaFiltro.guardar('tienda-buscar', filtros);
      },
      error: (err) => {
        if (this.reqId !== id) return;
        if (this.terminarCargaDeMasConError(pagina, refrescar)) return;
        this.buscando = false;
        Swal.fire({ icon: 'error', title: 'Error al filtrar', text: err?.error?.mensaje ?? 'No se pudo aplicar el filtro.' });
      }
    });
  }

  private cargarResumen(pagina: number, refrescar = false): void {
    const id = ++this.reqId;
    const { paginaParaBack, tamanio } = this.empezarCarga(pagina, refrescar);
    this.varianteService.getPorProductoPaginadoResumen(this.productoId, paginaParaBack, tamanio)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: res => {
          if (this.reqId !== id) return;
          this.recibirArticulos(res, pagina, refrescar);
        },
        error: () => {
          if (this.reqId !== id) return;
          if (this.terminarCargaDeMasConError(pagina, refrescar)) return;
          this.buscando = false;
        }
      });
  }

  // ── Scroll infinito (2026-12-22; antes había botones «Anterior / Siguiente») ──────────

  /** Al acercarse al final de la lista: pide la siguiente página y la agrega abajo, sin quitar las que ya se ven. */
  cargarMas(): void {
    if (this.buscando || this.cargandoMas || this.paginaActual >= this.totalPaginas) return;
    const siguiente = this.paginaActual + 1;
    if (this.productoId > 0) this.cargarResumen(siguiente);
    else this.aplicarFiltros(siguiente);
  }

  /**
   * Prende el aviso que toca y dice qué pedir. La página 1 es una búsqueda nueva; una página siguiente es «cargar más». Al refrescar
   * lo que ya se ve (volver a la pantalla, foto nueva) se piden de una vez todas las cargas hechas desde la 1, para no perder el lugar.
   */
  private empezarCarga(pagina: number, refrescar: boolean): { paginaParaBack: number; tamanio: number } {
    if (pagina > 1 && !refrescar) this.cargandoMas = true;
    else this.buscando = true;
    if (!refrescar) return { paginaParaBack: pagina, tamanio: BuscarComponent.ARTICULOS_POR_CARGA };
    const cargasARefrescar = Math.min(pagina, BuscarComponent.CARGAS_QUE_SE_REFRESCAN);
    return { paginaParaBack: 1, tamanio: cargasARefrescar * BuscarComponent.ARTICULOS_POR_CARGA };
  }

  /** Pone en pantalla lo que llegó: una búsqueda nueva o un refresco reemplazan la lista; «cargar más» la alarga. */
  private recibirArticulos(respuesta: IVarianteResumenPaginable, pagina: number, refrescar: boolean): void {
    const articulosQueLlegaron = respuesta.t ?? [];
    const esCargaDeMas = pagina > 1 && !refrescar;
    if (esCargaDeMas) {
      // Si alguien dio de alta un artículo entre una carga y otra, el corrimiento repetiría uno que ya está en pantalla.
      const idsEnPantalla = new Set(this.variantes.map(articulo => articulo.id));
      this.variantes = [...this.variantes, ...articulosQueLlegaron.filter(articulo => !idsEnPantalla.has(articulo.id))];
    } else {
      this.variantes = articulosQueLlegaron;
    }
    this.paginaActual = refrescar ? Math.min(pagina, BuscarComponent.CARGAS_QUE_SE_REFRESCAN) : pagina;
    // El refresco pidió una página más grande: su totalPaginas no sirve, se saca del total de artículos.
    this.totalPaginas = refrescar
      ? Math.ceil((respuesta.totalRegistros ?? 0) / BuscarComponent.ARTICULOS_POR_CARGA)
      : respuesta.totalPaginas;
    this.sinResultados = this.variantes.length === 0;
    this.buscando = false;
    this.cargandoMas = false;
    this.seguirSiElFinalSigueALaVista();
  }

  /** Si «cargar más» falla, la lista se queda como estaba y deja de pedir; regresa true para no tocar nada más. */
  private terminarCargaDeMasConError(pagina: number, refrescar: boolean): boolean {
    if (pagina <= 1 || refrescar) return false;
    this.cargandoMas = false;
    this.totalPaginas = this.paginaActual;
    return true;
  }

  /** En una pantalla alta 12 tarjetas pueden no llegar al final: si la marca sigue a la vista, se pide otra carga. */
  private seguirSiElFinalSigueALaVista(): void {
    setTimeout(() => {
      const marca = this.marcaDelFinal;
      if (marca && marca.isConnected && marca.getBoundingClientRect().top < window.innerHeight + 600) this.cargarMas();
    });
  }

  /** Artículo al que se le está agregando una foto (cuadro «Agregar foto»); `null` = cerrado. */
  articuloParaFoto: { id: number; nombre: string } | null = null;

  abrirAgregarFoto(v: IVarianteResumen): void {
    const detalle = [v.talla, v.color].filter(Boolean).join(' · ');
    this.articuloParaFoto = { id: v.id, nombre: [v.nombreProducto || 'Artículo', detalle].filter(Boolean).join(' — ') };
  }

  /** La foto ya quedó: se vuelve a cargar la página para que la tarjeta la muestre. */
  alAgregarseFoto(): void {
    this.imagenesFallidas.clear();
    this.recargarPagina();
  }

  private recargarPagina(): void {
    const p = this.paginaActual || 1;
    if (this.productoId > 0) this.cargarResumen(p, true);
    else this.aplicarFiltros(p, true);
  }

  // ── Carrito variante ───────────────────────────────────────────────

  agregarCarrito(v: IVarianteResumen): void {
    const ok = this.carritoVariante.agregar(v);
    if (!ok) {
      Swal.fire({
        icon: 'warning', title: 'Sin stock',
        text: `No hay más unidades disponibles.`, timer: 2000, showConfirmButton: false
      });
    }
  }

  eliminarCarrito(v: IVarianteResumen): void {
    this.carritoVariante.eliminar(v.id);
  }

  // ── Favoritos ──────────────────────────────────────────────────────

  esFavorito(v: IVarianteResumen): boolean {
    return this.favoritosIds.has(v.id);
  }

  toggleFavorito(v: IVarianteResumen): void {
    if (this.isAnonymous) return;
    const eraFavorito = this.favoritosIds.has(v.id);
    // Optimista: refleja el cambio de inmediato, revierte solo si el back falla.
    if (eraFavorito) this.favoritosIds.delete(v.id);
    else this.favoritosIds.add(v.id);

    const obs = eraFavorito ? this.favoritoService.quitar(v.id) : this.favoritoService.agregar(v.id);
    obs.pipe(takeUntil(this.destroy$)).subscribe({
      error: err => {
        if (eraFavorito) this.favoritosIds.add(v.id);
        else this.favoritosIds.delete(v.id);
        const msg: string = err?.error?.mensaje ?? err?.error?.message ?? '';
        // Red de seguridad: si el corazón alcanzó a mostrarse (la carga inicial no falló, pero
        // el perfil sigue incompleto), no se le deja un error muerto — se le ofrece la salida.
        if (msg.toLowerCase().includes('perfil de cliente')) {
          this.favoritosDisponibles = false;
          Swal.fire({
            icon: 'info',
            title: 'Falta completar tus datos',
            text: 'Para guardar favoritos necesitamos tu nombre, apellido y teléfono.',
            showCancelButton: true,
            confirmButtonText: 'Completar mis datos',
            cancelButtonText: 'Ahora no'
          }).then(r => { if (r.isConfirmed) this.router.navigate(['/clientes/mis-datos'], { queryParams: { volver: this.router.url } }); });
          return;
        }
        Swal.fire({ icon: 'error', title: 'Error', text: msg || 'No se pudo actualizar favoritos.' });
      }
    });
  }

  verCarrito(): void {
    this.router.navigate(['/tienda/carrito']);
  }

  // Se manda el `productoId` que ya viene en el resumen para que la ficha no tenga que pedirlo
  // con `getOne`, que es ADMIN-only desde 2026-08-11 y le daría 403 a un cliente.
  irDetalle(v: IVarianteResumen): void {
    this.router.navigate(['/tienda/detalle', v.id], {
      queryParams: v.productoId ? { productoId: v.productoId } : {}
    });
  }

  editarVariante(v: IVarianteResumen): void {
    this.varianteService.getOne(v.id).subscribe({
      next: variante => {
        this.varianteService.setVarianteUpdate(variante);
        this.router.navigate(['/tienda/update']);
      },
      error: () => {
        // Si falla, navega con los datos que tenemos
        this.varianteService.setVarianteUpdate({ id: v.id, talla: v.talla, color: v.color,
          marca: v.marca, presentacion: v.presentacion, stock: v.stock, descripcion: v.descripcion,
          contenidoNeto: v.contenidoNeto } as any);
        this.router.navigate(['/tienda/update']);
      }
    });
  }

  estaEnCarrito(v: IVarianteResumen): boolean {
    return this.carritoVariante.estaEnCarrito(v.id);
  }

  cantidadEnCarrito(v: IVarianteResumen): number {
    return this.carritoVariante.cantidadEnCarrito(v.id);
  }

  // Stock real menos lo que ya está en el carrito — así el número que ve el usuario baja
  // conforme agrega, en vez de quedarse fijo mientras el botón ya está deshabilitado.
  stockDisponible(v: IVarianteResumen): number {
    return Math.max(0, (v.stock ?? 0) - this.cantidadEnCarrito(v));
  }

  /** Hay piezas, pero todas ya están en el carrito (re-prueba QA 2026-12-13: decía «Agotado»). */
  yaTodoEnCarrito(v: IVarianteResumen): boolean {
    const stock = v.stock ?? 0;
    return stock > 0 && this.cantidadEnCarrito(v) >= stock;
  }

  /** Etiqueta de existencias de la tarjeta: lo que aún se puede agregar. */
  textoDeStock(v: IVarianteResumen): string {
    if (this.yaTodoEnCarrito(v)) return 'Ya está en tu carrito';
    const disponibles = this.stockDisponible(v);
    if (disponibles === 0) return 'Agotado';
    return disponibles + (disponibles === 1 ? ' unidad' : ' unidades');
  }

  stockAgotado(v: IVarianteResumen): boolean {
    const stock = v.stock ?? 0;
    return stock === 0 || this.cantidadEnCarrito(v) >= stock;
  }

  get totalEnCarrito(): number {
    return this.carritoVariante.total;
  }

  // ── Helpers ────────────────────────────────────────────────────────

  colorHeader(color: string): string {
    const map: Record<string, string> = {
      negro:    'linear-gradient(135deg,#424242,#616161)',
      azul:     'linear-gradient(135deg,#1e88e5,#42a5f5)',
      rojo:     'linear-gradient(135deg,#e53935,#ef5350)',
      blanco:   'linear-gradient(135deg,#78909c,#90a4ae)',
      verde:    'linear-gradient(135deg,#43a047,#66bb6a)',
      amarillo: 'linear-gradient(135deg,#fb8c00,#ffa726)',
      gris:     'linear-gradient(135deg,#546e7a,#78909c)',
      rosa:     'linear-gradient(135deg,#e91e63,#f06292)',
      morado:   'linear-gradient(135deg,#7b1fa2,#ab47bc)',
      naranja:  'linear-gradient(135deg,#f4511e,#ff7043)',
      cafe:     'linear-gradient(135deg,#6d4c41,#8d6e63)',
      beige:    'linear-gradient(135deg,#8d6e63,#a1887f)',
      turquesa: 'linear-gradient(135deg,#00897b,#26a69a)',
      celeste:  'linear-gradient(135deg,#039be5,#29b6f6)',
    };
    return map[(color ?? '').toLowerCase().trim()]
      ?? 'linear-gradient(135deg,#5c6bc0,#7986cb)';
  }

  stockClase(stock: number): string {
    if (stock === 0) return 'badge bg-danger';
    if (stock <= 3)  return 'badge bg-warning text-dark';
    return 'badge bg-success';
  }

  // ── Escáner de código de barras ────────────────────────────────────

  async iniciarEscaner(): Promise<void> {
    this.escaneando = true;
    await new Promise(r => setTimeout(r, 150));
    try {
      this.controlesEscaner = await iniciarEscanerConAutofoco(
        this.videoScanner.nativeElement,
        (result, _err, controls) => {
          if (result) {
            const codigo = result.getText();
            this.terminoBusqueda = codigo;
            this.aplicarFiltros(1);
            controls.stop();
            this.escaneando = false;
          }
        }
      );
    } catch {
      Swal.fire({ icon: 'error', title: 'No se pudo acceder a la cámara', text: 'Verifica que el navegador tiene permiso de cámara.' });
      this.escaneando = false;
    }
  }

  /** El código llegó del celular (botón «📱»): se busca igual que si se hubiera escaneado con la cámara. */
  alRecibirCodigoDelCelular(codigo: string): void {
    this.terminoBusqueda = codigo;
    this.aplicarFiltros(1);
  }

  detenerEscaner(): void {
    this.controlesEscaner?.stop();
    this.controlesEscaner = null;
    this.escaneando = false;
  }

  // ── Habilitar / Deshabilitar ───────────────────────────────────────

  estaHabilitado(v: IVarianteResumen): boolean {
    return v.habilitado !== '0';
  }

  toggleSeleccion(id: number): void {
    if (this.seleccionados.has(id)) {
      this.seleccionados.delete(id);
    } else {
      this.seleccionados.add(id);
    }
  }

  get todoSeleccionado(): boolean {
    return this.variantes.length > 0 && this.variantes.every(v => this.seleccionados.has(v.id));
  }

  toggleTodos(): void {
    if (this.todoSeleccionado) {
      this.variantes.forEach(v => this.seleccionados.delete(v.id));
    } else {
      this.variantes.forEach(v => this.seleccionados.add(v.id));
    }
  }

  // Al deshabilitar, el back deja el artículo en 0 y ese stock vuelve al disponible del producto.
  // Por eso al habilitarlo de nuevo entra sin stock y la tienda no lo muestra (pide stock > 0):
  // se avisa antes, y se deja decidir si se habilita igual.
  habilitarVariante(v: IVarianteResumen, habilitar: boolean): void {
    if (habilitar && !v.stock) {
      this.confirmarHabilitarSinStock(1).then(ok => { if (ok) this.ejecutarHabilitarVariante(v, habilitar); });
      return;
    }
    this.ejecutarHabilitarVariante(v, habilitar);
  }

  private ejecutarHabilitarVariante(v: IVarianteResumen, habilitar: boolean): void {
    this.varianteService.habilitarVariante(v.id, habilitar).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        v.habilitado = habilitar ? '1' : '0';
        if (!habilitar) v.stock = 0;
        this.varianteService.invalidarCache();
        Swal.fire({ icon: 'success', title: habilitar ? 'Artículo habilitado' : 'Artículo deshabilitado', timer: 1500, showConfirmButton: false });
        if (habilitar) this.recargarPagina();
      },
      error: (err) => Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo cambiar el estado.' })
    });
  }

  private confirmarHabilitarSinStock(cuantos: number): Promise<boolean> {
    return Swal.fire({
      icon: 'warning',
      title: cuantos === 1 ? 'Este artículo no tiene stock' : `${cuantos} artículos no tienen stock`,
      html: 'Al deshabilitarlo su stock volvió al disponible del producto. Habilitarlo no le devuelve '
          + 'stock: no va a aparecer en la tienda hasta que se lo asignes editándolo (y si el producto '
          + 'ya no tiene disponible, primero hay que subirle stock al producto).<br><br>'
          + '¿Habilitarlo de todas formas?',
      showCancelButton: true,
      confirmButtonText: 'Habilitar de todas formas',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-warning-to)'
    }).then(r => r.isConfirmed);
  }

  /**
   * Baja logica: el back deja el modelo en habilitado=0 y le borra las fotos. El historial de
   * ventas y pedidos NO se toca, por eso el texto dice "dar de baja" y no "eliminar".
   */
  confirmarDarDeBaja(v: IVarianteResumen): void {
    if (this.dandoDeBajaId) return;
    Swal.fire({
      titleText: `¿Dar de baja ${[v.nombreProducto, v.talla, v.color].filter(Boolean).join(' · ') || 'este artículo'}?`,
      html: 'Deja de mostrarse en la tienda y <b>pierde sus fotos</b>.<br>'
          + 'El historial de ventas y pedidos se conserva.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, dar de baja',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-danger)'
    }).then(result => {
      if (!result.isConfirmed) return;
      this.dandoDeBajaId = v.id;
      this.varianteService.darDeBaja(v.id).pipe(takeUntil(this.destroy$)).subscribe({
        next: () => {
          this.dandoDeBajaId = null;
          this.variantes = this.variantes.filter(x => x.id !== v.id);
          this.seleccionados.delete(v.id);
          this.varianteService.invalidarCache();
          Swal.fire({ icon: 'success', title: 'Artículo dado de baja', timer: 1500, showConfirmButton: false });
        },
        error: (err) => {
          this.dandoDeBajaId = null;
          Swal.fire({ icon: 'error', title: 'No se pudo dar de baja', text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
        }
      });
    });
  }

  cambiandoPrecioId: number | null = null;

  /**
   * Precio de UN artículo: los demás del mismo producto no cambian. El precio normal se ve pero
   * no se toca (se cambia al editar el producto).
   *
   * Dos checks que se excluyen, "Precio venta" y "Precio descuento": con descuento el artículo se
   * vende a ese precio para todos hasta que se vuelva a elegir "Precio venta" (R8 del back). En
   * el carrito, desmarcar "Usar" cobra el normal solo en esa venta, sin cambiar el artículo.
   *
   * Si el artículo ya tiene precio propio, "Usar el del modelo" se lo quita.
   */
  cambiarPrecio(v: IVarianteResumen): void {
    if (this.cambiandoPrecioId) return;
    // El descuento no viene en la lista (R9): se pide al abrir y se suelta al cerrar.
    this.cambiandoPrecioId = v.id;
    this.varianteService.descuentoArticulo(v.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: d => {
        this.cambiandoPrecioId = null;
        this.abrirModalPrecio(v, d.tieneDescuento ? d.precioRebaja : 0);
      },
      error: err => {
        this.cambiandoPrecioId = null;
        Swal.fire({ icon: 'error', title: 'No se pudo consultar el precio',
          text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
      }
    });
  }

  private abrirModalPrecio(v: IVarianteResumen, descuentoActual: number): void {
    const normal = v.precioNormal ?? v.precio ?? 0;
    const teniaDescuentoActivo = !!v.usarDescuento;
    const pesos = (n: number) => `$${n.toFixed(2)}`;
    const nombre = [v.nombreProducto || 'este artículo', v.talla, v.color].filter(Boolean).join(' · ');
    const valorCaja = descuentoActual > 0 && descuentoActual < normal ? descuentoActual : '';

    const resumen = (conDescuento: boolean, desc: number): string => {
      if (!(normal > 0)) return 'Este artículo no tiene precio normal. Pónselo al editar el producto';
      // Hotfix 2026-12-16: con "Precio venta" también se guarda el descuento, para darlo solo en la venta.
      if (!conDescuento) {
        if (!(desc > 0)) return `Se vende a <b>${pesos(normal)}</b>`;
        if (desc >= normal) return `El precio con descuento tiene que ser menor al normal (${pesos(normal)})`;
        return `Se vende a <b>${pesos(normal)}</b>. En la venta puedes dar <b>${pesos(desc)}</b> solo a las piezas que elijas (carrito: "Usar").`;
      }
      if (!(desc > 0)) return 'Escribe el precio con descuento, o elige "Precio venta"';
      if (desc >= normal) return `El precio con descuento tiene que ser menor al normal (${pesos(normal)})`;
      return `Se vende a <b>${pesos(desc)}</b> (descuento de ${pesos(normal - desc)}). En el carrito puedes cobrar el normal en una venta quitando "Usar".`;
    };

    Swal.fire({
      titleText: `💲 Precio de ${nombre}`,
      html: `
        <p style="font-size:.85rem;margin:0 0 .8rem">Cambia el precio <b>solo de este artículo</b>. Los demás del
          producto se quedan igual, y los pedidos y ventas ya hechos conservan su precio.</p>
        <label style="display:flex;align-items:center;gap:.5rem;text-align:left;font-size:.85rem;cursor:pointer">
          <input id="sw-usar-venta" type="checkbox" ${teniaDescuentoActivo ? '' : 'checked'}> Precio venta
        </label>
        <input id="sw-precio-normal" type="number" class="swal2-input" aria-label="Precio venta"
               style="margin:.3rem 0 .2rem;width:100%;opacity:.6;cursor:not-allowed" value="${normal}" disabled>
        <small style="display:block;text-align:left;font-size:.75rem;opacity:.75;margin-bottom:.8rem">El precio venta se cambia al editar el producto.</small>
        <label style="display:flex;align-items:center;gap:.5rem;text-align:left;font-size:.85rem;cursor:pointer">
          <input id="sw-usar-desc" type="checkbox" ${teniaDescuentoActivo ? 'checked' : ''}> Precio descuento
        </label>
        <input id="sw-precio-desc" type="number" min="0" step="0.01" class="swal2-input" aria-label="Precio descuento"
               style="margin:.3rem 0 .2rem;width:100%" value="${valorCaja}" placeholder="Precio con descuento">
        <small style="display:block;text-align:left;font-size:.75rem;opacity:.75;margin-bottom:.4rem">Con "Precio venta" la tienda sigue en el normal y el descuento solo lo das tú en la venta.</small>
        <p id="sw-precio-resumen" aria-live="polite" style="font-size:.85rem;margin:0;text-align:left">${resumen(teniaDescuentoActivo, Number(valorCaja || 0))}</p>
        ${v.precioPropio ? '<p style="font-size:.78rem;margin:.6rem 0 0;text-align:left;opacity:.8">Este artículo ya tiene precio propio.</p>' : ''}`,
      showCancelButton: true,
      showDenyButton: !!v.precioPropio,
      confirmButtonText: 'Guardar precio',
      denyButtonText: 'Usar el del producto',
      cancelButtonText: 'Cancelar',
      focusConfirm: false,
      didOpen: () => {
        const usarVenta = document.getElementById('sw-usar-venta') as HTMLInputElement;
        const usarDesc = document.getElementById('sw-usar-desc') as HTMLInputElement;
        const inDesc = document.getElementById('sw-precio-desc') as HTMLInputElement;
        const salida = document.getElementById('sw-precio-resumen') as HTMLElement;
        // Siempre queda exactamente uno marcado: marcar uno apaga el otro, y desmarcar uno prende el otro.
        const elegir = (conDescuento: boolean) => {
          usarDesc.checked = conDescuento;
          usarVenta.checked = !conDescuento;
          if (conDescuento) { inDesc.focus(); inDesc.select(); }
          refrescar();
        };
        const refrescar = () => {
          Swal.resetValidationMessage();
          salida.innerHTML = resumen(usarDesc.checked, Number(inDesc.value || 0));
        };
        usarVenta.addEventListener('change', () => elegir(!usarVenta.checked));
        usarDesc.addEventListener('change', () => elegir(usarDesc.checked));
        inDesc.addEventListener('input', refrescar);
        if (usarDesc.checked) { inDesc.focus(); inDesc.select(); }
      },
      preConfirm: () => {
        const conDescuento = (document.getElementById('sw-usar-desc') as HTMLInputElement).checked;
        const caja = Number((document.getElementById('sw-precio-desc') as HTMLInputElement).value || 0);
        if (!(normal > 0)) {
          Swal.showValidationMessage('Este artículo no tiene precio normal. Pónselo al editar el producto');
          return false;
        }
        // Las mismas reglas que valida el back (hotfix 2026-12-16): número, hasta 2 decimales, menor al normal.
        if (!Number.isFinite(caja) || caja < 0) {
          Swal.showValidationMessage('Escribe el precio con descuento con números, o déjalo vacío');
          return false;
        }
        if (Math.abs(caja * 100 - Math.round(caja * 100)) > 1e-6) {
          Swal.showValidationMessage('El precio con descuento solo puede llevar hasta dos decimales (centavos)');
          return false;
        }
        if (conDescuento && !(caja > 0)) {
          Swal.showValidationMessage('Escribe el precio con descuento, o elige "Precio venta"');
          return false;
        }
        if (caja > 0 && caja >= normal) {
          Swal.showValidationMessage(`El precio con descuento tiene que ser menor al normal (${pesos(normal)})`);
          return false;
        }
        return { conDescuento, descuento: caja };
      }
    }).then(r => {
      if (r.isDenied) {
        this.guardarPrecioArticulo(v, this.varianteService.usarPrecioDelProducto(v.id));
        return;
      }
      if (!r.isConfirmed || !r.value) return;
      const { conDescuento, descuento } = r.value;
      // Con "Precio venta", sin descuento activo y sin cambiar el monto no cambia nada: no se guarda,
      // para no dejarle al artículo un precio propio que nadie pidió.
      if (!conDescuento && !teniaDescuentoActivo && Math.abs(descuento - descuentoActual) < 0.005) return;
      // Hotfix 2026-12-16: con "Precio venta" se guarda el descuento escrito (o 0 si se vació) sin
      // activarlo: la tienda sigue en el normal y el admin lo da en la venta a las piezas que elija.
      this.guardarPrecioArticulo(v, this.varianteService.cambiarPrecioArticulo(v.id, normal, descuento, conDescuento));
    });
  }

  private guardarPrecioArticulo(v: IVarianteResumen, peticion: Observable<IPreciosArticulo>): void {
    this.cambiandoPrecioId = v.id;
    peticion.pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        this.cambiandoPrecioId = null;
        v.precio = res.precioACobrar;
        v.precioNormal = res.precioVenta;
        v.usarDescuento = res.usarDescuento;
        v.precioPropio = res.propio;
        // Si ya estaba en el carrito, se cobra al precio nuevo (si no, el back lo rechazaría al cobrar).
        this.carritoVariante.actualizarPrecios(v.id, res.precioVenta, res.precioACobrar, res.usarDescuento);
        this.varianteService.invalidarCache();
        Swal.fire({
          icon: res.vendeBajoCosto ? 'warning' : 'success',
          title: res.propio ? 'Precio del artículo guardado' : 'Vuelve al precio del producto',
          text: res.vendeBajoCosto
            ? `Ojo: el precio con descuento ($${res.precioRebaja.toFixed(2)}) queda por debajo de lo que costó.`
            : (res.usarDescuento
                ? `Se vende a $${res.precioACobrar.toFixed(2)} con descuento. El normal es $${res.precioVenta.toFixed(2)}.`
                : `Se vende a $${res.precioVenta.toFixed(2)}.`),
          timer: res.vendeBajoCosto ? undefined : 2200,
          showConfirmButton: res.vendeBajoCosto
        });
      },
      error: err => {
        this.cambiandoPrecioId = null;
        Swal.fire({ icon: 'error', title: 'No se pudo cambiar el precio',
          text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
      }
    });
  }

  habilitarLote(habilitar: boolean): void {
    if (this.seleccionados.size === 0 || this.procesandoLote) return;
    const sinStock = habilitar
      ? this.variantes.filter(v => this.seleccionados.has(v.id) && !v.stock).length
      : 0;
    if (sinStock > 0) {
      this.confirmarHabilitarSinStock(sinStock).then(ok => { if (ok) this.ejecutarHabilitarLote(habilitar); });
      return;
    }
    this.ejecutarHabilitarLote(habilitar);
  }

  private ejecutarHabilitarLote(habilitar: boolean): void {
    const ids = Array.from(this.seleccionados);
    this.procesandoLote = true;
    this.varianteService.habilitarLote(ids, habilitar).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.variantes.forEach(v => {
          if (!this.seleccionados.has(v.id)) return;
          v.habilitado = habilitar ? '1' : '0';
          if (!habilitar) v.stock = 0;
        });
        this.seleccionados.clear();
        this.procesandoLote = false;
        this.varianteService.invalidarCache();
        // Al habilitar, el back puede recortar el stock a lo libre del modelo y lo dice en el
        // mensaje; se recarga la página para que la card muestre el stock que quedó.
        const mensaje: string = typeof res?.data === 'string' ? res.data : '';
        if (habilitar && mensaje.includes('Se ajustó')) {
          Swal.fire({ icon: 'info', title: 'Artículos habilitados', text: mensaje });
        } else {
          Swal.fire({ icon: 'success', title: habilitar ? 'Artículos habilitados' : 'Artículos deshabilitados', timer: 1800, showConfirmButton: false });
        }
        if (habilitar) this.recargarPagina();
      },
      error: (err) => {
        this.procesandoLote = false;
        Swal.fire({ icon: 'error', title: 'Error en lote', text: err?.error?.mensaje ?? 'No se pudo procesar el lote.' });
      }
    });
  }

}
