import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { AuthService } from 'src/app/auth/auth.service';
import { ILugarEntrega } from '../models/lugar-entrega.model';
import { LugarEntregaService } from '../service/lugar-entrega.service';
import { sinSoloEspacios } from 'src/app/validador/validador';
import { MENSAJE_SIN_CODIGO, sinCodigo } from 'src/app/shared/sin-codigo.validator';
import { ReglasNegocioService } from 'src/app/services/reglas-negocio/reglas-negocio.service';
import { map } from 'rxjs/operators';

// Componente CRUD para el catálogo de lugares de entrega — solo accesible para admin.
// Con paginación real (tabla + controles de página) a diferencia del select que usan las
// demás pantallas (venta-directa, editar-entrega, filtro de pedidos), que piden todo de un
// jalón — ver nota en LugarEntregaService.getAll().
@Component({
  selector: 'app-gestion-lugares',
  templateUrl: './gestion-lugares.component.html',
  styleUrls: ['./gestion-lugares.component.scss']
})
export class GestionLugaresComponent implements OnInit {

  lugares: ILugarEntrega[] = [];
  cargando  = false;
  guardando = false;

  // null = modo agregar, number = modo editar
  editandoId: number | null = null;

  form!: FormGroup;

  readonly mensajeSinCodigo = MENSAJE_SIN_CODIGO;
  readonly horasExtraMaximas = 720;

  // El CRUD genérico no devuelve total de registros — "hay siguiente página" se infiere:
  // si la página actual llegó completa (length === size), probablemente hay más.
  page = 0;
  readonly size = 10;
  haySiguiente = false;

  constructor(
    private readonly svc: LugarEntregaService,
    private readonly fb:  FormBuilder,
    private readonly authService: AuthService,
    private readonly reglasNegocio: ReglasNegocioService
  ) {}

  /** «Días para recoger» de ⚙️ Reglas del negocio, para el texto de ayuda (antes decía 3 fijo). */
  readonly diasParaRecoger$ = this.reglasNegocio.publicas$.pipe(map(reglas => reglas.diasParaRecoger));

  // Permisos finos (Fase 3, 2026-09-05, mismo patrón que palabras-clave): "Editar" cubre el
  // formulario de alta/edición completo (nombre, envío, horas extra, recoger en tienda, día de
  // entrega, centro de la zona) y el editor de anillos de cobro por distancia -- son un único
  // flujo de "editar la zona", no tiene sentido partirlos más fino. "Eliminar" es su propia
  // acción puntual -- ver migration_accion_lugares_entrega_eliminar.sql.
  get puedeEditar(): boolean {
    return this.authService.tieneEscritura('lugares-entrega');
  }

  get puedeEliminar(): boolean {
    return this.authService.tieneAccion('lugares-entrega', 'eliminar');
  }

  // Centro de la zona (para el mapa/picker) — no es parte del FormGroup porque
  // SelectorUbicacionComponent maneja lat/lng por [lat]/[lng]/(ubicacionCambio), no ngModel.
  centroLat: number | null = null;
  centroLng: number | null = null;

  ngOnInit(): void {
    this.form = this.fb.group({
      // 2026-12-17 (QA de Envíos): se guardaba un nombre con etiqueta de script. El back ya lo
      // rechaza (LugarEntregaServiceImpl.rechazarNombreNoValido); aquí se avisa antes de mandarlo.
      nombre: ['', [Validators.required, sinSoloEspacios, sinCodigo, Validators.maxLength(80)]],
      // Ambos solo los usa el módulo de flores eternas — el checkout normal de la tienda no lee
      // ninguno de los dos. Opcionales: vacío = sin costo de envío / sin tiempo extra.
      // Un negativo se bloqueaba sin decir nada (el min="0" del input invalidaba el formulario y
      // el botón no hacía nada); ahora sale el aviso abajo del campo.
      costoEnvio: [null, [Validators.min(0)]],
      horasExtraAnticipacion: [null, [Validators.min(0), Validators.max(this.horasExtraMaximas)]],
      // Marca cuál fila es "recoger en el local" (checkout tienda/carrito). Solo una: el back
      // rechaza la segunda y le borra envío, horas extra y día (no aplican al local).
      esRecogerEnTienda: [false]
    });
    this.cargar();
  }

  /** La fila del local: se esconden los datos que solo tienen sentido en una zona. */
  get esFilaDelLocal(): boolean {
    return !!this.form?.get('esRecogerEnTienda')?.value;
  }

  onCentroCambio(p: { lat: number; lng: number }): void {
    this.centroLat = p.lat;
    this.centroLng = p.lng;
  }

