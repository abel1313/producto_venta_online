import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, of, timer } from 'rxjs';
import { catchError, exhaustMap, filter, takeUntil } from 'rxjs/operators';

import { AuthService } from 'src/app/auth/auth.service';
import { AvisoWhatsappPrefsService } from 'src/app/whatsapp/service/aviso-whatsapp-prefs.service';
import { WhatsappService } from 'src/app/whatsapp/service/whatsapp.service';

/**
 * Icono de SOBRE ✉️ parpadeante, en todas las páginas, cuando hay conversaciones de WhatsApp esperando a una persona.
 * Es distinto del icono de WhatsApp de las redes sociales a propósito: aquel es el link al WhatsApp del negocio; este avisa
 * que un cliente pidió a una persona (o llegó a su tope de mensajes del día).
 *
 * Reglas (back R26, decididas por el dueño 2026-11-28/29):
 *  - Solo se muestra DENTRO del horario de atención del negocio. Fuera de horario llega únicamente el correo. El back ya
 *    decide `mostrarIcono`; aquí solo se obedece. El botón Abrir/Cerrar negocio no cuenta.
 *  - Solo para quien tiene la pantalla `admin/whatsapp` (ROLE_ADMIN por ahora; se abre a otros roles desde Gestión de roles,
 *    sin tocar este código). A los demás no se les consulta nada.
 *  - Sonido configurable (con o sin) por persona: ver `AvisoWhatsappPrefsService`; el interruptor está en Mensajes de clientes → WhatsApp.
 *  - Al tocarlo lleva a Mensajes de clientes → WhatsApp. Deja de parpadear cuando ya no hay conversaciones marcadas.
 *
 * Consulta cada 15 s, solo con la pestaña visible y con una sola petición en vuelo.
 */
@Component({
  selector: 'app-aviso-whatsapp',
  templateUrl: './aviso-whatsapp.component.html',
  styleUrls: ['./aviso-whatsapp.component.scss']
})
export class AvisoWhatsappComponent implements OnInit, OnDestroy {

  private static readonly CADA_MS = 15000;

  puedeVer = false;
  mostrar = false;
  cantidad = 0;

  private previo = 0;
  private audio?: AudioContext;
  private destroy$ = new Subject<void>();

  constructor(
    private readonly auth: AuthService,
    private readonly wa: WhatsappService,
    private readonly prefs: AvisoWhatsappPrefsService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.auth.pantallas$.pipe(takeUntil(this.destroy$)).subscribe(p => {
      this.puedeVer = (p || []).includes('admin/whatsapp');
      if (!this.puedeVer) {
        this.mostrar = false;
        this.cantidad = 0;
        this.previo = 0;
      }
    });

    timer(3000, AvisoWhatsappComponent.CADA_MS).pipe(
      takeUntil(this.destroy$),
      filter(() => this.puedeVer && !document.hidden),
      // Un error (red, 403, 401) nunca debe romper la página ni dejar el icono pegado: simplemente no hay aviso.
      exhaustMap(() => this.wa.pendientes().pipe(catchError(() => of(null))))
    ).subscribe(r => {
      this.mostrar = !!r && r.mostrarIcono;
      this.cantidad = r ? r.cantidad : 0;
      if (this.mostrar && this.cantidad > this.previo && this.prefs.sonido) {
        this.pitar();
      }
      this.previo = this.mostrar ? this.cantidad : 0;
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    try {
      this.audio?.close();
    } catch {
      // nada
    }
  }

  /** En la propia pantalla de WhatsApp ya se ven las conversaciones: el icono sobra. */
  get enPantallaDeWhatsapp(): boolean {
    return this.router.url.startsWith('/admin/whatsapp');
  }

  ir(): void {
    this.router.navigate(['/admin/whatsapp']);
  }

  get etiqueta(): string {
    return this.cantidad === 1
      ? 'Hay 1 conversación de WhatsApp esperando a una persona'
      : `Hay ${this.cantidad} conversaciones de WhatsApp esperando a una persona`;
  }

  /** Dos pitidos cortos. Si el navegador no deja sonar sin que la persona haya tocado la página, simplemente no suena. */
  private pitar(): void {
    try {
      this.audio = this.audio ?? new AudioContext();
      const ctx = this.audio;
      [0, 0.22].forEach(retraso => {
        const osc = ctx.createOscillator();
        const gan = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gan.gain.setValueAtTime(0.0001, ctx.currentTime + retraso);
        gan.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + retraso + 0.02);
        gan.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + retraso + 0.18);
        osc.connect(gan).connect(ctx.destination);
        osc.start(ctx.currentTime + retraso);
        osc.stop(ctx.currentTime + retraso + 0.2);
      });
    } catch {
      // sin audio: el aviso visual sigue
    }
  }
}
