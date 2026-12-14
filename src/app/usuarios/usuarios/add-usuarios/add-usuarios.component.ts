
import { AfterViewInit, Component, ElementRef, Input, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { AccederService } from 'src/app/login/acceder.service';
import { passwordFuerte, passwordsIguales, sinSoloEspacios, PATRON_USUARIO_SIN_SIGNOS, PATRON_CORREO_CON_DOMINIO } from 'src/app/validador/validador';
import Swal from 'sweetalert2';
import { IUsuarioDto } from '../models/usuario.dto';
import { AuthService } from 'src/app/auth/auth.service';
import { UsuarioService, IExcepcionSubmenu } from 'src/app/shared/usuario.service';
import { SesionService } from 'src/app/shared/sesion.service';
import { PresentacionService, IImagenPresentacionV2Dto } from 'src/app/presentacion/presentacion.service';
import { MenuAdminService } from 'src/app/menu-admin/service/menu.service';
import { IMenu, ISubmenu } from 'src/app/menu-admin/models/menu.model';
import { ThemeService } from 'src/app/services/theme/theme.service';
import { NegocioService, IContactosPublicos } from 'src/app/negocio/negocio.service';

import { escaparHtml } from 'src/app/shared/escapar-html.util';
interface GrupoSubmenusExcepcion {
  menu: IMenu | null;
  submenus: ISubmenu[];
}

type EstadoExcepcion = 'ninguno' | 'suma' | 'quita';

@Component({
  selector: 'app-add-usuarios',
  templateUrl: './add-usuarios.component.html',
  styleUrls: ['./add-usuarios.component.scss']
})
export class AddUsuariosComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input() textoCard: string = 'Registrar usuario';
  @Input() updateUser: IUsuarioDto = {
    email: '',
    enabled: false,
    rol: '',
    username: '',
  }
  emailOriginal        = '';
  codigoPendiente      = false;
  correoNuevoPendiente = '';
  cooldownReenvio      = 0;
  private cooldownTimer: any = null;
  imagenesV2: IImagenPresentacionV2Dto[] = [];
  roles: { id: number; nombreRol: string }[] = [];

  // ── Excepciones de pantalla individuales (encima del rol) ──────────────────────────────
  gruposExcepciones: GrupoSubmenusExcepcion[] = [];
  excepciones: IExcepcionSubmenu[] = [];
  cargandoExcepciones = false;
  guardandoExcepcionSubmenuId: number | null = null;
  // ✏️ Editar por persona (2026-12-14): mismas 3 posiciones que las de Ver, pero para Editar.
  excepcionesEditar: IExcepcionSubmenu[] = [];
  guardandoEditarSubmenuId: number | null = null;
  grupoExcepcionAbierto: number | 'sin-grupo' | null = null;
  private readonly FALLBACK = [
    './../../../assets/imagenes/imagene1.jpeg',
    './../../../assets/imagenes/imagen2.jpeg',
    './../../../assets/imagenes/imagene3.jpeg',
  ];
  /** Lugares (1, 2 o 3) cuya imagen de la API no cargó: muestran la de respaldo (H-01). */
  private readonly lugaresConImagenRota = new Set<number>();

  imgSrc(orden: number): string {
    const img = this.imagenesV2.find(i => i.orden === orden && i.activo);
    if (img && !this.lugaresConImagenRota.has(orden)) return this.presentacion.getImagenUrlV2(img);
    return this.FALLBACK[orden - 1];
  }

  alFallarImagen(orden: number): void {
    this.lugaresConImagenRota.add(orden);
  }
  imgDesc(orden: number): string {
    return this.imagenesV2.find(i => i.orden === orden)?.descripcion ?? '';
  }

  // ── Fondo animado (malla técnica WebGL) — solo modo oscuro, mismo shader que el login
  // (login-form.component.ts) -- pedido del usuario 2026-09-08: "así debe estar el registrar"
  // refiriéndose al fondo del login, no solo al color plano que ya se había igualado antes.
  @ViewChild('particlesCanvas') particlesCanvas?: ElementRef<HTMLCanvasElement>;
  isDark$ = this.themeService.isDark$;
  private animId: number | null = null;
  private resizeHandler?: () => void;
  private themeSub?: Subscription;
  private gl: WebGLRenderingContext | null = null;
  private uTimeLoc: WebGLUniformLocation | null = null;
  private uResLoc: WebGLUniformLocation | null = null;

  private static readonly MESH_VERTEX_SRC = `
    attribute vec2 pos;
    varying vec2 v_texCoord;
    void main() {
      v_texCoord = pos * 0.5 + 0.5;
      gl_Position = vec4(pos, 0.0, 1.0);
    }
  `;

  private static readonly MESH_FRAGMENT_SRC = `
    precision highp float;
    uniform float u_time;
    uniform vec2 u_resolution;
    varying vec2 v_texCoord;

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      vec2 uv = v_texCoord;
      float scale = 8.0;
      vec2 grid_uv = uv * scale;
      vec2 id = floor(grid_uv);
      vec2 gv = fract(grid_uv) - 0.5;

      float m = 0.0;
      for (float y = -1.0; y <= 1.0; y++) {
        for (float x = -1.0; x <= 1.0; x++) {
          vec2 offs = vec2(x, y);
          vec2 p_id = id + offs;
          vec2 p1 = offs + sin(u_time * 0.5 + hash(p_id) * 6.28) * 0.4;
          vec2 p2 = vec2(0.0) + sin(u_time * 0.5 + hash(id) * 6.28) * 0.4;
          vec2 pa = gv - p1;
          vec2 ba = p2 - p1;
          float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          float distLine = length(pa - ba * h);
          m += smoothstep(0.02, 0.0, distLine) * 0.5 * (1.0 - h);
        }
      }

      vec3 color = vec3(0.0, 0.47, 1.0) * m;
      color += vec3(0.0, 0.1, 0.2) * (1.0 - length(uv - 0.5));
      gl_FragColor = vec4(color, 1.0);
    }
  `;

  constructor(
    private readonly fb:                   FormBuilder,
    public  readonly auth:                 AccederService,
    private readonly router:               Router,
    public  readonly authService:          AuthService,
    private readonly usuario:              UsuarioService,
    private readonly presentacion:         PresentacionService,
    private readonly sesion:               SesionService,
    private readonly menuAdmin:            MenuAdminService,
    private readonly themeService:         ThemeService,
    private readonly negocioService:       NegocioService
  ) { }

  formRegistro = this.fb.group({
    userName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8), passwordFuerte]],
    confirmPassword: ['', Validators.required],
    aceptoPrivacidad: [false, Validators.requiredTrue],
    aceptoTerminos: [false, Validators.requiredTrue],
    enabled: true,
    rol: '',
    rolId: [null as number | null]
  }, { validators: passwordsIguales });



  // Ubicacion del local para la miniatura del mapa -- el mismo bloque que el login. Solo en el
  // registro publico: cuando un admin entra aqui a ACTUALIZAR a otro usuario no pinta nada.
  contactos: IContactosPublicos | null = null;

  ngOnInit(): void {
    if (!this.esActualizar) {
      this.agregarValidacionesDelRegistro();
      this.negocioService.getContactosPublicos().subscribe({
        next: c => { this.contactos = c; },
        error: () => {}
      });
    }

    this.presentacion.getImagenesPorTipoV2('REGISTRO').subscribe({
      next: (imgs: IImagenPresentacionV2Dto[]) => { this.imagenesV2 = imgs; },
      error: () => {}
    });

    if (this.textoCard == 'Actualizar usuario') {
      this.emailOriginal = this.updateUser.email;
      this.formRegistro.patchValue({
        userName: this.updateUser.username,
        email: this.updateUser.email,
        enabled: this.updateUser.enabled,
        rol: this.updateUser.rol
      });

      this.formRegistro.get('password')?.clearValidators();
      this.formRegistro.get('confirmPassword')?.clearValidators();
      this.formRegistro.get('password')?.updateValueAndValidity({ emitEvent: false });
      this.formRegistro.get('confirmPassword')?.updateValueAndValidity({ emitEvent: false });

      // El aviso de privacidad solo se pide en el autoregistro -- aquí es el admin editando a
      // otro usuario, no tiene sentido pedirle que "acepte" en su nombre.
      this.formRegistro.get('aceptoPrivacidad')?.clearValidators();
      this.formRegistro.get('aceptoPrivacidad')?.updateValueAndValidity({ emitEvent: false });
      this.formRegistro.get('aceptoTerminos')?.clearValidators();
      this.formRegistro.get('aceptoTerminos')?.updateValueAndValidity({ emitEvent: false });

      this.formRegistro.get('password')?.valueChanges.subscribe(() => this.togglePasswordValidators());
      this.formRegistro.get('confirmPassword')?.valueChanges.subscribe(() => this.togglePasswordValidators());

      // El selector de rol necesita el catálogo real de roles -- una vez cargado, se
      // preselecciona el que coincide con el nombre que ya trae updateUser.rol (el back solo
      // expone el nombre, no el id, en el listado de usuarios).
      this.usuario.getRoles().subscribe({
        next: roles => {
          this.roles = roles;
          const actual = roles.find(r => r.nombreRol === this.updateUser.rol);
          if (actual) this.formRegistro.patchValue({ rolId: actual.id });
        },
        error: () => {}
      });

      if (this.updateUser.id) this.cargarExcepciones(this.updateUser.id);

      // Verificar si hay cambio de correo pendiente en el backend
      if (this.updateUser.id) {
        this.usuario.cambioCorreoPendienteAdmin(this.updateUser.id).subscribe({
          next: (res: any) => {
            const data = res?.data ?? res;
            if (data?.pendiente === true && data?.correoPendiente) {
              this.codigoPendiente      = true;
              this.correoNuevoPendiente = data.correoPendiente;
              // El campo se queda mostrando el correo ACTUAL (this.emailOriginal), no el
              // pendiente sin verificar — el banner de abajo es quien comunica a qué correo
              // va a cambiar. Evita que el campo "aparente" ya tener el correo nuevo guardado.
            }
          },
          error: () => { /* sin cambio pendiente — ignorar */ }
        });
      }
    }
  }

  private togglePasswordValidators() {
  const passwordControl = this.formRegistro.get('password');
  const confirmPasswordControl = this.formRegistro.get('confirmPassword');

  const passwordValue = passwordControl?.value;
  const confirmValue = confirmPasswordControl?.value;

  if (passwordValue || confirmValue) {
    // Si alguno tiene valor → aplicar validadores
    passwordControl?.setValidators([Validators.required, Validators.minLength(8), passwordFuerte]);
    confirmPasswordControl?.setValidators([Validators.required]);
  } else {
    // Si ambos están vacíos → quitar validadores
    passwordControl?.clearValidators();
    confirmPasswordControl?.clearValidators();
  }

  passwordControl?.updateValueAndValidity({ emitEvent: false });
  confirmPasswordControl?.updateValueAndValidity({ emitEvent: false });
}

  registrarUsuario() {
    if(this.textoCard == 'Actualizar usuario'){
      this.updateUserDto();
    }else{
      this.darAltaUser();
    }
  }


  darAltaUser(){
    if (this.formRegistro.valid) {
      const { userName, email, password, aceptoPrivacidad, aceptoTerminos } = this.formRegistro.value;
      const usrName: string = userName ?? '';
      this.auth.registrar({ userName: usrName, email, password, aceptoPrivacidad: aceptoPrivacidad ?? false,
                            aceptoTerminos: aceptoTerminos ?? false }).subscribe({
        next: (registrado) => {
          if (registrado != null) {
            this.formRegistro.reset();
            // Enviar código de verificación automáticamente y redirigir
            // ⚠️ `codigoEnviado: true` solo en `next` -- si el envío falla, verificar-correo debe
            // reintentar y mostrar el error real, no asumir que ya hay un código válido esperando.
            const pwd: string = password ?? '';
            this.auth.enviarCodigoVerificacionUsuario(usrName).subscribe({
              next:  () => this.router.navigate(['/login/verificar-correo'], { queryParams: { u: usrName }, state: { codigoEnviado: true, password: pwd } }),
              error: () => this.router.navigate(['/login/verificar-correo'], { queryParams: { u: usrName }, state: { password: pwd } })
            });
          } else {
            Swal.fire({ icon: 'error', title: 'Error', text: 'Ocurrió un error al registrarse.' });
          }
        },
        error: (err) => {
          Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? err?.error?.message ?? 'Ocurrió un error al registrarse.' });
        }
      });
    }
  }

  updateUserDto() {
    const { userName, email, password, enabled, rol } = this.formRegistro.value;


      this.updateUser.username = userName || '';
      this.updateUser.email = email || '',
      this.updateUser.enabled = enabled || false,
      this.updateUser.rol = rol || '',
      this.updateUser.password = password || '';

    this.usuario.restablecerContra(this.updateUser, this.updateUser.id || 0).subscribe(registrado => {
      if (registrado != null) {
        this.formRegistro.reset();
        Swal.fire({
          title: `Se restablecio la contrasena de ${escaparHtml(userName)}`,
          icon: "success",
          draggable: true
        }).then(() => this.router.navigate(['/login']));
      } else {
        Swal.fire({
          icon: "error",
          title: "Error",
          text: "Ocurrio un error al registrarse"
        });
      }
    },
      errr => {
        Swal.fire({
          icon: "error",
          title: "Error",
          text: "Ocurrio un error al registrarse"
        });
      });
  }

  restablecerContra() {
    const { userName, email, password } = this.formRegistro.value;
    this.updateUser.password = `${userName}123`;
    this.usuario.restablecerContra(this.updateUser, this.updateUser.id || 0).subscribe(registrado => {
      if (registrado != null) {
        this.formRegistro.reset();
        Swal.fire({
          title: `Se restablecio la contrasena de ${escaparHtml(userName)}`,
          icon: "success",
          draggable: true
        }).then(() => this.router.navigate(['/login']));
      } else {
        Swal.fire({
          icon: "error",
          title: "Error",
          text: "Ocurrio un error al registrarse"
        });
      }
    },
      errr => {
        Swal.fire({
          icon: "error",
          title: "Error",
          text: "Ocurrio un error al registrarse"
        });
      });
  }

  /**
   * Mismas reglas que `RegistroRequest` en el back, para que el error salga al escribir y no
   * hasta mandar (QA 2026-12-12: R-04, R-09, B2.4, H-03, X13). Solo en el registro público: al
   * actualizar un usuario que ya existe no se exigen, para no trabar cuentas viejas.
   */
  private agregarValidacionesDelRegistro(): void {
    const campoUsuario = this.formRegistro.get('userName');
    campoUsuario?.setValidators([
      Validators.required,
      Validators.minLength(3),
      Validators.maxLength(100),
      sinSoloEspacios,
      Validators.pattern(PATRON_USUARIO_SIN_SIGNOS)
    ]);
    campoUsuario?.updateValueAndValidity({ emitEvent: false });

    const campoCorreo = this.formRegistro.get('email');
    campoCorreo?.setValidators([
      Validators.required,
      Validators.email,
      Validators.maxLength(150),
      Validators.pattern(PATRON_CORREO_CON_DOMINIO)
    ]);
    campoCorreo?.updateValueAndValidity({ emitEvent: false });
  }

  irAlLogin() {
    this.router.navigate(['/login']);
  }

  /**
   * Resetea la contraseña de un usuario y muestra la temporal para que el admin se la pase.
   *
   * ⚠️ **Caso propio:** si el admin se resetea a sí mismo, el back invalida su token **al
   * instante** (refuerzo 2026-08-16 — antes le quedaban 15 minutos de gracia), así que su
   * siguiente clic caería en un 401 y lo sacaría al login sin entender por qué. Aquí se le avisa
   * antes y se le cierra la sesión a propósito después de enseñarle la contraseña temporal.
   */
  resetearPasswordAdmin(): void {
    if (!this.updateUser.id) return;
    const esMiPropiaCuenta = this.updateUser.id === this.authService.userIdValue;
    Swal.fire({
      title: `¿Resetear contraseña de ${escaparHtml(this.updateUser.username)}?`,
      text: esMiPropiaCuenta
        ? 'Es tu propia cuenta: se cerrará tu sesión y tendrás que entrar de nuevo con la contraseña temporal.'
        : 'Se generará una contraseña temporal que deberás compartir con el usuario.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, resetear',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#d97706'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.usuario.resetearPassword(this.updateUser.id!).subscribe({
        next: (res: any) => {
          const nuevaPass: string = res?.data ?? '—';
          Swal.fire({
            icon: 'success',
            title: 'Contraseña reseteada',
            html: `
              <p>La contraseña temporal de <strong>${escaparHtml(this.updateUser.username)}</strong> es:</p>
              <div style="font-size:1.7rem;font-weight:800;letter-spacing:5px;
                          padding:12px 16px;background:rgba(0,0,0,0.06);
                          border-radius:10px;margin:10px 0;font-family:monospace">
                ${nuevaPass}
              </div>
              <p style="font-size:0.82rem;color:#64748b">
                ${esMiPropiaCuenta
                  ? 'Anótala: la vas a necesitar para volver a entrar, y te la va a pedir cambiar.'
                  : 'Dásela al usuario. Deberá cambiarla en su siguiente inicio de sesión.'}
              </p>
            `,
            confirmButtonText: 'Entendido'
          }).then(() => {
            // La sesión ya está muerta del lado del back; se cierra aquí de forma controlada en
            // vez de dejar que el admin choque con un 401 en su siguiente clic.
            if (esMiPropiaCuenta) this.sesion.cerrarSesionLocal();
          });
        },
        error: (err: any) => {
          Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo resetear la contraseña.' });
        }
      });
    });
  }

  verificarCorreoAdmin(): void {
    this.auth.enviarCodigoVerificacionUsuario(this.updateUser.username).subscribe({
      next:  () => this.mostrarSwalCodigoAdmin(),
      error: () => this.mostrarSwalCodigoAdmin()
    });
  }

  private mostrarSwalCodigoAdmin(): void {
    Swal.fire({
      title: `Verificar correo — ${escaparHtml(this.updateUser.username)}`,
      html: `
        <p style="margin-bottom:10px;font-size:0.88rem">
          Se envió un código al correo de <strong>${this.updateUser.username}</strong>.<br>
          Pídele que te dicte el código de 6 dígitos.
        </p>
        <input id="swal-codigo-admin" type="text" inputmode="numeric" maxlength="6"
               placeholder="123456"
               style="width:150px;text-align:center;font-size:1.4rem;letter-spacing:6px;
                      padding:8px 12px;border:2px solid var(--brand-1);border-radius:8px;
                      outline:none;font-family:monospace">
      `,
      confirmButtonText: 'Verificar',
      showCancelButton: true,
      cancelButtonText: 'Cancelar',
      preConfirm: async () => {
        const codigo = (document.getElementById('swal-codigo-admin') as HTMLInputElement)?.value ?? '';
        if (codigo.length !== 6) {
          Swal.showValidationMessage('Ingresa los 6 dígitos del código');
          return false;
        }
        try {
          await this.auth.verificarCorreoUsuario(this.updateUser.username, codigo).toPromise();
          return true;
        } catch (err: any) {
          const raw = err?.error;
          const msg = (typeof raw === 'string' ? raw : raw?.mensaje ?? raw?.message) ?? 'Código incorrecto o expirado.';
          Swal.showValidationMessage(msg);
          return false;
        }
      }
    }).then(result => {
      if (!result.isConfirmed) return;
      Swal.fire({ icon: 'success', title: '¡Correo verificado!', text: `El correo de ${this.updateUser.username} fue verificado correctamente.` });
    });
  }

  onEmailBlur(): void {
    if (!this.updateUser.id || !this.authService.isAdminService || this.textoCard !== 'Actualizar usuario') return;
    const nuevoEmail = this.formRegistro.get('email')?.value ?? '';
    if (!nuevoEmail || nuevoEmail === this.emailOriginal) return;
    const id = this.updateUser.id;
    this.usuario.solicitarCambioCorreoAdmin(id, nuevoEmail).subscribe({
      next: () => {
        this.codigoPendiente      = true;
        this.correoNuevoPendiente = nuevoEmail;
        // El campo vuelve a mostrar el correo actual — el nuevo (sin verificar) solo se
        // comunica vía el banner de "código pendiente", no como valor del campo.
        this.formRegistro.get('email')?.setValue(this.emailOriginal);
        this.iniciarCooldown();
        this.mostrarSwalCambioCorreo(nuevoEmail, id);
      },
      error: (err: any) => {
        const raw = err?.error;
        const msg = (typeof raw === 'string' ? raw : raw?.mensaje ?? raw?.message) ?? 'No se pudo enviar el código de verificación.';
        Swal.fire({ icon: 'error', title: 'Error', text: msg });
      }
    });
  }

  reingresarCodigoCambioCorreo(): void {
    this.mostrarSwalCambioCorreo(this.correoNuevoPendiente, this.updateUser.id!);
  }

  cancelarCambioCorreo(): void {
    this.formRegistro.get('email')?.setValue(this.emailOriginal);
    this.codigoPendiente      = false;
    this.correoNuevoPendiente = '';
    this.cooldownReenvio      = 0;
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
  }

  reenviarCodigoCambioCorreo(): void {
    if (this.cooldownReenvio > 0 || !this.updateUser.id) return;
    this.usuario.solicitarCambioCorreoAdmin(this.updateUser.id, this.correoNuevoPendiente).subscribe({
      next: () => {
        this.iniciarCooldown();
        Swal.fire({ icon: 'success', title: 'Código reenviado', text: `Se envió un nuevo código a ${this.correoNuevoPendiente}`, timer: 2500, showConfirmButton: false });
      },
      error: (err: any) => {
        const raw = err?.error;
        const msg = (typeof raw === 'string' ? raw : raw?.mensaje ?? raw?.message) ?? 'No se pudo reenviar el código.';
        Swal.fire({ icon: 'error', title: 'Error', text: msg });
      }
    });
  }

  private iniciarCooldown(): void {
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    this.cooldownReenvio = 60;
    this.cooldownTimer = setInterval(() => {
      this.cooldownReenvio--;
      if (this.cooldownReenvio <= 0) {
        this.cooldownReenvio = 0;
        clearInterval(this.cooldownTimer);
        this.cooldownTimer = null;
      }
    }, 1000);
  }

  ngAfterViewInit(): void {
    if (this.esActualizar) return; // fondo animado solo en el registro publico (split-page)
    this.themeSub = this.themeService.isDark$.subscribe(dark => {
      if (dark) {
        // esperar el tick del *ngIf para que el <canvas> ya exista en el DOM
        setTimeout(() => this.iniciarParticulas());
      } else {
        this.detenerParticulas();
      }
    });
  }

  ngOnDestroy(): void {
    if (this.cooldownTimer) clearInterval(this.cooldownTimer);
    this.detenerParticulas();
    this.themeSub?.unsubscribe();
  }

  private iniciarParticulas(): void {
    const canvas = this.particlesCanvas?.nativeElement;
    if (!canvas) return;
    const gl = canvas.getContext('webgl');
    if (!gl) return; // sin soporte WebGL — se queda sin fondo animado, no rompe el registro
    this.gl = gl;

    const compilar = (type: number, src: string): WebGLShader | null => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.warn('[registro-bg] error compilando shader:', gl.getShaderInfoLog(shader));
        return null;
      }
      return shader;
    };

    const program = gl.createProgram();
    if (!program) return;
    const vs = compilar(gl.VERTEX_SHADER, AddUsuariosComponent.MESH_VERTEX_SRC);
    const fs = compilar(gl.FRAGMENT_SHADER, AddUsuariosComponent.MESH_FRAGMENT_SRC);
    if (!vs || !fs) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[registro-bg] error enlazando el programa WebGL:', gl.getProgramInfoLog(program));
      return;
    }
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, 'pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    this.uTimeLoc = gl.getUniformLocation(program, 'u_time');
    this.uResLoc  = gl.getUniformLocation(program, 'u_resolution');

    const resize = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    resize();
    this.resizeHandler = resize;
    window.addEventListener('resize', this.resizeHandler);

    const render = (t: number) => {
      if (!this.gl) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1f(this.uTimeLoc, t * 0.001);
      gl.uniform2f(this.uResLoc, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.animId = requestAnimationFrame(render);
    };
    this.animId = requestAnimationFrame(render);
  }

  private detenerParticulas(): void {
    if (this.animId !== null) {
      cancelAnimationFrame(this.animId);
      this.animId = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = undefined;
    }
    this.gl = null;
  }

  private mostrarSwalCambioCorreo(correoNuevo: string, id: number): void {
    Swal.fire({
      title: `Verificar nuevo correo — ${escaparHtml(this.updateUser.username)}`,
      html: `
        <p style="margin-bottom:10px;font-size:0.88rem">
          Se envió un código a <strong>${correoNuevo}</strong>.<br>
          Pídele al usuario que te dicte los 6 dígitos.
        </p>
        <input id="swal-codigo-cambio" type="text" inputmode="numeric" maxlength="6"
               placeholder="123456"
               style="width:150px;text-align:center;font-size:1.4rem;letter-spacing:6px;
                      padding:8px 12px;border:2px solid var(--brand-1);border-radius:8px;
                      outline:none;font-family:monospace">
      `,
      confirmButtonText: 'Verificar y guardar',
      showCancelButton: true,
      cancelButtonText: 'Verificar después',
      preConfirm: async () => {
        const codigo = (document.getElementById('swal-codigo-cambio') as HTMLInputElement)?.value ?? '';
        if (codigo.length !== 6) {
          Swal.showValidationMessage('Ingresa los 6 dígitos del código');
          return false;
        }
        try {
          await this.usuario.confirmarCambioCorreoAdmin(id, codigo).toPromise();
          return true;
        } catch (err: any) {
          const raw = err?.error;
          const msg = (typeof raw === 'string' ? raw : raw?.mensaje ?? raw?.message) ?? 'Código incorrecto o expirado.';
          Swal.showValidationMessage(msg);
          return false;
        }
      }
    }).then(result => {
      if (!result.isConfirmed) return;
      this.emailOriginal            = correoNuevo;
      this.updateUser.email         = correoNuevo;
      this.formRegistro.get('email')?.setValue(correoNuevo);
      this.codigoPendiente          = false;
      this.correoNuevoPendiente     = '';
      this.cooldownReenvio          = 0;
      Swal.fire({ icon: 'success', title: '¡Correo actualizado!', text: `El correo de ${this.updateUser.username} fue cambiado y verificado.`, timer: 2500, showConfirmButton: false });
    });
  }

  // El campo enabled se guarda vía updateUsuario (ya funcionaba). El rol se guarda aparte, con
  // el endpoint real PUT /{usuarioId}/rol/{rolId} -- antes este botón mandaba "rol" como texto
  // suelto a updateUsuario, que ni siquiera lee ese campo, así que nunca cambiaba nada.
  guardarPermisos(): void {
    const { enabled, rolId } = this.formRegistro.value;
    const id = this.updateUser.id || 0;
    const body = { ...this.updateUser, enabled: enabled ?? false };

    this.usuario.restablecerContra(body, id).subscribe({
      next: () => {
        this.updateUser.enabled = body.enabled;
        if (!rolId) {
          Swal.fire({ icon: 'success', title: 'Estado guardado', timer: 1600, showConfirmButton: false });
          return;
        }
        this.usuario.cambiarRol(id, rolId).subscribe({
          next: (res: any) => {
            this.updateUser.rol = res?.rol ?? this.roles.find(r => r.id === rolId)?.nombreRol ?? this.updateUser.rol;
            Swal.fire({ icon: 'success', title: 'Permisos guardados', text: `Estado y rol de ${this.updateUser.username} actualizados.`, timer: 2000, showConfirmButton: false });
          },
          error: (err: any) => {
            Swal.fire({ icon: 'error', title: 'Se guardó el estado, pero no el rol', text: err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo cambiar el rol.' });
          }
        });
      },
      error: (err: any) => {
        Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo guardar.' });
      }
    });
  }

  showPassword        = false;
  showConfirmPassword = false;

  // Este componente se reusa para "Registrar" (autoservicio, público) y "Actualizar usuario"
  // (admin, editando a otro) -- el botón Volver homologado necesita distinguir a dónde cae de
  // respaldo si no hay una pantalla anterior real en el historial.
  get esActualizar(): boolean { return this.textoCard === 'Actualizar usuario'; }

  get pwd(): string { return this.formRegistro.get('password')?.value || ''; }
  get reqMayuscula(): boolean { return /[A-Z]/.test(this.pwd); }
  get reqMinuscula(): boolean { return /[a-z]/.test(this.pwd); }
  get reqNumero(): boolean { return /[0-9]/.test(this.pwd); }
  get reqEspecial(): boolean { return /[!@#$%^&*()\-_=+\[\]{};:'",.<>?\/\\|`~]/.test(this.pwd); }
  get reqLongitud(): boolean { return this.pwd.length >= 8; }
  get pwdStrength(): number {
    return [this.reqLongitud, this.reqMayuscula, this.reqMinuscula, this.reqNumero, this.reqEspecial].filter(r => r).length;
  }
  get pwdStrengthLevel(): string {
    if (this.pwdStrength <= 2) return 'weak';
    if (this.pwdStrength === 3) return 'medium';
    return 'strong';
  }

  // ── Excepciones de pantalla individuales (PLAN_PERMISOS_PANTALLAS.md sección 3) ────────
  // Encima de lo que ya da el rol del usuario: "suma" = le da una pantalla que su rol NO tiene;
  // "quita" = le quita una que su rol SÍ tiene. Solo para ESTE usuario, sin tocar el rol.

  private cargarExcepciones(usuarioId: number): void {
    this.cargandoExcepciones = true;
    this.menuAdmin.getMenus().subscribe(menus => {
      this.menuAdmin.getSubmenus().subscribe(submenus => {
        const ordenados = [...menus].sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
        const grupos: GrupoSubmenusExcepcion[] = ordenados.map(menu => ({
          menu,
          submenus: submenus
            .filter(s => s.menu?.id === menu.id)
            .sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999))
        }));
        const sinGrupo = submenus
          .filter(s => !s.menu)
          .sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
        if (sinGrupo.length > 0) grupos.push({ menu: null, submenus: sinGrupo });
        this.gruposExcepciones = grupos;

        this.usuario.listarExcepcionesSubmenu(usuarioId).subscribe({
          next: excepciones => { this.excepciones = excepciones; this.cargandoExcepciones = false; },
          error: () => { this.cargandoExcepciones = false; }
        });
        this.cargarExcepcionesEditar(usuarioId);
      });
    });
  }

  toggleGrupoExcepcion(g: GrupoSubmenusExcepcion): void {
    const clave = g.menu ? g.menu.id : 'sin-grupo';
    this.grupoExcepcionAbierto = this.grupoExcepcionAbierto === clave ? null : clave;
  }

  grupoExcepcionEstaAbierto(g: GrupoSubmenusExcepcion): boolean {
    return this.grupoExcepcionAbierto === (g.menu ? g.menu.id : 'sin-grupo');
  }

  contarExcepcionesGrupo(g: GrupoSubmenusExcepcion): number {
    const idsConExcepcion = new Set([...this.excepciones, ...this.excepcionesEditar].map(e => e.submenu.id));
    return g.submenus.filter(s => idsConExcepcion.has(s.id)).length;
  }

  estadoExcepcion(submenu: ISubmenu): EstadoExcepcion {
    const e = this.excepciones.find(ex => ex.submenu.id === submenu.id);
    if (!e) return 'ninguno';
    return e.concedido ? 'suma' : 'quita';
  }

  // Clic = ciclo de 3 estados: sin excepción -> "+ dar acceso" -> "- quitar acceso" -> sin excepción.
  ciclarExcepcion(submenu: ISubmenu): void {
    if (!this.updateUser.id) return;
    const usuarioId = this.updateUser.id;
    const estado = this.estadoExcepcion(submenu);
    this.guardandoExcepcionSubmenuId = submenu.id;

    const op$: Observable<unknown> = estado === 'ninguno'
      ? this.usuario.agregarExcepcionSubmenu(usuarioId, submenu.id, true)
      : estado === 'suma'
        ? this.usuario.agregarExcepcionSubmenu(usuarioId, submenu.id, false)
        : this.usuario.quitarExcepcionSubmenu(usuarioId, submenu.id);

    op$.subscribe({
      next: () => {
        this.guardandoExcepcionSubmenuId = null;
        this.cargarExcepciones(usuarioId);
      },
      error: (err: any) => {
        this.guardandoExcepcionSubmenuId = null;
        Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo actualizar la excepción.' });
      }
    });
  }

  // ── ✏️ Editar por persona (2026-12-14, falla 1.3.4 de QA) ──────────────────────────────
  // Encima de lo que su perfil deja editar: "suma" = puede editar esa pantalla aunque su perfil
  // no lo dé; "quita" = ya no puede editarla aunque su perfil sí. Solo cuenta en pantallas que ve.

  private cargarExcepcionesEditar(usuarioId: number): void {
    this.usuario.listarExcepcionesEditar(usuarioId).subscribe({
      next: excepcionesDeEditar => { this.excepcionesEditar = excepcionesDeEditar; },
      error: () => { this.excepcionesEditar = []; }
    });
  }

  estadoEditar(submenu: ISubmenu): EstadoExcepcion {
    const excepcionDeEditar = this.excepcionesEditar.find(ex => ex.submenu.id === submenu.id);
    if (!excepcionDeEditar) return 'ninguno';
    return excepcionDeEditar.concedido ? 'suma' : 'quita';
  }

  // Clic = ciclo de 3 estados: según su perfil -> "puede editar" -> "no puede editar" -> según su perfil.
  ciclarEditar(submenu: ISubmenu): void {
    if (!this.updateUser.id) return;
    const usuarioId = this.updateUser.id;
    const estado = this.estadoEditar(submenu);
    this.guardandoEditarSubmenuId = submenu.id;

    const cambioDeEditar$: Observable<unknown> = estado === 'ninguno'
      ? this.usuario.agregarExcepcionEditar(usuarioId, submenu.id, true)
      : estado === 'suma'
        ? this.usuario.agregarExcepcionEditar(usuarioId, submenu.id, false)
        : this.usuario.quitarExcepcionEditar(usuarioId, submenu.id);

    cambioDeEditar$.subscribe({
      next: () => {
        this.guardandoEditarSubmenuId = null;
        this.cargarExcepcionesEditar(usuarioId);
      },
      error: (err: any) => {
        this.guardandoEditarSubmenuId = null;
        Swal.fire({ icon: 'error', title: 'Error', text: err?.error?.mensaje ?? err?.error?.message ?? 'No se pudo cambiar el permiso de editar.' });
      }
    });
  }
}
