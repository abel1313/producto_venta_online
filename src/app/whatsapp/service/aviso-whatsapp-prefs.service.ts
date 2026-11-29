import { Injectable } from '@angular/core';

/**
 * Preferencia de la persona: ¿el aviso de «hay un mensaje de WhatsApp esperando» suena o es mudo? Es una comodidad de cada
 * navegador (no se comparte entre personas ni equipos), así que vive en localStorage. Si el navegador no deja usarlo
 * (modo privado, datos bloqueados) el aviso suena por defecto y la preferencia solo dura mientras la pestaña esté abierta.
 */
@Injectable({ providedIn: 'root' })
export class AvisoWhatsappPrefsService {

  private static readonly CLAVE = 'wa_aviso_sonido';
  private enMemoria: boolean | null = null;

  /** Por defecto CON sonido. */
  get sonido(): boolean {
    if (this.enMemoria !== null) return this.enMemoria;
    try {
      return localStorage.getItem(AvisoWhatsappPrefsService.CLAVE) !== 'no';
    } catch {
      return true;
    }
  }

  set sonido(valor: boolean) {
    this.enMemoria = valor;
    try {
      localStorage.setItem(AvisoWhatsappPrefsService.CLAVE, valor ? 'si' : 'no');
    } catch {
      // sin localStorage: se queda en memoria
    }
  }
}
