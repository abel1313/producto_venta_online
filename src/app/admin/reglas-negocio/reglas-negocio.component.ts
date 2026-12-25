import { Component, OnInit } from '@angular/core';
import Swal from 'sweetalert2';
import { AuthService } from 'src/app/auth/auth.service';
import {
  GrupoDeReglas, ICatalogoDePagos, IFormaDePago, IPlanDePago, IPorcentajeDelCatalogo, IRegla, ReglasNegocioService
} from 'src/app/services/reglas-negocio/reglas-negocio.service';

interface FilaDeRegla {
  regla: IRegla;
  /** Lo que está escrito en el campo (texto, número o sí/no), sin guardar todavía. */
  editado: string | number | boolean;
  guardando: boolean;
}

interface SeccionDeReglas {
  grupo: GrupoDeReglas;
  titulo: string;
  filas: FilaDeRegla[];
}

interface FilaDePorcentaje { original: IPorcentajeDelCatalogo; valor: number; descripcion: string; }
interface FilaDePlan { opcionId: number; original: IPlanDePago; pagos: number; descripcion: string; tarifaId: number | null; ivaId: number | null; }
interface PlanNuevo { pagos: number | null; descripcion: string; tarifaId: number | null; ivaId: number | null; }
interface FormaEnPantalla { forma: IFormaDePago; planes: FilaDePlan[]; nuevo: PlanNuevo; }

const RUTA = 'admin/reglas-negocio';

/**
 * Configuración → ⚙️ Reglas del negocio (2026-12-22). Todo lo que antes estaba fijo en el código: plazos de pedidos,
 * revisión de ventas, tareas automáticas, textos del ticket y de los bots, y el catálogo de comisiones, IVA y
 * meses sin intereses. Cada regla se guarda sola (su propio botón), y «Volver al de fábrica» deja el valor de
 * siempre. Sin permiso de escritura se ve todo pero los botones no aparecen.
 */
@Component({
  selector: 'app-reglas-negocio',
  templateUrl: './reglas-negocio.component.html',
  styleUrls: ['./reglas-negocio.component.scss']
})
export class ReglasNegocioComponent implements OnInit {

  secciones: SeccionDeReglas[] = [];
  cargado = false;
  puedeEscribir = false;

  catalogo: ICatalogoDePagos | null = null;
  catalogoNoCargo = false;
  tarifas: FilaDePorcentaje[] = [];
  ivas: FilaDePorcentaje[] = [];
  formas: FormaEnPantalla[] = [];
  tarifaNueva = { valor: null as number | null, descripcion: '' };
  ivaNuevo = { valor: null as number | null, descripcion: '' };
  guardandoCatalogo = false;

  constructor(
    private readonly reglasNegocio: ReglasNegocioService,
    private readonly auth: AuthService
  ) {}

  ngOnInit(): void {
    this.puedeEscribir = this.auth.isAdminService || this.auth.tieneEscritura(RUTA);
    this.reglasNegocio.todas().subscribe({
      next: reglas => { this.secciones = this.seccionesDe(reglas); this.cargado = true; },
      error: () => Swal.fire({ icon: 'error', title: 'No se pudieron cargar las reglas', text: 'Recarga la pantalla.' })
    });
    this.reglasNegocio.catalogoDePagos().subscribe({
      next: catalogo => this.pintarCatalogo(catalogo),
      error: () => this.catalogoNoCargo = true
    });
  }

  // ── Reglas ────────────────────────────────────────────────────────────────

  private seccionesDe(reglas: IRegla[]): SeccionDeReglas[] {
    const secciones: SeccionDeReglas[] = [];
    for (const regla of reglas) {
      let seccion = secciones.find(s => s.grupo === regla.grupo);
      if (!seccion) {
        seccion = { grupo: regla.grupo, titulo: regla.tituloGrupo, filas: [] };
        secciones.push(seccion);
      }
      seccion.filas.push(this.filaDe(regla));
    }
    return secciones;
  }

  private filaDe(regla: IRegla): FilaDeRegla {
    return { regla, editado: this.valorParaElCampo(regla, regla.valor), guardando: false };
  }

  private valorParaElCampo(regla: IRegla, valor: string): string | number | boolean {
    if (regla.tipo === 'SI_NO') return valor === 'true';
    if (regla.tipo === 'ENTERO') return Number(valor);
    return valor;
  }

  cambioSinGuardar(fila: FilaDeRegla): boolean {
    return String(fila.editado ?? '') !== fila.regla.valor;
  }

  textoDeFabrica(regla: IRegla): string {
    if (regla.tipo === 'SI_NO') return regla.valorDeFabrica === 'true' ? 'Sí' : 'No';
    return regla.valorDeFabrica;
  }