  cargar(): void {
    this.cargando = true;
    this.svc.getAll(this.page, this.size).subscribe({
      next: data => {
        this.lugares = data;
        this.haySiguiente = data.length === this.size;
        this.cargando = false;
      },
      error: (err) => {
        this.cargando = false;
        Swal.fire({ icon: 'error', title: 'Error al cargar lugares', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar la lista de lugares.', timer: 2000, showConfirmButton: false });
      }
    });
  }

  paginaAnterior(): void {
    if (this.page === 0) return;
    this.page--;
    this.cargar();
  }

  siguientePagina(): void {
    if (!this.haySiguiente) return;
    this.page++;
    this.cargar();
  }

  iniciarEdicion(l: ILugarEntrega): void {
    this.editandoId = l.id;
    this.centroLat = l.latitud ?? null;
    this.centroLng = l.longitud ?? null;
    this.form.patchValue({
      nombre: l.nombre,
      costoEnvio: l.costoEnvio ?? null,
      horasExtraAnticipacion: l.horasExtraAnticipacion ?? null,
      esRecogerEnTienda: l.esRecogerEnTienda ?? false
    });
  }

  cancelarEdicion(): void {
    this.editandoId = null;
    this.centroLat = null;
    this.centroLng = null;
    this.form.reset();
  }

  /**
   * Lo que impide guardar. Envío y horas extra solo cuentan en una zona: en la fila del local
   * esos campos se esconden y se mandan en null, así que un valor viejo no debe trabar el botón.
   */
  get hayDatosNoValidos(): boolean {
    if (this.ctrl?.invalid) return true;
    if (this.esFilaDelLocal) return false;
    return !!(this.form.get('costoEnvio')?.invalid || this.form.get('horasExtraAnticipacion')?.invalid);
  }

  guardar(): void {
    if (this.hayDatosNoValidos) { this.form.markAllAsTouched(); return; }
    this.guardando = true;
    const nombre = this.form.value.nombre.trim();

    const local = this.esFilaDelLocal;
    const body = {
      nombre,
      costoEnvio: local ? null : this.form.value.costoEnvio,
      horasExtraAnticipacion: local ? null : this.form.value.horasExtraAnticipacion,
      latitud: this.centroLat,
      longitud: this.centroLng,
      esRecogerEnTienda: this.form.value.esRecogerEnTienda,
      // Se quitó el "día de la semana" de la zona (2026-10-07): la fecha del viaje ya dice el día
      // y se escoge en Entregas por zona. Se manda null para que al editar se borre el viejo.
      diaEntregaSemanal: null
    };

    const op$ = this.editandoId !== null
      ? this.svc.update(this.editandoId, body)
      : this.svc.save(body);

    op$.subscribe({
      next: () => {
        this.guardando = false;
        this.cancelarEdicion();
        // Recarga la página actual en vez de parchear el arreglo local — con paginación real,
        // un alta puede pertenecer a otra página y una edición no cambia el orden mostrado.
        this.cargar();
        Swal.fire({ icon: 'success', title: 'Guardado', timer: 1200, showConfirmButton: false });
      },
      error: err => {
        this.guardando = false;
        const msg = err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo guardar la zona. Intenta de nuevo.';
        // titleText: el mensaje puede repetir lo que se escribió y no debe pintarse como HTML.
        Swal.fire({ icon: 'error', titleText: msg });
      }
    });
  }

  eliminar(l: ILugarEntrega): void {
    Swal.fire({
      // titleText y no title: title pinta HTML y un nombre con etiqueta de script se metía en el
      // aviso (QA 2026-12-17, salía «¿Eliminar "Qa zona "?»).
      titleText: `¿Eliminar "${l.nombre}"?`,
      text:  'Los pedidos que ya lo tengan asignado conservan el nombre, solo deja de estar disponible para nuevos pedidos.',
      icon:  'warning',
      showCancelButton:   true,
      confirmButtonText:  'Sí, eliminar',
      cancelButtonText:   'Cancelar',
      confirmButtonColor: 'var(--pk-danger)',}).then(r => {
      if (!r.isConfirmed) return;
      this.svc.delete(l.id).subscribe({
        next: () => {
          // Si se elimina el último ítem de una página que no es la primera, retrocede una
          // página para no quedar viendo una tabla vacía.
          if (this.lugares.length === 1 && this.page > 0) this.page--;
          this.cargar();
          Swal.fire({ icon: 'success', title: 'Eliminado', timer: 1200, showConfirmButton: false });
        },
        error: err => Swal.fire({ icon: 'error', title: 'Error al eliminar', text: (err?.error?.mensaje ?? err?.error?.message) ?? undefined })
      });
    });
  }

  get ctrl() { return this.form.get('nombre'); }
  get ctrlCosto() { return this.form.get('costoEnvio'); }
  get ctrlHoras() { return this.form.get('horasExtraAnticipacion'); }
}
