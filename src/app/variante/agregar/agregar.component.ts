import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Subject, EMPTY, of } from 'rxjs';
import { catchError, debounceTime, switchMap } from 'rxjs/operators';
import { IImagenDto } from 'src/app/productos/producto/models/imagen.dto.mode';
import { IProductoDTO } from 'src/app/productos/producto/models';
import { ProductoService } from 'src/app/productos/service/producto.service';
import { AuthService } from 'src/app/auth/auth.service';
import Swal from 'sweetalert2';
import { IVarianteRequest } from '../models/variante.model';
import { IStockDisponible } from '../models/stock-disponible.model';
import { ModeloParaArticulos } from 'src/app/shared/alta-articulos/alta-articulos.component';
import { MENSAJE_SIN_CODIGO, sinCodigo } from 'src/app/shared/sin-codigo.validator';
import { VarianteService } from '../service/variante.service';
// Nuevo — palabra clave para categorizar todas las variantes del lote
import { IPalabraClave } from 'src/app/palabras-clave/models/palabra-clave.model';
import { mensajeFotoIlegible, mensajeNoEsImagen, puedeSerImagen } from '../../shared/imagen-comprimir.util';

import { escaparHtml } from 'src/app/shared/escapar-html.util';
interface TallaNumeral {
  num: number;
  checked: boolean;
  stock: number;
}

interface TallaLetra {
  id: number;
  talla: string;
  checked: boolean;
  stock: number;
}

interface VarianteExtra {
  talla: string;
  source: 'numerica' | 'letra';
  form: FormGroup;
}

@Component({
  selector: 'app-agregar',
  templateUrl: './agregar.component.html',
  styleUrls: ['./agregar.component.scss']
})
export class AgregarComponent implements OnInit, OnDestroy {

  @ViewChild('canvasRef')   canvasRef!:      ElementRef<HTMLCanvasElement>;
  @ViewChild('fileInput')   fileInputRef!:   ElementRef<HTMLInputElement>;
  @ViewChild('videoCamara') videoCamaraRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('canvasCamara') canvasCamaraRef!: ElementRef<HTMLCanvasElement>;

  form!: FormGroup;
  guardando = false;

  // Búsqueda de producto
  terminoProducto = '';
  productos: IProductoDTO[] = [];
  productoSeleccionado: IProductoDTO | null = null;
  private busquedaSubject = new Subject<string>();

  // Imágenes (compartidas con todas las variantes)
  imagenesCargadas: IImagenDto[] = [];
  mostrandoCamara = false;
  private mediaStream: MediaStream | null = null;
  private readonly DIMENSION_MAX = 1280;
  private readonly CALIDAD_JPEG = 0.8;
  // Nuevo — palabra clave que se aplica a todo el lote de variantes
  palabraClaveSeleccionada: IPalabraClave | null = null;

  // ── Modal tallas numéricas (1-50) ─────────────────────────────────
  modalNumVisible = false;
  tallasNum: TallaNumeral[] = Array.from({ length: 50 }, (_, i) => ({
    num: i + 1,
    checked: false,
    stock: 1
  }));

  // ── Modal tallas por letras ────────────────────────────────────────
  modalLetraVisible = false;
  readonly LETRAS_BASE = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL'];
  tallasLetras: TallaLetra[] = [];
  private letraNextId = 0;

  // ── Variantes extra (de ambos modales) ────────────────────────────
  variantesExtras: VarianteExtra[] = [];

  get numSeleccionados(): number { return this.tallasNum.filter(t => t.checked).length; }
  get letrasSeleccionadas(): number { return this.tallasLetras.filter(t => t.checked).length; }
  get totalExtras(): number { return this.variantesExtras.length; }

  constructor(
    private readonly fb: FormBuilder,
    private readonly varianteService: VarianteService,
    private readonly productoService: ProductoService,
    private readonly authService: AuthService
  ) {}

