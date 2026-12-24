import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subject, forkJoin, timer } from 'rxjs';
import { exhaustMap, filter, takeUntil } from 'rxjs/operators';
import Swal from 'sweetalert2';

import { AuthService } from 'src/app/auth/auth.service';
import {
  IConversacionWa, IMensajeWa, IPlantillasWa, IPlantillaWa
} from 'src/app/whatsapp/models/whatsapp.model';
import { AvisoWhatsappPrefsService } from 'src/app/whatsapp/service/aviso-whatsapp-prefs.service';
import { WhatsappService } from 'src/app/whatsapp/service/whatsapp.service';

/**
 * Mensajes de clientes → WhatsApp (`admin/whatsapp`): la bandeja de los mensajes que los clientes mandan por
 * WhatsApp (API de Meta). Lista de conversaciones a la izquierda, chat a la derecha.
 *
 * Reglas del back que esta pantalla respeta (README de `hexagonal/whatsapp`):
 *  - **Ventana de 24 h (R1–R3):** con menos de 24 h desde el último mensaje del cliente se puede
 *    escribir libre; con 24 h o más solo una plantilla aprobada. El cuadro de texto se bloquea solo
 *    cuando se cierra (con la hora del navegador), sin esperar al siguiente refresco. El back la
 *    vuelve a validar de todos modos: esto es la primera barrera, no la única.
 *  - **Quién atiende (R10):** contestar a mano aparta al bot 30 min; «Tomar» lo apaga hasta
 *    «Devolver al bot».
 *  - **Nada se reintenta solo (R6):** un mensaje FALLIDO se muestra con su motivo; reenviarlo lo
 *    decide la persona escribiéndolo de nuevo.
 *
 * Sin WebSocket: la lista se refresca cada 5 s y la conversación abierta cada 4 s (solo con la
 * pestaña visible). Hay un solo request en vuelo por refresco (`exhaustMap`), así una respuesta
 * lenta no apila peticiones.
 */
@Component({
  selector: 'app-whatsapp-admin',
  templateUrl: './whatsapp-admin.component.html',
  styleUrls: ['./whatsapp-admin.component.scss']
})
export class WhatsappAdminComponent implements OnInit, OnDestroy {

  @ViewChild('mensajesContainer') contenedor?: ElementRef<HTMLDivElement>;

  private static readonly PAGINA = 30;
  private static readonly LISTA_INICIAL = 50;
  /** El back no da más de 100 por página: para más se piden varias páginas de 100. */
  private static readonly LISTA_POR_PETICION = 100;

  // ── lista ──
  conversaciones: IConversacionWa[] = [];
  /** Cuántas conversaciones se muestran; «Ver más conversaciones» sube de 50 en 50. */
  cuantasConversaciones = WhatsappAdminComponent.LISTA_INICIAL;
  totalConversaciones = 0;
  cargandoLista = true;
  errorLista: string | null = null;

  // ── conversación abierta ──
  activa: IConversacionWa | null = null;
  /** Del más viejo al más nuevo (el back los manda al revés). */
  mensajes: IMensajeWa[] = [];
  cargandoMensajes = false;
  cargandoAntiguos = false;
  hayMasAntiguos = false;
  private paginaCargada = 0;

  // ── escribir ──
  texto = '';
  enviando = false;
  trabajando = false;

  // ── plantillas ──
  plantillas: IPlantillasWa | null = null;
  plantillaSel: IPlantillaWa | null = null;
  parametros: string[] = [];
  errorPlantillas: string | null = null;

  /** Para la cuenta regresiva de la ventana; se actualiza cada 30 s. */
  ahora = Date.now();
  /** En celular se ve la lista o el chat, no los dos. */
  verChatEnMovil = false;
  puedeEscribir = false;

  private destroy$ = new Subject<void>();

  constructor(
    private readonly wa: WhatsappService,
    private readonly auth: AuthService,
    private readonly prefsAviso: AvisoWhatsappPrefsService,
    private readonly route: ActivatedRoute
  ) {}

  /** El sobre ✉️ de toda la app suena o es mudo (preferencia de este navegador). */
  get sonidoDelAviso(): boolean {
    return this.prefsAviso.sonido;
  }

  cambiarSonido(activo: boolean): void {
    this.prefsAviso.sonido = activo;
  }

