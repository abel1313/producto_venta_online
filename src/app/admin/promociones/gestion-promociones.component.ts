import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, takeUntil } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { Constants } from 'src/app/Constants/Constants.model';
import { IPromocion, IPromocionDetalle, IPromocionRequest } from 'src/app/promociones/models/promocion.model';
import { PromocionService } from 'src/app/promociones/service/promocion.service';
import { VarianteService } from 'src/app/variante/service/variante.service';
import { IVarianteResumen } from 'src/app/variante/models/variante.model';

interface IDetalleForm extends IPromocionDetalle {
  precioNormalStr?: string; // solo para mostrar
}

@Component({
  selector: 'app-gestion-promociones',
  templateUrl: './gestion-promociones.component.html',
  styleUrls: ['./gestion-promociones.component.scss']
})
export class GestionPromocionesComponent implements OnInit, OnDestroy {

  // ── Lista ─────────────────────────────────────────────────────────────
  promos: IPromocion[] = [];
  cargando = false;
  pagina = 1;
  size = 10;
  totalPaginas = 1;

  // ── Formulario ────────────────────────────────────────────────────────
  modoForm: 'nuevo' | 'editar' | null = null;
  editandoId: number | null = null;
  guardando = false;
  enviandoCorreoId: number | null = null;

  formDescripcion = '';
  formFechaVencimiento = '';
  formDetalles: IDetalleForm[] = [];

  // ── Búsqueda de variante para agregar al form ─────────────────────────
  terminoVariante = '';
  resultadosVariante: IVarianteResumen[] = [];
  buscandoVariante = false;
  private varInput$ = new Subject<string>();

  private destroy$ = new Subject<void>();

  constructor(
    private readonly promoService: PromocionService,
    private readonly varianteService: VarianteService
  ) {}

