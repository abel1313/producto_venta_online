import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import Swal from 'sweetalert2';
import { pedirCambioPasswordForzado } from '../cambio-password-forzado';
import { AccederService } from '../acceder.service';
import { AuthenticateService as AuthStorage } from 'src/app/auth.service';
import { AuthService } from 'src/app/auth/auth.service';
import { CarritoVarianteService } from 'src/app/variante/service/carrito-variante.service';
import { CarritoService } from 'src/app/services/carrito/carrito.service';
import { SesionService } from 'src/app/shared/sesion.service';

@Component({
  selector: 'app-verificar-correo',
  templateUrl: './verificar-correo.component.html',
  styleUrls: ['./verificar-correo.component.scss']
})
export class VerificarCorreoComponent implements OnInit, OnDestroy {

  userName    = '';
  codigo      = '';
  verificando = false;
  enviando    = false;
  errorMsg    = '';
  avisoMsg    = '';
  cooldown    = 0;
  /** true cuando ya se pidió un código en esta pestaña (desde el registro, el login o el botón). */
  codigoSolicitado = false;

  private password       = '';
  private cooldownTimer: any;

  constructor(
    private readonly route:          ActivatedRoute,
    private readonly router:         Router,
    private readonly acceder:        AccederService,
    private readonly authStorage:    AuthStorage,
    private readonly authService:    AuthService,
    private readonly carritoVariante: CarritoVarianteService,
    private readonly carritoService:  CarritoService,
    private readonly sesion:          SesionService
  ) {}

  ngOnInit(): void {
    this.userName = this.route.snapshot.queryParamMap.get('u') ?? '';
    if (!this.userName) {
      this.router.navigate(['/login']);
      return;
    }
    // El password viene en el state (en memoria) — lo necesitamos para el auto-login
    // después de verificar. Si no viene (URL directa), el usuario va al login manual.
    this.password = history.state?.password ?? '';

    // ⚠️ `history.state` no es confiable como única fuente de "ya se mandó un código": en
    // móvil, si el navegador descarga la pestaña mientras el usuario revisa su correo (algo
    // muy común) y luego vuelve, Angular arranca de cero y `history.state` se pierde -- esta
    // pantalla, sin avisar, disparaba OTRO código nuevo e invalidaba el que el usuario ya tenía
    // abierto en su bandeja (reportado en QA 2026-09-02: "sigo detenido ahí", código rechazado
    // aunque se veía bien). El respaldo en sessionStorage sí sobrevive a esa restauración de
    // pestaña, porque no depende del state de navegación de Angular/el navegador.
    const yaEnviado = history.state?.codigoEnviado === true || this.yaSeEnvioRecientemente();
    // R-01 (QA 2026-12-12): antes, si no venía del registro ni del login, la pantalla pedía un
    // código sola al abrirse. Cualquiera que abriera /login/verificar-correo?u=<usuario> en
    // pestañas nuevas le mandaba un correo tras otro a esa cuenta. Ahora, si no se pidió
    // código en esta pestaña, se espera a que la persona toque «Enviar código».
    if (yaEnviado) {
      this.codigoSolicitado = true;
      this.marcarEnviado();
      this.iniciarCooldown();
    }
  }

  private claveEnvio(): string {
    return `verif-correo-enviado:${this.userName}`;
  }

  private yaSeEnvioRecientemente(): boolean {
    const ts = Number(sessionStorage.getItem(this.claveEnvio()) ?? 0);
    if (!ts) return false;
    // Mismo margen que el código en el back (15 min) -- pasado eso, ya expiró de todos modos y
    // conviene mandar uno nuevo en vez de dejar al usuario viendo una pantalla muerta.
    return (Date.now() - ts) < 15 * 60 * 1000;
  }

  private marcarEnviado(): void {
    sessionStorage.setItem(this.claveEnvio(), String(Date.now()));
  }

  ngOnDestroy(): void {
    clearInterval(this.cooldownTimer);
  }