  ngOnInit(): void {
    // ROLE_ADMIN siempre puede en el back; el permiso de Editar solo importa para otros roles.
    this.puedeEscribir = this.auth.isAdminService || this.auth.tieneEscritura('admin/whatsapp');

    // «Ver conversación» desde un pedido hecho por WhatsApp: /admin/whatsapp?telefono=52…
    const telefono = this.route.snapshot.queryParamMap.get('telefono');
    if (telefono) {
      this.abrirPorTelefono(telefono);
    }

    timer(0, 5000).pipe(
      takeUntil(this.destroy$),
      filter(() => !document.hidden),
      exhaustMap(() => this.cargarLista())
    ).subscribe();

    timer(4000, 4000).pipe(
      takeUntil(this.destroy$),
      filter(() => !document.hidden && !!this.activa),
      exhaustMap(() => this.refrescarMensajes())
    ).subscribe();

    timer(30000, 30000).pipe(takeUntil(this.destroy$)).subscribe(() => this.ahora = Date.now());
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ───────────────────────── lista ─────────────────────────

  /**
   * Devuelve una promesa que se resuelve al terminar, para que `exhaustMap` espere.
   * La lista va del mensaje más reciente al más viejo (el back ya la manda así), aunque la atienda una persona.
   * Se piden las conversaciones que ya se ven, así «Ver más» no se pierde en el refresco de cada 5 s.
   */
  private cargarLista(): Promise<void> {
    const porPeticion = WhatsappAdminComponent.LISTA_POR_PETICION;
    const cuantas = this.cuantasConversaciones;
    const paginas = Array.from({ length: Math.ceil(cuantas / porPeticion) }, (_, i) => i);
    const peticiones = cuantas <= porPeticion
      ? [this.wa.conversaciones(0, cuantas)]
      : paginas.map(i => this.wa.conversaciones(i, porPeticion));
    return new Promise(resolve => {
      forkJoin(peticiones).subscribe({
        next: resultado => {
          const elementos = resultado.flatMap(r => r.elementos);
          const vistos = new Set<number>();
          const p = {
            elementos: elementos.filter(c => !vistos.has(c.id) && !!vistos.add(c.id)).slice(0, cuantas),
            total: resultado[0]?.total ?? 0
          };
          this.totalConversaciones = p.total;
          this.conversaciones = p.elementos;
          this.cargandoLista = false;
          this.errorLista = null;
          if (this.activa) {
            const fresca = p.elementos.find(c => c.id === this.activa!.id);
            if (fresca) this.activa = fresca;
          }
          resolve();
        },
        error: err => {
          this.cargandoLista = false;
          this.errorLista = this.mensajeDe(err, 'No se pudieron cargar las conversaciones.');
          resolve();
        }
      });
    });
  }

  /** Abre la conversación de ese número; si nunca escribió por WhatsApp se avisa en vez de dejar la pantalla en blanco. */
  private abrirPorTelefono(telefono: string): void {
    this.wa.porTelefono(telefono).subscribe({
      next: c => this.abrir(c),
      error: err => {
        this.errorLista = err?.status === 404
          ? 'Ese cliente todavía no tiene una conversación de WhatsApp en el sistema.'
          : this.mensajeDe(err, 'No se pudo abrir la conversación.');
      }
    });
  }

  get hayMasConversaciones(): boolean {
    return this.conversaciones.length < this.totalConversaciones;
  }

  verMasConversaciones(): void {
    this.cuantasConversaciones += WhatsappAdminComponent.LISTA_INICIAL;
    this.cargarLista();
  }

  reintentarLista(): void {
    this.cargandoLista = true;
    this.errorLista = null;
    this.cargarLista();
  }

  // ───────────────────────── conversación ─────────────────────────

  abrir(c: IConversacionWa): void {
    this.activa = c;
    this.mensajes = [];
    this.hayMasAntiguos = false;
    this.paginaCargada = 0;
    this.texto = '';
    this.plantillaSel = null;
    this.verChatEnMovil = true;
    this.cargandoMensajes = true;

    this.wa.mensajes(c.id, 0, WhatsappAdminComponent.PAGINA).subscribe({
      next: p => {
        // Se ignora si el admin ya abrió otra conversación mientras llegaba esta.
        if (this.activa?.id !== c.id) return;
        this.mensajes = [...p.elementos].reverse();
        this.hayMasAntiguos = p.pagina + 1 < p.totalPaginas;
        this.cargandoMensajes = false;
        this.bajar();
      },
      error: err => {
        this.cargandoMensajes = false;
        this.avisar('No se pudo abrir la conversación', err);
      }
    });
  }

  volverALista(): void {
    this.verChatEnMovil = false;
  }

  /** Trae los mensajes más nuevos y actualiza el estado de los que ya estaban (✓ → ✓✓ → leído). */
  private refrescarMensajes(): Promise<void> {
    const c = this.activa;
    if (!c) return Promise.resolve();
    return new Promise(resolve => {
      this.wa.mensajes(c.id, 0, WhatsappAdminComponent.PAGINA).subscribe({
        next: p => {
          if (this.activa?.id === c.id) this.fusionar([...p.elementos].reverse());
          resolve();
        },
        error: () => resolve()   // refresco de fondo: si falla, se intenta en el siguiente ciclo
      });
    });
  }

  /** Mezcla por id (los nuevos se agregan, los repetidos se actualizan) y respeta dónde va el scroll. */
  private fusionar(nuevos: IMensajeWa[]): void {
    const porId = new Map(this.mensajes.map(m => [m.id, m] as [number, IMensajeWa]));
    const habia = porId.size;
    nuevos.forEach(m => porId.set(m.id, m));
    const unidos = Array.from(porId.values()).sort((a, b) => a.id - b.id);
    const cerca = this.cercaDelFinal();
    this.mensajes = unidos;
    if (unidos.length > habia && cerca) this.bajar();
  }

  cargarAnteriores(): void {
    const c = this.activa;
    if (!c || this.cargandoAntiguos) return;
    this.cargandoAntiguos = true;
    const el = this.contenedor?.nativeElement;
    const alturaAntes = el?.scrollHeight ?? 0;

    this.wa.mensajes(c.id, this.paginaCargada + 1, WhatsappAdminComponent.PAGINA).subscribe({
      next: p => {
        if (this.activa?.id !== c.id) return;
        this.paginaCargada = p.pagina;
        this.hayMasAntiguos = p.pagina + 1 < p.totalPaginas;
        const ids = new Set(this.mensajes.map(m => m.id));
        const viejos = [...p.elementos].reverse().filter(m => !ids.has(m.id));
        this.mensajes = [...viejos, ...this.mensajes];
        this.cargandoAntiguos = false;
        // Sin esto el chat "salta" al principio al agregar arriba y se pierde donde se iba leyendo.
        setTimeout(() => {
          const nuevo = this.contenedor?.nativeElement;
          if (nuevo) nuevo.scrollTop += nuevo.scrollHeight - alturaAntes;
        });
      },
      error: err => {
        this.cargandoAntiguos = false;
        this.avisar('No se pudieron cargar los mensajes anteriores', err);
      }
    });
  }

  // ───────────────────────── ventana de 24 h ─────────────────────────

  /** Con la hora del navegador, para que se cierre sola sin esperar al siguiente refresco. */
  get ventanaAbierta(): boolean {
    const cierre = this.activa?.ventanaCierraEn;
    return !!cierre && Date.parse(cierre) > this.ahora;
  }

  get restante(): string {
    const cierre = this.activa?.ventanaCierraEn;
    if (!cierre) return 'Ventana cerrada';
    const ms = Date.parse(cierre) - this.ahora;
    if (ms <= 0) return 'Ventana cerrada';
    const h = Math.floor(ms / 3_600_000);
    const m = Math.floor((ms % 3_600_000) / 60_000);
    return h > 0 ? `Quedan ${h} h ${m} min` : `Quedan ${Math.max(m, 1)} min`;
  }

  /** Menos de 2 h: se pinta en alerta para que no se les pase el tiempo a media conversación. */
  get ventanaPorCerrar(): boolean {
    const cierre = this.activa?.ventanaCierraEn;
    if (!cierre || !this.ventanaAbierta) return false;
    return Date.parse(cierre) - this.ahora < 7_200_000;
  }

  // ───────────────────────── escribir ─────────────────────────

  get puedeEnviarTexto(): boolean {
    return this.puedeEscribir && this.ventanaAbierta && !this.enviando && this.texto.trim().length > 0;
  }

  enviar(): void {
    const c = this.activa;
    if (!c || !this.puedeEnviarTexto) return;
    const cuerpo = this.texto.trim();
    this.enviando = true;

    this.wa.responder(c.id, cuerpo).subscribe({
      next: m => {
        this.enviando = false;
        this.texto = '';
        this.fusionar([m]);
        this.bajar();
        this.cargarLista();   // para que el contador y la marca de atención cambien ya
      },
      error: err => {
        this.enviando = false;
        // El texto se CONSERVA: si falló, se puede corregir o reintentar sin reescribirlo.
        this.avisar('No se envió el mensaje', err);
        // 409/502: el back ya lo dejó en el historial con su motivo, hay que mostrarlo.
        this.refrescarMensajes();
        this.cargarLista();
      }
    });
  }

  onTecla(ev: KeyboardEvent): void {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      this.enviar();
    }
  }

