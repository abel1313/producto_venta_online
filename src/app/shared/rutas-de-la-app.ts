import { Routes } from '@angular/router';

// Falla 1.1.3 de QA de Perfiles y menús (2026-12-14): un menú o pantalla nueva dada de alta en
// Gestión de menús nunca salía en el menú izquierdo, porque el menú es una lista fija.
// Estas son las rutas que el menú ya pinta a mano (navbar.component.html); lo que el back dé
// fuera de esta lista se pinta aparte, en "Otros menús". Si se agrega un routerLink nuevo al
// menú fijo, agrégalo aquí también o saldrá dos veces.
export const RUTAS_QUE_YA_PINTA_EL_MENU: ReadonlySet<string> = new Set([
  'abonos', 'admin/cache', 'admin/chat', 'admin/cinta', 'admin/diagnostico-imagenes', 'admin/facebook',
  'admin/filtros-defecto', 'admin/hashtags', 'admin/negocio', 'admin/presentacion', 'admin/promociones',
  'admin/reglas-negocio',
  'admin/reconciliacion-imagenes', 'admin/whatsapp', 'carga-imagenes', 'chat', 'clientes/agregar-compra',
  'clientes/buscar', 'clientes/cambiar-password', 'clientes/mi-perfil', 'clientes/mis-datos', 'dashboard',
  'entregas-zona', 'escaner-celular', 'escaner-qr', 'favoritos', 'flores/catalogos', 'flores/configurar',
  'flores/entregas', 'flores/frases', 'flores/ramos', 'flores/ramos-admin', 'gastos/buscar', 'gestion-menu',
  'gestion-menu/roles', 'home', 'login', 'lugares-entrega', 'palabras-clave', 'pedidos/historial-mp',
  'pedidos/mis-pedidos', 'personalizacion', 'productos/agregar', 'productos/buscar', 'productos/campanas',
  'productos/fletes', 'productos/grupos-precio', 'promociones', 'qr', 'reportes', 'reportes/corte-caja',
  'rifas/agregar', 'rifas/boletos', 'rifas/buscar', 'rifas/mes', 'tienda/buscar', 'tienda/cargar-excel',
  'tienda/venta', 'tienda/venta-directa', 'usuarios/buscar',
]);

// ¿La app tiene una pantalla en esa ruta? Una pantalla dada de alta solo en la base, sin código,
// no puede abrir nada. Solo se revisa el primer tramo (ej. "productos" de "productos/x"),
// porque los módulos que cargan al entrar no dicen sus rutas hasta que se abren.
export function rutaExisteEnLaApp(rutasDeLaApp: Routes, ruta: string): boolean {
  const primerTramo = (ruta ?? '').replace(/^\//, '').split('?')[0].split('/')[0];
  if (!primerTramo) return false;
  return rutasDeLaApp.some(rutaDeLaApp =>
    rutaDeLaApp.path !== '**' && !rutaDeLaApp.redirectTo && rutaDeLaApp.path?.split('/')[0] === primerTramo);
}
