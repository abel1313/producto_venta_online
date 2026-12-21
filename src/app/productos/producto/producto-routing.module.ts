import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AddComponent } from './add/add.component';
import { UpdateComponent } from './update/update.component';
import { BuscaComponent } from './busca/busca.component';
import { AuthGuard } from 'src/app/auth.guard';
import { PantallaGuard } from 'src/app/guard/pantalla.guard';
import { DetalleProductoComponent } from './detalle-producto/detalle-producto.component';

// AdminGuardGuard (ROLE_ADMIN a secas) se quitó de aquí -- encontrado 2026-08-27: bloqueaba la
// navegación a CUALQUIER rol que no fuera literalmente ROLE_ADMIN, sin importar qué pantallas le
// dieras desde Gestión de roles (redirigía a /tienda/buscar antes de que el permiso nuevo
// llegara a probarse). La ruta padre "productos" (app-routing.module.ts) YA tiene PantallaGuard,
// que deja pasar a cualquiera con alguna pantalla "productos/*" -- por diseño (ver el comentario
// de PantallaGuard), las rutas hijas no necesitan su propio guard de pantalla, solo AuthGuard
// (estar logueado). Este archivo se quedó con el guard viejo cuando se migró la ruta padre.
//
// QA 2026-12-14 (hueco 1): eso dejaba abrir «Agregar producto» escribiendo /productos/agregar a quien
// solo tenía «Productos» (buscar). Ahora cada hija pide su pantalla exacta. Actualizar y Detalle se
// abren desde la lista de Productos, así que las cuida «productos/buscar».
const routes: Routes = [
  { path: 'agregar',              component: AddComponent,              canActivate: [AuthGuard, PantallaGuard], data: { pantalla: 'productos/agregar', pantallaExacta: true } },
  { path: 'update',               component: UpdateComponent,           canActivate: [AuthGuard, PantallaGuard], data: { pantalla: 'productos/buscar', pantallaExacta: true } },
  { path: 'buscar',               component: BuscaComponent,            canActivate: [AuthGuard, PantallaGuard], data: { pantalla: 'productos/buscar', pantallaExacta: true } },
  { path: 'detalle-producto/:id', component: DetalleProductoComponent,  canActivate: [AuthGuard, PantallaGuard], data: { pantalla: 'productos/buscar', pantallaExacta: true, accion: 'ver-detalle' } },
  { path: '', redirectTo: 'agregar', pathMatch: 'full' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ProductoRoutingModule { }