  // ───────────────────────── quién atiende ─────────────────────────

  tomar(): void {
    this.cambiarEstado(c => this.wa.tomar(c.id), 'No se pudo tomar la conversación');
  }

  devolverAlBot(): void {
    this.cambiarEstado(c => this.wa.devolverAlBot(c.id), 'No se pudo devolver al bot');
  }

  marcarAtendida(): void {
    this.cambiarEstado(c => this.wa.marcarAtendida(c.id), 'No se pudo marcar como atendida');
  }

  private cambiarEstado(
    accion: (c: IConversacionWa) => import('rxjs').Observable<IConversacionWa>,
    errorTitulo: string
  ): void {
    const c = this.activa;
    if (!c || this.trabajando) return;
    this.trabajando = true;
    accion(c).subscribe({
      next: nueva => {
        this.trabajando = false;
        this.reemplazar(nueva);
      },
      error: err => {
        this.trabajando = false;
        this.avisar(errorTitulo, err);
      }
    });
  }

  private reemplazar(nueva: IConversacionWa): void {
    if (this.activa?.id === nueva.id) this.activa = nueva;
    this.conversaciones = this.conversaciones.map(c => c.id === nueva.id ? nueva : c);
  }

  // ───────────────────────── plantillas ─────────────────────────

  /** Las plantillas solo hacen falta con la ventana cerrada; se piden la primera vez que se necesitan. */
  cargarPlantillas(): void {
    if (this.plantillas) return;
    this.wa.plantillas().subscribe({
      next: p => {
        this.plantillas = p;
        this.errorPlantillas = null;
      },
      error: err => this.errorPlantillas = this.mensajeDe(err, 'No se pudieron cargar las plantillas.')
    });
  }

