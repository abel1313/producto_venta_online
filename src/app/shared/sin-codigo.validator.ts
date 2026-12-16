import { AbstractControl, ValidationErrors } from '@angular/forms';

/**
 * Una etiqueta HTML (<b>, <script>, </x>, <!--) o un enlace javascript:. Es la misma regla que el back
 * (`Utils/TextoSinCodigo`), las campañas y la cinta. Un «<3» o «2 < 3» sí pasan.
 */
export const ETIQUETA_O_SCRIPT = /<\s*[a-zA-Z!/?]|javascript\s*:/i;

/** Mensaje que sale bajo un campo con código. */
export const MENSAJE_SIN_CODIGO = 'No puede llevar código. Escribe solo el texto.';

/**
 * Validador para los textos que se escriben a mano en el catálogo (QA 2026-12-16: el artículo guardaba
 * <script> en presentación, marca, contenido y descripción). Marca el error `llevaCodigo`.
 */
export function sinCodigo(control: AbstractControl): ValidationErrors | null {
  const texto = control.value;
  return typeof texto === 'string' && ETIQUETA_O_SCRIPT.test(texto) ? { llevaCodigo: true } : null;
}
