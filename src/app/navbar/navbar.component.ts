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
import { RUTAS_QUE_YA_PINTA_EL_MENU, rutaExisteEnLaApp } from '../shared/rutas-de-la-app';

// Grupo de "Otros menús": menús y pantallas dados de alta en Gestión de menús que el menú fijo
// no conoce (falla 1.1.3, 2026-12-14). clave = 'extra-<id del menú>'.
interface GrupoExtraDelMenu {
  clave: string;
  nombre: string;
  icono: string | null;
  pantallas: IPantallaDelMenu[];
}

// Mapeo ruta → grupo del accordion, para que la sección de la ruta activa se
// recuerde entre navegaciones en vez de cerrarse siempre (ver comentario en
// ngOnInit). Cada entrada es el routerLink tal cual aparece en el template.
//
// Reorganizado 2026-08-25 (ver PROPUESTA_REORGANIZACION_MENU.md) — "lugares-entrega" ya no
// vive duplicado en 2 grupos (antes Inventario y Flores con 'flores/zonas' aparte); "Clientes"
// salió de Analítica a un link propio, ya no es parte de ningún accordion.
const GROUP_ROUTES: { group: string; paths: string[] }[] = [
  { group: 'catalogo',   paths: ['productos/buscar', 'productos/grupos-precio', 'productos/campanas', 'productos/fletes', 'productos/agregar', 'tienda/venta', 'carga-imagenes', 'tienda/cargar-excel', 'palabras-clave'] },
  { group: 'envios',     paths: ['lugares-entrega', 'entregas-zona'] },
  { group: 'pedidos',    paths: ['pedidos/mis-pedidos', 'pedidos/historial-mp'] },
  { group: 'ventas',     paths: ['tienda/venta-directa', 'abonos', 'gastos/buscar'] },
  { group: 'reportes',   paths: ['dashboard', 'reportes', 'reportes/corte-caja'] },
  { group: 'rifas',      paths: ['rifas/agregar', 'rifas/mes', 'rifas/buscar', 'rifas/boletos'] },
  { group: 'flores',     paths: ['flores/ramos', 'flores/configurar', 'flores/catalogos', 'flores/entregas', 'flores/ramos-admin', 'flores/frases'] },
  { group: 'marketing',  paths: ['promociones', 'admin/promociones', 'admin/cinta', 'admin/facebook', 'admin/hashtags'] },
  { group: 'sistema',    paths: ['usuarios/buscar', 'admin/negocio', 'admin/filtros-defecto', 'admin/reglas-negocio', 'admin/chat', 'admin/whatsapp', 'admin/presentacion', 'admin/diagnostico-imagenes', 'admin/reconciliacion-imagenes', 'admin/cache', 'gestion-menu', 'gestion-menu/roles'] },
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

  // Pantallas efectivas del usuario (rutas de Submenu, ver PLAN_PERMISOS_PANTALLAS.md) --
  // vienen en el claim "pantallas" del JWT (AuthController.pantallasEfectivas). Reemplazan a
  // isAdminUser para decidir qué grupos/ítems del menú se pintan; isAdminUser se conserva solo
  // para los pocos casos que no son "pantallas" (el botón de abrir/cerrar negocio, ocultar Chat
  // cuando ya está "Chat en vivo" en Sistema, el carrito del footer).
  private pantallas: string[] = [];

  countCarritoVariante = 0;

  // Menús y pantallas que da el back y que el menú fijo no pinta (falla 1.1.3, 2026-12-14).
  gruposExtra: GrupoExtraDelMenu[] = [];
  pantallasExtraSueltas: IPantallaDelMenu[] = [];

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
      this.pantallas = this.auth.getPayload()?.pantallas ?? [];
      if (this.isAdminUser && this.negocioAbierto === null) this.cargarEstadoNegocio();
      this.cargarMenusExtra();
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

  // Ruta (sin querystring, sin "/" inicial) → nombre del grupo del accordion al
  // que pertenece, o null si la ruta no vive dentro de ningún grupo (ej. Tienda,
  // Promociones, Favoritos, que son links directos fuera del accordion).
  private computeActiveGroup(url: string): string | null {
    const clean = (url ?? '').split('?')[0].replace(/^\//, '');
    const candidatos = GROUP_ROUTES
      .flatMap(g => g.paths.map(path => ({ group: g.group, path })))
      .sort((a, b) => b.path.length - a.path.length);
    const hit = candidatos.find(c => clean === c.path || clean.startsWith(c.path + '/'));
    if (hit) return hit.group;
    const grupoExtra = this.gruposExtra.find(g => g.pantallas.some(p => clean === p.ruta || clean.startsWith(p.ruta + '/')));
    return grupoExtra?.clave ?? null;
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

  // ── Pantallas (permisos) ──────────────────────────────────────────
  // ¿El usuario tiene esta ruta puntual (item suelto dentro de un grupo mixto,
  // ej. "pedidos/historial-mp")?
  /** El Escáner del celular lo ve quien tiene sesión y puede escanear códigos (administrador, o la acción «escanear-codigo» de alguna pantalla). */

  get puedeEscanerCelular(): boolean {
    if (this.isAnonymous) return false;
    return this.authService.isAdminService
      || ['productos/agregar', 'productos/buscar', 'carga-imagenes'].some(ruta => this.authService.tieneAccion(ruta, 'escanear-codigo'));
  }

  tienePantalla(ruta: string): boolean {
    return this.pantallas.includes(ruta);
  }

  // ¿El usuario tiene AL MENOS UNA de las pantallas del grupo? Controla si el
  // acordeón completo se pinta. Usa el mismo GROUP_ROUTES que ya recordaba qué
  // grupo abrir según la ruta activa.
  grupoVisible(grupoId: string): boolean {
    const grupo = GROUP_ROUTES.find(g => g.group === grupoId);
    if (!grupo) return false;
    return grupo.paths.some(p => this.pantallas.includes(p));
  }

  // Para el subconjunto admin DENTRO de un grupo mixto (Flores eternas, Marketing) -- no se
  // puede usar grupoVisible() ahí porque esos grupos también tienen items públicos en el mismo
  // GROUP_ROUTES; una lista aparte evita que tener el item público "preste" acceso al admin.
  tieneAlguna(rutas: string[]): boolean {
    return rutas.some(r => this.pantallas.includes(r));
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

  // ── Otros menús (falla 1.1.3 de QA, 2026-12-14) ──────────────────────────
  // Pide al back las pantallas que ve esta persona y se queda con las que el menú fijo no
  // pinta y que sí existen en la app. Sin sesión no hay nada que pedir.
  private cargarMenusExtra(): void {
    if (this.isAnonymous) {
      this.gruposExtra = [];
      this.pantallasExtraSueltas = [];
      return;
    }
    this.usuarioService.miMenu().subscribe({
      next: pantallasQueVe => this.armarMenusExtra(pantallasQueVe),
      error: () => { this.gruposExtra = []; this.pantallasExtraSueltas = []; }
    });
  }

  private armarMenusExtra(pantallasQueVe: IPantallaDelMenu[]): void {
    const pantallasNuevas = pantallasQueVe.filter(pantalla =>
      !RUTAS_QUE_YA_PINTA_EL_MENU.has(pantalla.ruta) && rutaExisteEnLaApp(this.router.config, pantalla.ruta));
    const gruposPorMenu = new Map<number, GrupoExtraDelMenu>();
    for (const pantalla of pantallasNuevas.filter(p => p.grupoId !== null)) {
      const grupoId = pantalla.grupoId as number;
      if (!gruposPorMenu.has(grupoId)) {
        gruposPorMenu.set(grupoId, { clave: 'extra-' + grupoId, nombre: pantalla.grupo ?? 'Otros', icono: pantalla.grupoIcono, pantallas: [] });
      }
      gruposPorMenu.get(grupoId)!.pantallas.push(pantalla);
    }
    this.gruposExtra = [...gruposPorMenu.values()];
    this.pantallasExtraSueltas = pantallasNuevas.filter(p => p.grupoId === null);
    this.activeGroup = this.computeActiveGroup(this.router.url);
  }
}
