import { Component, OnDestroy, OnInit } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import Swal from 'sweetalert2';

import { RolAdminService } from 'src/app/menu-admin/service/rol.service';
import { ApiKeysService } from 'src/app/services/api-keys/api-keys.service';
import {
  EstadoApiKey, IApiKey, IApiKeyDatos, IMovimientoApiKey, ModoDeApiKey, PermisoExtra, VigenciaApiKey
} from 'src/app/services/api-keys/api-keys.model';
import { aIsoLocal, hoyMasDiasIso } from 'src/app/shared/fecha.util';

interface IFormulario {
  /** null = se está generando una nueva. */
  id: number | null;
  nombre: string;
  perfil: string;
  modo: ModoDeApiKey;
  chatTienda: boolean;
  contestarWhatsapp: boolean;
  vigencia: VigenciaApiKey;
  fecha: string;
}

/** Sistema → API keys: claves para que otras aplicaciones (OpenClaw) entren sin usuario ni contraseña. */
@Component({
  selector: 'app-api-keys',
  templateUrl: './api-keys.component.html',
  styleUrls: ['./api-keys.component.scss']
})
export class ApiKeysComponent implements OnInit, OnDestroy {

  readonly vigencias: { valor: VigenciaApiKey; texto: string }[] = [
    { valor: 'DIAS_30', texto: '30 días' },
    { valor: 'DIAS_90', texto: '90 días' },
    { valor: 'ANIO_1',  texto: '1 año' },
    { valor: 'FECHA',   texto: 'Elegir fecha' },
    { valor: 'NUNCA',   texto: 'Nunca' }
  ];
  /** El vencimiento tiene que ser futuro: el calendario no deja elegir hoy ni antes. */
  readonly fechaMinima = hoyMasDiasIso(1);

  claves: IApiKey[] = [];
  perfiles: string[] = [];
  cargando = true;
  error: string | null = null;
  guardando = false;

  formulario: IFormulario | null = null;
  extension: { clave: IApiKey; vigencia: VigenciaApiKey; fecha: string } | null = null;
  /** La clave completa: solo vive aquí mientras la ventana está abierta. */
  claveNueva: string | null = null;
  copiada = false;
  bitacora: { clave: IApiKey; movimientos: IMovimientoApiKey[]; pagina: number; hayMas: boolean; cargando: boolean } | null = null;

  private readonly destroy$ = new Subject<void>();

  constructor(private readonly apiKeys: ApiKeysService, private readonly roles: RolAdminService) {}

  ngOnInit(): void {
    this.cargar();
    this.cargarPerfiles();
  }

  ngOnDestroy(): void {
    this.claveNueva = null;
    this.destroy$.next();
    this.destroy$.complete();
  }

  cargar(): void {
    this.cargando = true;
    this.error = null;
    this.apiKeys.listar().pipe(takeUntil(this.destroy$)).subscribe({
      next: claves => {
        this.claves = claves;
        this.cargando = false;
      },
      error: err => {
        this.cargando = false;
        this.error = this.mensajeDe(err, 'No se pudieron cargar las claves.');
      }
    });
  }

  private cargarPerfiles(): void {
    this.roles.getRoles().pipe(takeUntil(this.destroy$)).subscribe({
      next: roles => this.perfiles = roles.map(r => r.nombreRol),
      error: err => this.avisarError(err, 'No se pudieron cargar los perfiles')
    });
  }

  // ── Textos de la card ─────────────────────────────────────────────────────

  estadoTexto(e: EstadoApiKey): string {
    return { ACTIVA: 'Activa', POR_VENCER: 'Por vencer', VENCIDA: 'Vencida', REVOCADA: 'Revocada' }[e] ?? e;
  }

  modoTexto(m: ModoDeApiKey): string {
    return m === 'LECTURA_Y_ESCRITURA' ? 'Lectura y escritura' : 'Solo lectura';
  }

  extrasTexto(c: IApiKey): string {
    if (c.modo !== 'SOLO_LECTURA') return '';
    const nombres: Record<PermisoExtra, string> = {
      CHAT_TIENDA: 'Preguntar al chat de la tienda',
      CONTESTAR_WHATSAPP: 'Contestar WhatsApp'
    };
    return (c.permisosExtra ?? []).map(p => nombres[p] ?? p).join(' · ');
  }

