import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { RuletaPublicaComponent } from './ruleta-publica.component';

// Módulo aparte a propósito: esta vista vive FUERA del AuthGuard (cualquiera con el
// link la abre) y por eso no comparte routing con RifasModule, que sí está protegido.
const routes: Routes = [
  // H-09 (pruebas QA 2026-12-12): /ruleta sin número de rifa dejaba la página vacía. Ahora
  // abre la misma vista, que avisa que hace falta el link del sorteo.
  { path: '', component: RuletaPublicaComponent },
  { path: ':rifaId', component: RuletaPublicaComponent }
];

@NgModule({
  declarations: [RuletaPublicaComponent],
  imports: [CommonModule, RouterModule.forChild(routes)]
})
export class RuletaPublicaModule { }
