import { Component, OnInit } from '@angular/core';
import { forkJoin, Observable } from 'rxjs';
import Swal from 'sweetalert2';
import {
  IAccesorioRamo, ICantidadFlor, IColorFlor, IFraseListon, ITipoFlor, IVarianteSombra
} from '../models/flores.model';
import { FloresService } from '../service/flores.service';
import { FloresImagenService } from '../service/flores-imagen.service';

type Tab = 'tipos' | 'colores' | 'cantidades' | 'accesorios' | 'frases';

@Component({
  selector: 'app-catalogos-flores',
  templateUrl: './catalogos-flores.component.html',
  styleUrls: ['./catalogos-flores.component.scss']
})
export class CatalogosFloresComponent implements OnInit {

  tab: Tab = 'tipos';

  tipos: ITipoFlor[] = [];
  colores: IColorFlor[] = [];
  cantidades: ICantidadFlor[] = [];
  accesorios: IAccesorioRamo[] = [];
  frases: IFraseListon[] = [];

  cargando = false;
  /** Guard de re-entrada: se libera solo al terminar la recarga, no en el next de la mutación. */
  guardando = false;
  error: string | null = null;

  // Altas
  nuevoTipo       = { nombre: '', precioPorFlor: null as number | null, precioCosto: null as number | null };
  nuevaCantidad   = { tipoFlorId: 0, cantidad: null as number | null, pliegos: null as number | null, manoDeObra: null as number | null, horasMinimasAnticipacion: null as number | null, precioUrgencia: null as number | null };
  nuevoColor      = { tipoFlorId: 0, nombre: '', stock: null as number | null };
  nuevoAccesorio  = { nombre: '', precio: null as number | null, admiteTextoLibre: false, esPapel: false, umbralActivacion: null as number | null, floresPorPliego: null as number | null, pliegosPorDefecto: null as number | null };
  nuevaFrase      = { texto: '', precio: null as number | null };

  // Edición en línea
  editandoId: number | null = null;
  editTipo:      ITipoFlor      | null = null;
  editColor:     IColorFlor     | null = null;
  editCantidad:  ICantidadFlor  | null = null;
  editAccesorio: IAccesorioRamo | null = null;
  editFrase:     IFraseListon   | null = null;

  // ── Fotos de los artículos ────────────────────────────────────────
  /**
   * Portada por artículo, indexada por el id de su **producto interno** (no por el id del color
   * o del accesorio: son numeraciones distintas y se pisarían entre sí).
   *
   * ⚠️ Los tipos de flor no aparecen aquí: no tienen producto interno, así que hoy no pueden
   * llevar foto. Ver `FloresImagenService`.
   */
  portadas: Record<number, string | null> = {};
  /** Producto interno cuya foto se está subiendo — bloquea solo ese renglón. */
  subiendoFoto: number | null = null;

  constructor(
    private readonly flores: FloresService,
    private readonly imagenes: FloresImagenService
  ) {}

  ngOnInit(): void { this.cargar(); }

  /** Pide la portada de cada artículo que tenga producto interno. Falla en silencio por diseño. */
  private cargarPortadas(): void {
    const variantes = [
      ...this.colores.map(c => c.variante),
      ...this.accesorios.map(a => a.variante),
      ...this.frases.map(f => f.variante)
    ].filter(v => !!v?.id);

    variantes.forEach(v => {
      this.imagenes.portadaDe(v!.id).subscribe(url => { this.portadas[v!.id] = url; });
    });
  }

  /** Sube la foto elegida al producto interno del artículo. */
  onFoto(evento: Event, variante?: IVarianteSombra | null): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';                       // permite volver a elegir el mismo archivo
    if (!archivo || !variante?.id) return;