  movimientoTexto(m: IMovimientoApiKey): string {
    return {
      GENERADA: 'Generada', EDITADA: 'Editada', MAS_TIEMPO: 'Más tiempo', CLAVE_CAMBIADA: 'Clave cambiada',
      REVOCADA: 'Revocada', MODIFICO: 'Modificó', RECHAZADA: 'Rechazada'
    }[m.movimiento] ?? m.movimiento;
  }

  // ── Generar y editar ──────────────────────────────────────────────────────

  abrirAlta(): void {
    this.formulario = {
      id: null, nombre: '', perfil: '', modo: 'SOLO_LECTURA',
      chatTienda: false, contestarWhatsapp: false, vigencia: 'DIAS_90', fecha: ''
    };
  }

  abrirEdicion(c: IApiKey): void {
    this.formulario = {
      id: c.id, nombre: c.nombre, perfil: c.perfil, modo: c.modo,
      chatTienda: (c.permisosExtra ?? []).includes('CHAT_TIENDA'),
      contestarWhatsapp: (c.permisosExtra ?? []).includes('CONTESTAR_WHATSAPP'),
      vigencia: 'DIAS_90', fecha: ''
    };
  }

  get formularioValido(): boolean {
    const f = this.formulario;
    if (!f) return false;
    const largo = f.nombre.trim().length;
    return largo >= 3 && largo <= 60 && !!f.perfil && !(f.id === null && f.vigencia === 'FECHA' && !f.fecha);
  }

  guardar(): void {
    const f = this.formulario;
    if (!f || !this.formularioValido || this.guardando) return;

    if (f.perfil !== 'ROLE_ADMIN' || f.modo !== 'LECTURA_Y_ESCRITURA') {
      this.enviar(f);
      return;
    }
    this.confirmar('Esta clave podrá crear, cambiar y borrar como administrador. ¿Continuar?', 'Continuar')
      .then(si => { if (si) this.enviar(f); });
  }

  private enviar(f: IFormulario): void {
    const permisosExtra: PermisoExtra[] = [];
    if (f.modo === 'SOLO_LECTURA') {
      if (f.chatTienda) permisosExtra.push('CHAT_TIENDA');
      if (f.contestarWhatsapp) permisosExtra.push('CONTESTAR_WHATSAPP');
    }
    const datos: IApiKeyDatos = { nombre: f.nombre.trim(), perfil: f.perfil, modo: f.modo, permisosExtra };

    if (f.id === null) {
      const alta = { ...datos, vigencia: f.vigencia, fecha: f.vigencia === 'FECHA' ? f.fecha : null };
      this.ejecutar(this.apiKeys.generar(alta), 'No se pudo generar la clave', creada => {
        this.formulario = null;
        this.mostrarClave(creada);
      });
    } else {
      this.ejecutar(this.apiKeys.editar(f.id, datos), 'No se pudo guardar', () => {
        this.formulario = null;
        this.avisar('Cambios guardados');
      });
    }
  }

  // ── Dar más tiempo ────────────────────────────────────────────────────────

  abrirExtension(c: IApiKey): void {
    this.extension = { clave: c, vigencia: 'DIAS_90', fecha: '' };
  }

  /**
   * Cómo quedaría el vencimiento. Mismas cuentas que el back: vigente suma a su fecha;
   * vencida o sin vencimiento, desde hoy. null = nunca; undefined = falta elegir la fecha.
   */
  get vencimientoNuevo(): Date | null | undefined {
    const e = this.extension;
    if (!e) return undefined;
    if (e.vigencia === 'NUNCA') return null;
    if (e.vigencia === 'FECHA') return e.fecha ? this.fechaLocal(e.fecha) : undefined;

    const hoy = new Date();
    const actual = e.clave.vence ? this.fechaLocal(e.clave.vence) : null;
    const base = actual && aIsoLocal(actual) >= aIsoLocal(hoy) ? actual : hoy;
    if (e.vigencia === 'ANIO_1') return new Date(base.getFullYear() + 1, base.getMonth(), base.getDate());
    return new Date(base.getFullYear(), base.getMonth(), base.getDate() + (e.vigencia === 'DIAS_30' ? 30 : 90));
  }

