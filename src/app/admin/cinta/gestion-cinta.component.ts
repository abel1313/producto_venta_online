import { Component, OnDestroy, OnInit } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import Swal from 'sweetalert2';
import {
  CINTA_SUGERIDAS, ICintaItem, IPromocionParaLigar, LARGO_MAXIMO_DE_LA_EXPLICACION, problemaDeLaFrase
} from 'src/app/cinta/models/cinta.model';
import { CintaService } from 'src/app/cinta/service/cinta.service';

@Component({
  selector: 'app-gestion-cinta',
  templateUrl: './gestion-cinta.component.html',
  styleUrls: ['./gestion-cinta.component.scss']
})
export class GestionCintaComponent implements OnInit, OnDestroy {

  items: ICintaItem[] = [];

  nuevoTexto = '';
  /** '' = siempre; 'CAMPANA:5' o 'DESCUENTO_POR_CANTIDAD:3' = solo mientras esa promoción esté activa. */
  nuevaLiga = '';
  nuevaExplicacion = '';

  editandoId: number | null = null;
  textoEditado = '';
  ligaEditada = '';
  explicacionEditada = '';

  /** Campañas y descuentos por cantidad para el selector «Cuándo se ve». */
  promociones: IPromocionParaLigar[] = [];
  /** Mientras no llegan las promociones, la lista no puede decir si una frase ligada se ve hoy. */
  estadoDePromociones: 'cargando' | 'listas' | 'fallo' = 'cargando';
  readonly maxExplicacion = LARGO_MAXIMO_DE_LA_EXPLICACION;

  /** Guard de re-entrada: cubre TODA la cadena (mutación + recarga), no solo la primera llamada. */
  guardando = false;
  cargando = false;
  error: string | null = null;

  readonly maxLargo = 120;

  private destroy$ = new Subject<void>();

  constructor(private readonly cinta: CintaService) {}

