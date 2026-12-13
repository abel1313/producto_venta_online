import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { MisDatosComponent } from './mis-datos/mis-datos.component';
import { ClientesAddComponent } from './clientes-add/clientes-add.component';
import { ClientesBuscarComponent } from './clientes-buscar/clientes-buscar.component';
import { ClientesMostrarComponent } from './clientes-mostrar/clientes-mostrar.component';
import { CambiarPasswordComponent } from './cambiar-password/cambiar-password.component';
import { MiPerfilComponent } from './mi-perfil/mi-perfil.component';
import { AgregarCompraComponent } from './agregar-compra/agregar-compra.component';
import { AuthGuard } from '../auth.guard';
import { PantallaGuard } from '../guard/pantalla.guard';
import { AdminGuardGuard } from '../guard/admin-guard.guard';

// AdminGuardGuard se quitó de "buscar" -- mismo hallazgo que en producto-routing.module.ts
// (2026-08-27), pero este módulo mezcla rutas de cliente (agregar, mis-datos, etc., que se
// quedan solo con AuthGuard) con la de administración ("buscar" -> ClientesBuscarComponent), así
// que no se le pudo poner PantallaGuard al módulo completo como a los demás. "buscar" usa
// PantallaGuard directo, que ahora arma la ruta completa "clientes/buscar" (ver comentario en
// pantalla.guard.ts) y coincide con el Submenu.ruta sembrado en migration_menu_submenu.sql.
// "mostrar/:id" (ver/editar cliente completo) se queda con AdminGuardGuard, no PantallaGuard --
// mismo caso que "usuarios/update": se llega por un botón desde "buscar", no tiene fila propia
// en el catálogo submenu, así que PantallaGuard bloquearía a todos, incluido ROLE_ADMIN.
const routes: Routes = [
  // Dar de alta un cliente es del administrador (QA 2026-12-12): lo cuida la pantalla 'clientes/buscar'.
  // El cliente con cuenta edita sus propios datos en 'mis-datos'.
  { path: 'agregar',           component: ClientesAddComponent,      canActivate: [AuthGuard, PantallaGuard], data: { pantalla: 'clientes/buscar' } },
  { path: 'mis-datos',         component: MisDatosComponent,         canActivate: [AuthGuard] },
  { path: 'cambiar-password',  component: CambiarPasswordComponent,  canActivate: [AuthGuard] },
  { path: 'mi-perfil',         component: MiPerfilComponent,         canActivate: [AuthGuard] },
  { path: 'agregar-compra',    component: AgregarCompraComponent,    canActivate: [AuthGuard] },
  { path: 'buscar',            component: ClientesBuscarComponent,   canActivate: [AuthGuard, PantallaGuard] },
  { path: 'mostrar/:id',       component: ClientesMostrarComponent,  canActivate: [AuthGuard, AdminGuardGuard] },
  { path: '', redirectTo: 'mis-datos', pathMatch: 'full' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class ClietesRoutingModule { }