  /** Mismo permiso que actualizar el modelo (el back lo vuelve a revisar). */
  get puedeAjustarStockModelo(): boolean {
    return this.authService.isAdminService
      || ['productos/buscar', 'productos/agregar', 'tienda/venta'].some(r => this.authService.tieneEscritura(r));
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      talla:        ['', sinCodigo],
      color:        ['', sinCodigo],
      presentacion: ['', sinCodigo],
      stock:        [null],
      descripcion:  ['', sinCodigo],
      marca:        ['', sinCodigo],
      contenidoNeto:['', sinCodigo],
    });

    this.busquedaSubject.pipe(
      debounceTime(350),
      switchMap((t: string) => t.length < 3
        ? (this.productos = [], EMPTY)
        // El catchError va DENTRO del switchMap a proposito: el back contesta 404/400 cuando la
        // busqueda no encuentra nada, y si ese error sube al subscribe la suscripcion se termina
        // para siempre -- el buscador quedaba muerto y solo revivia recargando la pantalla
        // (reportado en QA: "no hubo producto, busque otra cosa y ya no hace ni la peticion").
        : this.productoService.getDataNombreCodigoBarra(1, 10, t, this.puedeVerTodosLosModelos).pipe(
            catchError(() => of(null))
          ))
    ).subscribe({ next: res => { this.productos = res?.t ?? []; } });
  }

  // ── Búsqueda de producto ───────────────────────────────────────────

  onBuscarProducto(event: KeyboardEvent): void {
    this.busquedaSubject.next((event.target as HTMLInputElement).value);
  }

  seleccionarProducto(p: IProductoDTO): void {
    this.productoSeleccionado = p;
    this.terminoProducto = p.nombre;
    this.productos = [];
    this.quitarPrecargados();
    this.precargarDelModelo(p);
    this.cargarStockDisponible(sd => this.precargarStockLibre(sd));
  }

  /**
   * El stock nace con lo libre del producto (QA 2026-12-24, pedido del dueño: «Arréglalo»). Antes
   * nacía vacío y, como el color y la marca ya venían del producto, el botón de guardar se
   * prendía y el artículo se iba con stock 0 sin aviso. Es la misma propuesta que el modal de
   * «Agregar varios artículos»: un artículo se lleva todo lo libre. Solo llena si el campo sigue
   * vacío o con lo que se precargó antes: no pisa lo que se escribió a mano. Con tallas no se
   * llena, porque arriba con stock cuenta como un artículo más; ahí cada talla nace con 1.
   */
  private precargarStockLibre(sd: IStockDisponible): void {
    const controlStock = this.form.get('stock');
    if (!controlStock || !this.stockSigueComoSePrecargo) return;
    const libre = Math.max(sd.disponible, 0);
    if (this.variantesExtras.length > 0 || libre === 0) {
      controlStock.setValue(null);
      this.stockPrecargado = null;
      return;
    }
    controlStock.setValue(libre);
    this.stockPrecargado = libre;
  }

  /** Lo que se puso solo en el stock; `null` si no se puso nada o ya se cambió a mano. */
  private stockPrecargado: number | null = null;

  /** El stock está vacío o con lo que se precargó: se puede volver a llenar o vaciar solo. */
  private get stockSigueComoSePrecargo(): boolean {
    const valorDelStock = this.form.get('stock')?.value;
    return valorDelStock == null || valorDelStock === '' || valorDelStock === this.stockPrecargado;
  }

  /** Al agregar o quitar tallas: con tallas se vacía el stock de arriba; sin ellas vuelve lo libre. */
  private acomodarStockDeArribaConTallas(): void {
    if (!this.stockSigueComoSePrecargo) return;
    if (this.variantesExtras.length > 0) {
      this.form.get('stock')?.setValue(null);
      this.stockPrecargado = null;
    } else if (this.stockDisponible) {
      this.precargarStockLibre(this.stockDisponible);
    }
  }

  /**
   * El artículo nace con los datos que comparte con su modelo, a la vista y editables: antes el
   * back los copiaba en silencio si se dejaban vacíos, pero el formulario salía en blanco y había
   * que volver a escribirlos. Solo llena lo vacío: no pisa lo que ya se escribió. La categoría
   * también se precarga (antes salía vacía aunque el modelo la tuviera).
   */
  private precargarDelModelo(p: IProductoDTO): void {
    const delModelo: Record<string, string | null | undefined> = {
      color:         p.color,
      marca:         p.marca,
      descripcion:   p.descripcion,
      contenidoNeto: p.contenido
    };
    this.precargados = {};
    for (const [campo, valor] of Object.entries(delModelo)) {
      const control = this.form.get(campo);
      if (control && !control.value && valor) {
        control.setValue(valor);
        this.precargados[campo] = valor;
      }
    }
    this.categoriaPrecargada = null;
    if (!this.palabraClaveSeleccionada && p.palabraClave) {
      this.palabraClaveSeleccionada = { id: p.palabraClave.id, nombre: p.palabraClave.nombre };
      this.categoriaPrecargada = this.palabraClaveSeleccionada;
    }
  }

  /** La categoría que se puso del modelo; al cambiar de modelo se quita si nadie la cambió. */
  private categoriaPrecargada: IPalabraClave | null = null;

  /** Lo que se precargó del modelo; al cambiar de modelo se borra lo que siga igual. */
  private precargados: Record<string, string> = {};

  private quitarPrecargados(): void {
    if (this.stockPrecargado != null && this.form.get('stock')?.value === this.stockPrecargado) {
      this.form.get('stock')?.setValue(null);
    }
    this.stockPrecargado = null;
    for (const [campo, valor] of Object.entries(this.precargados)) {
      const control = this.form.get(campo);
      if (control && control.value === valor) control.setValue('');
    }
    this.precargados = {};
    if (this.categoriaPrecargada && this.palabraClaveSeleccionada === this.categoriaPrecargada) {
      this.palabraClaveSeleccionada = null;
    }
    this.categoriaPrecargada = null;
  }

  // ── Modelos sin stock, deshabilitados o dados de baja (2026-10-08) ────────────────
  // Pedido del dueño: buscar TODOS los modelos, ver en qué estado está el elegido y, ahí mismo,
  // habilitarlo o subirle stock; y en cuanto tenga stock libre, ofrecer sus artículos de una vez.

  /** Permiso "Ver todos los modelos" de esta pantalla (el admin siempre). */
  get puedeVerTodosLosModelos(): boolean {
    return this.authService.isAdminService || this.authService.tieneAccion('tienda/venta', 'ver-todos-los-modelos');
  }

  /** El mismo permiso que el botón Habilitar de Catálogo → 🔍 Modelos. */
  get puedeHabilitarModelo(): boolean {
    return this.authService.isAdminService || this.authService.tieneAccion('productos/buscar', 'habilitar');
  }

  /** Etiquetas del buscador: en qué estado viene cada modelo. */
  estadoEnLista(p: IProductoDTO): string[] {
    const etiquetas: string[] = [];
    if (String(p.habilitado) === '0' || p.habilitado === false) etiquetas.push('⛔ Deshabilitado');
    if ((p.stock ?? 0) <= 0) etiquetas.push('Sin stock');
    if (!p.imagen?.urlImagen) etiquetas.push('Sin foto');
    return etiquetas;
  }

  get modeloDeshabilitado(): boolean {
    return this.stockDisponible?.habilitado === false;
  }

  get modeloSinFoto(): boolean {
    return this.stockDisponible?.conFoto === false;
  }

  /** Cuántos artículos más se pueden hacer; si el back no lo manda, lo libre (nunca negativo). */
  get articulosQueCaben(): number {
    const sd = this.stockDisponible;
    if (!sd) return 0;
    return sd.articulosQueAunCaben ?? Math.max(sd.disponible, 0);
  }

  habilitando = false;

  habilitarModelo(): void {
    const p = this.productoSeleccionado;
    if (!p || this.habilitando) return;
    Swal.fire({
      icon: 'question',
      title: `¿Habilitar "${escaparHtml(p.nombre)}"?`,
      html: 'Vuelve a salir en la tienda y en ventas, junto con sus artículos que tengan stock y foto. '
        + 'Sus artículos dados de baja siguen de baja.',
      showCancelButton: true,
      confirmButtonText: 'Sí, habilitar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.habilitando = true;
      this.productoService.habilitarProducto(p.idProducto, true).subscribe({
        next: () => {
          this.habilitando = false;
          p.habilitado = '1';
          this.productoService.invalidarProdCache();
          // Después de habilitar se revisa su stock y se dice cuántos artículos caben.
          this.cargarStockDisponible(sd => Swal.fire({
            icon: 'success',
            title: 'Producto habilitado',
            html: this.resumenStock(sd),
            confirmButtonText: 'Entendido'
          }));
        },
        error: err => {
          this.habilitando = false;
          Swal.fire({ icon: 'error', title: 'No se pudo habilitar',
            text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
        }
      });
    });
  }

  /** "Tiene 2 artículos con 10 piezas. Puedes hacer hasta 5 artículos más." */
  private resumenStock(sd: IStockDisponible): string {
    const caben = sd.articulosQueAunCaben ?? Math.max(sd.disponible, 0);
    const articulos = sd.variantesActivas === 1 ? '1 artículo' : `${sd.variantesActivas} artículos`;
    const base = `<p>Stock del producto: <b>${sd.stockTotal}</b>. Tiene <b>${articulos}</b> con <b>${sd.enVariantes}</b> piezas.</p>`;
    return base + (caben > 0
      ? `<p>Puedes hacer hasta <b>${caben}</b> artículo${caben === 1 ? '' : 's'} más.</p>`
      : '<p>No le queda stock libre: agrégale stock para hacer artículos nuevos.</p>');
  }

  guardandoAjuste = false;

  /** Guarda el ajuste en el modelo al momento; si se agregó, ofrece sus artículos de una vez. */
  guardarAjusteEnModelo(): void {
    const p = this.productoSeleccionado;
    const ajuste = Math.trunc(Number(this.ajusteStockModelo) || 0);
    if (!p || !ajuste || this.ajusteInvalido || this.guardandoAjuste) return;
    this.guardandoAjuste = true;
    this.varianteService.ajustarStockModelo(p.idProducto, ajuste).subscribe({
      next: sd => {
        this.guardandoAjuste = false;
        this.stockDisponible = sd;
        this.ajusteStockModelo = 0;
        p.stock = sd.stockTotal;
        this.productoService.invalidarProdCache();
        if (ajuste < 0) {
          Swal.fire({ icon: 'success', title: `Se quitaron ${-ajuste} al producto`, html: this.resumenStock(sd), confirmButtonText: 'Entendido' });
          return;
        }
        Swal.fire({
          icon: 'success',
          title: `Se agregaron ${ajuste} al producto`,
          html: this.resumenStock(sd) + '<p><b>¿Deseas agregar los artículos de una vez?</b></p>',
          showCancelButton: true,
          confirmButtonText: 'Sí, agregar artículos',
          cancelButtonText: 'Después'
        }).then(r => { if (r.isConfirmed) this.abrirAltaArticulos(); });
      },
      error: err => {
        this.guardandoAjuste = false;
        Swal.fire({ icon: 'error', title: 'No se cambió el stock',
          text: err?.error?.mensaje ?? err?.error?.message ?? 'Intenta de nuevo.' });
      }
    });
  }

  /** Ventana 🧩 Agregar artículos (la misma de Agregar modelo y de 🧩 Artículos). */
  modeloParaArticulos: ModeloParaArticulos | null = null;

  abrirAltaArticulos(): void {
    const p = this.productoSeleccionado;
    const sd = this.stockDisponible;
    if (!p || !sd) return;
    this.modeloParaArticulos = {
      id: p.idProducto,
      nombre: p.nombre,
      stock: sd.stockTotal,
      enArticulos: sd.enVariantes,
      color: p.color,
      marca: p.marca,
      descripcion: p.descripcion,
      contenido: p.contenido,
      categoria: p.palabraClave ?? null,
      tieneImagen: sd.conFoto ?? !!p.imagen?.urlImagen
    };
  }

  alCerrarAltaArticulos(guardo: boolean): void {
    this.modeloParaArticulos = null;
    if (guardo) this.cargarStockDisponible(sd => this.precargarStockLibre(sd));
  }

  limpiarProducto(): void {
    this.quitarPrecargados();
    this.productoSeleccionado = null;
    this.terminoProducto = '';
    this.productos = [];
    this.stockDisponible = null;
    this.errorStock = false;
    this.ajusteStockModelo = 0;
  }

  // ── Stock disponible del modelo ────────────────────────────────────
  // Sin esto el admin reparte stock a ciegas y se pasa del total del producto: así nacieron
  // los descuadres (el 269: 12 en total, sus modelos suman 18).

  stockDisponible: IStockDisponible | null = null;
  cargandoStock = false;
  errorStock = false;

  private cargarStockDisponible(despues?: (sd: IStockDisponible) => void): void {
    const id = this.productoSeleccionado?.idProducto;
    this.errorStock = false;
    if (!id) { this.stockDisponible = null; return; }

    this.cargandoStock = true;
    this.varianteService.stockDisponible(id).subscribe({
      next: s => {
        // Si en lo que llegaba se eligió otro modelo, esta respuesta ya no sirve.
        this.cargandoStock = false;
        if (this.productoSeleccionado?.idProducto !== id) return;
        this.stockDisponible = s;
        if (despues) despues(s);
      },
      // Si no se puede leer, no se bloquea el alta: el back valida igual al guardar. Se avisa
      // en pantalla para que no parezca que el indicador no existe.
      error: () => { this.stockDisponible = null; this.cargandoStock = false; this.errorStock = true; }
    });
  }

  /** Lo que ya se está por repartir en esta pantalla, sumando el base y las tallas. */
  get stockEnEstaPantalla(): number {
    const base = this.baseDescribeAlgo ? (Number(this.form.value?.stock) || 0) : 0;
    return base + this.variantesExtras.reduce((t, e) => t + (Number(e.form.value?.stock) || 0), 0);
  }

  /**
   * Agregar (+) o quitar (-) stock al modelo en el mismo guardado (2026-10-06, decisión del dueño:
   * "el stock total bloqueado y otro campo para agregar o quitar"). Se manda en el primer artículo;
   * el back lo aplica en la misma transacción. 0 = no se toca el modelo.
   */
  ajusteStockModelo = 0;

  /** Cómo quedaría el modelo con el ajuste. */
  get stockModeloQuedaria(): number | null {
    return this.stockDisponible ? this.stockDisponible.stockTotal + (Number(this.ajusteStockModelo) || 0) : null;
  }

  /** Lo libre contando el ajuste (el back calcula `disponible`; aquí solo se le suma lo que se agrega). */
  get disponibleConAjuste(): number | null {
    return this.stockDisponible ? this.stockDisponible.disponible + (Number(this.ajusteStockModelo) || 0) : null;
  }

  /** Quitar no puede dejar al modelo con menos de lo que ya está repartido. */
  get ajusteInvalido(): boolean {
    const sd = this.stockDisponible;
    return !!sd && (Number(this.ajusteStockModelo) || 0) < 0
      && sd.stockTotal + Number(this.ajusteStockModelo) < sd.enVariantes;
  }

  /** Se pasó de lo que queda libre. El back lo rechaza igual; esto avisa antes de escribir. */
  get seEstaPasandoDeStock(): boolean {
    const libre = this.disponibleConAjuste;
    return libre != null && this.stockEnEstaPantalla > libre;
  }

  // ── Modal tallas numéricas ─────────────────────────────────────────

  abrirModalNum(): void { this.modalNumVisible = true; }
  cerrarModalNum(): void { this.modalNumVisible = false; }

  confirmarModalNum(): void {
    const seleccionadas = this.tallasNum.filter(t => t.checked);
    const mainVal = this.form.value;

    const nuevas: VarianteExtra[] = seleccionadas.map(t => {
      const existing = this.variantesExtras.find(
        e => e.source === 'numerica' && e.talla === String(t.num)
      );
      if (existing) {
        existing.form.patchValue({ stock: t.stock });
        return existing;
      }
      return {
        talla: String(t.num),
        source: 'numerica' as const,
        form: this.buildExtraForm(mainVal, t.stock)
      };
    });

    this.variantesExtras = [
      ...nuevas,
      ...this.variantesExtras.filter(e => e.source === 'letra')
    ];
    this.modalNumVisible = false;
    this.acomodarStockDeArribaConTallas();
  }

  onStockNumChange(t: TallaNumeral, e: Event): void {
    t.stock = +(e.target as HTMLInputElement).value || 0;
  }

  // ── Modal tallas por letras ────────────────────────────────────────

  abrirModalLetra(): void {
    if (this.tallasLetras.length === 0) this.initLetras();
    this.modalLetraVisible = true;
  }

  cerrarModalLetra(): void { this.modalLetraVisible = false; }

  private initLetras(): void {
    this.letraNextId = 0;
    this.tallasLetras = this.LETRAS_BASE.map(t => ({
      id: this.letraNextId++,
      talla: t,
      checked: false,
      stock: 1
    }));
  }

  toggleLetra(item: TallaLetra): void {
    item.checked = !item.checked;
    if (item.checked) {
      // Insertar chip nuevo sin marcar justo después de todos los chips de esta misma talla
      const lastIdx = this.tallasLetras.reduce((acc, t, i) =>
        t.talla === item.talla ? i : acc, -1);
      this.tallasLetras.splice(lastIdx + 1, 0, {
        id: this.letraNextId++,
        talla: item.talla,
        checked: false,
        stock: 1
      });
    } else {
      // Al desmarcar: eliminar el último chip sin marcar duplicado de esta talla
      const sinMarcar = this.tallasLetras
        .map((t, i) => ({ t, i }))
        .filter(x => x.t.talla === item.talla && !x.t.checked);
      if (sinMarcar.length > 1) {
        this.tallasLetras.splice(sinMarcar[sinMarcar.length - 1].i, 1);
      }
    }
  }

  confirmarModalLetra(): void {
    const seleccionadas = this.tallasLetras.filter(t => t.checked);
    const mainVal = this.form.value;

    const nuevas: VarianteExtra[] = seleccionadas.map(t => ({
      talla: t.talla,
      source: 'letra' as const,
      form: this.buildExtraForm(mainVal, t.stock)
    }));

    this.variantesExtras = [
      ...this.variantesExtras.filter(e => e.source === 'numerica'),
      ...nuevas
    ];
    this.modalLetraVisible = false;
    this.acomodarStockDeArribaConTallas();
  }

  onStockLetraChange(t: TallaLetra, e: Event): void {
    t.stock = +(e.target as HTMLInputElement).value || 0;
  }

  // ── Helpers ────────────────────────────────────────────────────────

  readonly mensajeSinCodigo = MENSAJE_SIN_CODIGO;

  /** El campo trae una etiqueta HTML o javascript: (QA 2026-12-16, segunda vuelta de Agregar artículo). */
  llevaCodigo(grupo: FormGroup, campo: string): boolean {
    return !!grupo.get(campo)?.hasError('llevaCodigo');
  }

  /** Algún texto de arriba o de las tallas extra trae código: no se deja guardar hasta quitarlo. */
  get hayTextoConCodigo(): boolean {
    const camposDeTexto = ['talla', 'color', 'presentacion', 'marca', 'contenidoNeto', 'descripcion'];
    const grupos: FormGroup[] = [this.form, ...this.variantesExtras.map(extra => extra.form)];
    return grupos.some(grupo => camposDeTexto.some(campo => this.llevaCodigo(grupo, campo)));
  }

  private buildExtraForm(mainVal: any, stock: number): FormGroup {
    return this.fb.group({
      color:        [mainVal.color         || '', sinCodigo],
      presentacion: [mainVal.presentacion  || '', sinCodigo],
      marca:        [mainVal.marca         || '', sinCodigo],
      contenidoNeto:[mainVal.contenidoNeto || '', sinCodigo],
      descripcion:  [mainVal.descripcion   || '', sinCodigo],
      stock:        [stock],
    });
  }

  // Lo que la talla dejó vacío lo toma de arriba: si los datos generales se llenaron después de
  // agregar las tallas y no se presionó "aplicar a todas", igual viajan.
  private conDatosGenerales(extra: any): any {
    const base = this.form.value ?? {};
    const vacio = (x: any) => x == null || (typeof x === 'string' && x.trim() === '');
    const campos = ['color', 'presentacion', 'marca', 'contenidoNeto', 'descripcion'];
    const r = { ...extra };
    campos.forEach(c => { if (vacio(r[c]) && !vacio(base[c])) r[c] = base[c]; });
    return r;
  }

  // Etiqueta para extras con la misma talla: "S", "S #2", "S #3"...
  extraLabel(extra: VarianteExtra, idx: number): string {
    const previos = this.variantesExtras.slice(0, idx).filter(e => e.talla === extra.talla).length;
    return previos > 0 ? `${extra.talla} #${previos + 1}` : extra.talla;
  }

  // Propaga color, presentación, marca, contenido y descripción del form principal a todos
  propagarCampos(): void {
    const { color, presentacion, marca, contenidoNeto, descripcion } = this.form.value;
    this.variantesExtras.forEach(e =>
      e.form.patchValue({ color, presentacion, marca, contenidoNeto, descripcion })
    );
  }

  eliminarExtra(i: number): void {
    const extra = this.variantesExtras[i];
    if (extra.source === 'numerica') {
      const chip = this.tallasNum.find(t => String(t.num) === extra.talla);
      if (chip) chip.checked = false;
    } else {
      const idx = this.tallasLetras.findIndex(t => t.talla === extra.talla && t.checked);
      if (idx !== -1) this.tallasLetras.splice(idx, 1);
    }
    this.variantesExtras.splice(i, 1);
    this.acomodarStockDeArribaConTallas();
  }

  // ── Imágenes ──────────────────────────────────────────────────────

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
    Array.from(files).forEach(f => this.procesarImagen(f));
  }

  onFileSelected(e: Event): void {
    const input = e.target as HTMLInputElement;
    const files = input.files;
    if (!files?.length) return;
    Array.from(files).forEach(f => this.procesarImagen(f));
    input.value = '';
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
        this.imagenesCargadas.push({
          base64: comprimido.split(',')[1],
          extension: 'image/jpeg',
          nombreImagen: file.name
        });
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

  ngOnDestroy(): void { this.cerrarCamara(); }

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
    if (this.imagenesCargadas.length === 0 && this.canvasRef) {
      const ctx = this.canvasRef.nativeElement.getContext('2d')!;
      ctx.clearRect(0, 0, this.canvasRef.nativeElement.width, this.canvasRef.nativeElement.height);
    }
  }

  // ── Guardar ────────────────────────────────────────────────────────

  /**
   * ¿El formulario base describe un artículo de verdad?
   *
   * **El bug que arregla** (reportado 2026-09-22): "si en tallas solo agrego 2 aparece que voy a
   * guardar 3 aunque esté vacío lo que llené". El formulario de arriba y la sección de tallas
   * son independientes: si se usa solo la de tallas, el de arriba queda vacío pero igual se
   * mandaba como un artículo más.
   *
   * La regla es **deliberadamente conservadora** — es la misma que el back aplica en
   * `ArticuloDeAlta.describeAlgo()`. Solo se descarta si no tiene NINGÚN dato propio, NI stock,
   * NI imágenes. Así el caso legítimo de "solo quiero dar de alta uno" sigue funcionando: con
   * llenar cualquier cosa, entra.
   */
  private get baseDescribeAlgo(): boolean {
    const v = this.form.value ?? {};
    const conTexto = (x: any) => typeof x === 'string' && x.trim().length > 0;

    // Con tallas, color/marca/descripción/etc. de arriba son datos generales que se copian a
    // cada talla, no un artículo más: "llené los datos y 5 tallas y me salían 6". Arriba solo
    // cuenta como artículo propio si trae su talla o su stock.
    if (this.variantesExtras.length > 0) {
      return conTexto(v.talla) || (Number(v.stock) || 0) > 0;
    }

    return conTexto(v.talla)
        || conTexto(v.color)
        || conTexto(v.marca)
        || conTexto(v.descripcion)
        || conTexto(v.presentacion)
        || conTexto(v.contenidoNeto)
        || (Number(v.stock) || 0) > 0
        || this.imagenesCargadas.length > 0;
  }

  /**
   * Cuántos artículos se van a guardar de verdad. Es lo que se muestra en pantalla, así que
   * tiene que coincidir con lo que se manda — era justo lo que no pasaba.
   */
  get totalAGuardar(): number {
    return this.variantesExtras.length + (this.baseDescribeAlgo ? 1 : 0);
  }

  /** ¿Algún artículo que se va a guardar trae stock menor a cero? */
  private hayStockNegativo(incluirBase: boolean): boolean {
    const esNegativo = (stock: any) => (Number(stock) || 0) < 0;
    return (incluirBase && esNegativo(this.form.value?.stock))
        || this.variantesExtras.some(extra => esNegativo(extra.form.value?.stock));
  }

  guardar(): void {
    if (!this.productoSeleccionado) {
      Swal.fire({ icon: 'warning', title: 'Selecciona un producto', timer: 1800, showConfirmButton: false });
      return;
    }
    if (this.modeloDeshabilitado) {
      Swal.fire({ icon: 'warning', title: 'Primero habilita el producto',
        text: 'Está deshabilitado: sus artículos no saldrían en la tienda ni en ventas.' });
      return;
    }
    if (this.ajusteInvalido) {
      Swal.fire({ icon: 'warning', title: 'Revisa el stock del producto',
        text: `No se puede dejar el producto en ${this.stockModeloQuedaria}: ya tiene ${this.stockDisponible?.enVariantes} repartidos en sus artículos.` });
      return;
    }

    const incluirBase = this.baseDescribeAlgo;

    if (!incluirBase && this.variantesExtras.length === 0) {
      Swal.fire({
        icon: 'warning',
        title: 'No hay nada que guardar',
        text: 'Llena al menos la talla, el color u otro dato, o ponle stock.'
      });
      return;
    }

    // Un artículo con stock negativo se guardaba y se comía el stock libre del producto:
    // «Repartido: -1 · Libre: 4» con un total de 3 (prueba 2.3.3 de QA, 2026-12-15).
    if (this.hayStockNegativo(incluirBase)) {
      Swal.fire({ icon: 'warning', title: 'Revisa el stock',
        text: 'El stock de un artículo no puede ser negativo. Escribe 0 o un número mayor.' });
      return;
    }

    // Con stock 0 se guardaba sin aviso (QA 2026-12-24). Se puede, para darlo de alta y surtirlo
    // después, pero que sea a propósito.
    const articulosSinStock = this.articulosSinStock(incluirBase);
    if (articulosSinStock > 0) {
      Swal.fire({
        icon: 'question',
        title: articulosSinStock === 1 ? '¿Guardar con stock 0?' : `¿Guardar ${articulosSinStock} artículos con stock 0?`,
        text: 'No saldrían a la venta hasta que les pongas stock.',
        showCancelButton: true,
        confirmButtonText: 'Sí, guardar así',
        cancelButtonText: 'Ponerle stock'
      }).then(respuesta => { if (respuesta.isConfirmed) this.enviarArticulos(incluirBase); });
      return;
    }

    this.enviarArticulos(incluirBase);
  }

  /** Cuántos de los artículos que se van a guardar llevan stock 0 o vacío. */
  private articulosSinStock(incluirBase: boolean): number {
    const sinStock = (stock: any) => (Number(stock) || 0) === 0;
    return (incluirBase && sinStock(this.form.value?.stock) ? 1 : 0)
        + this.variantesExtras.filter(extra => sinStock(extra.form.value?.stock)).length;
  }

  private enviarArticulos(incluirBase: boolean): void {
    if (!this.productoSeleccionado) return;
    this.guardando = true;

    const productoId = this.productoSeleccionado.idProducto;

    const palabraClaveId = this.palabraClaveSeleccionada?.id ?? null;

    // Una sola petición con todas las variantes como lista.
    // ⚠️ El formulario base solo entra si describe algo — si no, se estaría guardando un
    // artículo vacío que nadie pidió. `palabraClaveId` va en TODAS: la categoría elegida
    // arriba aplica a todo el lote, no solo al primero.
    const payloads: IVarianteRequest[] = [
      // Formulario principal — lleva las imágenes y la palabra clave
      ...(incluirBase
        ? [{ productoId, ...this.form.value, palabraClaveId, listImagenes: this.imagenesCargadas }]
        : []),
      // Variantes extra — misma palabra clave, sin imágenes para no duplicar el base64
      ...this.variantesExtras.map(e => ({
        productoId,
        ...this.conDatosGenerales(e.form.value),
        talla: e.talla,
        palabraClaveId,
        listImagenes: []
      }))
    ];

    // Si el base quedó fuera, las imágenes viajan con el primer artículo de tallas: si no, se
    // perderían sin aviso — el usuario las cargó y esperaría verlas.
    if (!incluirBase && this.imagenesCargadas.length > 0 && payloads.length > 0) {
      payloads[0] = { ...payloads[0], listImagenes: this.imagenesCargadas };
    }

    // El ajuste de stock del modelo va una sola vez (en el primero): el back toma el primero que llega.
    const ajuste = Number(this.ajusteStockModelo) || 0;
    if (ajuste !== 0 && payloads.length > 0) {
      payloads[0] = { ...payloads[0], ajusteStockModelo: ajuste };
    }

    this.varianteService.save(payloads).subscribe({
      next: () => this.onExito(),
      error: (err) => {
        this.guardando = false;
        const msg = err?.error?.mensaje ?? 'No se pudo guardar el artículo.';
        Swal.fire({ icon: 'error', title: 'Error al guardar', text: msg, confirmButtonColor: 'var(--pk-danger)' });
      }
    });
  }

  // Nuevo — recibe la selección del autocomplete de palabra clave
  onPalabraClaveSeleccionada(p: IPalabraClave | null): void {
    this.palabraClaveSeleccionada = p;
  }

  private onExito(): void {
    this.varianteService.invalidarCache();
    this.guardando = false;
    // Antes era `variantesExtras.length + 1`, que contaba el formulario base aunque estuviera
    // vacío: con 2 tallas decía "3 variantes creadas".
    const total = this.totalAGuardar;
    Swal.fire({
      icon: 'success',
      title: total > 1 ? `¡${total} artículos creados!` : '¡Artículo creado!',
      timer: 1600,
      showConfirmButton: false
    });
    this.resetForm();
    // Si se le movió stock al modelo, el indicador tiene que mostrar ya el número nuevo.
    this.ajusteStockModelo = 0;
    this.cargarStockDisponible();
  }

  private resetForm(): void {
    this.form.reset();
    this.stockPrecargado       = null;
    this.productoSeleccionado  = null;
    this.terminoProducto       = '';
    this.imagenesCargadas      = [];
    this.variantesExtras       = [];
    this.palabraClaveSeleccionada = null; // Nuevo — limpia la selección de palabra clave
    this.tallasNum.forEach(t => { t.checked = false; t.stock = 1; });
    this.tallasLetras = [];
    if (this.canvasRef) {
      const ctx = this.canvasRef.nativeElement.getContext('2d')!;
      ctx.clearRect(0, 0, this.canvasRef.nativeElement.width, this.canvasRef.nativeElement.height);
    }
  }
}