  ngOnInit(): void {
    this.cinta.items$.pipe(takeUntil(this.destroy$)).subscribe(items => this.items = items);
    this.cargar();
    this.cargarPromociones();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Cuenta solo las frases que hoy sí salen en la cinta: encendidas y, si están ligadas, con su promoción activa. */
  get activos(): number {
    return this.items.filter(item => this.seVeHoy(item)).length;
  }

  private seVeHoy(item: ICintaItem): boolean {
    if (!item.activo) return false;
    const tipoDeLiga = item.campanaId ? 'CAMPANA' : item.descuentoPorCantidadId ? 'DESCUENTO_POR_CANTIDAD' : null;
    if (!tipoDeLiga) return true;
    const idDeLiga = item.campanaId ?? item.descuentoPorCantidadId;
    return this.promociones.some(promocion => promocion.tipo === tipoDeLiga && promocion.id === idDeLiga && promocion.activaHoy);
  }

  /** El botón de sugeridas solo aparece con la lista vacía — si no, duplicaría frases. */
  get puedeSembrar(): boolean {
    return !this.cargando && !this.error && this.items.length === 0;
  }

  cargar(): void {
    this.cargando = true;
    this.error = null;
    this.cinta.cargarTodas().subscribe({
      next: () => { this.cargando = false; },
      error: err => {
        this.cargando = false;
        this.error = this.mensaje(err, 'No se pudo cargar la lista de frases.');
      }
    });
  }

  /** Si falla, el selector solo ofrece «Siempre»: la cinta se sigue pudiendo usar como antes. */
  cargarPromociones(): void {
    this.estadoDePromociones = 'cargando';
    this.cinta.promocionesParaLigar().subscribe({
      next: promociones => {
        this.promociones = promociones;
        this.estadoDePromociones = 'listas';
      },
      error: () => {
        this.promociones = [];
        this.estadoDePromociones = 'fallo';
      }
    });
  }

  get campanas(): IPromocionParaLigar[] {
    return this.promociones.filter(p => p.tipo === 'CAMPANA');
  }

  get descuentos(): IPromocionParaLigar[] {
    return this.promociones.filter(p => p.tipo === 'DESCUENTO_POR_CANTIDAD');
  }

  valorDeLiga(p: IPromocionParaLigar): string {
    return `${p.tipo}:${p.id}`;
  }

  /** El problema de la frase nueva, o null si se puede agregar. */
  get problemaNueva(): string | null {
    if (!this.nuevoTexto.trim() && !this.nuevaExplicacion.trim()) return null;
    return problemaDeLaFrase(this.nuevoTexto, this.nuevaExplicacion, this.nuevaLiga.startsWith('DESCUENTO_POR_CANTIDAD'));
  }

  get problemaEdicion(): string | null {
    return problemaDeLaFrase(this.textoEditado, this.explicacionEditada, this.ligaEditada.startsWith('DESCUENTO_POR_CANTIDAD'));
  }

  agregar(): void {
    const texto = this.nuevoTexto.trim();
    if (!texto || this.guardando || this.problemaNueva) return;
    this.ejecutar(
      this.cinta.crear({ texto, explicacion: this.nuevaExplicacion, ...this.idsDeLiga(this.nuevaLiga) }),
      () => { this.nuevoTexto = ''; this.nuevaExplicacion = ''; this.nuevaLiga = ''; },
      'No se pudo agregar la frase.'
    );
  }

  editar(item: ICintaItem): void {
    this.editandoId = item.id;
    this.textoEditado = item.texto;
    this.explicacionEditada = item.explicacion ?? '';
    this.ligaEditada = item.campanaId ? `CAMPANA:${item.campanaId}`
      : item.descuentoPorCantidadId ? `DESCUENTO_POR_CANTIDAD:${item.descuentoPorCantidadId}` : '';
  }

  guardarEdicion(): void {
    const texto = this.textoEditado.trim();
    if (this.editandoId === null || !texto || this.guardando || this.problemaEdicion) return;
    const item = this.items.find(i => i.id === this.editandoId);
    if (!item) return;
    this.ejecutar(
      this.cinta.actualizar({
        ...item, texto, explicacion: this.explicacionEditada.trim() || null, ...this.idsDeLiga(this.ligaEditada)
      }),
      () => this.cancelarEdicion(),
      'No se pudo guardar el cambio.'
    );
  }

  cancelarEdicion(): void {
    this.editandoId = null;
    this.textoEditado = '';
    this.explicacionEditada = '';
    this.ligaEditada = '';
  }

  /** Lo que dice la lista sobre la liga de una frase: a qué promoción y si hoy se ve. */
  descripcionDeLiga(item: ICintaItem): { texto: string; estado: string; seVeHoy: boolean } | null {
    const tipo = item.campanaId ? 'CAMPANA' : item.descuentoPorCantidadId ? 'DESCUENTO_POR_CANTIDAD' : null;
    if (!tipo) return null;
    const etiqueta = tipo === 'CAMPANA' ? 'Campaña' : 'Descuento por cantidad';
    if (this.estadoDePromociones === 'cargando') {
      return { texto: etiqueta, estado: 'revisando…', seVeHoy: true };
    }
    if (this.estadoDePromociones === 'fallo') {
      return { texto: etiqueta, estado: 'no se pudo revisar si se ve hoy', seVeHoy: false };
    }
    const id = item.campanaId ?? item.descuentoPorCantidadId;
    const promocion = this.promociones.find(p => p.tipo === tipo && p.id === id);
    if (!promocion) return { texto: `${etiqueta} que ya no existe`, estado: 'hoy no se ve', seVeHoy: false };
    const estado = promocion.activaHoy ? 'se ve hoy' : 'hoy no se ve';
    return { texto: `${etiqueta}: ${promocion.nombre}`, estado, seVeHoy: promocion.activaHoy };
  }

  private idsDeLiga(liga: string): { campanaId: number | null; descuentoPorCantidadId: number | null } {
    const [tipo, id] = liga.split(':');
    const numero = Number(id);
    if (!numero) return { campanaId: null, descuentoPorCantidadId: null };
    return tipo === 'CAMPANA'
      ? { campanaId: numero, descuentoPorCantidadId: null }
      : { campanaId: null, descuentoPorCantidadId: numero };
  }

  toggle(item: ICintaItem): void {
    if (this.guardando) return;
    this.ejecutar(
      this.cinta.actualizar({ ...item, activo: !item.activo }),
      undefined,
      'No se pudo cambiar el estado de la frase.'
    );
  }

  subir(item: ICintaItem): void {
    if (this.guardando) return;
    this.ejecutar(this.cinta.mover(item.id, -1), undefined, 'No se pudo reordenar.');
  }

  bajar(item: ICintaItem): void {
    if (this.guardando) return;
    this.ejecutar(this.cinta.mover(item.id, 1), undefined, 'No se pudo reordenar.');
  }

  eliminar(item: ICintaItem): void {
    if (this.guardando) return;
    Swal.fire({
      icon: 'warning',
      title: '¿Quitar esta frase?',
      text: item.texto,
      showCancelButton: true,
      confirmButtonText: 'Sí, quitar',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (r.isConfirmed) this.ejecutar(this.cinta.eliminar(item.id), undefined, 'No se pudo quitar la frase.');
    });
  }

  sembrarSugeridas(): void {
    if (this.guardando) return;
    Swal.fire({
      icon: 'question',
      title: '¿Cargar las frases sugeridas?',
      text: CINTA_SUGERIDAS.join(' · '),
      showCancelButton: true,
      confirmButtonText: 'Sí, cargarlas',
      cancelButtonText: 'Cancelar'
    }).then(r => {
      if (r.isConfirmed) {
        this.ejecutar(this.cinta.crearVarias(CINTA_SUGERIDAS), undefined, 'No se pudieron cargar las frases.');
      }
    });
  }

  /**
   * Corre una mutación y recarga la lista.
   *
   * `guardando` se libera **solo al terminar la recarga**, no en el `next` de la mutación:
   * entre una y otra el botón volvería a estar habilitado y un segundo clic mandaría la misma
   * alta/edición otra vez, con datos ya guardados.
   *
   * Recarga desde el servidor en vez de parchar el arreglo local porque el `orden` y los ids
   * los decide el back — parchando a mano se desincroniza en cuanto un reordenamiento toca
   * más filas de las esperadas.
   */
  private ejecutar(accion: Observable<unknown>, alExito: (() => void) | undefined, fallback: string): void {
    this.guardando = true;
    this.error = null;
    accion.subscribe({
      next: () => {
        if (alExito) alExito();
        this.cinta.cargarTodas().subscribe({
          next: () => {
            this.guardando = false;
            // La cinta de arriba se refresca sola, sin recargar la página.
            this.cinta.cargarActivos();
            this.cargarPromociones();
          },
          error: err => {
            this.guardando = false;
            this.error = this.mensaje(err, 'Se guardó, pero no se pudo refrescar la lista.');
          }
        });
      },
      error: err => {
        this.guardando = false;
        Swal.fire({ icon: 'error', title: 'Ups', text: this.mensaje(err, fallback) });
      }
    });
  }

  private mensaje(err: any, fallback: string): string {
    return err?.error?.mensaje ?? err?.error?.message ?? fallback;
  }
}