    this.subiendoFoto = variante.id;
    this.imagenes.subirFoto(variante, archivo).subscribe({
      next: () => {
        // Se vuelve a pedir en vez de adivinar la URL: la arma el micro de imágenes.
        this.imagenes.portadaDe(variante.id).subscribe(url => {
          this.portadas[variante.id] = url;
          this.subiendoFoto = null;
          Swal.fire({ icon: 'success', title: 'Foto guardada', timer: 1200, showConfirmButton: false });
        });
      },
      error: err => {
        this.subiendoFoto = null;
        Swal.fire({ icon: 'error', title: 'No se pudo guardar la foto', text: this.msg(err, err?.message ?? 'Intenta de nuevo.') });
      }
    });
  }

  setTab(t: Tab): void { this.tab = t; this.cancelarEdicion(); }

  /** El accesorio marcado como papel — es el único al que le aplican umbral y pliegos. */
  get papel(): IAccesorioRamo | undefined {
    return this.accesorios.find(a => a.esPapel && a.activo);
  }

  /**
   * Tamaños que tienen pliegos configurados pero **quedan por debajo del umbral**, así que el
   * papel NO se les va a poner solo.
   *
   * Existe porque son dos configuraciones separadas que tienen que concordar y nada lo verifica:
   * el dueño registra los pliegos por tamaño en «Cantidades» y el corte en «Accesorios». Ya pasó
   * en QA — el ramo de 20 tenía 3 pliegos y el umbral estaba en 20, así que al cliente le salía
   * el papel como casilla opcional en vez de ir incluido. Desde fuera parecía un bug del
   * configurador, pero eran los dos números sin coordinar.
   *
   * ⚠️ La comparación es `<=` porque el back usa **estrictamente mayor**: con umbral 20, un ramo
   * de exactamente 20 tampoco lo lleva.
   */
  get tamanosSinPapelAutomatico(): ICantidadFlor[] {
    const u = this.papel?.umbralActivacion;
    if (u == null) return [];
    return this.cantidades.filter(c => c.activo && c.pliegos != null && c.cantidad <= u);
  }

  /** El tamaño más chico que ya tiene pliegos — el umbral tiene que quedar por debajo de él. */
  get menorTamanoConPliegos(): number | null {
    const cs = this.cantidades.filter(c => c.activo && c.pliegos != null).map(c => c.cantidad);
    return cs.length ? Math.min(...cs) : null;
  }

  /**
   * Se cargan los 4 catálogos juntos aunque solo se vea uno: son listas chicas, y el alta de
   * cantidades necesita los tipos de flor para su selector. Traerlos por separado obligaría a
   * recargar al cambiar de pestaña.
   */
  cargar(): void {
    this.cargando = true;
    this.error = null;
    forkJoin({
      tipos:      this.flores.tiposGetAll(),
      colores:    this.flores.coloresGetAll(),
      cantidades: this.flores.cantidadesGetAll(),
      accesorios: this.flores.accesoriosGetAll(),
      frases:     this.flores.frasesGetAll()
    }).subscribe({
      next: r => {
        this.tipos      = r.tipos;
        this.colores    = r.colores;
        this.cantidades = r.cantidades;
        this.accesorios = r.accesorios;
        this.frases     = r.frases;
        this.cargarPortadas();
        this.cargando   = false;
      },
      error: err => {
        this.cargando = false;
        this.error = this.msg(err, 'No se pudieron cargar los catálogos de flores.');
      }
    });
  }

  /** Ya hay un accesorio marcado como papel — el back espera máximo uno activo a la vez. */
  get yaHayPapel(): boolean {
    return this.accesorios.some(a => a.esPapel && a.activo);
  }

  get tiposActivos(): ITipoFlor[] { return this.tipos.filter(t => t.activo); }

  nombreTipo(id: number): string {
    return this.tipos.find(t => t.id === id)?.nombre ?? '—';
  }

  // ── Altas ──────────────────────────────────────────────────────────────────

  /** El precio por flor tiene que ser mayor a $0; vacío todavía no se marca como error. */
  esPrecioMayorACero(precio: number | null | undefined): boolean {
    return precio != null && precio > 0;
  }

  /** Se escribió un precio, pero es 0 o negativo: se avisa bajo el campo y el botón se apaga. */
  precioNoValido(precio: number | null | undefined): boolean {
    return precio != null && String(precio) !== '' && !(precio > 0);
  }

  agregarTipo(): void {
    const n = this.nuevoTipo.nombre.trim();
    if (!n || !this.nuevoTipo.precioPorFlor || this.nuevoTipo.precioPorFlor <= 0 || this.guardando) return;
    this.ejecutar(
      this.flores.tipoSave({ nombre: n, precioPorFlor: this.nuevoTipo.precioPorFlor, precioCosto: this.nuevoTipo.precioCosto, activo: true }),
      () => { this.nuevoTipo = { nombre: '', precioPorFlor: null, precioCosto: null }; },
      'No se pudo agregar el tipo de flor.'
    );
  }

  agregarColor(): void {
    const n = this.nuevoColor.nombre.trim();
    if (!this.nuevoColor.tipoFlorId || !n || this.guardando) return;
    this.ejecutar(
      this.flores.colorSave({ tipoFlor: { id: this.nuevoColor.tipoFlorId }, nombre: n, stock: this.nuevoColor.stock ?? 0, activo: true }),
      () => { this.nuevoColor = { tipoFlorId: 0, nombre: '', stock: null }; },
      'No se pudo agregar el color.'
    );
  }

  agregarCantidad(): void {
    const { tipoFlorId, cantidad } = this.nuevaCantidad;
    if (!tipoFlorId || !cantidad || cantidad <= 0 || this.guardando) return;
    this.ejecutar(
      this.flores.cantidadSave({ tipoFlor: { id: tipoFlorId }, cantidad, pliegos: this.nuevaCantidad.pliegos, manoDeObra: this.nuevaCantidad.manoDeObra, horasMinimasAnticipacion: this.nuevaCantidad.horasMinimasAnticipacion, precioUrgencia: this.nuevaCantidad.precioUrgencia,
        // Los plazos de entrega se configuran en su propia pantalla; aquí nacen vacíos.
        diasNormal: null, horaEntregaNormal: null, diasUrgente: null, horaEntregaUrgente: null,
        horaLimitePedido: null, cargoUrgente: null, activo: true }),
      () => { this.nuevaCantidad = { tipoFlorId: 0, cantidad: null, pliegos: null, manoDeObra: null, horasMinimasAnticipacion: null, precioUrgencia: null }; },
      'No se pudo agregar la cantidad.'
    );
  }

  agregarAccesorio(): void {
    const n = this.nuevoAccesorio.nombre.trim();
    if (!n || (this.nuevoAccesorio.precio ?? 0) < 0 || this.guardando) return;
    this.ejecutar(
      this.flores.accesorioSave({
        ...this.nuevoAccesorio,
        precio: this.nuevoAccesorio.precio ?? 0,
        nombre: n,
        activo: true,
        // "Se cobra solo desde" / "Flores por pliego" solo tienen efecto real en el back cuando
        // esPapel=true (confirmado por el back) — si el campo quedó con un valor de un toggle
        // anterior, se limpia acá para no guardar un número que después nadie sabría por qué
        // está ahí ni qué hace (no hace nada, en un accesorio que no es el papel).
        umbralActivacion: this.nuevoAccesorio.esPapel ? this.nuevoAccesorio.umbralActivacion : null,
        floresPorPliego: this.nuevoAccesorio.esPapel ? this.nuevoAccesorio.floresPorPliego : null,
        pliegosPorDefecto: this.nuevoAccesorio.esPapel ? this.nuevoAccesorio.pliegosPorDefecto : null
      }),
      () => { this.nuevoAccesorio = { nombre: '', precio: null, admiteTextoLibre: false, esPapel: false, umbralActivacion: null, floresPorPliego: null, pliegosPorDefecto: null }; },
      'No se pudo agregar el accesorio.'
    );
  }

  agregarFrase(): void {
    const t = this.nuevaFrase.texto.trim();
    if (!t || (this.nuevaFrase.precio ?? 0) < 0 || this.guardando) return;
    this.ejecutar(
      this.flores.fraseSave({ texto: t, precio: this.nuevaFrase.precio ?? 0, activo: true }),
      () => { this.nuevaFrase = { texto: '', precio: null }; },
      'No se pudo agregar la frase.'
    );
  }

  // ── Edición ────────────────────────────────────────────────────────────────

  editar(item: ITipoFlor | IColorFlor | ICantidadFlor | IAccesorioRamo | IFraseListon): void {
    this.editandoId = item.id;
    this.editTipo      = this.tab === 'tipos'      ? { ...(item as ITipoFlor) }      : null;
    this.editColor     = this.tab === 'colores'    ? { ...(item as IColorFlor) }     : null;
    this.editCantidad  = this.tab === 'cantidades' ? { ...(item as ICantidadFlor) }  : null;
    this.editAccesorio = this.tab === 'accesorios' ? { ...(item as IAccesorioRamo) } : null;
    this.editFrase     = this.tab === 'frases'     ? { ...(item as IFraseListon) }   : null;
  }

  cancelarEdicion(): void {
    this.editandoId = null;
    this.editTipo = this.editColor = this.editCantidad = this.editAccesorio = this.editFrase = null;
  }

  guardarEdicion(): void {
    if (this.guardando) return;
    let accion: Observable<unknown> | null = null;

    if (this.editTipo && this.precioNoValido(this.editTipo.precioPorFlor)) return;
    if (this.editTipo && this.editTipo.nombre.trim()) {
      accion = this.flores.tipoUpdate(this.editTipo);
    } else if (this.editColor && this.editColor.nombre.trim() && this.editColor.tipoFlor) {
      accion = this.flores.colorUpdate({
        id: this.editColor.id,
        tipoFlor: { id: this.editColor.tipoFlor.id },
        nombre: this.editColor.nombre.trim(),
        stock: this.editColor.stock,
        activo: this.editColor.activo
      });
    } else if (this.editCantidad && this.editCantidad.cantidad > 0 && this.editCantidad.tipoFlor) {
      accion = this.flores.cantidadUpdate({
        id: this.editCantidad.id,
        tipoFlor: { id: this.editCantidad.tipoFlor.id },
        cantidad: this.editCantidad.cantidad,
        pliegos: this.editCantidad.pliegos,
        manoDeObra: this.editCantidad.manoDeObra,
        horasMinimasAnticipacion: this.editCantidad.horasMinimasAnticipacion,
        precioUrgencia: this.editCantidad.precioUrgencia,
        // ⚠️ Se reenvían tal cual: el CRUD genérico REEMPLAZA el registro, así que omitirlos
        // borraría la configuración de entrega hecha en la pantalla de Entregas.
        diasNormal: this.editCantidad.diasNormal,
        horaEntregaNormal: this.editCantidad.horaEntregaNormal,
        diasUrgente: this.editCantidad.diasUrgente,
        horaEntregaUrgente: this.editCantidad.horaEntregaUrgente,
        horaLimitePedido: this.editCantidad.horaLimitePedido,
        cargoUrgente: this.editCantidad.cargoUrgente,
        activo: this.editCantidad.activo
      });
    } else if (this.editAccesorio && this.editAccesorio.nombre.trim()) {
      // Mismo criterio que agregarAccesorio(): estos 2 campos no hacen nada si esPapel es false.
      if (!this.editAccesorio.esPapel) {
        this.editAccesorio.umbralActivacion = null;
        this.editAccesorio.floresPorPliego = null;
        this.editAccesorio.pliegosPorDefecto = null;
      }
      accion = this.flores.accesorioUpdate(this.editAccesorio);
    } else if (this.editFrase && this.editFrase.texto.trim()) {
      accion = this.flores.fraseUpdate(this.editFrase);
    }

    if (!accion) return;
    this.ejecutar(accion, () => this.cancelarEdicion(), 'No se pudo guardar el cambio.');
  }

  toggleActivo(item: ITipoFlor | IColorFlor | ICantidadFlor | IAccesorioRamo | IFraseListon): void {
    if (this.guardando) return;
    const activo = !item.activo;
    let accion: Observable<unknown>;

    switch (this.tab) {
      case 'tipos':      accion = this.flores.tipoUpdate({ ...(item as ITipoFlor), activo }); break;
      case 'colores': {
        const co = item as IColorFlor;
        if (!co.tipoFlor) return;   // renglón inconsistente: sin especie no se puede reenviar
        accion = this.flores.colorUpdate({ id: co.id, tipoFlor: { id: co.tipoFlor.id }, nombre: co.nombre, stock: co.stock, activo });
        break;
      }
      case 'cantidades': {
        const c = item as ICantidadFlor;
        if (!c.tipoFlor) return;   // renglón inconsistente: sin tipo no se puede reenviar
        accion = this.flores.cantidadUpdate({ id: c.id, tipoFlor: { id: c.tipoFlor.id }, cantidad: c.cantidad, pliegos: c.pliegos, manoDeObra: c.manoDeObra, horasMinimasAnticipacion: c.horasMinimasAnticipacion, precioUrgencia: c.precioUrgencia,
          diasNormal: c.diasNormal, horaEntregaNormal: c.horaEntregaNormal, diasUrgente: c.diasUrgente,
          horaEntregaUrgente: c.horaEntregaUrgente, horaLimitePedido: c.horaLimitePedido, cargoUrgente: c.cargoUrgente, activo });
        break;
      }
      case 'accesorios': accion = this.flores.accesorioUpdate({ ...(item as IAccesorioRamo), activo }); break;
      default:           accion = this.flores.fraseUpdate({ ...(item as IFraseListon), activo }); break;
    }
    this.ejecutar(accion, undefined, 'No se pudo cambiar el estado.');
  }

  eliminar(item: { id: number }, etiqueta: string): void {
    if (this.guardando) return;
    Swal.fire({
      icon: 'warning',
      title: '¿Eliminar?',
      text: etiqueta,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) return;
      let accion: Observable<unknown>;
      switch (this.tab) {
        case 'tipos':      accion = this.flores.tipoDelete(item.id); break;
        case 'colores':    accion = this.flores.colorDelete(item.id); break;
        case 'cantidades': accion = this.flores.cantidadDelete(item.id); break;
        case 'accesorios': accion = this.flores.accesorioDelete(item.id); break;
        default:           accion = this.flores.fraseDelete(item.id); break;
      }
      this.ejecutar(accion, undefined, 'No se pudo eliminar.');
    });
  }

  // ── Interno ────────────────────────────────────────────────────────────────

  private ejecutar(accion: Observable<unknown>, alExito: (() => void) | undefined, fallback: string): void {
    this.guardando = true;
    accion.subscribe({
      next: () => {
        if (alExito) alExito();
        // La recarga es parte de la cadena: `guardando` no se libera antes de que termine,
        // si no un segundo clic reenviaría lo mismo con datos ya guardados.
        this.recargarTodo();
      },
      error: err => {
        this.guardando = false;
        Swal.fire({ icon: 'error', title: 'Ups', text: this.msg(err, fallback) });
      }
    });
  }

  private recargarTodo(): void {
    forkJoin({
      tipos:      this.flores.tiposGetAll(),
      colores:    this.flores.coloresGetAll(),
      cantidades: this.flores.cantidadesGetAll(),
      accesorios: this.flores.accesoriosGetAll(),
      frases:     this.flores.frasesGetAll()
    }).subscribe({
      next: r => {
        this.tipos      = r.tipos;
        this.colores    = r.colores;
        this.cantidades = r.cantidades;
        this.accesorios = r.accesorios;
        this.frases     = r.frases;
        this.cargarPortadas();
        this.guardando  = false;
      },
      error: err => {
        this.guardando = false;
        this.error = this.msg(err, 'Se guardó, pero no se pudo refrescar la lista.');
      }
    });
  }

  private msg(err: any, fallback: string): string {
    return err?.error?.mensaje ?? err?.error?.message ?? fallback;
  }
}
