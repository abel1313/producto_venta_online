import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

/** Dónde se guarda el tema que el cliente eligió con el botón ☀️ / 🌙 (QA 2026-12-13, M10-2). */
const CLAVE_TEMA_ELEGIDO = 'tema_elegido';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private _isDark = new BehaviorSubject<boolean>(false);
  isDark$ = this._isDark.asObservable();

  get isDark(): boolean { return this._isDark.getValue(); }

  /**
   * Llama una vez al iniciar la app. Si el cliente ya eligió un tema, se respeta; si nunca ha
   * elegido, se escoge por la hora (antes siempre era por la hora y lo elegido se perdía al recargar).
   */
  init(): void {
    const temaElegido = this.leerTemaElegido();
    this.apply(temaElegido !== null ? temaElegido === 'oscuro' : this.oscuroPorLaHora());
  }

  toggle(): void {
    const oscuro = !this._isDark.getValue();
    this.guardarTemaElegido(oscuro);
    this.apply(oscuro);
  }

  /** 6:00 – 18:59 → claro | 19:00 – 5:59 → oscuro. */
  private oscuroPorLaHora(): boolean {
    const hora = new Date().getHours();
    return hora < 6 || hora >= 19;
  }

  private leerTemaElegido(): 'claro' | 'oscuro' | null {
    try {
      const guardado = localStorage.getItem(CLAVE_TEMA_ELEGIDO);
      return guardado === 'claro' || guardado === 'oscuro' ? guardado : null;
    } catch {
      return null;   // navegador sin almacenamiento (modo privado estricto): se usa la hora
    }
  }

  private guardarTemaElegido(oscuro: boolean): void {
    try { localStorage.setItem(CLAVE_TEMA_ELEGIDO, oscuro ? 'oscuro' : 'claro'); } catch { /* sin almacenamiento */ }
  }

  private apply(dark: boolean): void {
    this._isDark.next(dark);
    document.body.classList.toggle('theme-dark', dark);
    document.body.classList.toggle('theme-light', !dark);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }
}