  verificar(): void {
    if (!this.codigo || this.codigo.length !== 6 || this.verificando) return;
    this.verificando = true;
    this.errorMsg = '';
    this.acceder.verificarCorreoUsuario(this.userName, this.codigo).subscribe({
      next: () => {
        this.verificando = false;
        sessionStorage.removeItem(this.claveEnvio());
        if (this.password) {
          // Auto-login con las mismas credenciales (spec punto 3e)
          this.acceder.login({ userName: this.userName, password: this.password } as any).subscribe({
            next: (res: any) => {
              const token: string = res?.response?.accessToken ?? res?.accessToken ?? res?.token ?? '';
              const debeCambiar: boolean = res?.debeCambiarPassword ?? false;
              if (token) {
                this.carritoVariante.limpiarAlEntrar();
                this.carritoService.limpiarCarrito();
                this.authStorage.setAccessToken(token);
                this.authService.setRolesFromToken(token);
                if (debeCambiar) {
                  this.forzarCambioPassword(this.password);
                } else {
                  this.router.navigate(['/productos/buscar']);
                }
              } else {
                this.router.navigate(['/login']);
              }
            },
            error: () => this.router.navigate(['/login'])
          });
        } else {
          // Sin password en state (URL directa) — ir al login manual
          Swal.fire({
            icon: 'success',
            title: '¡Correo verificado!',
            text: 'Ya puedes iniciar sesión.',
            confirmButtonText: 'Ir al login'
          }).then(() => this.router.navigate(['/login']));
        }
      },
      error: (err) => {
        this.verificando = false;
        const raw = err?.error;
        this.errorMsg = (typeof raw === 'string' ? raw : raw?.mensaje ?? raw?.message) ?? 'Código inválido o expirado.';
      }
    });
  }

  // forzarNuevo=true por default: así es como lo llama el botón "Reenviar código" -- el usuario
  // lo pidió explícitamente, así que sí o sí manda uno nuevo. ngOnInit pasa false para el envío
  // automático al cargar la pantalla.
  reenviarCodigo(forzarNuevo = true): void {
    if (this.cooldown > 0 || this.enviando) return;
    this.enviando = true;
    this.errorMsg = '';
    this.avisoMsg = '';
    const eraReenvio = this.codigoSolicitado;
    this.acceder.enviarCodigoVerificacionUsuario(this.userName, forzarNuevo).subscribe({
      next:  () => {
        this.enviando = false;
        this.codigoSolicitado = true;
        // R-10: sin este aviso, tocar «Reenviar código» no daba ninguna señal de que algo pasó.
        // El back responde lo mismo exista o no la cuenta, así que el texto no promete nada.
        this.avisoMsg = eraReenvio
          ? 'Si tu cuenta necesita verificarse, te enviamos un código nuevo. El anterior ya no sirve.'
          : 'Si tu cuenta necesita verificarse, te enviamos un código. Revisa también la carpeta de spam.';
        // El código anterior queda inválido en el back al generarse uno nuevo -- si no se
        // limpia aquí, el campo se queda mostrando los dígitos viejos y el usuario los manda
        // sin darse cuenta, viendo "código incorrecto" con un código que a simple vista se ve
        // bien (reportado en QA 2026-09-02: "ya lo reenvié 2 veces y dice que es incorrecto").
        this.codigo = '';
        this.marcarEnviado();
        this.iniciarCooldown();
      },
      error: (err) => {
        this.enviando = false;
        const raw = err?.error;
        const msg: string = (typeof raw === 'string' ? raw : raw?.mensaje ?? raw?.message) ?? '';
        if (err?.status === 429) {
          this.errorMsg = 'Demasiados intentos. Espera antes de solicitar otro código.';
          this.iniciarCooldown();
        } else {
          this.errorMsg = msg || 'No se pudo enviar el código. Intenta de nuevo.';
        }
      }
    });
  }

  private iniciarCooldown(): void {
    this.cooldown = 60;
    clearInterval(this.cooldownTimer);
    this.cooldownTimer = setInterval(() => {
      this.cooldown--;
      if (this.cooldown <= 0) clearInterval(this.cooldownTimer);
    }, 1000);
  }

  private forzarCambioPassword(passwordActual: string): void {
    pedirCambioPasswordForzado(nueva => this.acceder.cambiarPassword(passwordActual, nueva).toPromise().then(() => undefined))
      .then(confirmado => {
        if (!confirmado) return;
        // El back invalida el refresh token al cambiar la contraseña — hay que volver a entrar.
        this.sesion.cerrarSesionLocal();
        Swal.fire({
          icon: 'success',
          title: '¡Contraseña actualizada!',
          text: 'Vuelve a iniciar sesión con tu nueva contraseña.'
        });
      });
  }

  /**
   * R-02 (QA 2026-12-12): el filtro de teclas no frena lo que se pega ni algunos teclados de
   * celular (mandan la tecla como «Unidentified»), y un código con letras gastaba uno de los 5
   * intentos. Aquí se deja solo lo que sean dígitos, hasta 6.
   */
  alCambiarCodigo(textoEscrito: string): void {
    this.codigo = (textoEscrito ?? '').replace(/\D/g, '').slice(0, 6);
  }

  soloNumeros(e: KeyboardEvent): void {
    if (!/^\d$/.test(e.key) && !['Backspace', 'Delete', 'Tab', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
    }
  }
}
