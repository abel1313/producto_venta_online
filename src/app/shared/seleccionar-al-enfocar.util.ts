/**
 * Campos que seleccionan todo su texto al enfocarlos (clic o Tab), para que lo que se escriba lo
 * reemplace de una vez. Lo usa el listener global de `AppComponent`.
 *
 * - Montos y cantidades (`type="number"`), como ya se hacía.
 * - Buscadores (pedido del dueño, 2026-12-15): «en todos los buscadores, al dar clic, que se
 *   seleccione todo el texto, porque luego quiero quitarlo de una». Se reconoce un buscador por
 *   `type="search"`, por `name="buscar"`, por un placeholder que empieza con «Buscar» o «Filtrar»,
 *   o porque trae el atributo `data-seleccionar-al-enfocar` (para uno nuevo que no encaje).
 */
const INICIO_DE_PLACEHOLDER_DE_BUSCADOR = /^\s*(buscar|filtrar)\b/i;

export function seSeleccionaTodoAlEnfocar(elemento: EventTarget | null): elemento is HTMLInputElement {
  if (!(elemento instanceof HTMLInputElement)) return false;
  if (elemento.type === 'number') return true;
  return esBuscador(elemento);
}

export function esBuscador(campo: HTMLInputElement): boolean {
  if (campo.type === 'search') return true;
  if (campo.hasAttribute('data-seleccionar-al-enfocar')) return true;
  if ((campo.name || '').toLowerCase() === 'buscar') return true;
  return INICIO_DE_PLACEHOLDER_DE_BUSCADOR.test(campo.placeholder || '');
}
