import { Routes } from '@angular/router';

// ¿La app tiene una pantalla en esa ruta? Una pantalla dada de alta solo en la base, sin código,
// no puede abrir nada. Solo se revisa el primer tramo (ej. "productos" de "productos/x"),
// porque los módulos que cargan al entrar no dicen sus rutas hasta que se abren.
export function rutaExisteEnLaApp(rutasDeLaApp: Routes, ruta: string): boolean {
  const primerTramo = (ruta ?? '').replace(/^\//, '').split('?')[0].split('/')[0];
  if (!primerTramo) return false;
  return rutasDeLaApp.some(rutaDeLaApp =>
    rutaDeLaApp.path !== '**' && !rutaDeLaApp.redirectTo && rutaDeLaApp.path?.split('/')[0] === primerTramo);
}
