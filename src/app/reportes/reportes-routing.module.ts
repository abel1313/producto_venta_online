import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { ReportesComponent } from './reportes.component';
import { PantallaGuard } from '../guard/pantalla.guard';

const routes: Routes = [
  // QA 2026-12-14 (hueco 1): con solo «Corte de caja» se abría también «Reportes de ventas» por el
  // prefijo. Este módulo se monta en "reportes" y en "reportes/corte-caja": cada una pide la suya, exacta.
  { path: '', component: ReportesComponent, canActivate: [PantallaGuard], data: { pantallaExacta: true } },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class ReportesRoutingModule {}