  guardarRegla(fila: FilaDeRegla): void {
    if (!this.puedeEscribir || fila.guardando) return;
    fila.guardando = true;
    this.reglasNegocio.cambiar(fila.regla.clave, String(fila.editado ?? '')).subscribe({
      next: regla => this.reemplazarFila(fila, regla, `Quedó: ${this.textoParaAviso(regla)}`),
      error: err => { fila.guardando = false; this.avisarError(err, 'No se guardó'); }
    });
  }

  volverAlDeFabrica(fila: FilaDeRegla): void {
    if (!this.puedeEscribir || fila.guardando) return;
    Swal.fire({
      icon: 'question',
      title: `¿Regresar «${fila.regla.etiqueta}» a su valor de fábrica?`,
      text: `Vuelve a quedar en: ${this.textoDeFabrica(fila.regla)}`,
      showCancelButton: true,
      confirmButtonText: 'Sí, regresarlo',
      cancelButtonText: 'Cancelar'
    }).then(respuesta => {
      if (!respuesta.isConfirmed) return;
      fila.guardando = true;
      this.reglasNegocio.volverAlValorDeFabrica(fila.regla.clave).subscribe({
        next: regla => this.reemplazarFila(fila, regla, 'Regresó a su valor de fábrica'),
        error: err => { fila.guardando = false; this.avisarError(err, 'No se pudo regresar'); }
      });
    });
  }

  private reemplazarFila(fila: FilaDeRegla, regla: IRegla, mensaje: string): void {
    fila.regla = regla;
    fila.editado = this.valorParaElCampo(regla, regla.valor);
    fila.guardando = false;
    Swal.fire({ icon: 'success', title: regla.etiqueta, text: mensaje, timer: 1800, showConfirmButton: false });
  }

  private textoParaAviso(regla: IRegla): string {
    return regla.tipo === 'SI_NO' ? (regla.valor === 'true' ? 'Sí' : 'No') : regla.valor;
  }

  // ── Comisiones, IVA y meses ──────────────────────────────────────────────

  private pintarCatalogo(catalogo: ICatalogoDePagos): void {
    this.catalogo = catalogo;
    this.catalogoNoCargo = false;
    this.tarifas = catalogo.tarifas.map(t => ({ original: t, valor: t.valor, descripcion: t.descripcion }));
    this.ivas = catalogo.ivas.map(i => ({ original: i, valor: i.valor, descripcion: i.descripcion }));
    this.formas = catalogo.formas.map(forma => ({
      forma,
      planes: forma.planes.map(opcion => ({
        opcionId: opcion.opcionId, original: opcion.plan, pagos: opcion.plan.pagos, descripcion: opcion.plan.descripcion,
        tarifaId: opcion.plan.tarifaId, ivaId: opcion.plan.ivaId
      })),
      nuevo: { pagos: null, descripcion: '', tarifaId: null, ivaId: null }
    }));
  }

  porcentajeCambio(fila: FilaDePorcentaje): boolean {
    return Number(fila.valor) !== fila.original.valor || (fila.descripcion ?? '').trim() !== fila.original.descripcion;
  }

  planCambio(fila: FilaDePlan): boolean {
    const o = fila.original;
    return Number(fila.pagos) !== o.pagos || (fila.descripcion ?? '').trim() !== o.descripcion
      || fila.tarifaId !== o.tarifaId || fila.ivaId !== o.ivaId;
  }

  guardarTarifa(fila: FilaDePorcentaje): void {
    this.confirmarCambioQueRecalcula('la comisión', fila, () =>
      this.reglasNegocio.cambiarTarifa(fila.original.id, Number(fila.valor), fila.descripcion.trim()));
  }

  guardarIva(fila: FilaDePorcentaje): void {
    this.confirmarCambioQueRecalcula('el IVA', fila, () =>
      this.reglasNegocio.cambiarIva(fila.original.id, Number(fila.valor), fila.descripcion.trim()));
  }

  /**
   * Los reportes de comisión se recalculan con el catálogo de hoy: cambiar un porcentaje cambia también lo que
   * dicen de ventas pasadas. Se avisa antes; agregar uno nuevo no tiene ese problema.
   */
  private confirmarCambioQueRecalcula(que: string, fila: FilaDePorcentaje,
                                      guardar: () => import('rxjs').Observable<ICatalogoDePagos>): void {
    if (!this.puedeEscribir || this.guardandoCatalogo) return;
    const cambiaElPorcentaje = Number(fila.valor) !== fila.original.valor;
    const aviso = cambiaElPorcentaje
      ? `<p>Pasa de <b>${fila.original.valor}%</b> a <b>${Number(fila.valor)}%</b>. Lo usan <b>${fila.original.usadaEnPlanes}</b> plan(es).</p>
         <p>Las ventas nuevas se cobran con el nuevo. <b>Los reportes de comisión también recalculan las ventas
         pasadas con este valor</b>. Si solo quieres que cambie desde hoy, mejor agrega uno nuevo y ponlo en los planes.</p>`
      : '<p>Solo cambia el nombre; los números no cambian.</p>';
    Swal.fire({
      icon: cambiaElPorcentaje ? 'warning' : 'question',
      title: `¿Cambiar ${que}?`,
      html: aviso,
      showCancelButton: true,
      confirmButtonText: 'Sí, cambiarlo',
      cancelButtonText: 'Cancelar'
    }).then(respuesta => { if (respuesta.isConfirmed) this.guardarCatalogo(guardar(), 'Cambio guardado'); });
  }

