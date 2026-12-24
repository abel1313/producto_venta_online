import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ViewChild } from '@angular/core';
import { MatMenuTrigger } from '@angular/material/menu';
import { Router } from '@angular/router';
import { IScannerControls } from '@zxing/browser';
import { iniciarEscanerConAutofoco } from '../../../shared/barcode-scanner.util';
import { AgGridAngular } from 'ag-grid-angular';
import { CellContextMenuEvent } from 'ag-grid-community';
import { forkJoin, Observable, of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, filter, map, switchMap, takeUntil } from 'rxjs/operators';
import { AuthService } from 'src/app/auth/auth.service';
import { IconService } from 'src/app/Icon/icon.service';
import { IDetalleProducto } from 'src/app/models';
import { CarritoService } from 'src/app/services/carrito/carrito.service';
import { VarianteService } from 'src/app/variante/service/variante.service';
import Swal from 'sweetalert2';
import { ModeloParaArticulos } from 'src/app/shared/alta-articulos/alta-articulos.component';
import { ProductoService } from '../../service/producto.service';
import { IProductoDTO, IProductoPaginable } from '../models';
import { CompartirService } from 'src/app/shared/compartir.service';
import { NegocioService, mezclarConPorDefecto, opcionDeLista, valoresParaPantalla } from 'src/app/negocio/negocio.service';
import { PreferenciaFiltroService } from 'src/app/shared/preferencia-filtro.service';
import { escaparHtml } from 'src/app/shared/escapar-html.util';
@Component({
  selector: 'app-all',
  templateUrl: './all.component.html',
  styleUrls: ['./all.component.scss']
})
export class AllComponent implements OnInit, AfterViewInit, OnChanges, OnDestroy {

  @ViewChild(MatMenuTrigger) menuTrigger!: MatMenuTrigger;
  @ViewChild('agGrid') agGrid!: AgGridAngular;
  @ViewChild('videoScanner') videoScanner!: ElementRef<HTMLVideoElement>;
  @Input() buscar?: string;
  @Input() paginacion?: IProductoPaginable<IProductoDTO[]>;
  @Input() itemAgregar?: string;
  @Input() itemEliminar?: string;
  @Input() styleTableWidth?: string = '100%';
  @Input() styleTableheight?: string = '400px';
  gridApi: any;
  private keyUpSubject = new Subject<string>();

  paginaPrimera: number = 1;
  paginaUltima: number = 0;
  totalPaginas: number = 0;

  rows: IProductoDTO[] = [];
  data: IProductoDTO[] = [];

  columns = [
    { field: 'nombre', headerName: 'Nombre' },
    { field: 'precioCosto', headerName: 'Precio Costo' },
    { field: 'piezas', headerName: 'Piezas' },
    { field: 'color', headerName: 'Color' },
    { field: 'precioVenta', headerName: 'Precio Venta' },
    { field: 'precioRebaja', headerName: 'Precio Rebaja' },
    { field: 'descripcion', headerName: 'Descripcion' },
    { field: 'stock', headerName: 'Stock' },
    { field: 'marca', headerName: 'Marca' },
    { field: 'contenido', headerName: 'Contenido' },
    { field: 'codigoBarras', headerName: 'Codigo Barras' },
  ];
  roles: string[] = [];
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
  sinResultados    = false;
  mensajeError     = '';
  seleccionados    = new Set<number>();
  procesandoLote   = false;

  /** Categorías (MAYÚSCULAS) para el selector; vacío = no se muestra. */
  categorias: string[] = [];
  /** Categoría elegida. Vacío = todas. Los filtros por defecto salen de Configuración → Filtros por defecto. */
  filtroCategoria = '';

