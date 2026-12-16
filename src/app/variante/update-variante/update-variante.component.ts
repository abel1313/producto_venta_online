import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MENSAJE_SIN_CODIGO, sinCodigo } from 'src/app/shared/sin-codigo.validator';
import { Router } from '@angular/router';
import { IImagenDto } from 'src/app/productos/producto/models/imagen.dto.mode';
import { IProductoDTO } from 'src/app/productos/producto/models';
import { ProductoService } from 'src/app/productos/service/producto.service';
import { Subject, EMPTY, of } from 'rxjs';
import { catchError, debounceTime, switchMap, takeUntil } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { IVariante, IVarianteImagenDto, IVarianteRequest } from '../models/variante.model';
import { IStockDisponible } from '../models/stock-disponible.model';
import { VarianteService } from '../service/variante.service';
import { AceptaMsiService } from 'src/app/shared/acepta-msi.service';
import { IPalabraClave } from 'src/app/palabras-clave/models/palabra-clave.model';
import { mensajeFotoIlegible, mensajeNoEsImagen, puedeSerImagen } from '../../shared/imagen-comprimir.util';
import { AuthService } from 'src/app/auth/auth.service';

@Component({
  selector: 'app-update-variante',
  templateUrl: './update-variante.component.html',
  styleUrls: ['./update-variante.component.scss']
})
export class UpdateVarianteComponent implements OnInit, OnDestroy {

  @ViewChild('canvasRef')    canvasRef!:       ElementRef<HTMLCanvasElement>;
  @ViewChild('fileInput')    fileInputRef!:    ElementRef<HTMLInputElement>;
  @ViewChild('videoCamara')  videoCamaraRef!:  ElementRef<HTMLVideoElement>;
  @ViewChild('canvasCamara') canvasCamaraRef!: ElementRef<HTMLCanvasElement>;

  form!: FormGroup;

  readonly mensajeSinCodigo = MENSAJE_SIN_CODIGO;

  /** El campo trae una etiqueta HTML o javascript: (QA 2026-12-16, misma regla que el back). */
  llevaCodigo(campo: string): boolean {
    return !!this.form?.get(campo)?.hasError('llevaCodigo');
  }

  get hayTextoConCodigo(): boolean {
    return ['talla', 'color', 'presentacion', 'marca', 'contenidoNeto', 'descripcion'].some(campo => this.llevaCodigo(campo));
  }
  guardando = false;
  variante: IVariante | null = null;

  /** Lo que se ve debajo de cada foto: producto, talla y color del artículo, nunca el nombre del archivo como se subió. */
  get nombreDelArticuloEnFotos(): string {
    const partesDelNombre = [this.variante?.producto?.nombre, this.variante?.talla, this.variante?.color]
      .map(parte => (parte ?? '').trim())
      .filter(parte => parte.length > 0);
    return partesDelNombre.length > 0 ? partesDelNombre.join(' · ') : 'Artículo';
  }

  private idVarianteCargado: number | null = null;
  private destroy$ = new Subject<void>();

  // Búsqueda de producto
  terminoProducto = '';
  productos: IProductoDTO[] = [];
  productoSeleccionado: IProductoDTO | null = null;
  private busquedaSubject = new Subject<string>();

  // Imágenes nuevas a subir
  imagenesCargadas: IImagenDto[] = [];
  mostrandoCamara = false;
  private mediaStream: MediaStream | null = null;
  /**
   * Meses sin intereses: 'igual' = hereda la casilla del producto; 'si' / 'no' = decisión propia del artículo.
   * El artículo no trae este dato: se lee y se guarda con AceptaMsiService. Si el ambiente no lo tiene, se oculta.
   */
  msiDisponible = false;
  productoAceptaMsi = false;
  private aceptaMsiOriginal: 'igual' | 'si' | 'no' = 'igual';

  private readonly DIMENSION_MAX = 1280;
  private readonly CALIDAD_JPEG = 0.8;

  // Imágenes existentes de la variante
  imagenesExistentes: IVarianteImagenDto[] = [];
  cargandoImagenesExistentes = false;
  eliminandoExistente = new Set<string>();
  cambiandoPrincipal = new Set<string>();
  imagenPrincipalId: string | null = null;