  agregarTarifa(): void {
    if (!this.puedeEscribir || this.tarifaNueva.valor == null) return;
    this.guardarCatalogo(this.reglasNegocio.agregarTarifa(Number(this.tarifaNueva.valor), this.tarifaNueva.descripcion.trim()),
      'Comisión agregada', () => this.tarifaNueva = { valor: null, descripcion: '' });
  }

  agregarIva(): void {
    if (!this.puedeEscribir || this.ivaNuevo.valor == null) return;
    this.guardarCatalogo(this.reglasNegocio.agregarIva(Number(this.ivaNuevo.valor), this.ivaNuevo.descripcion.trim()),
      'IVA agregado', () => this.ivaNuevo = { valor: null, descripcion: '' });
  }

  guardarPlan(fila: FilaDePlan): void {
    if (!this.puedeEscribir) return;
    Swal.fire({
      icon: 'question',
      title: `¿Guardar «${fila.descripcion.trim()}»?`,
      text: 'Si este plan lo usan varias formas de pago, cambia en todas. Las ventas nuevas usan lo que guardes.',
      showCancelButton: true,
      confirmButtonText: 'Sí, guardar',
      cancelButtonText: 'Cancelar'
    }).then(respuesta => {
      if (!respuesta.isConfirmed) return;
      this.guardarCatalogo(this.reglasNegocio.cambiarPlan(fila.original.id, {
        pagos: Number(fila.pagos), descripcion: fila.descripcion.trim(), tarifaId: fila.tarifaId, ivaId: fila.ivaId
      }), 'Plan guardado');
    });
  }

  agregarPlan(enPantalla: FormaEnPantalla): void {
    const nuevo = enPantalla.nuevo;
    if (!this.puedeEscribir || nuevo.pagos == null) return;
    this.guardarCatalogo(this.reglasNegocio.agregarPlan(enPantalla.forma.id, {
      pagos: Number(nuevo.pagos), descripcion: nuevo.descripcion.trim(), tarifaId: nuevo.tarifaId, ivaId: nuevo.ivaId
    }), `Plan agregado a ${enPantalla.forma.nombre}`);
  }

  private guardarCatalogo(peticion: import('rxjs').Observable<ICatalogoDePagos>, mensaje: string, alTerminar?: () => void): void {
    this.guardandoCatalogo = true;
    peticion.subscribe({
      next: catalogo => {
        this.guardandoCatalogo = false;
        this.pintarCatalogo(catalogo);
        alTerminar?.();
        Swal.fire({ icon: 'success', title: mensaje, timer: 1600, showConfirmButton: false });
      },
      error: err => { this.guardandoCatalogo = false; this.avisarError(err, 'No se guardó'); }
    });
  }

  /**
   * Efectivo y transferencia nunca pagan comisión de terminal: el back la deja en 0 por el nombre de la forma de pago
   * (ComisionDelCatalogoDePagos / ComisionDeTerminal), aunque el plan tenga tarifa e IVA. Misma regla que allá:
   * 'efectivo' exacto, o que empiece con 'transferencia' o 'trasferencia', sin importar mayúsculas ni acentos.
   */
  formaSinComision(forma: IFormaDePago): boolean {
    const nombreSinAcentos = (forma?.nombre ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return nombreSinAcentos === 'efectivo'
      || nombreSinAcentos.startsWith('transferencia')
      || nombreSinAcentos.startsWith('trasferencia');
  }

  nombreDeTarifa(id: number | null): string {
    const tarifa = this.catalogo?.tarifas.find(t => t.id === id);
    return tarifa ? `${tarifa.valor}%` : '—';
  }

  private avisarError(err: any, titulo: string): void {
    const mensaje = err?.error?.mensaje || (err?.status === 403 ? 'No tienes permiso para cambiar esto.' : 'Intenta de nuevo.');
    Swal.fire({ icon: 'error', title: titulo, text: mensaje });
  }

  trackPorClave(_: number, fila: FilaDeRegla): string { return fila.regla.clave; }
}
