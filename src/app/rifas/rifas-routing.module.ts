import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AgregarRifaComponent } from './agregar-rifa/agregar-rifa.component';
import { BuscarRifaComponent } from './buscar-rifa/buscar-rifa.component';
import { RifaMesComponent } from './rifa-mes/rifa-mes.component';
import { BoletosRifaComponent } from './boletos-rifa/boletos-rifa.component';
import { AuthGuard } from '../auth.guard';
import { PantallaGuard } from '../guard/pantalla.guard';

// QA 2026-12-14 (hueco 1): con cualquier pantalla "rifas/..." se abrían las 4. Cada una pide la suya.
const EXACTA = { canActivate: [PantallaGuard], data: { pantallaExacta: true } };

const routes: Routes = [
  { path: 'agregar', component: AgregarRifaComponent, ...EXACTA },
  { path: 'buscar',  component: BuscarRifaComponent, ...EXACTA },
  { path: 'mes',     component: RifaMesComponent, ...EXACTA },
  { path: 'boletos', component: BoletosRifaComponent, ...EXACTA },
  { path: '', redirectTo: 'agregar', pathMatch: 'full' }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class RifasRoutingModule { }
