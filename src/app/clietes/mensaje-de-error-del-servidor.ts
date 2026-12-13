import { HttpErrorResponse } from '@angular/common/http';

/**
 * Saca el mensaje que mandó el servidor en un error (QA 2026-12-13).
 *
 * Algunos endpoints (`PUT /v1/auth/cambiar-password`, `PUT /v1/auth/mi-perfil`) mandan el mensaje
 * como texto suelto y no como `{ mensaje }`. Antes solo se leía `mensaje`/`message`, así que el
 * cliente veía el aviso genérico en lugar de, por ejemplo, «Ese nombre de usuario ya está en uso».
 */
export function mensajeDeErrorDelServidor(error: HttpErrorResponse | any, mensajePorDefecto: string): string {
  const cuerpo = error?.error;
  if (typeof cuerpo === 'string') {
    const texto = cuerpo.trim();
    // Una página de error (HTML) o un texto enorme no se le muestran al cliente.
    return texto && !texto.startsWith('<') && texto.length <= 300 ? texto : mensajePorDefecto;
  }
  return cuerpo?.mensaje ?? cuerpo?.message ?? mensajePorDefecto;
}
