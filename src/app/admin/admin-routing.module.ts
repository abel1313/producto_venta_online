import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CacheComponent } from './cache/cache.component';
import { ConfigNegocioComponent } from './config-negocio/config-negocio.component';
import { FiltrosDefectoComponent } from './filtros-defecto/filtros-defecto.component';
import { PresentacionImagenesComponent } from './presentacion-imagenes/presentacion-imagenes.component';
import { DiagnosticoImagenesComponent } from './diagnostico-imagenes/diagnostico-imagenes.component';
import { ReconciliacionImagenesComponent } from './reconciliacion-imagenes/reconciliacion-imagenes.component';
import { ChatAdminComponent } from './chat-admin/chat-admin.component';
import { WhatsappAdminComponent } from './whatsapp/whatsapp-admin.component';
import { GestionPromocionesComponent } from './promociones/gestion-promociones.component';
import { GestionCintaComponent } from './cinta/gestion-cinta.component';
import { PublicarFacebookComponent } from './redes-sociales/publicar-facebook.component';
import { GestionHashtagsComponent } from './hashtags/gestion-hashtags.component';

const routes: Routes = [
  { path: 'cache',                   component: CacheComponent },
  { path: 'negocio',                 component: ConfigNegocioComponent },
  { path: 'filtros-defecto',         component: FiltrosDefectoComponent },
  { path: 'presentacion',            component: PresentacionImagenesComponent },
  { path: 'diagnostico-imagenes',    component: DiagnosticoImagenesComponent },
  { path: 'reconciliacion-imagenes', component: ReconciliacionImagenesComponent },
  { path: 'chat',                    component: ChatAdminComponent },
  { path: 'whatsapp',                component: WhatsappAdminComponent },
  { path: 'promociones',             component: GestionPromocionesComponent },
  { path: 'cinta',                   component: GestionCintaComponent },
  { path: 'facebook',                component: PublicarFacebookComponent },
  { path: 'hashtags',                component: GestionHashtagsComponent }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminRoutingModule {}
