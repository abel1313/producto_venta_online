import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from 'src/app/auth/auth.service';
import { IHistorialMpItem, IHistorialMpMpItem, MpEstado } from '../mis-pedidos/models/IPago.model';
import { PagoService } from '../pago.service';
import Swal from 'sweetalert2';

type Modo = 'todos' | 'pedido' | 'estado' | 'mp';

@Component({
  selector: 'app-historial-mp',
  templateUrl: './historial-mp.component.html',
  styleUrls: ['./historial-mp.component.scss']
})
export class HistorialMpComponent implements OnInit {

  cargando = false;
  items: IHistorialMpItem[] = [];
  pagina = 1;
  readonly size = 10;
  totalPaginas = 0;

  modo: Modo = 'todos';

  filtroPedidoId: number | null = null;
  filtroEstado: MpEstado | null = null;
  filtroDesde = '';
  filtroHasta = '';
  /** Se prende cuando la consulta del rango a Mercado Pago ya respondió, para mostrar «No hay registros» si vino vacía. */
  rangoMpConsultado = false;

  readonly modos: { key: Modo; label: string; icon: string }[] = [
    { key: 'todos',  label: 'Todos',      icon: 'pi-list'     },
    { key: 'pedido', label: 'Por pedido', icon: 'pi-tag'      },
    { key: 'estado', label: 'Por estado', icon: 'pi-filter'   },
    { key: 'mp',     label: 'Rango MP',   icon: 'pi-calendar' },
  ];

  readonly estadosOpciones: { key: MpEstado; label: string }[] = [
    { key: 'OPEN',     label: 'Pendiente' },
    { key: 'FINISHED', label: 'Pagado'    },
    { key: 'CANCELED', label: 'Cancelado' },
  ];

  constructor(
    private readonly pagoService: PagoService,
    private readonly authService: AuthService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    if (!this.authService.isAdminService) {
      this.router.navigate(['/pedidos/mis-pedidos']);
      return;
    }
    this.cargar();
  }

  setModo(m: Modo): void {
    this.modo = m;
    this.pagina = 1;
    this.items = [];
    this.totalPaginas = 0;
    this.filtroPedidoId = null;
    this.filtroEstado = null;
    this.rangoMpConsultado = false;
    if (m === 'todos') this.cargar();
  }

  setEstado(e: MpEstado): void {
    this.filtroEstado = e;
    this.pagina = 1;
    this.cargar();
  }

  buscar(): void {
    this.pagina = 1;
    this.cargar();
  }

  cargar(): void {
    if (this.cargando) return;
    this.cargando = true;

    switch (this.modo) {
      case 'todos':
        this.pagoService.getHistorial(this.pagina, this.size).subscribe({
          next: res => this.setPage(res),
          error: (err) => { this.cargando = false; Swal.fire({ icon: 'error', title: 'Error al cargar historial', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar el historial de pagos.' }); }
        });
        break;

      case 'pedido':
        if (!this.filtroPedidoId) { this.cargando = false; return; }
        this.pagoService.getHistorialPorPedido(this.filtroPedidoId, this.pagina, this.size).subscribe({
          next: res => this.setPage(res),
          error: (err) => { this.cargando = false; Swal.fire({ icon: 'error', title: 'Error al cargar historial', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar el historial de pagos.' }); }
        });
        break;

      case 'estado':
        if (!this.filtroEstado) { this.cargando = false; return; }
        this.pagoService.getHistorialPorEstado(this.filtroEstado, this.pagina, this.size).subscribe({
          next: res => this.setPage(res),
          error: (err) => { this.cargando = false; Swal.fire({ icon: 'error', title: 'Error al cargar historial', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar el historial de pagos.' }); }
        });
        break;

      case 'mp':
        if (!this.filtroDesde || !this.filtroHasta) { this.cargando = false; return; }
        this.pagoService.getHistorialDirectoMp(this.filtroDesde, this.filtroHasta).subscribe({
          next: (items: IHistorialMpMpItem[]) => {
            this.items = (items ?? []).map(i => ({
              intentId:      i.paymentIntentId,
              estado:        i.status as MpEstado,
              pedidoId:      0,
              fechaCreacion: i.createdOn,
            }));
            this.totalPaginas = 0;
            this.rangoMpConsultado = true;
            this.cargando = false;
          },
          error: (err) => { this.cargando = false; Swal.fire({ icon: 'error', title: 'Error al cargar historial', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo cargar el historial de pagos.' }); }
        });
        return;
    }
  }

  private setPage(res: { content: IHistorialMpItem[]; totalPages: number }): void {
    this.items = res.content ?? [];
    this.totalPaginas = res.totalPages ?? 0;
    this.cargando = false;
  }

  anterior(): void {
    if (this.pagina <= 1) return;
    this.pagina--;
    this.cargar();
  }

  siguiente(): void {
    if (this.pagina >= this.totalPaginas) return;
    this.pagina++;
    this.cargar();
  }

  estadoLabel(e: MpEstado): string {
    const map: Record<MpEstado, string> = { OPEN: 'Pendiente', FINISHED: 'Pagado', CANCELED: 'Cancelado' };
    return map[e] ?? e;
  }

  intentCorto(id: string): string {
    return id ? id.slice(0, 8) + '…' : '—';
  }

  get hayPaginacion(): boolean {
    return this.modo !== 'mp' && this.totalPaginas > 1;
  }
}
