import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AddComponent } from '../add/add.component';
import { BuscarComponent } from '../buscar/buscar.component';
import { AllComponent } from '../all/all.component';
import { PantallaGuard } from '../../guard/pantalla.guard';

// QA 2026-12-14 (hueco 1): el alta de gasto se abre desde la lista, así que la cuida «gastos/buscar», exacta.
const GASTOS = { canActivate: [PantallaGuard], data: { pantalla: 'gastos/buscar', pantallaExacta: true } };

const routes: Routes = [
  { path: 'buscar',  component: AllComponent, ...GASTOS },
  { path: 'agregar', component: AddComponent, ...GASTOS },
  { path: '', redirectTo: 'buscar', pathMatch: 'full' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class MisGastosRoutingModule {}
