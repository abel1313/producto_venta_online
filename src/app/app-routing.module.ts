import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AuthGuard } from './auth.guard';
import { AdminGuardGuard } from './guard/admin-guard.guard';
import { PaginaNoDisponibleComponent } from './pagina-no-disponible/pagina-no-disponible.component';
import { HomeComponent } from './home/home.component';
import { CarritoGuard } from './guards/carrito.guard';
import { UsuariosGuard } from './auth/usuarios.guard';
import { SinRegistroGuard } from './guard/sin-registro.guard';
import { PantallaGuard } from './guard/pantalla.guard';
import { QrVentasJadeComponent } from './qr-ventas-jade/qr-ventas-jade.component';
import { PrivacidadComponent } from './legal/privacidad/privacidad.component';
import { TerminosComponent } from './legal/terminos/terminos.component';
import { EliminarDatosComponent } from './legal/eliminar-datos/eliminar-datos.component';
import { TiktokCallbackComponent } from './tiktok-callback/tiktok-callback.component';
import { DemoTablasComponent } from './demo-tablas/demo-tablas.component';

const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('../app/login/login.module').then(m => m.LoginModule),
    canActivate: [CarritoGuard, UsuariosGuard]
  },
  {
    // Página pública de la liga del correo: solo dibuja el QR del código de cliente (sin sesión, sin datos personales).
    path: 'codigo-campana/:uuid',
    loadChildren: () => import('./campanas/codigo-publico/codigo-publico.module').then(m => m.CodigoPublicoModule)
  },
  {
    // Campañas (solo administrador). Va ANTES de 'productos' por la misma razón. Fila en submenu: migration_campana.sql.
    path: 'productos/campanas',
    loadChildren: () => import('./campanas/campanas.module').then(m => m.CampanasModule),
    canActivate: [CarritoGuard, AuthGuard, PantallaGuard]
  },
  {
    // Fletes: viajes de compra (solo administrador). Va ANTES de 'productos' por la misma razón. Fila en submenu: migration_flete_lote.sql.
    path: 'productos/fletes',
    loadChildren: () => import('./fletes/fletes.module').then(m => m.FletesModule),
    canActivate: [CarritoGuard, AuthGuard, PantallaGuard]
  },
  {
    // Grupos de precio por cantidad (solo administrador). Va ANTES de 'productos' para que esa ruta de prefijo no la tape.
    // Fila en submenu: migration_grupo_precio_cantidad.sql.
    path: 'productos/grupos-precio',
    loadChildren: () => import('./precio-cantidad/precio-cantidad.module').then(m => m.PrecioCantidadModule),
    canActivate: [CarritoGuard, AuthGuard, PantallaGuard]
  },
  {
    path: 'productos',
    loadChildren: () => import('./productos/producto/producto.module').then(m => m.ProductoModule),
    canActivate: [CarritoGuard, AuthGuard, PantallaGuard]
  },
  {
    path: 'ventas',
    loadChildren: () => import('./ventas/venta-producto/venta-producto.module').then(m => m.VentaProductoModule),
    canActivate: [AuthGuard, PantallaGuard,CarritoGuard]
  },
  {
    path: 'gastos',
    loadChildren: () => import('./gastos/mis-gastos/mis-gastos.module').then(m => m.MisGastosModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    path: 'abonos',
    loadChildren: () => import('./abonos/abonos.module').then(m => m.AbonosModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    path: 'carga-imagenes',
    loadChildren: () => import('./carga-imagenes/carga-imagenes.module').then(m => m.CargaImagenesModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // Corte de caja: pantalla propia del menú (solo administrador). Abre Reportes directo en la pestaña del corte. Va ANTES de 'reportes'
    // para que esa ruta de prefijo no la tape. Fila en submenu: migration_submenu_corte_caja.sql.
    path: 'reportes/corte-caja',
    loadChildren: () => import('./reportes/reportes.module').then(m => m.ReportesModule),
    data: { tab: 'corte' },
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    path: 'reportes',
    loadChildren: () => import('./reportes/reportes.module').then(m => m.ReportesModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    path: 'dashboard',
    loadChildren: () => import('./dashboard/dashboard.module').then(m => m.DashboardModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
    {
    path: 'pedidos',
    loadChildren: () => import('./pedidos/pedidos.module').then(m => m.PedidosModule)
  },
  {
    path: 'rifas',
    loadChildren: () => import('./rifas/rifas.module').then(m => m.RifasModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // Vista pública de la ruleta (/ruleta/{idRifa}) — sin AuthGuard a propósito: el
    // negocio comparte el link para que los clientes vean el sorteo. Solo se ve la
    // ruleta y los nombres; el backend recorta el detalle en /v1/boletoRifa/publico.
    path: 'ruleta',
    loadChildren: () => import('./rifas/ruleta-publica/ruleta-publica.module').then(m => m.RuletaPublicaModule),
    canActivate: [CarritoGuard]
  },
  {
    path: 'chat',
    loadChildren: () => import('./chat/chat.module').then(m => m.ChatModule),
    canActivate: [AuthGuard, CarritoGuard]
  },
  {
    // Ruta pública "Tienda" — antes /variantes, renombrada solo en la URL (el código interno
    // sigue en src/app/variante/, sin tocar — mismo criterio ya usado para renombrar solo lo
    // visible al usuario, extendido aquí a la URL del navegador).
    path: 'tienda',
    loadChildren: () => import('./variante/agregar.module').then(m => m.AgregarModule),
    canActivate: [CarritoGuard]
  },
  {
    path: 'clientes',
    loadChildren: () => import('./clietes/clietes.module').then(m => m.ClietesModule),
    canActivate: [CarritoGuard]
  },
  {
    path: 'usuarios',
    loadChildren: () => import('./usuarios/usuarios/usuarios.module').then(m => m.UsuariosModule),
    canActivate: [CarritoGuard]
  },
  {
    path: 'admin',
    loadChildren: () => import('./admin/admin.module').then(m => m.AdminModule),
    canActivate: [AuthGuard, PantallaGuard]
  },
  {
    // Gestión del catálogo de palabras clave — solo quien tenga la pantalla asignada
    path: 'palabras-clave',
    loadChildren: () => import('./palabras-clave/palabras-clave.module').then(m => m.PalabrasClave),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // Gestión del catálogo de lugares de entrega — solo quien tenga la pantalla asignada
    path: 'lugares-entrega',
    loadChildren: () => import('./lugares-entrega/lugares-entrega.module').then(m => m.LugaresEntregaModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // "Entregas por zona" (2026-09-04, PantallaGuard agregado 2026-09-05): ya tiene su propia
    // fila en submenu/rol_submenu -- ver migration_submenu_entregas_zona.sql. Antes "vivía de
    // prestado" del grupo de lugares-entrega en el navbar sin guard real en el front.
    path: 'entregas-zona',
    loadChildren: () => import('./entregas-zona/entregas-zona.module').then(m => m.EntregasZonaModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // Gestión del catálogo de menús/submenús -- Fase 1 de PLAN_PERMISOS_PANTALLAS.md (repo
    // compartido). PantallaGuard aquí también, protegido por la misma tabla que administra.
    path: 'gestion-menu',
    loadChildren: () => import('./menu-admin/menu-admin.module').then(m => m.MenuAdminModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // Pantalla única de Personalización (colores/fondos/cards/tablas/menú) -- ver
    // migration_tema_negocio.sql para el catálogo submenu/rol_submenu que la habilita.
    path: 'personalizacion',
    loadChildren: () => import('./tema-admin/tema-admin.module').then(m => m.TemaAdminModule),
    canActivate: [AuthGuard, PantallaGuard, CarritoGuard]
  },
  {
    // Flores eternas — el módulo mezcla pantallas admin (catálogos) y una pública (vitrina de
    // ramos armados), así que el guard de admin ya NO va aquí arriba: vive solo en la ruta
    // 'catalogos' dentro de flores-routing.module.ts. Mismo nivel que "Tienda" — sin AuthGuard,
    // un visitante sin sesión también puede ver los ramos armados.
    path: 'flores',
    loadChildren: () => import('./flores/flores.module').then(m => m.FloresModule),
    canActivate: [CarritoGuard]
  },
  {
    path: 'promociones',
    loadChildren: () => import('./promociones/promociones.module').then(m => m.PromocionesModule),
    canActivate: [AuthGuard, CarritoGuard]
  },
  {
    path: 'favoritos',
    loadChildren: () => import('./favoritos/favoritos.module').then(m => m.FavoritosModule),
    canActivate: [AuthGuard, CarritoGuard]
  },
  {
    // El CELULAR de la cuenta: cámara siempre lista que manda los códigos de barras a la computadora (mismo usuario).
    // Desde 2026-12-12 pide la pantalla 'escaner-celular' (solo ROLE_ADMIN; se da a otro rol en Gestión de roles).
    // Antes bastaba la sesión y cualquier cliente con cuenta podía abrirla.
    path: 'escaner-celular',
    loadChildren: () => import('./escaner-celular/escaner-celular.module').then(m => m.EscanerCelularModule),
    canActivate: [AuthGuard, PantallaGuard]
  },
  {
    // Igual que el Escáner, pero para el QR del código de cliente de una campaña (cámara o foto): llega al campo «Código del cliente» de Venta directa.
    // Desde 2026-12-22 la cuida su propia pantalla 'escaner-qr' (antes la misma 'escaner-celular'), igual que el menú.
    path: 'escaner-qr',
    data: { modo: 'qr', pantalla: 'escaner-qr' },
    loadChildren: () => import('./escaner-celular/escaner-celular.module').then(m => m.EscanerCelularModule),
    canActivate: [AuthGuard, PantallaGuard]
  },
  {
    path: 'home', component: HomeComponent,
    canActivate: [CarritoGuard]
  },
    {
    path: 'qr', component: QrVentasJadeComponent
  },
  {
    // PÚBLICA a propósito — sin AuthGuard ni CarritoGuard. Meta exige poder abrir la URL de la
    // política de privacidad sin iniciar sesión; si se topa con un redirect al login, la
    // rechaza y no deja configurar la app de Facebook.
    path: 'privacidad', component: PrivacidadComponent
  },
  {
    // PÚBLICA a propósito, mismo motivo que /privacidad — Meta pide la URL de instrucciones para
    // eliminar datos y la tiene que poder abrir sin iniciar sesión.
    path: 'eliminar-datos', component: EliminarDatosComponent
  },
  {
    // PÚBLICA a propósito, mismo motivo que /privacidad — TikTok exige Terms of Service URL
    // accesible sin sesión para aprobar la app de developers.tiktok.com.
    path: 'termConditions', component: TerminosComponent
  },
  {
    // PÚBLICA a propósito — TikTok redirige aquí con el `code` de OAuth antes de que exista
    // sesión nuestra (ver TIKTOK_SETUP.md paso 3-5 y tiktok-callback.component.ts).
    path: 'tiktok/callback', component: TiktokCallbackComponent
  },
  {
    // H-08 (QA 2026-12-12): era una página de pruebas de desarrollo abierta a cualquier visitante.
    // Se deja solo para el admin.
    path: 'demo-tablas',
    component: DemoTablasComponent,
    canActivate: [AdminGuardGuard]
  },

  {
    // FIX 2026-08-25: apuntaba a 'productos/buscar', que tiene AuthGuard+PantallaGuard (es el
    // catalogo interno de administracion). Cualquier visitante sin sesion que entrara al dominio
    // raiz caia directo al login en vez de ver la tienda -- rompia la tienda publica para todo
    // el mundo, y ademas hizo que TikTok rechazara el App Review ("Website URL... cannot be a
    // login page"). La tienda publica real vive en 'tienda/buscar' (ver ruta 'tienda' arriba).
    path: '', redirectTo: 'tienda/buscar', pathMatch: 'full'
  },

  {
    // URL fija de "no existe": nginx la sirve con status 404 de verdad (default.conf). Cualquier
    // ruta que no exista y se abra directo (Google, un link roto) se redirige aqui, para que el
    // servidor no conteste 200 a una pagina inexistente (soft 404).
    path: 'no-encontrada',
    component: PaginaNoDisponibleComponent,
    canActivate: [CarritoGuard]
  },

  {
    path: '**',
    component: PaginaNoDisponibleComponent,
    canActivate: [CarritoGuard]
  },



];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
