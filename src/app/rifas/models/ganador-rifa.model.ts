import { IConcursante } from './concursante.model';
import { IConfigurarRifaVariante } from './configurar-rifa.model';

/**
 * Lo que regresa POST /v1/ganadorRifa/sortear/{id} (SorteoResultadoDto del back):
 * el artículo sorteado viene en `varianteActual`. `configurarRifaVariante` se queda
 * opcional por si algún otro endpoint lo manda con ese nombre.
 */
export interface IGanadorRifa {
  id?: number;
  descartado: boolean;
  concursante: IConcursante;
  varianteActual?: IConfigurarRifaVariante;
  configurarRifaVariante?: IConfigurarRifaVariante;
  rifaTerminada?: boolean;
}