  elegirPlantilla(nombre: string): void {
    this.plantillaSel = this.plantillas?.plantillas.find(p => p.nombre === nombre) ?? null;
    if (!this.plantillaSel) {
      this.parametros = [];
      return;
    }
    // La variable que habla del nombre se llena sola con el primer nombre del cliente.
    const primerNombre = (this.activa?.nombre ?? '').trim().split(/\s+/)[0] ?? '';
    this.parametros = this.plantillaSel.variables.map(v => /nombre/i.test(v) ? primerNombre : '');
  }

  /** El cuerpo con lo que se lleva escrito, para ver cómo le va a llegar al cliente. */
  get vistaPrevia(): string {
    if (!this.plantillaSel) return '';
    return this.plantillaSel.cuerpo.replace(/\{\{(\d+)\}\}/g, (_, n) => {
      const v = this.parametros[Number(n) - 1]?.trim();
      return v ? v : `{{${n}}}`;
    });
  }

  get puedeEnviarPlantilla(): boolean {
    return this.puedeEscribir && !this.enviando && !!this.plantillaSel
        && !!this.plantillas?.puedeEnviarPlantillas
        && this.parametros.every(p => p.trim().length > 0);
  }

  enviarPlantilla(): void {
    const c = this.activa;
    const p = this.plantillaSel;
    if (!c || !p || !this.puedeEnviarPlantilla) return;
    this.enviando = true;

    this.wa.enviarPlantilla(c.id, { nombre: p.nombre, idioma: p.idioma, parametros: this.parametros.map(x => x.trim()) })
      .subscribe({
        next: m => {
          this.enviando = false;
          this.plantillaSel = null;
          this.parametros = [];
          this.fusionar([m]);
          this.bajar();
          this.cargarLista();
        },
        error: err => {
          this.enviando = false;
          this.avisar('No se envió la plantilla', err);
          this.refrescarMensajes();
          this.cargarLista();
        }
      });
  }

  // ───────────────────────── presentación ─────────────────────────

  titulo(c: IConversacionWa): string {
    return (c.nombre && c.nombre.trim()) || this.telefono(c);
  }

  telefono(c: IConversacionWa): string {
    return `+${c.telefono}`;
  }

  inicial(c: IConversacionWa): string {
    return this.titulo(c).replace('+', '').charAt(0).toUpperCase();
  }

