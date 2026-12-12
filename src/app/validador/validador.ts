
import { AbstractControl, ValidationErrors } from '@angular/forms';

export function passwordFuerte(control: AbstractControl): ValidationErrors | null {
  const valor = control.value;
  if (!valor) return null;

  const tieneMayuscula = /[A-Z]/.test(valor);
  const tieneMinuscula = /[a-z]/.test(valor);
  const tieneNumero = /[0-9]/.test(valor);
  const tieneEspecial = /[!@#$%^&*()\-_=+\[\]{};:'",.<>?\/\\|`~]/.test(valor);

  const valido = tieneMayuscula && tieneMinuscula && tieneNumero && tieneEspecial;

  return valido ? null : { passwordFuerte: true };
}

export function passwordsIguales(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirm = group.get('confirmPassword')?.value;
  return password === confirm ? null : { passwordMismatch: true };
}


/**
 * Registro (QA 2026-12-12, R-04 y H-03): un usuario de puros espacios pasaba el `required` y el
 * error llegaba hasta mandar el formulario. Devuelve `soloEspacios` si hay texto pero ninguno es
 * distinto de espacio.
 */
export function sinSoloEspacios(control: AbstractControl): ValidationErrors | null {
  const textoEscrito: string = control.value ?? '';
  if (!textoEscrito) return null;
  return textoEscrito.trim().length === 0 ? { soloEspacios: true } : null;
}

/** Los mismos signos que rechaza el back en `RegistroRequest.userName` (R-09, X13). */
export const PATRON_USUARIO_SIN_SIGNOS = /^[^<>"'&`]*$/;

/**
 * El back exige un punto en el dominio del correo (B2.4): `abc@dominio` no pasa. `Validators.email`
 * de Angular sí lo deja pasar, por eso este patrón va además de ese.
 */
export const PATRON_CORREO_CON_DOMINIO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