  ngOnInit(): void {
    this.cargar();

    this.varInput$.pipe(
      filter(t => t.trim().length >= Constants.MIN_CARACTERES_BUSQUEDA),
      debounceTime(400),
      distinctUntilChanged(),
      takeUntil(this.destroy$)
    ).subscribe(termino => this.buscarVariante(termino));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Lista ─────────────────────────────────────────────────────────────

  cargar(): void {
    if (this.cargando) return;
    this.cargando = true;
    this.promoService.getAdmin(this.pagina, this.size).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        this.promos = res?.data?.t ?? [];
        this.totalPaginas = res?.data?.totalPaginas ?? 1;
        this.cargando = false;
      },
      error: err => {
        this.cargando = false;
        Swal.fire({ icon: 'error', title: 'Error al cargar promociones', text: err?.error?.mensaje ?? 'Error desconocido.' });
      }
    });
  }

  paginaAnterior(): void {
    if (this.pagina > 1) { this.pagina--; this.cargar(); }
  }

  paginaSiguiente(): void {
    if (this.pagina < this.totalPaginas) { this.pagina++; this.cargar(); }
  }

  // QA 2026-12-24: una promoción vencida y apagada decía solo "Inactiva", y parecía que bastaba
  // con activarla. "Vencida" va primero porque es lo que hay que arreglar (cambiar la fecha).
  badgeEstado(p: IPromocion): string {
    if (this.yaVencio(p)) return '🔴 Vencida';
    if (!p.activo) return '⚫ Inactiva';
    return '🟢 Activa';
  }

  claseBadge(p: IPromocion): string {
    if (this.yaVencio(p)) return 'gp-badge--vencida';
    if (!p.activo) return 'gp-badge--off';
    return 'gp-badge--activa';
  }

  yaVencio(p: IPromocion): boolean {
    return new Date(p.fechaVencimiento) <= new Date();
  }

  /** Piezas que lleva un combo: la suma de las cantidades, no el número de renglones. */
  totalPiezas(p: IPromocion): number {
    return (p.detalles ?? []).reduce((suma, detalle) => suma + (detalle.cantidad ?? 0), 0);
  }

  textoPiezas(p: IPromocion): string {
    const piezas = this.totalPiezas(p);
    const articulos = p.detalles?.length ?? 0;
    const textoDePiezas = piezas === 1 ? '1 pieza' : `${piezas} piezas`;
    const textoDeArticulos = articulos === 1 ? '1 artículo' : `${articulos} artículos`;
    return `${textoDePiezas} de ${textoDeArticulos}`;
  }

  textoCombos(p: IPromocion): string {
    const combos = this.combosDisponibles(p);
    return combos === 1 ? '1 combo disponible' : `${combos} combos disponibles`;
  }

  // El back rechaza el envio de correo si la promocion no esta vigente (inactiva o vencida,
  // pedido 2026-09-03) -- se deshabilita el boton aca tambien para no dejar que el admin le dé
  // clic y se encuentre con el error recien al confirmar.
  esVigente(p: IPromocion): boolean {
    return !!p.activo && new Date(p.fechaVencimiento) > new Date();
  }

  precioTotalNormal(p: IPromocion): number {
    return (p.detalles ?? []).reduce((s, d) => s + (d.precioNormal ?? 0) * d.cantidad, 0);
  }

  precioTotalPromo(p: IPromocion): number {
    return (p.detalles ?? []).reduce((s, d) => s + d.precioEnPromocion * d.cantidad, 0);
  }

  combosDisponibles(p: IPromocion): number {
    const conStock = (p.detalles ?? []).filter(d => d.existencias != null);
    if (conStock.length === 0) return 0;
    return Math.min(...conStock.map(d => Math.floor(d.existencias! / d.cantidad)));
  }

  toggleActivo(p: IPromocion): void {
    const nuevoValor = !p.activo;
    // El back también lo rechaza: activa pero vencida no aparece en la tienda.
    if (nuevoValor && this.yaVencio(p)) {
      Swal.fire({
        icon: 'warning',
        title: 'Esta promoción ya venció',
        text: 'Para volver a usarla, dale a Editar y ponle una fecha de vencimiento nueva; después ya la puedes activar.'
      });
      return;
    }
    const label = nuevoValor ? 'activar' : 'desactivar';
    Swal.fire({
      title: `¿${nuevoValor ? 'Activar' : 'Desactivar'} promoción?`,
      text: p.descripcion,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Sí, ${label}`,
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.promoService.toggleActivo(p.id, nuevoValor).subscribe({
        next: () => { p.activo = nuevoValor; },
        error: err => Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? 'No se pudo cambiar el estado.' })
      });
    });
  }

  // Muestra cuántos clientes tienen el checkbox de promociones activado y, si el admin confirma,
  // dispara el envío -- el back lo manda en tandas de 10 en su propio hilo (no bloquea la
  // pantalla, ver PromocionServiceImpl.enviarCorreoPromocionAsync).
  enviarCorreo(p: IPromocion): void {
    if (this.enviandoCorreoId) return;
    if (!this.esVigente(p)) {
      Swal.fire({ icon: 'warning', title: 'Promoción no vigente', text: 'Esta promoción está inactiva o vencida, no se puede enviar el correo.' });
      return;
    }
    this.promoService.contarElegiblesParaCorreo().subscribe({
      next: res => {
        const elegibles = res?.data ?? 0;
        if (elegibles === 0) {
          Swal.fire({ icon: 'info', title: 'Nadie a quién enviar', text: 'Ningún cliente tiene activado el checkbox de "Recibir promociones" todavía.' });
          return;
        }
        Swal.fire({
          title: '¿Enviar correo de esta promoción?',
          html: `Se enviará a <strong>${elegibles}</strong> cliente(s) con el checkbox de promociones activado, en tandas de 10.<br><br>${p.descripcion}`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Sí, enviar',
          cancelButtonText: 'Cancelar'
        }).then(r => {
          if (!r.isConfirmed) return;
          this.enviandoCorreoId = p.id;
          this.promoService.enviarCorreo(p.id).subscribe({
            next: res2 => {
              this.enviandoCorreoId = null;
              Swal.fire({ icon: 'success', title: 'Envío iniciado', text: res2?.data ?? 'El correo se está enviando.' });
            },
            error: err => {
              this.enviandoCorreoId = null;
              Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? 'No se pudo iniciar el envío.' });
            }
          });
        });
      },
      error: err => Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? 'No se pudo consultar cuántos clientes recibirían el correo.' })
    });
  }

  // ── Formulario ────────────────────────────────────────────────────────

  abrirNuevo(): void {
    this.modoForm = 'nuevo';
    this.editandoId = null;
    this.resetForm();
  }

  abrirEditar(p: IPromocion): void {
    this.modoForm = 'editar';
    this.editandoId = p.id;
    this.formDescripcion = p.descripcion;
    this.formFechaVencimiento = p.fechaVencimiento.slice(0, 16); // datetime-local
    this.formDetalles = (p.detalles ?? []).map(d => ({ ...d }));
  }

  cancelarForm(): void {
    this.modoForm = null;
    this.resetForm();
  }

  private resetForm(): void {
    this.formDescripcion = '';
    this.formFechaVencimiento = '';
    this.formDetalles = [];
    this.terminoVariante = '';
    this.resultadosVariante = [];
  }

  guardar(): void {
    if (!this.formDescripcion.trim()) {
      Swal.fire({ icon: 'warning', title: 'Falta descripción', text: 'Escribe una descripción para la promoción.' });
      return;
    }
    if (!this.formFechaVencimiento) {
      Swal.fire({ icon: 'warning', title: 'Falta fecha', text: 'Indica la fecha y hora de vencimiento.' });
      return;
    }
    if (this.formDetalles.length === 0) {
      Swal.fire({ icon: 'warning', title: 'Sin piezas', text: 'Agrega al menos un artículo al combo.' });
      return;
    }
    if (this.formDetalles.some(d => !d.precioEnPromocion || d.precioEnPromocion <= 0)) {
      Swal.fire({ icon: 'warning', title: 'Precio inválido', text: 'Todos los precios de promoción deben ser mayores a 0.' });
      return;
    }

    this.guardando = true;
    const req: IPromocionRequest = {
      descripcion:       this.formDescripcion.trim(),
      fechaVencimiento:  this.formFechaVencimiento + ':00',
      detalles: this.formDetalles.map(d => ({
        varianteId:         d.varianteId,
        cantidad:           d.cantidad,
        precioEnPromocion:  d.precioEnPromocion
      }))
    };

    const obs = this.modoForm === 'editar' && this.editandoId
      ? this.promoService.editar(this.editandoId, req)
      : this.promoService.crear(req);

    obs.subscribe({
      next: () => {
        this.guardando = false;
        Swal.fire({ icon: 'success', title: this.modoForm === 'editar' ? 'Promoción actualizada' : 'Promoción creada', timer: 1500, showConfirmButton: false });
        this.cancelarForm();
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        Swal.fire({ icon: 'error', title: 'Error al guardar', text: err?.error?.mensaje ?? 'No se pudo guardar la promoción.' });
      }
    });
  }

  // ── Búsqueda de variante para el form ─────────────────────────────────

  onInputVariante(): void {
    this.varInput$.next(this.terminoVariante);
    if (this.terminoVariante.trim().length < 2) this.resultadosVariante = [];
  }

  // Solo variantes CON stock: al armar el combo debes elegir sobre lo que existe hoy.
  // Que el stock se agote después no es problema de aquí — el back recalcula
  // `instanciasDisponibles` con el stock vivo y la promo se muestra sola como
  // "Sin disponibilidad" en el catálogo, y la venta valida el stock al cobrar.
  // Se usa adminFiltrar (no buscar) porque combina nombreOCodigo + conStock con AND.
  private buscarVariante(termino: string): void {
    this.buscandoVariante = true;
    this.varianteService.adminFiltrar({ nombreOCodigo: termino, conStock: true }, 1, 8).subscribe({
      next: res => {
        this.resultadosVariante = res?.t ?? [];
        this.buscandoVariante = false;
      },
      error: err => {
        this.buscandoVariante = false;
        this.resultadosVariante = [];
        Swal.fire({
          icon: 'error',
          title: 'No se pudo buscar',
          text: (err?.error?.mensaje ?? err?.error?.message) ?? 'Error al buscar artículos.'
        });
      }
    });
  }

  seleccionarVariante(v: IVarianteResumen): void {
    if (this.formDetalles.some(d => d.varianteId === v.id)) {
      Swal.fire({ icon: 'info', title: 'Ya agregado', text: 'Este artículo ya está en el combo.', timer: 1500, showConfirmButton: false });
    } else {
      this.formDetalles.push({
        varianteId:       v.id,
        nombreProducto:   v.nombreProducto ?? undefined,
        talla:            v.talla ?? undefined,
        color:            v.color ?? undefined,
        marca:            v.marca ?? undefined,
        cantidad:         1,
        precioNormal:     v.precio ?? 0,
        precioEnPromocion: 0,
        imagenUrl:        v.imagenUrl ?? undefined,
        precioNormalStr:  v.precio ? `$${v.precio}` : ''
      });
    }
    this.terminoVariante = '';
    this.resultadosVariante = [];
  }

  quitarDetalle(idx: number): void {
    this.formDetalles.splice(idx, 1);
  }

  labelVariante(v: IVarianteResumen): string {
    return [v.nombreProducto, v.talla, v.color, v.marca].filter(Boolean).join(' · ') || `Artículo #${v.id}`;
  }

  labelDetalle(d: IDetalleForm): string {
    return [d.nombreProducto, d.talla, d.color, d.marca].filter(Boolean).join(' · ') || `Artículo #${d.varianteId}`;
  }
}