  /** Hoy → la hora; otro día → día/mes. */
  fechaLista(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    const hoy = new Date();
    return d.toDateString() === hoy.toDateString()
      ? d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit' });
  }

  hora(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
  }

  /** Separador de día: sale antes del primer mensaje de cada día. */
  separadorDia(i: number): string | null {
    const m = this.mensajes[i];
    const antes = i > 0 ? this.mensajes[i - 1] : null;
    const dia = new Date(m.fecha).toDateString();
    if (antes && new Date(antes.fecha).toDateString() === dia) return null;
    const hoy = new Date();
    const ayer = new Date(hoy.getTime() - 86_400_000);
    if (dia === hoy.toDateString()) return 'Hoy';
    if (dia === ayer.toDateString()) return 'Ayer';
    return new Date(m.fecha).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  /** Lo que se dibuja dentro de la burbuja, según el tipo (las fotos y audios aún no se muestran). */
  contenidoVisible(m: IMensajeWa): string {
    const tipo = m.tipo;
    if (tipo === 'text') return m.contenido ?? '';
    if (tipo === 'template') return `📨 Plantilla ${m.plantilla ?? ''}\n${m.contenido ?? ''}`.trim();
    const etiqueta: Record<string, string> = {
      image: '📷 Foto', audio: '🎤 Audio', video: '🎬 Video', document: '📄 Documento',
      sticker: '🙂 Sticker', location: '📍 Ubicación', contacts: '👤 Contacto',
      // WhatsApp manda «unsupported» cuando el cliente envía algo que no deja leer fuera del celular
      // (encuesta, foto de ver una vez, mensaje editado o borrado…). No se puede recuperar.
      unsupported: '⚠️ WhatsApp no deja ver este mensaje aquí (puede ser una encuesta, una foto de ver una vez o un mensaje borrado). Pídele al cliente que lo mande otra vez como texto o foto normal.'
    };
    const base = etiqueta[tipo] ?? `📎 ${tipo}`;
    // En una imagen enviada, `contenido` es la URL + el pie: se muestra solo el pie.
    const detalle = (m.contenido ?? '').split('\n').filter(x => x && !/^https?:\/\//.test(x)).join('\n');
    return detalle ? `${base}\n${detalle}` : base;
  }

  /** ✓ enviado · ✓✓ entregado · ✓✓ (acento) leído. */
  marca(m: IMensajeWa): string {
    switch (m.estado) {
      case 'ENVIADO': return '✓';
      case 'ENTREGADO': case 'LEIDO': return '✓✓';
      default: return '';
    }
  }

  /** Los que NO salieron al cliente: llevan su motivo debajo. */
  noSalio(m: IMensajeWa): boolean {
    return m.estado === 'FALLIDO' || m.estado === 'BLOQUEADO_VENTANA'
        || m.estado === 'BLOQUEADO_SIN_PAGO' || m.estado === 'PENDIENTE_PLANTILLA';
  }

  etiquetaNoSalio(m: IMensajeWa): string {
    switch (m.estado) {
      case 'FALLIDO': return 'Meta no lo entregó';
      case 'BLOQUEADO_VENTANA': return 'No se envió: fuera de las 24 h';
      case 'BLOQUEADO_SIN_PAGO': return 'No se envió: falta método de pago';
      case 'PENDIENTE_PLANTILLA': return 'Pendiente: pasó la ventana de 24 h';
      default: return '';
    }
  }

  etiquetaOrigen(m: IMensajeWa): string {
    switch (m.origen) {
      case 'BOT': return '🤖 Bot';
      case 'PERSONA': return 'Persona';
      case 'SISTEMA': return 'Sistema';
      default: return '';
    }
  }

  trackConversacion = (_: number, c: IConversacionWa) => c.id;
  trackMensaje = (_: number, m: IMensajeWa) => m.id;

  // ───────────────────────── utilidades ─────────────────────────

  private cercaDelFinal(): boolean {
    const el = this.contenedor?.nativeElement;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight < 90;
  }

  private bajar(): void {
    setTimeout(() => {
      const el = this.contenedor?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  /** El back explica el motivo en `mensaje`; si no hay, se usa el de respaldo. */
  private mensajeDe(err: any, respaldo: string): string {
    return err?.error?.mensaje ?? err?.error?.message ?? respaldo;
  }

  private avisar(titulo: string, err: any): void {
    Swal.fire({
      icon: err?.status === 409 ? 'warning' : 'error',
      title: titulo,
      text: this.mensajeDe(err, 'Intenta de nuevo en un momento.')
    });
  }
}
