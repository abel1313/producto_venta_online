import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { ICintaItem } from './models/cinta.model';
import { CintaService } from './service/cinta.service';
import { ChatbotService } from '../chatbot/chatbot.service';

/**
 * Cinta de promociones que corre de derecha a izquierda arriba del contenido.
 *
 * Rutas donde NO se muestra: las de autenticación y las páginas legales. Son pantallas
 * a página completa con su propio diseño (el login incluso pinta su malla WebGL); meterles una
 * cinta comercial encima se ve fuera de lugar.
 */
const RUTAS_OCULTAS = ['/login', '/usuarios/registrar', '/privacidad', '/eliminar-datos', '/verificar-correo', '/olvide-password'];

@Component({
  selector: 'app-cinta',
  templateUrl: './cinta.component.html',
  styleUrls: ['./cinta.component.scss']
})
export class CintaComponent implements OnInit, OnDestroy {

  items: ICintaItem[] = [];
  visible = true;
  /** La frase cuyo detalle está abierto (clic en una frase ligada o con explicación). */
  detalle: ICintaItem | null = null;

  private destroy$ = new Subject<void>();

  constructor(
    private readonly cinta: CintaService,
    private readonly router: Router,
    private readonly chatbot: ChatbotService
  ) {}

  ngOnInit(): void {
    this.cinta.activos$.pipe(takeUntil(this.destroy$)).subscribe(items => this.items = items);
    // Una sola llamada por carga de la app: este componente se monta una vez en
    // `app.component.html`, no por ruta. Si falla, el servicio deja la lista vacía y la cinta
    // simplemente no se pinta (`*ngIf` en el template).
    this.cinta.cargarActivos();

    this.evaluarRuta(this.router.url);
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe(e => this.evaluarRuta((e as NavigationEnd).urlAfterRedirects));
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /**
   * La duración crece con la cantidad de frases para que la velocidad de lectura sea
   * la misma con 3 o con 15 — si fuera fija, más frases significarían texto más veloz.
   */
  get duracion(): string {
    return `${Math.max(18, this.items.length * 6)}s`;
  }

  /** Se le puede dar clic si tiene algo más que decir: una explicación o una promoción ligada. */
  tieneDetalle(item: ICintaItem): boolean {
    return !!(item.explicacion || item.promocion);
  }

  abrirDetalle(item: ICintaItem): void {
    this.detalle = item;
  }

  cerrarDetalle(): void {
    this.detalle = null;
  }

  @HostListener('document:keydown.escape')
  alPresionarEscape(): void {
    this.cerrarDetalle();
  }

  private static readonly MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
    'septiembre', 'octubre', 'noviembre', 'diciembre'];

  /** «2027-01-06» → «6 de enero». La app no registra el idioma español para el pipe date. */
  fechaLegible(fecha: string | null | undefined): string {
    const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha ?? '');
    if (!partes) return fecha ?? '';
    return `${Number(partes[3])} de ${CintaComponent.MESES[Number(partes[2]) - 1]}`;
  }

  /** Abre el chat de la tienda con la pregunta ya escrita; el cliente decide si la manda. */
  preguntarEnElChat(item: ICintaItem): void {
    this.cerrarDetalle();
    this.chatbot.abrirCon(`Quiero saber más de: ${item.texto}`);
  }

  private evaluarRuta(url: string): void {
    const limpia = url.split('?')[0];
    this.detalle = null;
    this.visible = !RUTAS_OCULTAS.some(r => limpia === r || limpia.startsWith(r + '/'));
  }
}
