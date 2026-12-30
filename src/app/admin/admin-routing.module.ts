import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CacheComponent } from './cache/cache.component';
import { ConfigNegocioComponent } from './config-negocio/config-negocio.component';
import { FiltrosDefectoComponent } from './filtros-defecto/filtros-defecto.component';
import { ReglasNegocioComponent } from './reglas-negocio/reglas-negocio.component';
import { PresentacionImagenesComponent } from './presentacion-imagenes/presentacion-imagenes.component';
import { DiagnosticoImagenesComponent } from './diagnostico-imagenes/diagnostico-imagenes.component';
import { ReconciliacionImagenesComponent } from './reconciliacion-imagenes/reconciliacion-imagenes.component';
import { ChatAdminComponent } from './chat-admin/chat-admin.component';
import { WhatsappAdminComponent } from './whatsapp/whatsapp-admin.component';
import { GestionPromocionesComponent } from './promociones/gestion-promociones.component';
import { GestionCintaComponent } from './cinta/gestion-cinta.component';
import { PublicarFacebookComponent } from './redes-sociales/publicar-facebook.component';
import { GestionHashtagsComponent } from './hashtags/gestion-hashtags.component';
import { ApiKeysComponent } from './api-keys/api-keys.component';
import { PantallaGuard } from '../guard/pantalla.guard';

// QA 2026-12-14 (hueco 1 de Perfiles y menús): el PantallaGuard de la ruta padre "admin" deja pasar
// con CUALQUIER pantalla "admin/...": quien solo tenía «Chat en vivo» abría también «Negocio» o
// «Limpiar caché» escribiendo la dirección. Cada hija pide ahora su propia pantalla, exacta.
const EXACTA = { canActivate: [PantallaGuard], data: { pantallaExacta: true } };

const routes: Routes = [
  { path: 'cache',                   component: CacheComponent, ...EXACTA },
  { path: 'negocio',                 component: ConfigNegocioComponent, ...EXACTA },
  { path: 'filtros-defecto',         component: FiltrosDefectoComponent, ...EXACTA },
  { path: 'reglas-negocio',          component: ReglasNegocioComponent, ...EXACTA },
  { path: 'presentacion',            component: PresentacionImagenesComponent, ...EXACTA },
  { path: 'diagnostico-imagenes',    component: DiagnosticoImagenesComponent, ...EXACTA },
  { path: 'reconciliacion-imagenes', component: ReconciliacionImagenesComponent, ...EXACTA },
  { path: 'chat',                    component: ChatAdminComponent, ...EXACTA },
  { path: 'whatsapp',                component: WhatsappAdminComponent, ...EXACTA },
  { path: 'promociones',             component: GestionPromocionesComponent, ...EXACTA },
  { path: 'cinta',                   component: GestionCintaComponent, ...EXACTA },
  { path: 'facebook',                component: PublicarFacebookComponent, ...EXACTA },
  { path: 'hashtags',                component: GestionHashtagsComponent, ...EXACTA },
  { path: 'api-keys',                component: ApiKeysComponent, ...EXACTA }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminRoutingModule {}
