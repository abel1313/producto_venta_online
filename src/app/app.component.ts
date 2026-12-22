
import { renovarAccessToken } from './token/refresh-token';
import { Component, OnInit } from '@angular/core';
import { ViewChild, AfterViewInit } from '@angular/core';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { BrowserQRCodeReader } from '@zxing/browser';
import { DomSanitizer } from '@angular/platform-browser';
import { HttpClient } from '@angular/common/http';
import { AuthenticateService } from './auth.service';
import { environment } from 'src/environments/environment';
import { ITokenData } from './login/models/ITokenData.model';
import { AuthService } from './auth/auth.service';
import { ThemeService } from './services/theme/theme.service';
import { TemaService } from './services/tema/tema.service';
import { NavigationEnd, NavigationError, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { DatosLegalesService, telefonoLegible } from './legal/datos-legales.service';
import { fijarDatosNegocioTicket, fijarTextosDelTicket } from './shared/ticket.util';
import { ReglasNegocioService } from './services/reglas-negocio/reglas-negocio.service';
import { tap } from 'rxjs/operators';
import { seSeleccionaTodoAlEnfocar } from './shared/seleccionar-al-enfocar.util';




const RUTAS_SIN_DISENO = ['/login', '/usuarios/registrar'];

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit, AfterViewInit {
  readonly anio = new Date().getFullYear();
  readonly telefonoLegible = telefonoLegible;
  /** Contacto del pie de página (LFPC 76 bis III). Público: no necesita sesión. */
  readonly datosLegales$ = this.datosLegalesService.obtener().pipe(tap(d => fijarDatosNegocioTicket(d)));
  imageUrl: string | undefined;
  private readonly urlRefresh: string = `${environment.api_Url}/v1/auth/refresh`;
  resultadoCodigo: string = '';
  constructor(private sanitizer: DomSanitizer,
              private readonly http: HttpClient,
              private readonly auth: AuthenticateService,
              private readonly roles: AuthService,
              private readonly themeService: ThemeService,
              private readonly temaService: TemaService,
              private readonly router: Router,
              private readonly datosLegalesService: DatosLegalesService,
              private readonly reglasNegocio: ReglasNegocioService,
  ) {
    // Textos del pie del ticket («⚙️ Reglas del negocio»); si el back no responde quedan los de siempre.
    this.reglasNegocio.publicas$.subscribe(reglas => fijarTextosDelTicket(reglas.textoGraciasTicket, reglas.textoGarantiaTicket));
    this.themeService.init(); // aplica la clase al body antes de pintar la vista
    this.temaService.init(); // trae la personalización guardada y la aplica

    // Login y Registro se quedan con su diseño de siempre, sea cual sea el diseño elegido en
    // Personalización: body.sin-diseno apaga la capa de tema-jade.scss y fija los colores de
    // fábrica (ver el bloque body.sin-diseno en styles.scss).
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      const ruta = (e as NavigationEnd).urlAfterRedirects.split(/[?#]/)[0];
      document.body.classList.toggle('sin-diseno', RUTAS_SIN_DISENO.some(r => ruta === r || ruta.startsWith(r + '/')));
    });

    // Después de un despliegue, una pestaña que ya estaba abierta sigue pidiendo los archivos de la versión anterior (ya no existen): al abrir una
    // pantalla que se carga bajo demanda (ej. Campañas) la navegación falla y el menú «no hace nada» hasta recargar. Aquí se recarga sola, una vez.
    this.router.events.pipe(filter(e => e instanceof NavigationError)).subscribe(e => {
      const err = (e as NavigationError).error;
      const msg = String(err?.message ?? err ?? '');
      if (!/Loading chunk|ChunkLoadError|dynamically imported module|Importing a module script failed/i.test(msg)) return;
      try {
        if (sessionStorage.getItem('recarga.chunk') === (e as NavigationError).url) return;   // ya se intentó con esta ruta: no hacer bucle
        sessionStorage.setItem('recarga.chunk', (e as NavigationError).url);
      } catch { /* sin almacenamiento: se recarga igual una vez por navegación */ }
      window.location.assign((e as NavigationError).url);
    });

    // Select-on-focus global para TODOS los inputs de precio/monto/cantidad
    // (type="number") y, desde 2026-12-15, para todos los buscadores (ver
    // shared/seleccionar-al-enfocar.util.ts). Antes, al dar clic en un campo con "0", el cursor se
    // posicionaba pero no seleccionaba nada — había que borrar el 0 a mano o "atinarle"
    // exacto para escribir encima. Con esto, el valor completo queda seleccionado al
    // enfocar, así que escribir directo lo reemplaza. Un solo listener global (no un
    // directive por input) porque el pedido explícito fue "para todos los montos" —
    // tocar cada template de precio/cantidad de la app sería un cambio de docenas de
    // archivos para el mismo comportamiento.
    //
    // ⚠️ El `focusin` por sí solo NO alcanza cuando se llega con CLIC, que es el caso normal.
    // La secuencia del navegador es: mousedown → focusin (seleccionamos todo) → mouseup, y ese
    // mouseup coloca el cursor y **borra la selección** que acabábamos de hacer. Resultado: con
    // Tab funcionaba, con clic seguía apareciendo el "0" y había que borrarlo a mano.
    // Por eso además se cancela ese primer mouseup (ver abajo).
    let recienEnfocado: HTMLInputElement | null = null;
    let arrastreDesde: { x: number; y: number } | null = null;

    document.addEventListener('focusin', (event: Event) => {
      const target = event.target;
      if (seSeleccionaTodoAlEnfocar(target)) {
        recienEnfocado = target;
        // setTimeout(0): en algunos navegadores (sobre todo móvil) el foco nativo
        // todavía no terminó de asentarse cuando dispara 'focusin' — seleccionar en el
        // mismo tick a veces no aplica. Correrlo después del ciclo actual es más fiable.
        setTimeout(() => target.select(), 0);
      }
    }, true);

    document.addEventListener('mousedown', (event: MouseEvent) => {
      arrastreDesde = { x: event.clientX, y: event.clientY };
    }, true);

    document.addEventListener('mouseup', (event: MouseEvent) => {
      if (!recienEnfocado || event.target !== recienEnfocado) { recienEnfocado = null; return; }

      // Si el usuario ARRASTRÓ, quiso seleccionar un pedazo a propósito — se respeta.
      // Solo se cancela el clic simple, que es el que borraría la selección completa.
      const movido = arrastreDesde
        && (Math.abs(event.clientX - arrastreDesde.x) > 3 || Math.abs(event.clientY - arrastreDesde.y) > 3);

      // Solo el PRIMER mouseup tras enfocar: si ya está dentro del campo y vuelve a hacer clic,
      // debe poder colocar el cursor donde quiera, como en cualquier input.
      if (!movido) event.preventDefault();
      recienEnfocado = null;
    }, true);
  }


  sanitizeImage(imageUrl: string) {
    return this.sanitizer.bypassSecurityTrustUrl(imageUrl);
  }
  
  ngOnInit(): void {
    // Testigo de build. Subirle la fecha/letra en CADA deploy que se quiera verificar: si el
    // marcador no cambia, no distingue un build de otro y deja de servir para diagnosticar.
    console.log('[SMOKE-2026-09-10-B] build activo en este navegador');
    renovarAccessToken(this.http)
    .subscribe({
      next: (tokenData: ITokenData) => {
        this.auth.setAccessToken(tokenData.accessToken);
        this.roles.setRolesFromToken(tokenData.accessToken);
      },
      error: () => {
        // Si falla, significa que no hay refresh token válido → pedir login
        this.auth.clearAccessToken();
      }
    });
  }
  ngAfterViewInit() {
    
  }

  async openCamera() {
    const image = await Camera.getPhoto({
      quality: 90,
      allowEditing: false,
      resultType: CameraResultType.Uri,
      source: CameraSource.Camera
    });

    this.imageUrl = image.webPath; // Usa la URL válida en lugar de dataUrl
    this.scanBarcode(this.imageUrl);
  
  }

  async scanBarcode(imageUrl: string | undefined ) {
    if (!imageUrl) {
      console.error('No se proporcionó una URL válida para el escaneo');
      return;
    }

    
    const codeReader = new BrowserQRCodeReader();
    try {
      const result = await codeReader.decodeFromImageUrl(imageUrl);
      this.resultadoCodigo = 'paso '+result.getText();
    } catch (error) {
      this.resultadoCodigo = 'error '+error;
    }
  }
  
  
}
