import { Injectable } from '@angular/core';

/**
 * Le dice al aviso ⏰ si Mis pedidos ya está mostrando «Solo atrasados». En ese caso el aviso sobra
 * (la lista que abriría ya está a la vista) y se esconde. Mis pedidos lo prende y lo apaga.
 */
@Injectable({ providedIn: 'root' })
export class SoloAtrasadosEnPantallaService {
  mostrandoSoloAtrasados = false;
}
