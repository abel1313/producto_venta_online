import { Component } from '@angular/core';
import Swal from 'sweetalert2';
import { AdminService, IResultadoReconciliacion } from '../admin.service';

@Component({
  selector: 'app-reconciliacion-imagenes',
  templateUrl: './reconciliacion-imagenes.component.html',
  styleUrls: ['./reconciliacion-imagenes.component.scss']
})
export class ReconciliacionImagenesComponent {

  productoIdFiltro: number | null = null;

  iniciando  = false;
  mensajeInicio: string | null = null;
  errorInicio: string | null   = null;

  limpiando  = false;
  mensajeLimpieza: string | null = null;
  errorLimpieza: string | null   = null;

  limpiandoDisco = false;
  mensajeLimpiezaDisco: string | null = null;
  errorLimpiezaDisco: string | null   = null;

  cargandoResultado = false;
  resultado: IResultadoReconciliacion['data'] | null = null;
  /** El back devuelve data null cuando no se ha corrido nada desde que arrancó el servidor. */
  sinResultadoTodavia = false;
  errorResultado: string | null = null;

  constructor(private readonly adminService: AdminService) {}

  iniciar(): void {
    this.iniciando    = true;
    this.mensajeInicio = null;
    this.errorInicio  = null;

    const id = this.productoIdFiltro ?? undefined;
    this.adminService.iniciarReconciliacion(id).subscribe({
      next: res => {
        this.mensajeInicio = res.data;
        this.iniciando     = false;
      },
      error: () => {
        this.errorInicio = 'No se pudo iniciar la reconciliación.';
        this.iniciando   = false;
      }
    });
  }

  /**
   * «Limpiar BD» borra filas de imagen para siempre; antes bastaba un clic sin querer
   * (hallazgo QA 2026-12-21). Ahora se pregunta primero.
   */
  async confirmarLimpiarBD(): Promise<void> {
    const respuesta = await Swal.fire({
      icon: 'warning',
      title: '¿Borrar de la BD las imágenes sin archivo?',
      text: 'Se borran para siempre los registros de imagen cuyo archivo no está en el servidor. '
          + 'Los productos y artículos no se borran, pero los que se queden sin foto dejan de verse en la tienda.',
      showCancelButton: true,
      confirmButtonText: 'Sí, limpiar BD',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });
    if (respuesta.isConfirmed) this.limpiarBD();
  }

  async confirmarLimpiarDisco(): Promise<void> {
    const respuesta = await Swal.fire({
      icon: 'warning',
      title: '¿Borrar del disco las imágenes huérfanas?',
      text: 'Se borran para siempre los archivos que ya no son de ningún producto, artículo, '
          + 'imagen de presentación ni logo. Es la misma limpieza que corre sola a las 4 AM.',
      showCancelButton: true,
      confirmButtonText: 'Sí, limpiar disco',
      cancelButtonText: 'Cancelar',
      reverseButtons: true
    });
    if (respuesta.isConfirmed) this.limpiarDisco();
  }

  private limpiarBD(): void {
    this.limpiando      = true;
    this.mensajeLimpieza = null;
    this.errorLimpieza  = null;

    this.adminService.limpiarBD().subscribe({
      next: res => {
        this.mensajeLimpieza = res.data;
        this.limpiando       = false;
      },
      error: err => {
        // El back responde 400 con un mensaje claro cuando la carpeta de imágenes está vacía.
        this.errorLimpieza = (err?.error?.mensaje ?? err?.error?.message)
          ?? 'No se pudo ejecutar la limpieza de BD.';
        this.limpiando     = false;
      }
    });
  }

  private limpiarDisco(): void {
    this.limpiandoDisco       = true;
    this.mensajeLimpiezaDisco = null;
    this.errorLimpiezaDisco   = null;

    this.adminService.limpiarDisco().subscribe({
      next: res => {
        this.mensajeLimpiezaDisco = res.data;
        this.limpiandoDisco       = false;
      },
      error: err => {
        this.errorLimpiezaDisco = (err?.error?.mensaje ?? err?.error?.message)
          ?? 'No se pudo ejecutar la limpieza de disco.';
        this.limpiandoDisco     = false;
      }
    });
  }

  verResultado(): void {
    this.cargandoResultado = true;
    this.resultado         = null;
    this.sinResultadoTodavia = false;
    this.errorResultado    = null;

    this.adminService.verResultadoReconciliacion().subscribe({
      next: res => {
        this.resultado         = res.data;
        this.sinResultadoTodavia = !res.data;
        this.cargandoResultado = false;
      },
      error: () => {
        this.errorResultado    = 'No se pudo obtener el resultado.';
        this.cargandoResultado = false;
      }
    });
  }

  formatBytes(bytes: number): string {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
  }

  formatFecha(iso: string): string {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('es-MX', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    });
  }
}
