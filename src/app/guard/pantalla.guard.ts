import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivate, Router, UrlTree } from '@angular/router';
import Swal from 'sweetalert2';
import { AuthenticateService } from '../auth.service';

// Reemplaza a AdminGuardGuard en las rutas del catálogo de pantallas (Fase 1 de
// PLAN_PERMISOS_PANTALLAS.md, repo compartido): en vez de preguntar "¿eres ROLE_ADMIN?",
// pregunta "¿el usuario tiene alguna pantalla asignada bajo esta ruta?" -- el JWT ya trae la
// lista de rutas (Submenu.ruta) efectivas (rol + sus excepciones, ver
// UsuarioServiceImpl.submenusEfectivos / AuthController.pantallasEfectivas).
//
// Granularidad: se arma la ruta COMPLETA desde la raíz (pathFromRoot), no solo el segmento de
// esta ActivatedRouteSnapshot -- necesario para poder usar este guard tanto a nivel de módulo
// (ej. "productos", solo llega el segmento "productos") como en una ruta hija específica dentro
// de un módulo ya montado (ej. "usuarios/buscar", donde esta snapshot solo trae "buscar" pero
// pathFromRoot ya incluye "usuarios" por delante). Agregado 2026-08-28 al encontrar que 5 módulos
// (clientes, tienda, usuarios, pedidos, flores) mezclan rutas públicas/de cliente con rutas admin
// dentro del mismo módulo, así que no se les puede poner este guard a nivel de módulo completo
// como a los demás -- hace falta por-ruta, con la ruta compuesta real.
//
// Hoy ROLE_ADMIN tiene TODAS las pantallas sembradas y los demás roles NINGUNA -- así que esto
// se comporta idéntico a AdminGuardGuard mientras no se le asignen pantallas a otro rol desde
// Gestión de roles.
@Injectable({
  providedIn: 'root'
})
export class PantallaGuard implements CanActivate {
  constructor(
    private readonly auth: AuthenticateService,
    private readonly router: Router
  ) {}

  canActivate(route: ActivatedRouteSnapshot): boolean | UrlTree {
    const payload = this.auth.getPayload();
    if (!payload) {
      this.auth.clearAccessToken();
      return this.router.parseUrl('/login');
    }
    if (Date.now() > payload.exp * 1000) {
      this.auth.clearAccessToken();
      return this.router.parseUrl('/login');
    }

    const pantallas: string[] = payload.pantallas || [];
    // Una ruta puede decir con `data: { pantalla: '...' }` qué pantalla del catálogo la cuida, cuando
    // su camino no es igual a la ruta del submenú (ej. una ruta con modo que la cuida otra pantalla).
    const pantallaDeLaRuta: string | undefined = route.data?.['pantalla'];
    const segmento = pantallaDeLaRuta ?? route.pathFromRoot
      .map(r => r.routeConfig?.path)
      .filter((p): p is string => !!p)
      .join('/');
    // QA 2026-12-14 (hueco 1 de Perfiles y menús): puesto en el módulo completo (ej. "productos"),
    // basta con tener CUALQUIER pantalla de abajo ("productos/buscar") para abrir TODAS las demás
    // ("productos/agregar") escribiendo la dirección. Las rutas hijas que son una pantalla del menú
    // ponen `data: { pantallaExacta: true }` y entonces se pide esa pantalla exacta, no el prefijo.
    const exacta = route.data?.['pantallaExacta'] === true;
    const tienePantalla = pantallas.some(p => p === segmento || (!exacta && p.startsWith(segmento + '/')));
    // QA 2026-12-15: una ruta que es un botón dentro de una pantalla (ej. el Detalle de producto)
    // pone `data: { accion: 'ver-detalle' }` y además de la pantalla se pide esa acción, para que
    // escribir la dirección a mano no salte el permiso que esconde el botón.
    const accionDeLaRuta: string | undefined = route.data?.['accion'];
    const accionesDelToken: string[] = payload.pantallasAcciones || [];
    const tieneLaAccion = !accionDeLaRuta || accionesDelToken.includes(`${segmento}:${accionDeLaRuta}`);
    const tieneAcceso = tienePantalla && tieneLaAccion;

    if (tieneAcceso) return true;
    // QA 2026-12-13 (M4-5): antes lo regresaba a la Tienda sin decir por qué.
    Swal.fire({
      toast: true, position: 'top-end', icon: 'info', timer: 3000, showConfirmButton: false,
      title: 'Esa pantalla no está disponible para tu cuenta.'
    });
    return this.router.parseUrl('/tienda/buscar');
  }
}