  private paginasCargadas      = new Set<number>();
  private cargaInicialCompletada = false;
  totalPaginasImagenes           = 0;

  // Nuevo — palabra clave seleccionada vía autocomplete
  palabraClaveSeleccionada: IPalabraClave | null = null;

  responsiveOptions = [
    { breakpoint: '1400px', numVisible: 4, numScroll: 1 },
    { breakpoint: '1199px', numVisible: 3, numScroll: 1 },
    { breakpoint: '767px',  numVisible: 2, numScroll: 1 },
    { breakpoint: '575px',  numVisible: 1, numScroll: 1 },
  ];

  constructor(
    private readonly fb: FormBuilder,
    private readonly varianteService: VarianteService,
    private readonly productoService: ProductoService,
    private readonly router: Router,
    private readonly authService: AuthService,
    private readonly aceptaMsiService: AceptaMsiService
  ) {}

  ngOnInit(): void {
    // Suscribirse al observable para detectar cambios de variante (mismo patrón que UpdateComponent de productos)
    this.varianteService.varianteUpdate$
      .pipe(takeUntil(this.destroy$))
      .subscribe(variante => {
        if (!variante) {
          if (!this.variante) {
            this.router.navigate(['/tienda/buscar']);
          }
          return;
        }

        const nuevoId = variante.id ?? null;

        // Inicializar el formulario solo la primera vez o cuando cambia la variante
        if (nuevoId && nuevoId !== this.idVarianteCargado) {
          this.idVarianteCargado = nuevoId;
          this.variante = variante;

          this.form = this.fb.group({
            talla:           [variante.talla         ?? '', sinCodigo],
            color:           [variante.color         ?? '', sinCodigo],
            presentacion:    [variante.presentacion  ?? '', sinCodigo],
            stock:           [{ value: variante.stock ?? 0, disabled: true }],
            actualizarStock: [0, [Validators.min(0)]],
            eliminarStock:   [0, [Validators.min(0)]],
            descripcion:     [variante.descripcion   ?? '', sinCodigo],
            marca:           [variante.marca         ?? '', sinCodigo],
            contenidoNeto:   [variante.contenidoNeto ?? '', sinCodigo],
            aceptaMsi:       ['igual'],
          });
          this.initValidacionEliminarStock();
          this.cargarAceptaMsi(variante.id);

          // Precargar producto seleccionado
          if (variante.producto) {
            this.productoSeleccionado = {
              idProducto:  variante.producto.id,
              nombre:      variante.producto.nombre ?? '',
              precioVenta: variante.producto.precioVenta ?? 0,
              stock:       0,
            } as IProductoDTO;
            this.terminoProducto = variante.producto.nombre ?? '';
            this.cargarStockDisponible(variante.producto.id);
          }

          // Cargar imágenes existentes
          this.cargarImagenesExistentes(nuevoId);

          // Llamar a getOne para obtener la variante completa con palabraClave
          // (el objeto del BehaviorSubject puede venir del fallback sin palabraClave)
          this.varianteService.getOne(nuevoId)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (full: IVariante) => {
                if (full?.palabraClave !== undefined) {
                  this.variante = { ...this.variante!, palabraClave: full.palabraClave ?? null };
                  this.palabraClaveSeleccionada = full.palabraClave
                    ? { id: full.palabraClave.id, nombre: full.palabraClave.nombre }
                    : null;
                }
              },
              error: () => {
                // Si falla getOne, usar palabraClave del objeto original si existía
                if (variante.palabraClave) {
                  this.palabraClaveSeleccionada = variante.palabraClave;
                }
              }
            });
        }
      });

    this.busquedaSubject.pipe(
      debounceTime(350),
      // catchError DENTRO del switchMap: el back contesta 404/400 cuando no encuentra nada, y si
      // ese error sube al subscribe la suscripcion muere y el buscador deja de responder hasta
      // recargar la pantalla. Mismo caso que agregar.component.ts.
      switchMap((t: string) => t.length < 3 ? (this.productos = [], EMPTY)
                                            : this.productoService.getDataNombreCodigoBarra(1, 10, t)
                                                  .pipe(catchError(() => of(null))))
    ).subscribe({ next: res => { this.productos = res?.t ?? []; } });
  }

  // ── Producto ───────────────────────────────────────────────────────

  onBuscarProducto(event: KeyboardEvent): void {
    this.busquedaSubject.next((event.target as HTMLInputElement).value);
  }

  seleccionarProducto(p: IProductoDTO): void {
    this.productoSeleccionado = p;
    this.terminoProducto = p.nombre;
    this.productos = [];
    this.cargarStockDisponible(p.idProducto);
  }

  limpiarProducto(): void {
    this.productoSeleccionado = null;
    this.terminoProducto = '';
    this.productos = [];
    this.stockDisponible = null;
    this.errorStock = false;
  }

  // ── Stock disponible del producto ──────────────────────────────────
  // Mismo endpoint que el alta de artículos: `disponible` viene calculado del back (base menos
  // lo repartido en artículos habilitados) y no se recalcula aquí.

  stockDisponible: IStockDisponible | null = null;
  cargandoStock = false;
  errorStock = false;

  private cargarStockDisponible(productoId: number | undefined): void {
    this.stockDisponible = null;
    this.errorStock = false;
    if (!productoId) return;
    this.cargandoStock = true;
    this.varianteService.stockDisponible(productoId).pipe(takeUntil(this.destroy$)).subscribe({
      next: s => { this.stockDisponible = s; this.cargandoStock = false; },
      error: () => { this.errorStock = true; this.cargandoStock = false; }
    });
  }

  /** Lo que este guardado le pide al producto: el aumento neto, no el total del artículo. */
  get stockQuePide(): number {
    return this.stockFinal - this.stockActual;
  }

  // Misma regla que valida el back: el aumento no puede pasar de lo que queda sin repartir.
  get seEstaPasandoDeStock(): boolean {
    return this.stockDisponible != null
        && this.stockQuePide > 0
        && this.stockQuePide > this.stockDisponible.disponible;
  }

  // ── Agregar stock al producto sin salir del artículo (QA 2026-10-14, Prueba 20.3) ──
  // El dueño: "si en el artículo pongo Actualizar stock y el producto ya no tiene, que salga un modal
  // para ponerle 10 o 100 al producto; eso se guarda solo en el producto, y al cerrarlo en el artículo
  // pongo 1 o 2". El modal NO toca el artículo ni lo guarda: solo suma al producto y recarga lo libre.

  /** Mismo permiso que pide el back para PUT /v1/stock/producto/{id}/ajuste. */
  get puedeAjustarStockModelo(): boolean {
    return this.authService.isAdminService
      || ['productos/buscar', 'productos/agregar', 'tienda/venta'].some(r => this.authService.tieneEscritura(r));
  }

  /** Lo mínimo que le falta al producto para darle a este artículo lo que se le pide. */
  get faltaEnElModelo(): number {
    const libre = this.stockDisponible?.disponible ?? 0;
    return Math.max(this.stockQuePide - libre, 1);
  }

  ofrecerStockAlModelo(): void {
    const p = this.productoSeleccionado;
    const sd = this.stockDisponible;
    if (!p || !sd) return;
    const libres = Math.max(sd.disponible, 0);
    const nombre = (p.nombre ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    const situacion = this.stockQuePide > 0
      ? `<p>El producto <b>«${nombre}»</b> tiene <b>${libres}</b> libre${libres === 1 ? '' : 's'} y a este artículo le pides <b>${this.stockQuePide}</b> más.</p>`
      : `<p>El producto <b>«${nombre}»</b> tiene <b>${libres}</b> libre${libres === 1 ? '' : 's'}.</p>`;

    if (!this.puedeAjustarStockModelo) {
      Swal.fire({
        icon: 'info',
        title: 'Al producto no le alcanza el stock',
        html: situacion + '<p>Pídele a alguien con permiso de Catálogo que le sume stock al producto, o baja lo que le pides a este artículo.</p>',
        confirmButtonText: 'Entendido'
      });
      return;
    }

    Swal.fire({
      title: '➕ Agregar stock al producto',
      html: situacion
        + '<p>¿Cuántas piezas le agregas al <b>producto</b>? Por ejemplo, las que llegaron: 10, 100…</p>'
        + '<p style="font-size:.85em;opacity:.8">Esto se guarda solo en el producto. Este artículo no cambia:'
        + ' al cerrar, pones su stock en «Actualizar stock» y das 💾 Actualizar artículo.</p>',
      input: 'number',
      inputValue: this.stockQuePide > 0 ? String(this.faltaEnElModelo) : '',
      inputPlaceholder: 'Ej: 10',
      inputAttributes: { min: '1', step: '1' },
      showCancelButton: true,
      confirmButtonText: 'Agregar al producto',
      cancelButtonText: 'Cancelar',
      showLoaderOnConfirm: true,
      allowOutsideClick: () => !Swal.isLoading(),
      inputValidator: v => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 1 ? null : 'Escribe cuántas piezas: un número entero de 1 en adelante.';
      },
      preConfirm: async v => {
        try {
          return await this.varianteService.ajustarStockModelo(p.idProducto, Number(v)).toPromise();
        } catch (err: any) {
          Swal.showValidationMessage(err?.error?.mensaje ?? err?.error?.message ?? 'No se cambió el stock. Intenta de nuevo.');
          return false;
        }
      }
    }).then(r => {
      if (!r.isConfirmed || !r.value) return;
      const nuevo = r.value as IStockDisponible;
      this.stockDisponible = nuevo;
      this.productoService.invalidarProdCache();
      const alcanza = this.stockQuePide <= nuevo.disponible;
      Swal.fire({
        icon: 'success',
        title: `Se agregaron ${nuevo.stockTotal - sd.stockTotal} al producto`,
        html: `<p>Ahora el producto tiene <b>${nuevo.disponible}</b> libres de ${nuevo.stockTotal}.</p>`
          + `<p>Este artículo sigue con <b>${this.stockActual}</b>. `
          + (this.stockQuePide > 0
              ? (alcanza
                  ? `Ya alcanza para sumarle ${this.stockQuePide}: da 💾 Actualizar artículo.`
                  : `Todavía no alcanza para sumarle ${this.stockQuePide}: baja lo que le pides o agrega más al producto.`)
              : 'Pon en «Actualizar stock» cuántas le sumas y da 💾 Actualizar artículo.')
          + '</p>',
        confirmButtonText: 'Entendido'
      });
    });
  }

  // ── Imágenes ───────────────────────────────────────────────────────

  onDragOver(e: DragEvent): void {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.add('vf-drop--over');
  }

  onDragLeave(e: DragEvent): void {
    (e.currentTarget as HTMLElement).classList.remove('vf-drop--over');
  }

  onDrop(e: DragEvent): void {
    e.preventDefault();
    (e.currentTarget as HTMLElement).classList.remove('vf-drop--over');
    const files = e.dataTransfer?.files;
    if (!files?.length) return;
    this.imagenesCargadas = [];
    Array.from(files).forEach(f => this.procesarImagen(f));
  }

  onFileSelected(e: Event): void {
    const files = (e.target as HTMLInputElement).files;
    if (!files?.length) return;
    this.imagenesCargadas = [];
    Array.from(files).forEach(f => this.procesarImagen(f));
  }

  /** Una foto que el celular de la cuenta tomó (`<app-foto-celular>`): se agrega a las imágenes, igual que una elegida de la galería. */
  alRecibirFotoDelCelular(file: File): void {
    this.procesarImagen(file);
  }

  private procesarImagen(file: File): void {
    if (!puedeSerImagen(file)) {
      Swal.fire({ icon: 'warning', title: 'Formato no permitido', text: mensajeNoEsImagen(file.name) });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const original = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const comprimido = this.comprimirImagen(img);
        this.imagenesCargadas.push({ base64: comprimido.split(',')[1], extension: 'image/jpeg', nombreImagen: file.name });
        if (this.imagenesCargadas.length === 1) this.mostrarEnCanvas(comprimido);
      };
      img.onerror = () => Swal.fire({ icon: 'warning', title: 'No se pudo abrir la foto', text: mensajeFotoIlegible(file.name) });
      img.src = original;
    };
    reader.readAsDataURL(file);
  }

  // Redimensiona al máximo de DIMENSION_MAX y reencoda como JPEG para evitar
  // 413 Request Entity Too Large al mandar varias fotos de cámara (3-8 MB c/u) en base64
  private comprimirImagen(img: HTMLImageElement): string {
    const escala = Math.min(1, this.DIMENSION_MAX / Math.max(img.width, img.height));
    const w = Math.round(img.width * escala);
    const h = Math.round(img.height * escala);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', this.CALIDAD_JPEG);
  }

  // ── Cámara ────────────────────────────────────────────────────────

  async abrirCamara(): Promise<void> {
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      this.mostrandoCamara = true;
      await new Promise(r => setTimeout(r, 100));
      this.videoCamaraRef.nativeElement.srcObject = this.mediaStream;
    } catch {
      Swal.fire({ icon: 'error', title: 'Sin acceso a la cámara', text: 'Verifica que el navegador tiene permiso de cámara.', timer: 2500, showConfirmButton: false });
    }
  }

  capturarFoto(): void {
    const video  = this.videoCamaraRef?.nativeElement;
    const canvas = this.canvasCamaraRef?.nativeElement;
    if (!video || !canvas) return;
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')!.drawImage(video, 0, 0);
    canvas.toBlob(blob => {
      if (!blob) return;
      const file = new File([blob], `foto_${Date.now()}.jpg`, { type: 'image/jpeg' });
      this.cerrarCamara();
      this.procesarImagen(file);
    }, 'image/jpeg', 0.92);
  }

  cerrarCamara(): void {
    this.mediaStream?.getTracks().forEach(t => t.stop());
    this.mediaStream = null;
    this.mostrandoCamara = false;
  }

  ngOnDestroy(): void {
    this.cerrarCamara();
    this.destroy$.next();
    this.destroy$.complete();
    // Al salir (guardó o dio Volver) se suelta el artículo que se editaba: no se queda guardado en el servicio.
    this.varianteService.clearVarianteUpdate();
  }

  private mostrarEnCanvas(src: string): void {
    const img = new Image();
    img.src = src;
    img.onload = () => {
      const canvas = this.canvasRef?.nativeElement;
      if (!canvas) return;
      const ctx = canvas.getContext('2d')!;
      const scale = Math.min(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
    };
  }

  eliminarImagen(i: number): void {
    this.imagenesCargadas.splice(i, 1);
    if (!this.imagenesCargadas.length && this.canvasRef) {
      const ctx = this.canvasRef.nativeElement.getContext('2d')!;
      ctx.clearRect(0, 0, this.canvasRef.nativeElement.width, this.canvasRef.nativeElement.height);
    }
  }

  imageSrc(img: IVarianteImagenDto): string {
    if (img?.urlImagen) return img.urlImagen;
    if (!img?.base64) return '';
    if (img.base64.startsWith('data:')) return img.base64;
    return `data:${img.extension};base64,${img.base64.replace(/\s+/g, '')}`;
  }

  // ── Imágenes existentes ───────────────────────────────────────────

  private cargarImagenesExistentes(varianteId: number): void {
    this.imagenesExistentes   = [];
    this.paginasCargadas      = new Set<number>();
    this.cargaInicialCompletada = false;
    this.totalPaginasImagenes = 0;
    this.cargarPaginaImagenes(0, varianteId);
  }

  private cargarPaginaImagenes(pagina: number, varianteId?: number): void {
    const id = varianteId ?? this.variante?.id;
    if (!id || this.paginasCargadas.has(pagina)) return;
    this.paginasCargadas.add(pagina);

    if (pagina === 0) this.cargandoImagenesExistentes = true;

    this.varianteService.getImagenesPaginado(id, pagina + 1, 8).subscribe({
      next: res => {
        if (pagina === 0) {
          this.cargandoImagenesExistentes  = false;
          this.totalPaginasImagenes        = res.totalPaginas ?? 1;
          this.cargaInicialCompletada      = true;
          const principal = (res.t ?? []).find(i => i.principal);
          if (principal?.id) this.imagenPrincipalId = principal.id;
        }
        const nuevas = (res.t ?? []).filter(
          img => !this.imagenesExistentes.some(e => e.id === img.id)
        );
        this.imagenesExistentes = [...this.imagenesExistentes, ...nuevas];
      },
      error: () => {
        if (pagina === 0) this.cargandoImagenesExistentes = false;
        this.paginasCargadas.delete(pagina);
      }
    });
  }

  handlePageChangeImagenes(event: any): void {
    if (!this.cargaInicialCompletada) return;
    if (this.paginasCargadas.size >= this.totalPaginasImagenes) return;

    const puntoSeleccionado = event.page;

    if (!this.paginasCargadas.has(puntoSeleccionado) && puntoSeleccionado < this.totalPaginasImagenes) {
      this.cargarPaginaImagenes(puntoSeleccionado);
      return;
    }

    for (let i = 0; i < this.totalPaginasImagenes; i++) {
      if (!this.paginasCargadas.has(i)) { this.cargarPaginaImagenes(i); break; }
    }
  }

  eliminarImagenExistente(img: IVarianteImagenDto): void {
    if (!img.id || this.eliminandoExistente.has(img.id)) return;

    Swal.fire({
      title: '¿Eliminar imagen?',
      text: `Se quitará esta foto de «${this.nombreDelArticuloEnFotos}».`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-danger)'
    }).then(result => {
      if (!result.isConfirmed || !img.id || !this.variante?.id) return;
      this.eliminandoExistente.add(img.id);

      const eliminar$ = this.varianteService.eliminarImagenesV2(this.variante!.id!, [img.id]);

      eliminar$.subscribe({
        next: () => {
          this.imagenesExistentes = this.imagenesExistentes.filter(i => i.id !== img.id);
          this.eliminandoExistente.delete(img.id!);
        },
        error: () => {
          this.eliminandoExistente.delete(img.id!);
          Swal.fire({ icon: 'error', title: 'Error al eliminar', timer: 2000, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        }
      });
    });
  }

  setPrincipalVariante(img: IVarianteImagenDto): void {
    if (!img.id || img.principal) return;
    this.imagenesExistentes.forEach(i => i.principal = false);
    img.principal = true;
    this.imagenPrincipalId = img.id;
  }

  // ── Ajuste de stock ────────────────────────────────────────────────
  // Mismo patrón que productos/update: "Stock" muestra el valor actual (bloqueado), y solo se
  // mueve sumando/restando con "Actualizar stock" / "Eliminar stock". "Eliminar stock" no puede
  // superar el stock actual (validado en vivo acá, y de nuevo en el back como red de seguridad).

  get stockActual(): number {
    return this.form?.get('stock')?.value ?? 0;
  }

  get stockFinal(): number {
    const agregar = +(this.form?.get('actualizarStock')?.value ?? 0);
    const quitar  = +(this.form?.get('eliminarStock')?.value ?? 0);
    return this.stockActual + agregar - quitar;
  }

  private initValidacionEliminarStock(): void {
    this.form.get('eliminarStock')!.valueChanges.subscribe((valor: number) => {
      const ctrl = this.form.get('eliminarStock')!;
      if (+valor > this.stockActual) {
        ctrl.setErrors({ excedeStock: true });
      } else if (ctrl.hasError('excedeStock')) {
        ctrl.setErrors(null);
      }
    });
  }

  // Nuevo — recibe la selección del autocomplete de palabra clave
  onPalabraClaveSeleccionada(p: IPalabraClave | null): void {
    this.palabraClaveSeleccionada = p;
  }

  /** Lee la casilla de meses del artículo; si el ambiente no la tiene (o no eres admin), la oculta. */
  private cargarAceptaMsi(varianteId: number | undefined): void {
    if (!varianteId || !this.authService.isAdminService) return;
    this.aceptaMsiService.articulo(varianteId).subscribe(info => {
      if (!info) return;
      this.msiDisponible = true;
      this.productoAceptaMsi = info.delProducto;
      const valor = info.propio === null ? 'igual' : (info.propio ? 'si' : 'no');
      this.aceptaMsiOriginal = valor;
      this.form.patchValue({ aceptaMsi: valor });
    });
  }

  // ── Actualizar ─────────────────────────────────────────────────────

  actualizar(): void {
    if (!this.productoSeleccionado || !this.variante?.id) return;
    if (this.form.get('eliminarStock')?.hasError('excedeStock')) return;
    // Si el producto no alcanza, ni se manda: se ofrece agregarle stock al producto primero.
    if (this.seEstaPasandoDeStock) {
      this.ofrecerStockAlModelo();
      return;
    }
    this.guardando = true;

    const { talla, color, presentacion, descripcion, marca, contenidoNeto, aceptaMsi } = this.form.getRawValue();
    const cambioMsi = this.msiDisponible && aceptaMsi !== this.aceptaMsiOriginal;
    const payload: IVarianteRequest = {
      id:                this.variante.id,
      productoId:        this.productoSeleccionado.idProducto,
      talla, color, presentacion, descripcion, marca, contenidoNeto,
      stock:             this.stockFinal,
      palabraClaveId:    this.palabraClaveSeleccionada?.id ?? null,
      imagenPrincipalId: this.imagenPrincipalId,
      ...(this.imagenesCargadas.length ? { listImagenes: this.imagenesCargadas } : {})
    };

    this.varianteService.update(this.variante.id, payload).subscribe({
      next: (res) => {
        const updated = res?.data?.[0];
        if (updated) {
          const cache = this.varianteService.variantesCache;
          const idx = cache.findIndex(v => v.id === updated.id);
          if (idx !== -1) {
            cache[idx] = {
              ...cache[idx],
              talla:         updated.talla         ?? cache[idx].talla,
              color:         updated.color         ?? cache[idx].color,
              marca:         updated.marca         ?? cache[idx].marca,
              presentacion:  updated.presentacion  ?? cache[idx].presentacion,
              stock:         updated.stock         ?? cache[idx].stock,
              descripcion:   updated.descripcion   ?? cache[idx].descripcion,
              contenidoNeto: updated.contenidoNeto ?? cache[idx].contenidoNeto,
            };
          }
        }
        this.varianteService.invalidarCache();
        this.varianteService.clearVarianteUpdate();
        this.guardando = false;
        this.palabraClaveSeleccionada = null;
        this.imagenesCargadas = [];
        const terminar = (fallo: boolean) => Swal.fire(fallo
          ? { icon: 'warning', title: 'El artículo se actualizó, pero…',
              text: 'No se pudo guardar la casilla de meses sin intereses. Vuelve a abrir el artículo para marcarla.' }
          : { icon: 'success', title: '¡Artículo actualizado!', timer: 1600, showConfirmButton: false })
          .then(() => this.router.navigate(['/tienda/buscar']));
        if (cambioMsi) {
          this.aceptaMsiService.cambiarArticulo(this.variante!.id!, aceptaMsi === 'igual' ? null : aceptaMsi === 'si')
            .subscribe({ next: () => terminar(false), error: () => terminar(true) });
        } else {
          terminar(false);
        }
      },
      error: (err) => {
        this.guardando = false;
        // 422 = al producto no le alcanzan las piezas (lo libre cambió desde que se abrió la pantalla):
        // se recarga lo libre y se ofrece el mismo modal en vez del error suelto.
        if (err?.status === 422 && this.stockQuePide > 0 && this.productoSeleccionado) {
          this.varianteService.stockDisponible(this.productoSeleccionado.idProducto).pipe(takeUntil(this.destroy$)).subscribe({
            next: sd => { this.stockDisponible = sd; this.ofrecerStockAlModelo(); },
            error: () => Swal.fire({ icon: 'error', title: 'Error al actualizar', text: this.motivoDelError(err), confirmButtonColor: 'var(--pk-danger)' })
          });
          return;
        }
        Swal.fire({ icon: 'error', title: 'Error al actualizar', text: this.motivoDelError(err), confirmButtonColor: 'var(--pk-danger)' });
      }
    });
  }

  // Sin motivo del back (timeout, caída, respuesta que no es JSON) el cambio pudo haberse guardado
  // igual: se dice el código y se pide revisar antes de reintentar, para no sumar stock dos veces.
  private motivoDelError(err: any): string {
    const delBack = err?.error?.mensaje ?? err?.error?.message;
    if (delBack) return delBack;
    const revisar = 'Antes de reintentar, revisa en la búsqueda si el cambio sí se guardó.';
    if (!err?.status) return `No hubo respuesta del servidor. ${revisar}`;
    return `No se pudo actualizar el artículo (error ${err.status}). ${revisar}`;
  }
}
