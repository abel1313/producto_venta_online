import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { AdminRoutingModule } from './admin-routing.module';
import { CacheComponent } from './cache/cache.component';
import { ConfigNegocioComponent } from './config-negocio/config-negocio.component';
import { PresentacionImagenesComponent } from './presentacion-imagenes/presentacion-imagenes.component';
import { DiagnosticoImagenesComponent } from './diagnostico-imagenes/diagnostico-imagenes.component';
import { ReconciliacionImagenesComponent } from './reconciliacion-imagenes/reconciliacion-imagenes.component';
import { ChatAdminComponent } from './chat-admin/chat-admin.component';
import { WhatsappAdminComponent } from './whatsapp/whatsapp-admin.component';
import { GestionPromocionesComponent } from './promociones/gestion-promociones.component';
import { GestionCintaComponent } from './cinta/gestion-cinta.component';
import { PublicarFacebookComponent } from './redes-sociales/publicar-facebook.component';
import { GestionHashtagsComponent } from './hashtags/gestion-hashtags.component';
import { FiltrosDefectoComponent } from './filtros-defecto/filtros-defecto.component';
import { ReglasNegocioComponent } from './reglas-negocio/reglas-negocio.component';
import { ApiKeysComponent } from './api-keys/api-keys.component';
import { SharedModule } from '../shared/shared.module';

@NgModule({
  declarations: [
    CacheComponent,
    ConfigNegocioComponent,
    FiltrosDefectoComponent,
    ReglasNegocioComponent,
    PresentacionImagenesComponent,
    DiagnosticoImagenesComponent,
    ReconciliacionImagenesComponent,
    ChatAdminComponent,
    WhatsappAdminComponent,
    GestionPromocionesComponent,
    GestionCintaComponent,
    PublicarFacebookComponent,
    GestionHashtagsComponent,
    ApiKeysComponent
  ],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    AdminRoutingModule,
    SharedModule
  ]
})
export class AdminModule {}