  constructor(
    public iconImagen: IconService,
    private readonly router: Router,
    private readonly srvice: ProductoService,
    private readonly varianteService: VarianteService,
    private readonly serviceCarrito: CarritoService,
    private readonly authService: AuthService,
    private readonly compartirSvc: CompartirService,
    private readonly preferenciaFiltro: PreferenciaFiltroService,
    private readonly negocioService: NegocioService
  ) {

      this.keyUpSubject
      .pipe(
        filter(texto => texto.length >= 3),
        debounceTime(1500),
        distinctUntilChanged()
      )
      .subscribe(valor => {
        // Se compara contra el input de AHORA: el debounce de 1.5 s emite lo que se tecleo hace
        // rato, y si mientras tanto el usuario siguio borrando, buscarProd ya es otra cosa.
        // Leyendo this.buscarProd a ciegas se terminaba buscando con el termino vacio y la lista
        // quedaba vacia (reportado en QA: "borro el input y no regresa nada").
        if (valor !== this.buscarProd) return;
        if (this.buscaConFiltroDeAdmin) {
          this.aplicarFiltrosAdmin(1);
        } else {
          this.buscarProductoSinKey(this.paginaPrimera, valor);
        }
      });

  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['paginacion'] && this.paginacion?.t) {
      this.rows = [...this.paginacion.t]; // 🔥 Actualiza `rows` cuando `paginacion` cambie
    }
    this.serviceCarrito.carritoDetalle$.subscribe(detalle => {
      this.detalle = detalle;
    });
    this.authService.userRoles$.subscribe(roles => {
      this.roles = roles;
    });

  }
  get isAnonymous(): boolean {
    return !this.roles || this.roles.length === 0;
  }

  // ── Permisos granulares de esta pantalla (Fase 3, piloto en Modelos 2026-08-27) ────────
  // Reemplaza el viejo isAdminUser (roles.includes('ROLE_ADMIN') a secas, desconectado del
  // catalogo de pantallas/acciones) -- ahora cada boton pregunta exactamente por su propio
  // permiso, configurable desde Gestión de roles.

  /** ¿Ve esta pantalla en modo admin? Controla lo puramente informativo (badge "Deshabilitado",
   * atenuar la tarjeta) -- no requiere ninguna acción puntual, solo poder VER la pantalla. */
  get esVistaAdmin(): boolean {
    return this.authService.tienePantalla('productos/buscar');
  }

  /** El botón "Actualizar" navega a "Agregar modelo" -- su permiso real es esa otra pantalla,
   * no una acción de Modelos (así lo señaló el usuario: "en esa pantalla no está la opción de
   * editar el modelo, entonces no se pone ahí"). */
  get puedeActualizarProducto(): boolean {
    return this.authService.tienePantalla('productos/agregar');
  }

  get puedeHabilitar(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'habilitar');
  }

  get puedeEliminar(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'eliminar');
  }

  get puedeCrearVariantes(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'crear-variantes');
  }

  /** QA 2026-12-15: el botón «Detalle» y la foto de la tarjeta ya tienen permiso propio
   *  (migration_accion_productos_detalle.sql se lo da a todo perfil que ya veía la pantalla). */
  get puedeVerDetalle(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'ver-detalle');
  }

  get puedeCompartirImagen(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'compartir-imagen');
  }

  get puedeDescargarExcel(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'descargar-excel');
  }

  // Antes el escáner de código de barras (📷) era público -- cualquiera con acceso a Modelos lo
  // veía, sin permiso propio -- ver migration_accion_modelos_etiquetas_y_escaner.sql (2026-09-04).
  get puedeEscanear(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'escanear-codigo');
  }

  // Antes era un solo permiso "filtros-admin" que mostraba/ocultaba TODA la barra en bloque.
  // Se separó (2026-08-28) en un permiso por checkbox para poder darle a un rol, por ejemplo,
  // solo "Con stock" sin el resto -- ver migration_filtros_granulares.sql.
  get puedeFiltroConStock(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-con-stock');
  }

  get puedeFiltroSinStock(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-sin-stock');
  }

  get puedeFiltroConImagenes(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-con-imagenes');
  }

  get puedeFiltroSinImagenes(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-sin-imagenes');
  }

  get puedeFiltroHabilitados(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-habilitados');
  }

  get puedeFiltroNoHabilitados(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-no-habilitados');
  }

  get puedeFiltroCodigoGenerado(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-codigo-generado');
  }

  get puedeFiltroCodigoReal(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-codigo-real');
  }

  get puedeFiltroFecha(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'filtro-fecha-creacion');
  }

  /** Cualquiera de los 9 filtros individuales -- controla si se muestra la barra completa y el
   * botón "Limpiar filtros" (que limpia los que estén visibles, no los que no). */
  get puedeVerAlgunFiltro(): boolean {
    return this.puedeFiltroConStock || this.puedeFiltroSinStock
        || this.puedeFiltroConImagenes || this.puedeFiltroSinImagenes
        || this.puedeFiltroHabilitados || this.puedeFiltroNoHabilitados
        || this.puedeFiltroCodigoGenerado || this.puedeFiltroCodigoReal
        || this.puedeFiltroFecha;
  }

    confirmarEliminarBatch(item: IProductoDTO): void {
    
      Swal.fire({
        // El back hace baja LOGICA (deja el producto en habilitado=0 y le borra las fotos), no
        // borra la fila -- decia "no se puede deshacer", que no es cierto: se puede volver a
        // habilitar. Lo unico que no vuelve son las fotos.
        title: `¿Dar de baja ${escaparHtml(item.nombre)}?`,
        html: 'Deja de mostrarse en la tienda y <b>pierde sus fotos</b>.<br>'
            + 'El historial de ventas y pedidos se conserva, y se puede volver a habilitar.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, dar de baja',
        cancelButtonText: 'Cancelar',
        confirmButtonColor: 'var(--pk-danger)'
      }).then(result => {
        if (!result.isConfirmed) return;
            this.srvice.deleteProductoPorId(item.idProducto).subscribe({
              next: () => {
                this.srvice.getData(1, 10).subscribe({
                  next: (res) => {                    this.paginacion = res;
                    this.rows = this.paginacion.t;
                    this.totalPaginas = this.paginacion.totalPaginas;
                    this.srvice.setProdCache(this.rows, 1, this.totalPaginas, '');
                  },
                  error: (err) => {
                    Swal.fire({ icon: 'error', title: 'Error al recargar productos', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo recargar la lista.' });
                  }
                });
                Swal.fire({ icon: 'success', title: 'Producto dado de baja', timer: 1500, showConfirmButton: false});
              },
              error: (err) => {
                Swal.fire({
                  icon: 'error',
                  title: 'No se pudo dar de baja el producto',
                  text: (err?.error?.mensaje ?? err?.error?.message) ?? 'Intenta de nuevo en unos minutos.'
                });
              }
            });
      });
    }

    estaMarcada(img: IProductoDTO): boolean {
      return !!img.idProducto && this.imagenesParaEliminar.has(img.idProducto);
    }

  imagenesParaEliminar = new Set<number>();
  toggleMarcar(img: IProductoDTO): void {
      if (!img.idProducto) return;
      if (this.imagenesParaEliminar.has(img.idProducto)) {
        this.imagenesParaEliminar.delete(img.idProducto);
      } else {
        this.imagenesParaEliminar.add(img.idProducto);
      }
    }
  

  filaSeleccionada: any;
  blockContextMenu(event: MouseEvent) {
    event.preventDefault(); // ✅ Bloquea el menú del navegador
    event.stopPropagation(); // ✅ Evita que otros eventos se propaguen
  }
  abrirMenu(event: CellContextMenuEvent<any>) {
    if (event.event instanceof MouseEvent) { // ✅ Verifica que sea un evento de ratón
      event.event.preventDefault(); // ✅ Bloquea el menú del navegador
      event.event.stopPropagation(); // ✅ Evita que otros eventos interfieran


      // 📌 Obtener el rectángulo de la celda seleccionada
      const cellElement = event.event.target as HTMLElement;
      const rect = cellElement.getBoundingClientRect();

      // ✅ Definir coordenadas dinámicas
      const x = rect.left + 'px';  // 📌 Posición horizontal según la celda seleccionada
      const y = rect.top + 'px';   // 📌 Posición vertical alineada con la celda


      setTimeout(() => {
        const overlayPane = document.querySelector('.cdk-overlay-pane') as HTMLElement;
        if (overlayPane) {
          overlayPane.style.position = 'absolute';
          overlayPane.style.left = x;
          overlayPane.style.top = y;
        }
        this.menuTrigger.openMenu();
      }, 0);



    }




    this.filaSeleccionada = event.data; // ✅ Obtiene la fila seleccionada

    //this.menuTrigger.openMenu(); // ✅ Abre el menú contextual

    if (this.menuTrigger) { // ✅ Verifica que `menuTrigger` no es undefined

      this.menuTrigger.openMenu();

    } else {
      console.error('menuTrigger no está inicializado');
    }
  }


  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */


  addCarrito(producto: IProductoDTO) {
    const { idProducto, nombre, descripcion, stock, precioVenta, codigoBarras } = producto;
    const prod = {
      idProducto,
      nombre,
      descripcion,
      stock,
      precioVenta,
      codigoBarras,
      cantidad: 1,
      total: precioVenta,
      tieneImagen: !!producto.imagen?.urlImagen
    };

    const agregado = this.serviceCarrito.agregarProducto(prod);
    if (!agregado) {
      Swal.fire({
        icon: 'warning',
        title: 'Sin stock disponible',
        text: `Solo hay ${stock} unidad${stock === 1 ? '' : 'es'} disponibles de "${nombre}".`,});
    }
  }

  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */

  cantidadEnCarrito(producto: IProductoDTO): number {
    return this.detalle.find(p => p.codigoBarras === producto.codigoBarras)?.cantidad ?? 0;
  }

  // Stock real menos lo que ya está en el carrito — así el número que ve el usuario baja
  // conforme agrega, en vez de quedarse fijo mientras el botón ya está deshabilitado.
  stockDisponible(producto: IProductoDTO): number {
    return Math.max(0, producto.stock - this.cantidadEnCarrito(producto));
  }

  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */

  stockAgotadoEnCarrito(producto: IProductoDTO): boolean {
    return this.cantidadEnCarrito(producto) >= producto.stock;
  }


  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */


  removeCarrito(producto: IProductoDTO) {
    const index = this.detalle.findIndex(item =>
      item.codigoBarras === producto.codigoBarras && item.nombre === producto.nombre
    );

    this.serviceCarrito.eliminarProducto(this.detalle[index]);
  }
  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */
  isProductoEnCarrito(producto: IProductoDTO): boolean {
    return this.detalle.some(item =>
      item.codigoBarras === producto.codigoBarras && item.nombre === producto.nombre
    );
  }

  detalle: IDetalleProducto[] = [];
  agregarFila() {

    const { id, nombre, descripcion, stock, precioVenta, codigoBarras } = this.filaSeleccionada;
    let cant = 1;
    const prod = {
      idProducto: id,
      nombre,
      descripcion,
      stock,
      precioVenta,
      codigoBarras,
      cantidad: cant,
      total: 0
    }

    // Asegurar que detalle es un array y luego agregar el nuevo producto
    if (!Array.isArray(this.detalle)) {
      this.detalle = [];
    }

    // Buscar si ya existe el producto
    const index = this.detalle.findIndex(item => item.codigoBarras === prod.codigoBarras && item.nombre === prod.nombre);

    if (index !== -1) {
      // Si existe, incrementar la cantidad y actualizar el total
      this.detalle[index].cantidad += 1;
    } else {
      // Si no existe, agregarlo a la lista
      this.detalle.push(prod);
    }

    // Calcular el total de cada producto
    this.detalle.forEach(item => item.total = item.cantidad * item.precioVenta);


  }

  eliminarFila() {
    this.rows = this.rows.filter(row => row !== this.filaSeleccionada);
  }

  updateProducto(item: any) {
    this.router.navigate(['productos/update']);
    this.srvice.agregarProducto(item);
  }
  ngAfterViewInit() {

    if (!this.menuTrigger) {
      console.error('menuTrigger no está inicializado');
    }

    const button = document.getElementById('menuTrigger');
    if (button) {
      button.setAttribute("style", "background-color: red !important;");
    }



  }

  ngOnInit(): void {
    if (this.srvice.prodInitialized) {
      // Restaurar estado previo sin nueva petición
      this.buscarProd    = this.srvice.prodTerminoCache;
      this.rows          = [...this.srvice.prodCache];
      this.totalPaginas  = this.srvice.prodTotalCache;
      this.paginaPrimera = this.srvice.prodPaginaCache;
      // Restaura los filtros que produjeron este resultado cacheado -- sin esto, la lista
      // volvía filtrada pero los checkboxes se veían todos apagados (2026-09-02: "para tienda
      // y producto en buscar... quería que se guardara su estado").
      const f = this.srvice.prodFiltrosCache as Record<string, any> | null;
      if (f) this.restaurarFiltros(f);
      // Se muestra al instante lo guardado, pero el STOCK cambia al vender o cancelar en otras pantallas: se vuelve a consultar
      // la misma búsqueda (mismo término, página y filtros) para que no se quede el número de la última vez (reportado en QA 2026-11-05).
      this.srvice.invalidarProdCache();
      this.cargarCategorias();
      this.conOSinBuscar(this.paginaPrimera || 1);
    } else {
      // Sin memoria (recién recargado u otra sesión): el personal arranca con sus filtros
      // guardados; para cualquier otro `obtener` responde null al instante.
      // Se esperan las preferencias, las categorías Y los filtros por defecto configurados (Configuración → Filtros por defecto).
      forkJoin([
        this.preferenciaFiltro.obtener('productos-buscar'),
        this.categorias$(),
        this.negocioService.getFiltrosPorDefecto().pipe(
          map(c => valoresParaPantalla(c, 'productos')),
          catchError(() => of({} as Record<string, string | number | boolean>)))
      ]).pipe(takeUntil(this.destroy$)).subscribe(([f, categorias, porDefecto]) => {
        this.categorias = categorias;
        // Lo guardado manda; el por defecto solo llena lo vacío. La categoría solo si existe hoy en la lista.
        const cat = opcionDeLista(porDefecto['filtroCategoria'], this.categorias);
        if (cat === undefined) delete porDefecto['filtroCategoria']; else porDefecto['filtroCategoria'] = cat;
        this.restaurarFiltros(mezclarConPorDefecto(f, porDefecto));
        if (this.hayFiltrosAdminActivos) this.aplicarFiltrosAdmin(1);
        else this.getData(1);
      });
    }
  }

  /** Solo llena el selector (al volver a la pantalla con la memoria); no cambia lo elegido. */
  private cargarCategorias(): void {
    this.categorias$().pipe(takeUntil(this.destroy$)).subscribe(c => { this.categorias = c; });
  }

  /**
   * Las categorías del selector: las de GET /v1/productos/admin/categorias (todas, también las de productos sin artículos o deshabilitados).
   * Si ese endpoint falla, no existe aún o viene vacío, las de filtros-disponibles (las de artículos a la venta), como antes.
   */
  private categorias$(): Observable<string[]> {
    const respaldo = this.varianteService.filtrosDisponibles().pipe(map(d => d?.categorias ?? []), catchError(() => of([] as string[])));
    return this.srvice.categoriasAdmin().pipe(
      switchMap(lista => lista.length ? of(lista) : respaldo),
      catchError(() => respaldo));
  }

  /**
   * La categoría elegida SIEMPRE se respeta, escriba o no texto en el buscador (2026-11-10): texto, categoría y los demás filtros se combinan con
   * «Y». Para buscar en todas las categorías se quita la categoría con la ✕ del selector.
   */
  private get categoriaParaBackend(): string | undefined {
    return this.filtroCategoria || undefined;
  }

  onCategoriaChange(valor: string): void {
    this.filtroCategoria = valor;
    this.paginaPrimera = 1;
    // Sin filtros de admin la búsqueda va por getData / buscarProductoSinKey, que no recuerdan filtros: se recuerda aquí,
    // si no, al volver a la pantalla (memoria) o al recargar (filtro guardado) regresaba la categoría anterior.
    if (!this.hayFiltrosAdminActivos) this.recordarFiltros();
    this.conOSinBuscar(1);
  }

  /** Todos los filtros juntos (memoria de la pantalla y filtro guardado). */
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
      filtroCategoria: this.filtroCategoria
    };
  }

  private recordarFiltros(): void {
    const filtros = this.filtrosActuales;
    this.srvice.setProdFiltrosCache(filtros);
    this.preferenciaFiltro.guardar('productos-buscar', filtros);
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
    this.filtroCategoria = f['filtroCategoria'] ?? '';
  }

  getData(pagina: number) {
    this.srvice.getData(pagina, 10).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.sinResultados = false;
        this.paginacion = res;
        this.rows = this.paginacion.t;
        this.totalPaginas = this.paginacion.totalPaginas;
        this.srvice.setProdCache(this.rows, pagina, this.totalPaginas, '');
      },
      error: (err) => {
        if (err.status === 404) {
          this.rows = [];
          this.totalPaginas = 0;
          this.sinResultados = true;
          this.srvice.setProdCache([], pagina, 0, '');
        } else {
          console.error('Error en la petición:', err);
        }
      }
    });
  }

  /** Los filtros ocupan media pantalla en celular: arrancan cerrados y cada navegador recuerda si los dejó abiertos. */
  filtrosAbiertos = AllComponent.leerFiltrosAbiertos();

  private static leerFiltrosAbiertos(): boolean {
    try { return localStorage.getItem('productos-buscar:filtros-abiertos') === '1'; } catch { return false; }
  }

  alternarFiltros(): void {
    this.filtrosAbiertos = !this.filtrosAbiertos;
    try { localStorage.setItem('productos-buscar:filtros-abiertos', this.filtrosAbiertos ? '1' : '0'); } catch { /* sin almacenamiento */ }
  }

  /** Cuántos filtros están aplicados, para verlo aunque el panel esté cerrado. */
  get filtrosActivos(): number {
    return [this.mostrarConStock, this.mostrarSinStock, this.mostrarConImagenes, this.mostrarSinImagenes,
            this.mostrarHabilitados, this.mostrarNoHabilitados, this.mostrarCodigoGenerado, this.mostrarCodigoReal,
            !!this.fechaDesde, !!this.fechaHasta, !!this.filtroCategoria].filter(Boolean).length;
  }

  get hayFiltrosAdminActivos(): boolean {
    return this.mostrarConStock || this.mostrarSinStock
        || this.mostrarConImagenes || this.mostrarSinImagenes
        || this.mostrarHabilitados || this.mostrarNoHabilitados
        || this.mostrarCodigoGenerado || this.mostrarCodigoReal
        || !!this.fechaDesde || !!this.fechaHasta
        || !!this.categoriaParaBackend;
  }

  /** ¿La búsqueda va por el filtro de admin? Sí cuando hay filtros de admin, y también cuando quien
   * ve la pantalla como admin solo escribe texto: el buscador público esconde los productos sin foto,
   * sin stock o deshabilitados, y en esta pantalla el admin tiene que poder encontrarlos
   * (prueba 2.3 de QA, 2026-12-15: «QA PRODUCTO DUPLICADO» sin foto no salía al buscarlo). */
  get buscaConFiltroDeAdmin(): boolean {
    return this.hayFiltrosAdminActivos || (this.esVistaAdmin && !!this.buscarProd?.trim());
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
    this[campo] = !this[campo];
    this.aplicarFiltrosAdmin(1);
  }

  // Rango de fecha — se dispara con (change) del <input type="date">, no con toggleFiltroAdmin
  // (ese es solo para los pares booleanos tri-estado).
  onFechaFiltroChange(): void {
    this.aplicarFiltrosAdmin(1);
  }

  limpiarFiltrosAdmin(): void {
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
    this.filtroCategoria = '';
    this.buscarProd = '';
    this.sinResultados = false;
    this.srvice.invalidarProdCache();
    this.srvice.setProdFiltrosCache(null);
    // Queda en «Todas» en esta visita, pero «Todas» NO se recuerda: al recargar abre con los filtros por defecto configurados (regla del dueño 2026-11-10).
    this.preferenciaFiltro.borrar('productos-buscar');
    this.paginaPrimera = 1;
    this.getData(1);
  }

  private aplicarFiltrosAdmin(pagina: number): void {
    this.srvice.invalidarProdCache();
    this.srvice.adminFiltrar({
      nombreOCodigo: this.buscarProd || undefined,
      conStock: this.paramConStock,
      conImagenes: this.paramConImagenes,
      habilitado: this.paramHabilitado,
      codigoGenerado: this.paramCodigoGenerado,
      todosLosCodigos: this.paramTodosLosCodigos,
      fechaDesde: this.fechaDesde || undefined,
      fechaHasta: this.fechaHasta || undefined,
      categoria: this.categoriaParaBackend
    }, pagina, 10).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.sinResultados = false;
        this.rows = res.t;
        this.totalPaginas = res.totalPaginas;
        this.paginaPrimera = pagina;
        this.srvice.setProdCache(res.t, pagina, res.totalPaginas, this.buscarProd);
        this.recordarFiltros();
      },
      error: (err) => {
        if (err.status === 404) { this.rows = []; this.totalPaginas = 0; this.sinResultados = true; }
        else Swal.fire({ icon: 'error', title: 'Error al filtrar', text: err?.error?.mensaje ?? 'No se pudo aplicar el filtro.' });
      }
    });
  }

  estaHabilitado(item: IProductoDTO): boolean {
    return item.habilitado === '1';
  }

  habilitarProducto(item: IProductoDTO, habilitar: boolean): void {
    this.srvice.habilitarProducto(item.idProducto, habilitar).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        item.habilitado = habilitar ? '1' : '0';
        Swal.fire({ icon: 'success', title: habilitar ? 'Producto habilitado' : 'Producto deshabilitado', timer: 1500, showConfirmButton: false});
      },
      error: () => Swal.fire({ icon: 'error', title: 'Error al cambiar estado', timer: 1800, showConfirmButton: false })
    });
  }

  toggleSeleccionProducto(id: number): void {
    if (this.seleccionados.has(id)) {
      this.seleccionados.delete(id);
    } else {
      this.seleccionados.add(id);
    }
  }

  get todoSeleccionadoProducto(): boolean {
    return this.rows.length > 0 && this.rows.every(r => this.seleccionados.has(r.idProducto));
  }

  toggleTodosProductos(): void {
    if (this.todoSeleccionadoProducto) {
      this.rows.forEach(r => this.seleccionados.delete(r.idProducto));
    } else {
      this.rows.forEach(r => this.seleccionados.add(r.idProducto));
    }
  }

  habilitarLote(habilitar: boolean): void {
    if (this.seleccionados.size === 0 || this.procesandoLote) return;
    const ids = Array.from(this.seleccionados);
    this.procesandoLote = true;
    this.srvice.habilitarLote(ids, habilitar).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.rows.forEach(r => {
          if (this.seleccionados.has(r.idProducto)) r.habilitado = habilitar ? '1' : '0';
        });
        this.seleccionados.clear();
        this.procesandoLote = false;
        Swal.fire({ icon: 'success', title: habilitar ? 'Productos habilitados' : 'Productos deshabilitados', timer: 1800, showConfirmButton: false });
      },
      error: (err) => {
        this.procesandoLote = false;
        Swal.fire({ icon: 'error', title: 'Error en lote', text: err?.error?.mensaje ?? 'No se pudo procesar el lote.' });
      }
    });
  }

  descargarExcel(): void {
    this.srvice.descargarReporteExcel().pipe(takeUntil(this.destroy$)).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'productos_sin_articulos.xlsx';
        a.click();
        URL.revokeObjectURL(url);
      },
      error: () => Swal.fire({ icon: 'error', title: 'No se pudo descargar el reporte', timer: 2000, showConfirmButton: false })
    });
  }

  async inicializarVariantes(producto: IProductoDTO): Promise<void> {
    // El back descuenta el stock que ya tienen los artículos habilitados del modelo; aquí se hace
    // la misma cuenta para no ofrecer más de lo que se puede crear. Si la consulta falla, el back
    // valida igual.
    let enArticulos = 0;
    try {
      const articulos = await this.varianteService.getPorProducto(producto.idProducto).toPromise();
      enArticulos = (articulos ?? [])
        .filter(a => a.habilitado === '1' && a.stock > 0)
        .reduce((total, a) => total + a.stock, 0);
    } catch { /* sin el dato, valida el back */ }
    const disponible = Math.max((producto.stock ?? 0) - enArticulos, 0);

    if (disponible < 1) {
      await Swal.fire({
        icon: 'info',
        title: 'No queda stock para artículos nuevos',
        html: `El producto tiene <b>${producto.stock}</b> y sus artículos ya tienen <b>${enArticulos}</b>.<br><br>`
          + `Sube el stock del producto (✏️ Actualizar) o quítale stock a un artículo.<br><br>`
          + `<small>Si en la tienda ves menos artículos, búscalos con el filtro <b>Sin imágenes</b>: `
          + `los que no tienen foto no salen en la tienda, pero sí ocupan stock.</small>`
      });
      return;
    }

    // Misma ventana que Agregar modelo (flujo A, decidido 2026-10-08): reemplaza a "Inicializar
    // variantes", que creaba N artículos iguales con stock 1 y sin talla.
    this.modeloParaArticulos = {
      id: producto.idProducto,
      nombre: producto.nombre,
      stock: producto.stock ?? 0,
      enArticulos,
      color: producto.color,
      marca: producto.marca,
      descripcion: producto.descripcion,
      contenido: producto.contenido,
      categoria: producto.palabraClave ?? null,
      tieneImagen: !!producto.imagen
    };
  }

  /** Modelo al que se le están agregando artículos desde 🧩 Artículos. */
  modeloParaArticulos: ModeloParaArticulos | null = null;

  alCerrarAltaArticulos(guardo: boolean): void {
    this.modeloParaArticulos = null;
    if (guardo) this.getData(this.paginaPrimera);
  }

  primeraPagina(): void {
    this.paginaPrimera = 1;


    this.conOSinBuscar(this.paginaPrimera);
    console.error('EprimeraPagina:', this.paginaPrimera);
  }
  paginaAnterior(): void {
    this.paginaPrimera = this.paginaPrimera - 1;
    this.conOSinBuscar(this.paginaPrimera);

  }
  siguientePagina(): void {
    this.paginaPrimera = this.paginaPrimera + 1;
    this.conOSinBuscar(this.paginaPrimera);

  }
  ultimaPagina(): void {
    this.paginaUltima = this.paginacion?.totalPaginas || 0;
    this.paginaPrimera = this.paginacion?.totalPaginas || 0;
    this.conOSinBuscar(this.paginaUltima);
    console.error('ultimaPagina:', this.paginaUltima);
  }


  conOSinBuscar(pagina: number): void {
    if (this.buscaConFiltroDeAdmin) { this.aplicarFiltrosAdmin(pagina); return; }
    if (this.buscarProd === '') {
      this.getData(pagina);
    } else {
      this.buscarProductoSinKey(pagina, this.buscarProd);
    }
  }
  buscarProductos(event: KeyboardEvent) {
    const texto = (event.target as HTMLInputElement).value;
    this.buscarProd = texto;
    if (this.buscarProd === '') {
      this.paginaPrimera  = 1;
      this.sinResultados  = false;
      this.mensajeError   = '';
      // El pipe del keyUpSubject filtra por length >= 3, asi que '' nunca llegaba y vaciar el
      // buscador dejaba en pantalla el resultado de la busqueda anterior. Se recarga aca directo.
      // conOSinBuscar en vez de getData para no perder los filtros de admin si estan activos.
      this.conOSinBuscar(1);
      return;
    }
    this.keyUpSubject.next(this.buscarProd);
  }

  buscarProductoSinKey(paginaPrimera: number, buscarProd: string): void {
    if (
      this.srvice.prodInitialized &&
      this.srvice.prodTerminoCache  === buscarProd &&
      this.srvice.prodPaginaCache   === paginaPrimera
    ) return;
    
    this.activeSearch = buscarProd;

    this.srvice.getDataNombreCodigoBarra(paginaPrimera, 10, buscarProd)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (this.activeSearch !== buscarProd) return;
          this.sinResultados = false;
          this.mensajeError  = '';
          this.paginacion = res;
          this.rows = this.paginacion.t;
          this.totalPaginas = res.totalPaginas ?? 0;
          this.srvice.setProdCache(this.rows, paginaPrimera, this.totalPaginas, buscarProd);
        },
        error: (err) => {
          if (this.activeSearch !== buscarProd) return;
          const esSinResultados = err.status === 404 || err.status === 400;
          if (esSinResultados) {
            this.rows = [];
            this.totalPaginas = 0;
            this.sinResultados = true;
            this.mensajeError  = err.error?.message ?? 'No se encontraron productos';
            this.srvice.setProdCache([], paginaPrimera, 0, buscarProd);
          } else {
            console.error('Error en la petición:', err);
          }
        }
      });
  }

  /** Hay una página «más» pidiéndose: con el margen de 120 px llegan varios eventos de scroll seguidos y no debe pedirse la misma página dos veces. */
  private cargandoMas = false;

  buscarProductoScroll(paginaPrimera: number): void {
    if (this.cargandoMas) return;
    if( this.totalPaginas >= paginaPrimera){
    this.cargandoMas = true;
    // BUG 2026-09-05: esta funcion ignoraba los filtros de admin (conImagenes, conStock, etc.)
    // Y el texto de busqueda -- siempre pedia mas paginas con getDataNombreCodigoBarra(nombre="")
    // sin importar que el usuario tuviera activo "solo con imagen" o estuviera buscando por
    // nombre. La pagina 1 salia bien filtrada (aplicarFiltrosAdmin/buscarProductoSinKey), pero al
    // hacer scroll para pedir mas, se perdian los filtros y aparecian productos que no deberian
    // (ej. sin imagen, con el filtro "solo con imagen" activo). Mismo patron que ya usa
    // conOSinBuscar() para decidir a que endpoint ir.
    if (this.buscaConFiltroDeAdmin) {
      this.srvice.adminFiltrar({
        nombreOCodigo: this.buscarProd || undefined,
        conStock: this.paramConStock,
        conImagenes: this.paramConImagenes,
        habilitado: this.paramHabilitado,
        codigoGenerado: this.paramCodigoGenerado,
        todosLosCodigos: this.paramTodosLosCodigos,
        fechaDesde: this.fechaDesde || undefined,
        fechaHasta: this.fechaHasta || undefined,
        categoria: this.categoriaParaBackend
      }, paginaPrimera, 10).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.cargandoMas = false;
          this.paginaPrimera = this.paginaPrimera + 1;
          this.totalPaginas = res.totalPaginas;
          this.rows = [...this.rows, ...res.t]; // Agrega sin borrar los anteriores
        },
        error: (err) => {
          this.cargandoMas = false;
          Swal.fire({ icon: 'error', title: 'Error al cargar más productos', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar más productos.' });
        }
      });
      return;
    }
    this.srvice.getDataNombreCodigoBarra(paginaPrimera, 10, this.buscarProd)
      .subscribe({
        next: (res) => {
          this.cargandoMas = false;
          this.paginaPrimera = this.paginaPrimera +1;
          this.paginacion = res;
          this.rows = [...this.rows, ...this.paginacion.t]; // Agrega sin borrar los anteriores
        },
        error: (err) => {
          this.cargandoMas = false;
          Swal.fire({ icon: 'error', title: 'Error al cargar más productos', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar más productos.' });
        }
      });
    }
  }

  onScroll(event: any): void {
    const element = event.target;
    // Antes era una igualdad exacta: con zoom o pantallas de alta densidad scrollTop trae decimales y nunca coincidía, así que la lista se quedaba en
    // la primera página. Ahora basta con estar a menos de 120 px del final.
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 120) {
      this.loadMore(); // Carga más datos
    }
  }

  trackById(index: number, item: any): number {
    return item.id;
  }
  loadMore(): void {
    this.buscarProductoScroll(this.paginaPrimera + 1);
  }
  irDetalleProducto(id: number) {
    this.router.navigate(['/productos/detalle-producto', id]);
  }

  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */

  verCarrito(): void {
    this.router.navigate(['/productos/detalle-productos']);
  }

  /** Modelos cuya imagen no cargó: no se ofrece "Compartir imagen" (no hay nada que compartir). */
  private readonly imagenesFallidas = new Set<number>();
  marcarImagenFallida(item: { idProducto: number }): void { this.imagenesFallidas.add(item.idProducto); }
  imagenFallo(item: { idProducto: number }): boolean { return this.imagenesFallidas.has(item.idProducto); }

  compartirImagen(item: IProductoDTO): void {
    if (!item.imagen?.urlImagen) return;
    this.compartirSvc.compartirImagen({
      titulo:    item.nombre,
      precio:    item.precioVenta,
      imagenUrl: item.imagen.urlImagen
    });
  }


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
    };
    // Fallback = color de marca (Aether azul/morado). Los colores del map de
    // arriba representan el color REAL del producto y no siguen la paleta.
    return map[(color ?? '').toLowerCase().trim()]
      ?? 'linear-gradient(135deg,var(--brand-1),var(--brand-2))';
  }

  stockClase(stock: number): string {
    if (stock === 0) return 'badge bg-danger';
    if (stock <= 3)  return 'badge bg-warning text-dark';
    return 'badge bg-success';
  }

  get totalEnCarrito(): number {
    return this.detalle.reduce((sum, item) => sum + item.cantidad, 0);
  }

  buscarProd: string = '';
  private activeSearch = '';
  private destroy$ = new Subject<void>();

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  escaneando = false;
  private controlesEscaner: IScannerControls | null = null;

  async iniciarEscaner() {
    this.escaneando = true;
    await new Promise(r => setTimeout(r, 150));
    try {
      this.controlesEscaner = await iniciarEscanerConAutofoco(
        this.videoScanner.nativeElement,
        (result, _err, controls) => {
          if (result) {
            const codigo = result.getText();
            this.buscarProd = codigo;
            if (this.buscaConFiltroDeAdmin) {
              this.aplicarFiltrosAdmin(1);
            } else {
              this.buscarProductoSinKey(1, codigo);
            }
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
    this.buscarProd = codigo;
    if (this.buscaConFiltroDeAdmin) {
      this.aplicarFiltrosAdmin(1);
    } else {
      this.buscarProductoSinKey(1, codigo);
    }
  }

  detenerEscaner() {
    this.controlesEscaner?.stop();
    this.controlesEscaner = null;
    this.escaneando = false;
  }
}