  guardarExtension(): void {
    const e = this.extension;
    if (!e || this.vencimientoNuevo === undefined || this.guardando) return;
    const vigencia = { vigencia: e.vigencia, fecha: e.vigencia === 'FECHA' ? e.fecha : null };
    this.ejecutar(this.apiKeys.darMasTiempo(e.clave.id, vigencia), 'No se pudo dar más tiempo', c => {
      this.extension = null;
      this.avisar(c.vence
        ? `La clave ahora vence el ${this.fechaLocal(c.vence).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' })}`
        : 'La clave ahora no vence');
    });
  }

  // ── Cambiar clave y revocar ───────────────────────────────────────────────

  cambiarClave(c: IApiKey): void {
    this.confirmar(`¿Cambiar la clave de ${c.nombre}? La anterior dejará de funcionar de inmediato.`, 'Cambiar clave')
      .then(si => {
        if (si) this.ejecutar(this.apiKeys.cambiarClave(c.id), 'No se pudo cambiar la clave', nueva => this.mostrarClave(nueva));
      });
  }

  revocar(c: IApiKey): void {
    this.confirmar(`¿Revocar la clave ${c.nombre}? Dejará de funcionar de inmediato y no se puede reactivar.`, 'Revocar')
      .then(si => {
        if (si) this.ejecutar(this.apiKeys.revocar(c.id), 'No se pudo revocar', () => this.avisar('Clave revocada'));
      });
  }

  // ── Ventana con la clave ──────────────────────────────────────────────────

  private mostrarClave(c: IApiKey): void {
    this.copiada = false;
    this.claveNueva = c.clave;
  }

  copiar(): void {
    if (!this.claveNueva) return;
    navigator.clipboard.writeText(this.claveNueva).then(
      () => this.copiada = true,
      () => Swal.fire({ icon: 'warning', title: 'No se pudo copiar', text: 'Selecciona la clave y cópiala a mano.' })
    );
  }

  cerrarClave(): void {
    this.claveNueva = null;
    this.copiada = false;
  }

  // ── Bitácora ──────────────────────────────────────────────────────────────

  abrirBitacora(c: IApiKey): void {
    this.bitacora = { clave: c, movimientos: [], pagina: -1, hayMas: false, cargando: false };
    this.cargarMasBitacora();
  }

  cargarMasBitacora(): void {
    const b = this.bitacora;
    if (!b || b.cargando) return;
    b.cargando = true;
    this.apiKeys.bitacora(b.clave.id, b.pagina + 1).pipe(takeUntil(this.destroy$)).subscribe({
      next: p => {
        b.movimientos = b.movimientos.concat(p.movimientos);
        b.pagina++;
        b.hayMas = p.hayMas;
        b.cargando = false;
      },
      error: err => {
        b.cargando = false;
        this.avisarError(err, 'No se pudo cargar la bitácora');
      }
    });
  }

  // ── Comunes ───────────────────────────────────────────────────────────────

  /** Una escritura a la vez; al terminar se vuelve a leer la lista. */
  private ejecutar(peticion: Observable<IApiKey>, titulo: string, alTerminar: (c: IApiKey) => void): void {
    this.guardando = true;
    peticion.pipe(takeUntil(this.destroy$)).subscribe({
      next: c => {
        this.guardando = false;
        alTerminar(c);
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.avisarError(err, titulo);
      }
    });
  }

  /** `new Date('yyyy-MM-dd')` sería UTC y en México daría el día anterior. */
  private fechaLocal(iso: string): Date {
    const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
    return new Date(a, m - 1, d);
  }

  private confirmar(texto: string, boton: string): Promise<boolean> {
    return Swal.fire({
      icon: 'warning', text: texto, showCancelButton: true,
      confirmButtonText: boton, cancelButtonText: 'Cancelar', focusCancel: true
    }).then(r => r.isConfirmed);
  }

  private avisar(titulo: string): void {
    Swal.fire({ icon: 'success', title: titulo });
  }

  private mensajeDe(err: any, porDefecto: string): string {
    return err?.error?.mensaje ?? err?.error?.message ?? porDefecto;
  }

  private avisarError(err: any, titulo: string): void {
    Swal.fire({ icon: 'error', title: titulo, text: this.mensajeDe(err, 'Intenta de nuevo.') });
  }
}
