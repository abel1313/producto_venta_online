import { IconService } from './../Icon/icon.service';
import { Component, OnInit } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { AuthenticateService } from '../auth.service';
import { AccederService } from '../login/acceder.service';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs/operators';
import { CarritoService } from '../services/carrito/carrito.service';
import { CarritoVarianteService } from '../variante/service/carrito-variante.service';
import { ThemeService } from '../services/theme/theme.service';
import { SesionService } from '../shared/sesion.service';
import { NegocioService } from '../negocio/negocio.service';
import Swal from 'sweetalert2';
import { IPantallaDelMenu, UsuarioService } from '../shared/usuario.service';
import { rutaExisteEnLaApp } from '../shared/rutas-de-la-app';

// El menú izquierdo sale de la base (2026-12-22, pedido del dueño: que todo el menú sea configurable
// en Gestión de menús). Grupos, nombres, iconos, orden y quién ve cada pantalla los da el back
// (mi-menu con sesión, menu-lateral/sin-sesion sin ella); aquí solo se acomodan y se pintan.
// Un grupo con una sola pantalla visible se pinta como enlace directo (ej. "Mis pedidos" del cliente).
interface GrupoDelMenu {
  tipo: 'grupo';
  clave: string;
  nombre: string;
  icono: string | null;
  lugar: number;
  pantallas: IPantallaDelMenu[];
}

interface PantallaSueltaDelMenu {
  tipo: 'pantalla';
  lugar: number;
  pantalla: IPantallaDelMenu;
}

type ElementoDelMenu = GrupoDelMenu | PantallaSueltaDelMenu;

// Copia del último menú que dio el back, por persona: se pinta mientras llega el nuevo y si el back
// no contesta, para que el menú no se quede vacío.
const CLAVE_DEL_MENU_GUARDADO = 'menu.lateral.';

// Menú de emergencia si el back no contesta y no hay copia guardada.
const MENU_SIN_RESPUESTA_SIN_SESION: IPantallaDelMenu[] = [
  { nombre: 'Inicio', ruta: 'home', icono: '🏠', orden: 1, grupoId: null, grupo: null, grupoIcono: null, grupoOrden: null },
  { nombre: 'Login', ruta: 'login', icono: '🔑', orden: 33, grupoId: null, grupo: null, grupoIcono: null, grupoOrden: null },
];
const MENU_SIN_RESPUESTA_CON_SESION: IPantallaDelMenu[] = [
  { nombre: 'Inicio', ruta: 'home', icono: '🏠', orden: 1, grupoId: null, grupo: null, grupoIcono: null, grupoOrden: null },
  { nombre: 'Tienda', ruta: 'tienda/buscar', icono: '🛍️', orden: 2, grupoId: null, grupo: null, grupoIcono: null, grupoOrden: null },
];

@Component({
  selector: 'app-navbar',
  templateUrl: './navbar.component.html',
  styleUrls: ['./navbar.component.scss']
})
export class NavbarComponent implements OnInit {
  roles: string[] = [];
  isAdminUser = false;
  usuario = '';

  countCarritoVariante = 0;

  // Lo que se pinta en el menú, ya acomodado (grupos y pantallas sueltas en un solo orden).
  elementosDelMenu: ElementoDelMenu[] = [];
  // Rutas que tienen otra pantalla debajo (ej. "reportes" y "reportes/corte-caja"): esas se marcan
  // como activas solo si la ruta es exacta, para no prender dos a la vez.
  private rutasConPantallasDebajo = new Set<string>();

  // Sidebar state
  isExpanded = false;
  openGroup: string | null = null;
  isMobileOpen = false;

  // Grupo del accordion que corresponde a la ruta actual — se recalcula en cada
  // navegación y es lo que "recuerda" la sección activa (ver onMouseEnter/Leave).
  private activeGroup: string | null = null;

  constructor(
    private readonly authService: AuthService,
    private readonly auth: AuthenticateService,
    private readonly acceder: AccederService,
    public readonly iconService: IconService,
    private readonly router: Router,
    public readonly serviceCarrito: CarritoService,
    private readonly carritoVariante: CarritoVarianteService,
    public readonly themeService: ThemeService,
    private readonly sesion: SesionService,
    private readonly negocioService: NegocioService,
    private readonly usuarioService: UsuarioService,
  ) { }

