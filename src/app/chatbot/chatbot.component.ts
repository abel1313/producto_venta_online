import { AfterViewChecked, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { ChatbotService, IMensajeChat, IChatbotResponse, IChatbotProducto, IChatbotBuscarResponse } from './chatbot.service';
import { NegocioService } from '../negocio/negocio.service';
import { CarritoVarianteService } from '../variante/service/carrito-variante.service';
import { AuthenticateService } from '../auth.service';
import { IVarianteResumen } from '../variante/models/variante.model';
import Swal from 'sweetalert2';

interface IBurbuja {
  rol:             'user' | 'assistant' | 'typing';
  contenido:       string;
  productos?:      IChatbotProducto[];
  hayMas?:         boolean;
  busquedaQuery?:  string;
  busquedaOffset?: number;
  cargandoMas?:    boolean;
}

@Component({
  selector: 'app-chatbot',
  templateUrl: './chatbot.component.html',
  styleUrls: ['./chatbot.component.scss']
})
export class ChatbotComponent implements OnInit, AfterViewChecked, OnDestroy {
  @ViewChild('msgsRef') msgsRef!: ElementRef<HTMLDivElement>;

  minimizado        = true;
  mensajes:         IBurbuja[] = [];
  historial:        IMensajeChat[] = [];

  // Hilo de la conversacion con el bot. Se guarda en el navegador para que al recargar la pagina
  // los mensajes nuevos sigan cayendo en la misma sesion y el dueno los lea juntos, no partidos.
  private static readonly CLAVE_SESION = 'chatbot_sesion_id';
  private sesionId: string | null = null;
  inputTexto        = '';
  cargando          = false;
  imagenesVariante  = new Map<number, string>();

  visorUrl:    string | null = null;
  visorNombre: string | null = null;

  // ── Estado de bloqueo ─────────────────────────────────────────────
  inputBloqueado    = false;
  oculto            = false;
  segundosRestantes = 0;

  // ── Estado del negocio ────────────────────────────────────────────
  negocioCerrado = false;
  whatsappUrl:   string | null = null;
  facebookUrl:   string | null = null;
  instagramUrl:  string | null = null;
  tiktokUrl:     string | null = null;

  // Solo aplica en celular: ahí los 4 botones de contacto viven colapsados detrás de un
  // toggle. Apilados ocupaban una franja fija de ~290px en el borde derecho, encima de
  // todo (z-index 10001), y tapaban justo la orilla donde caen los botones de las cards
  // (Deshab. en tienda/buscar, el escáner de código y "Guardar y publicar" en carga
  // rápida). En escritorio sobra ancho y se siguen viendo los 4 siempre.
  redesAbiertas = false;

  get hayRedes(): boolean {
    return !!(this.whatsappUrl || this.facebookUrl || this.instagramUrl || this.tiktokUrl);
  }

  toggleRedes(): void {
    this.redesAbiertas = !this.redesAbiertas;
  }

  private countdownInterval: any = null;
  private pendingScroll = false;

  constructor(
    private readonly chatbotService: ChatbotService,
    private readonly negocioService: NegocioService,
    readonly carritoService: CarritoVarianteService,
    private readonly authService: AuthenticateService,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.sesionId = this.leerSesionId();

    // La cinta de anuncios pide abrir el chat con una pregunta ya escrita («Quiero saber más de…»).
    // Se deja en la caja sin mandarla: el cliente la revisa y la envía si quiere.
    this.chatbotService.abrirConTexto$.subscribe(texto => {
      if (this.oculto) return;
      if (this.minimizado) this.toggle();
      this.inputTexto = (texto ?? '').slice(0, this.largoMaximoDelMensaje);
      this.pendingScroll = true;
    });

    // ⚠️ getEstado() ya devuelve el objeto desenvuelto (ver negocio.service.ts) -- antes este
    // código hacía `res.data`, un nivel de más, así que `estado` quedaba `undefined` y
    // `estado.abierto` tiraba un TypeError dentro del `next` (que el `error:` del mismo
    // subscribe NO captura). Resultado: negocioCerrado nunca pasaba de `false` y los botones
    // flotantes de WhatsApp/Facebook/Instagram/TikTok jamás se mostraban, sin importar si el
    // negocio estaba realmente cerrado o no.
    this.negocioService.getEstado().subscribe({
      next: (estado) => {
        this.whatsappUrl    = estado.whatsappUrl;
        this.facebookUrl    = estado.facebookUrl;
        this.instagramUrl   = estado.instagramUrl ?? null;
        this.tiktokUrl      = estado.tiktokUrl ?? null;
      },
      error: () => {}
    });

    // El abierto/cerrado sale del estado compartido del servicio, no del getEstado() de arriba:
    // leerlo una sola vez aquí dejaba estos botones como estaban al abrir o cerrar el negocio
    // desde el menú, hasta recargar la página o volver a entrar.
    this.negocioService.abierto$.subscribe(abierto => {
      if (abierto !== null) this.negocioCerrado = !abierto;
    });
  }

  ngAfterViewChecked(): void {
    if (this.pendingScroll) {
      this.scrollBottom();
      this.pendingScroll = false;
    }
  }

  ngOnDestroy(): void {
    if (this.countdownInterval) clearInterval(this.countdownInterval);
  }

  // ── UI ────────────────────────────────────────────────────────────

  toggle(): void {
    if (this.oculto) return;
    this.minimizado = !this.minimizado;
    if (!this.minimizado && this.mensajes.length === 0) {
      this.mensajes.push({
        rol: 'assistant',
        contenido: '¡Hola! 👋 Soy tu asistente virtual. Pregúntame sobre productos, precios y disponibilidad.'
      });
    }
    this.pendingScroll = true;
  }

  // localStorage puede tronar (modo privado, cookies bloqueadas). Si no se puede leer o escribir,
  // la conversacion igual funciona: solo se guarda como una sesion nueva cada vez.
  private leerSesionId(): string | null {
    try { return localStorage.getItem(ChatbotComponent.CLAVE_SESION); } catch { return null; }
  }

  private guardarSesionId(sesionId: string): void {
    this.sesionId = sesionId;
    try { localStorage.setItem(ChatbotComponent.CLAVE_SESION, sesionId); } catch { /* sin persistencia */ }
  }

  // ── Envío ─────────────────────────────────────────────────────────

  /**
   * X17 (QA 2026-12-12): el back rechaza con 400 los mensajes de más de 1000 caracteres
   * (`ChatbotRequest.mensaje`, `@Size(max = 1000)`) y la pantalla decía «No pude conectar», como
   * si se hubiera caído el servidor. Ahora la caja no deja pasar de 1000 y avisa al acercarse.
   */
  readonly largoMaximoDelMensaje = 1000;

  enviar(): void {
    const texto = this.inputTexto.trim();
    if (!texto || this.cargando || this.inputBloqueado) return;

    this.mensajes.push({ rol: 'user', contenido: texto });
    this.inputTexto = '';
    this.cargando   = true;
    this.mensajes.push({ rol: 'typing', contenido: '' });
    this.pendingScroll = true;

    this.chatbotService.enviar(texto, this.historial.slice(-10), this.sesionId).subscribe({
      next: (res: IChatbotResponse) => {
        this.mensajes = this.mensajes.filter(m => m.rol !== 'typing');
        if (res.sesionId) this.guardarSesionId(res.sesionId);
        const burbuja: IBurbuja = {
          rol:             'assistant',
          contenido:       res.respuesta,
          productos:       res.productos,
          hayMas:          res.hayMas,
          busquedaQuery:   res.busquedaQuery,
          busquedaOffset:  res.busquedaOffset
        };
        this.mensajes.push(burbuja);
        this.historial.push({ rol: 'user',      contenido: texto });
        this.historial.push({ rol: 'assistant', contenido: res.respuesta });
        this.cargando      = false;
        this.pendingScroll = true;

        if (res.productos?.length) {
          this.cargarImagenesProductos(res.productos);
        }

        if (res.segundosEspera > 0) {
          this.aplicarCooldown(res.segundosEspera, res.bloqueado);
        }
      },
      error: (err) => {
        this.mensajes = this.mensajes.filter(m => m.rol !== 'typing');
        const mensajeDeError = err?.status === 400
          ? '❌ No pude leer tu mensaje. Revisa que no pase de ' + this.largoMaximoDelMensaje + ' caracteres e intenta de nuevo.'
          : '❌ No pude conectar. Intenta de nuevo.';
        this.mensajes.push({ rol: 'assistant', contenido: mensajeDeError });
        this.cargando      = false;
        this.pendingScroll = true;
      }
    });
  }

  onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      this.enviar();
    }
  }

  // ── Productos ─────────────────────────────────────────────────────

  private cargarImagenesProductos(productos: IChatbotProducto[]): void {
    for (const p of productos) {
      if (!this.imagenesVariante.has(p.varianteId)) {
        this.chatbotService.getImagenVariante(p.varianteId).subscribe(url => {
          if (url) this.imagenesVariante.set(p.varianteId, url);
        });
      }
    }
  }

  verMas(burbuja: IBurbuja): void {
    if (!burbuja.busquedaQuery || burbuja.cargandoMas) return;
    burbuja.cargandoMas = true;
    this.chatbotService.buscar(burbuja.busquedaQuery, burbuja.busquedaOffset ?? 0).subscribe({
      next: (res: IChatbotBuscarResponse) => {
        burbuja.productos      = [...(burbuja.productos ?? []), ...res.productos];
        burbuja.hayMas         = res.hayMas;
        burbuja.busquedaOffset = res.busquedaOffset;
        burbuja.cargandoMas    = false;
        this.pendingScroll     = true;
        this.cargarImagenesProductos(res.productos);
      },
      error: () => { burbuja.cargandoMas = false; }
    });
  }

  agregarAlCarrito(p: IChatbotProducto): void {
    if (!this.authService.getAccessToken()) {
      Swal.fire({
        icon: 'info',
        title: '¡Regístrate para comprar!',
        text: 'Necesitas una cuenta para agregar productos al carrito.',
        confirmButtonText: 'Crear cuenta',
        showCancelButton: true,
        cancelButtonText: 'Cerrar',
      }).then(res => {
        if (res.isConfirmed) this.router.navigate(['/usuarios/registrar']);
      });
      return;
    }
    const variante: IVarianteResumen = {
      id:        p.varianteId,
      marca:     p.marca,
      talla:     p.talla,
      color:     p.color,
      precio:    p.precio,
      // Al cliente el back no le manda la cantidad: tope alto para el carrito (el pedido valida el stock real).
      stock:     p.stock ?? (p.disponible ? 99 : 0),
      imagenUrl: this.imagenesVariante.get(p.varianteId) ?? null
    };
    this.carritoService.agregar(variante);
  }

  /** Código de barras que se acaba de copiar (para mostrar «Copiado ✓» un momento). */
  copiado = '';
  private readonly cachePartes = new Map<string, { texto: string; codigo: boolean; negrita: boolean }[]>();

  /** Parte el texto de una respuesta: los números de 8 a 14 dígitos (códigos de barras) salen aparte, para copiarlos con un clic. */
  partes(contenido: string): { texto: string; codigo: boolean; negrita: boolean }[] {
    const texto = contenido ?? '';
    let partes = this.cachePartes.get(texto);
    if (!partes) {
      partes = this.separarNegritas(texto).flatMap(tramo =>
        tramo.texto.split(/(\b\d{8,14}\b)/).filter(t => t !== '')
          .map(t => ({ texto: t, codigo: /^\d{8,14}$/.test(t), negrita: tramo.negrita })));
      this.cachePartes.set(texto, partes);
    }
    return partes;
  }

  /**
   * QA 2026-12-13 (M8-4): el asistente marca negritas con **así** y en la burbuja se veían los
   * asteriscos. Se parte el texto en tramos normales y en negrita (sin innerHTML: se sigue
   * pintando como texto, así nada de lo que conteste el asistente se vuelve HTML).
   */
  private separarNegritas(texto: string): { texto: string; negrita: boolean }[] {
    return texto.split(/\*\*([^*]+)\*\*/)
      .map((tramo, posicion) => ({ texto: tramo, negrita: posicion % 2 === 1 }))
      .filter(tramo => tramo.texto !== '');
  }

  copiar(codigo: string): void {
    const listo = () => {
      this.copiado = codigo;
      setTimeout(() => { if (this.copiado === codigo) this.copiado = ''; }, 1500);
    };
    const alternativa = () => {
      const area = document.createElement('textarea');
      area.value = codigo;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); listo(); } catch { /* sin permiso: se puede seleccionar a mano */ }
      document.body.removeChild(area);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(codigo).then(listo, alternativa);
    } else {
      alternativa();
    }
  }

  hayDisponible(p: IChatbotProducto): boolean {
    return p.disponible ?? (p.stock ?? 0) > 0;
  }

  quitarDelCarrito(varianteId: number): void {
    this.carritoService.eliminar(varianteId);
  }

  abrirVisor(url: string, nombre: string): void {
    this.visorUrl    = url;
    this.visorNombre = nombre;
  }

  cerrarVisor(): void {
    this.visorUrl    = null;
    this.visorNombre = null;
  }

  // ── Cooldown / bloqueo ────────────────────────────────────────────

  private aplicarCooldown(segundos: number, bloqueado: boolean): void {
    if (this.countdownInterval) clearInterval(this.countdownInterval);
    this.inputBloqueado    = true;
    this.segundosRestantes = segundos;

    if (bloqueado) {
      setTimeout(() => { this.minimizado = true; this.oculto = true; }, 3000);
    }

    this.countdownInterval = setInterval(() => {
      this.segundosRestantes--;
      if (this.segundosRestantes <= 0) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
        this.inputBloqueado    = false;
        this.segundosRestantes = 0;
        if (bloqueado) this.oculto = false;
      }
    }, 1000);
  }

  get labelEspera(): string {
    if (!this.inputBloqueado) return '';
    const min = Math.floor(this.segundosRestantes / 60);
    const seg = this.segundosRestantes % 60;
    return min > 0 ? `⏳ Espera ${min}m ${seg}s` : `⏳ Espera ${seg}s`;
  }

  private scrollBottom(): void {
    try { this.msgsRef.nativeElement.scrollTop = this.msgsRef.nativeElement.scrollHeight; } catch {}
  }
}