  // ── Abrir/cerrar negocio (acceso rápido desde el menú) ───────────────
  // Reusa los mismos endpoints ya conectados en Admin > Negocio & Contactos
  // (GET /v1/negocio/estado, POST /v1/negocio/abrir|cerrar) — esto es solo un
  // atajo de un clic desde el menú principal, no reemplaza esa pantalla.
  negocioAbierto: boolean | null = null;
  activandoNegocio = false;

  ngOnInit(): void {
    this.authService.userRoles$.subscribe(roles => {
      this.roles = roles;
      this.isAdminUser = roles.includes('ROLE_ADMIN');
      if (this.isAdminUser && this.negocioAbierto === null) this.cargarEstadoNegocio();
      this.cargarMenu();
    });
    this.authService.userName$.subscribe(user => { this.usuario = user; });

    this.carritoVariante.carrito$.subscribe(items => {
      const v = items.reduce((s, i) => s + i.cantidad, 0);
      const p = this.carritoVariante.obtenerPromos().reduce((s, pr) => s + pr.cantidadCombos, 0);
      this.countCarritoVariante = v + p;
    });
    this.carritoVariante.promos$.subscribe(() => {
      const v = this.carritoVariante.obtener().reduce((s, i) => s + i.cantidad, 0);
      const p = this.carritoVariante.obtenerPromos().reduce((s, pr) => s + pr.cantidadCombos, 0);
      this.countCarritoVariante = v + p;
    });

    // Solo el carrito: antes cualquier cambio del almacén en otra pestaña limpiaba el carrito, y esa limpieza
    // escribía en el almacén y avisaba de vuelta, así que dos pestañas abiertas se avisaban sin fin y una se congelaba (2026-12-22).
    window.addEventListener('storage', (cambioEnOtraPestana: StorageEvent) => {
      const esDelCarrito = cambioEnOtraPestana.key === 'carritoDetalle' || cambioEnOtraPestana.key === null;
      if (esDelCarrito) {
        this.serviceCarrito.validarCarrito();
      }
    });

    // La sección del menú que corresponde a la ruta activa se "recuerda": al
    // navegar a /pedidos/mis-pedidos, por ejemplo, el grupo "Pedidos" queda
    // marcado como el que se debe mostrar abierto la próxima vez que se
    // expanda el sidebar (hover en desktop, tap en móvil) — no se resetea a
    // cerrado en cada navegación como antes. Cambiar a otra sección reemplaza
    // cuál es la "activa" (un solo grupo abierto a la vez, igual que antes).
    this.activeGroup = this.computeActiveGroup(this.router.url);
    this.openGroup = this.activeGroup;
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      this.activeGroup = this.computeActiveGroup((e as NavigationEnd).urlAfterRedirects);
      // Solo re-sincroniza si el sidebar no está con un grupo abierto manualmente
      // a media navegación (ej. el usuario está explorando otra sección con el
      // mouse encima sin haber hecho clic en un link) — en la práctica, como
      // cada click de subitem navega, esto simplemente sigue a la ruta activa.
      this.openGroup = this.activeGroup;
    });
  }

  // Ruta (sin querystring, sin "/" inicial) → clave del grupo del menú donde vive, o null si la
  // ruta es una pantalla suelta o no está en el menú.
  private computeActiveGroup(url: string): string | null {
    const rutaLimpia = (url ?? '').split('?')[0].replace(/^\//, '');
    const candidatos = this.elementosDelMenu
      .filter((elemento): elemento is GrupoDelMenu => elemento.tipo === 'grupo')
      .flatMap(grupo => grupo.pantallas.map(pantalla => ({ clave: grupo.clave, ruta: pantalla.ruta })))
      .sort((a, b) => b.ruta.length - a.ruta.length);
    const coincidencia = candidatos.find(c => rutaLimpia === c.ruta || rutaLimpia.startsWith(c.ruta + '/'));
    return coincidencia?.clave ?? null;
  }

  hasRole(...allowedRoles: string[]): boolean {
    return allowedRoles.some(role => this.roles.includes(role));
  }

  get isAnonymous(): boolean {
    return !this.roles || this.roles.length === 0;
  }

  get username(): string { return this.usuario; }

  // ── Sidebar expand/collapse (desktop hover) ────────────────────────
  onMouseEnter(): void {
    this.isExpanded = true;
    // Al expandir, siempre vuelve a mostrar la sección de la ruta activa —
    // no lo que haya quedado manualmente abierto en un hover anterior.
    this.openGroup = this.activeGroup;
  }

  onMouseLeave(): void {
    this.isExpanded = false;
    // Ya no se resetea a null: se recuerda la sección activa para la próxima
    // vez que se expanda el sidebar, en vez de perderla cada vez.
    this.openGroup = this.activeGroup;
  }

  // ── Pantallas del menú ────────────────────────────────────────────
  activaSoloExacta(ruta: string): boolean {
    return this.rutasConPantallasDebajo.has(ruta);
  }

  // ── Accordion ──────────────────────────────────────────────────────
  toggleGroup(name: string): void {
    if (!this.isExpanded && !this.isMobileOpen) {
      this.isExpanded = true;
    }
    this.openGroup = this.openGroup === name ? null : name;
  }

  // ── Mobile ─────────────────────────────────────────────────────────
  toggleMobile(): void { this.isMobileOpen = !this.isMobileOpen; }

  closeMobile(): void {
    this.isMobileOpen = false;
    this.openGroup = this.activeGroup;
  }

  // ── Auth ───────────────────────────────────────────────────────────
  logout(): void {
    this.acceder.logout().subscribe({
      complete: () => this.limpiarSesionLocal(),
      error: () => this.limpiarSesionLocal(),
    });
  }

  private limpiarSesionLocal(): void {
    // El borrado en sí vive en SesionService — mismo código que usan las 4 pantallas de
    // cambio de contraseña, para que no se separen con el tiempo. Aquí solo queda lo que es
    // propio del sidebar (su estado visual).
    this.roles = [];
    this.usuario = '';
    this.countCarritoVariante = 0;
    this.closeMobile();
    this.sesion.cerrarSesionLocal();
  }

  // ── Carrito ────────────────────────────────────────────────────────
  verCarritoVariante(): void { this.router.navigate(['/tienda/carrito']); }
  regresarProducto(): void { this.router.navigate(['/tienda/buscar']); }

  // Limpia el carrito que el botón "Carrito" del footer muestra (variantes +
  // promos). NO toca el carrito viejo de productos: ese se limpia desde
  // /productos/detalle-productos, su propia pantalla.
  limpiarCarrito(): void {
    this.carritoVariante.limpiar();
  }

  // ── Tema claro/oscuro ──────────────────────────────────────────────
  toggleTheme(): void { this.themeService.toggle(); }

  // ── Abrir/cerrar negocio (acceso rápido) ─────────────────────────────
  private cargarEstadoNegocio(): void {
    this.negocioService.getEstado().subscribe({
      next: (res: any) => { this.negocioAbierto = (res?.data ?? res)?.abierto ?? null; },
      error: () => {}
    });
  }

  // Abre o cierra el negocio con la hora de apertura/cierre YA configurada en
  // Admin > Negocio & Contactos — este botón no toca esa configuración, solo
  // activa/desactiva "abierto" con un clic, sin tener que ir a esa pantalla.
  // Antes abría o cerraba con un solo clic y se podía tocar sin querer (hallazgo QA 2026-12-21):
  // ahora pregunta primero y solo cambia el estado si se confirma.
  async toggleNegocioRapido(): Promise<void> {
    if (this.activandoNegocio || this.negocioAbierto === null) return;
    if (!(await this.confirmarCambioDeNegocio())) return;
    this.cambiarEstadoNegocio();
  }

  private async confirmarCambioDeNegocio(): Promise<boolean> {
    const vaACerrar = this.negocioAbierto === true;
    const respuesta = await Swal.fire({
      icon: 'question',
      title: vaACerrar ? '¿Cerrar el negocio?' : '¿Abrir el negocio?',
      text: vaACerrar
        ? 'La tienda se mostrará como cerrada a los clientes hasta que la vuelvas a abrir.'
        : 'La tienda se mostrará como abierta a los clientes con el horario ya configurado.',
      showCancelButton: true,
      confirmButtonText: vaACerrar ? 'Sí, cerrar' : 'Sí, abrir',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
      focusCancel: true
    });
    return respuesta.isConfirmed;
  }

  private cambiarEstadoNegocio(): void {
    if (this.activandoNegocio || this.negocioAbierto === null) return;
    this.activandoNegocio = true;
    const accion$ = this.negocioAbierto ? this.negocioService.cerrar() : this.negocioService.abrir();
    accion$.subscribe({
      next: () => {
        this.negocioAbierto = !this.negocioAbierto;
        this.activandoNegocio = false;
        Swal.fire({
          icon: 'success',
          title: this.negocioAbierto ? '¡Negocio abierto!' : 'Negocio cerrado',
          timer: 1400,
          showConfirmButton: false
        });
      },
      error: (err) => {
        this.activandoNegocio = false;
        Swal.fire({
          icon: 'error',
          title: 'No se pudo cambiar el estado',
          text: err?.error?.mensaje ?? err?.error?.message ?? 'Inténtalo de nuevo.'
        });
      }
    });
  }

  // ── Menú desde la base (2026-12-22) ──────────────────────────────────────
  // Pinta primero la última copia guardada (si hay) y luego la respuesta del back.
  private cargarMenu(): void {
    const claveGuardada = CLAVE_DEL_MENU_GUARDADO + (this.isAnonymous ? 'sin-sesion' : (this.auth.getPayload()?.sub ?? 'con-sesion'));
    const menuGuardado = this.leerMenuGuardado(claveGuardada);
    if (menuGuardado) this.armarMenu(menuGuardado);
    const menuDelBack$ = this.isAnonymous ? this.usuarioService.menuSinSesion() : this.usuarioService.miMenu();
    menuDelBack$.subscribe({
      next: pantallasDelMenu => {
        this.armarMenu(pantallasDelMenu);
        this.guardarMenu(claveGuardada, pantallasDelMenu);
      },
      error: () => {
        if (!menuGuardado) this.armarMenu(this.isAnonymous ? MENU_SIN_RESPUESTA_SIN_SESION : MENU_SIN_RESPUESTA_CON_SESION);
      }
    });
  }

  private leerMenuGuardado(claveGuardada: string): IPantallaDelMenu[] | null {
    try {
      const textoGuardado = localStorage.getItem(claveGuardada);
      const menuGuardado = textoGuardado ? JSON.parse(textoGuardado) : null;
      return Array.isArray(menuGuardado) ? menuGuardado : null;
    } catch {
      return null;
    }
  }

  private guardarMenu(claveGuardada: string, pantallasDelMenu: IPantallaDelMenu[]): void {
    try { localStorage.setItem(claveGuardada, JSON.stringify(pantallasDelMenu)); } catch { /* sin almacenamiento */ }
  }

  // Junta las pantallas en sus grupos y acomoda grupos y sueltas en un solo orden. Se saltan las
  // rutas que la app no tiene (una pantalla dada de alta solo en la base no abriría nada).
  private armarMenu(pantallasDelMenu: IPantallaDelMenu[]): void {
    const pantallasQueExisten = pantallasDelMenu.filter(pantalla => rutaExisteEnLaApp(this.router.config, pantalla.ruta));
    const gruposPorId = new Map<number, GrupoDelMenu>();
    const elementos: ElementoDelMenu[] = [];
    for (const pantalla of pantallasQueExisten) {
      if (pantalla.grupoId === null || pantalla.grupoId === undefined) {
        elementos.push({ tipo: 'pantalla', lugar: pantalla.orden ?? 999, pantalla });
        continue;
      }
      let grupo = gruposPorId.get(pantalla.grupoId);
      if (!grupo) {
        grupo = {
          tipo: 'grupo', clave: 'grupo-' + pantalla.grupoId, nombre: pantalla.grupo ?? 'Otros',
          icono: pantalla.grupoIcono, lugar: pantalla.grupoOrden ?? 999, pantallas: []
        };
        gruposPorId.set(pantalla.grupoId, grupo);
        elementos.push(grupo);
      }
      grupo.pantallas.push(pantalla);
    }
    for (const grupo of gruposPorId.values()) {
      grupo.pantallas.sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
    }
    this.elementosDelMenu = elementos
      .map(elemento => this.grupoDeUnaSolaPantallaComoEnlace(elemento))
      .sort((a, b) => a.lugar - b.lugar);
    const todasLasRutas = pantallasQueExisten.map(pantalla => pantalla.ruta);
    this.rutasConPantallasDebajo = new Set(todasLasRutas.filter(ruta => todasLasRutas.some(otra => otra.startsWith(ruta + '/'))));
    this.activeGroup = this.computeActiveGroup(this.router.url);
    this.openGroup = this.activeGroup;
  }

  private grupoDeUnaSolaPantallaComoEnlace(elemento: ElementoDelMenu): ElementoDelMenu {
    if (elemento.tipo === 'grupo' && elemento.pantallas.length === 1) {
      return { tipo: 'pantalla', lugar: elemento.lugar, pantalla: elemento.pantallas[0] };
    }
    return elemento;
  }
}
