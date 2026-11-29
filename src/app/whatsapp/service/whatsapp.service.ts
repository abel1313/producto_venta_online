import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import {
  IConversacionWa, IEnviarPlantillaWa, IMensajeWa, IPaginaWa, IPendientesWa, IPlantillasWa, IRespuestaWa
} from '../models/whatsapp.model';

/**
 * WhatsApp con la API de Meta — `/v1/whatsapp/...`. Todo es solo ADMIN (los GET piden la pantalla
 * `admin/whatsapp` y los POST su permiso de Editar).
 *
 * El back responde envuelto en `ResponseGeneric`; aquí se desenvuelve UNA vez para que ningún
 * componente lea el nivel equivocado (trampa que ya costó caro en `negocio`: devuelve `undefined`
 * sin ningún error y el `??` lo tapa con un valor que parece normal).
 *
 * ⚠️ Errores de `responder` y `enviarPlantilla`:
 *  - 409 → no salió por una REGLA (ventana de 24 h cerrada, o plantilla sin método de pago). Ya
 *    quedó en el historial con su motivo, y `err.error.mensaje` lo dice.
 *  - 502 → Meta lo rechazó. Queda `FALLIDO` y NO se reintenta solo.
 *  - 400 → texto vacío o plantilla inválida.
 */
@Injectable({ providedIn: 'root' })
export class WhatsappService {

  private readonly url = `${environment.api_Url}/v1/whatsapp1`;

  constructor(private readonly http: HttpClient) {}

  conversaciones(pagina = 0, size = 30): Observable<IPaginaWa<IConversacionWa>> {
    return this.http
      .get<IRespuestaWa<IPaginaWa<IConversacionWa>>>(`${this.url}/conversaciones?pagina=${pagina}&size=${size}`)
      .pipe(map(r => r.data));
  }

  /** El icono de sobre: cuántas conversaciones esperan a una persona y si ahora toca mostrarlo (solo dentro de horario). */
  pendientes(): Observable<IPendientesWa> {
    return this.http.get<IRespuestaWa<IPendientesWa>>(`${this.url}/pendientes`).pipe(map(r => r.data));
  }

  /** «Ver conversación» desde un pedido hecho por WhatsApp. 404 si ese número nunca escribió. */
  porTelefono(telefono: string): Observable<IConversacionWa> {
    return this.http
      .get<IRespuestaWa<IConversacionWa>>(`${this.url}/conversaciones/por-telefono/${encodeURIComponent(telefono)}`)
      .pipe(map(r => r.data));
  }

  conversacion(id: number): Observable<IConversacionWa> {
    return this.http.get<IRespuestaWa<IConversacionWa>>(`${this.url}/conversaciones/${id}`).pipe(map(r => r.data));
  }

  /** Historial, **lo más nuevo primero**: el componente lo voltea para dibujarlo. */
  mensajes(id: number, pagina = 0, size = 30): Observable<IPaginaWa<IMensajeWa>> {
    return this.http
      .get<IRespuestaWa<IPaginaWa<IMensajeWa>>>(`${this.url}/conversaciones/${id}/mensajes?pagina=${pagina}&size=${size}`)
      .pipe(map(r => r.data));
  }

  responder(id: number, texto: string): Observable<IMensajeWa> {
    return this.http
      .post<IRespuestaWa<IMensajeWa>>(`${this.url}/conversaciones/${id}/responder`, { texto })
      .pipe(map(r => r.data));
  }

  enviarPlantilla(id: number, body: IEnviarPlantillaWa): Observable<IMensajeWa> {
    return this.http
      .post<IRespuestaWa<IMensajeWa>>(`${this.url}/conversaciones/${id}/plantilla`, body)
      .pipe(map(r => r.data));
  }

  tomar(id: number): Observable<IConversacionWa> {
    return this.http.post<IRespuestaWa<IConversacionWa>>(`${this.url}/conversaciones/${id}/tomar`, {}).pipe(map(r => r.data));
  }

  devolverAlBot(id: number): Observable<IConversacionWa> {
    return this.http.post<IRespuestaWa<IConversacionWa>>(`${this.url}/conversaciones/${id}/devolver-bot`, {}).pipe(map(r => r.data));
  }

  marcarAtendida(id: number): Observable<IConversacionWa> {
    return this.http.post<IRespuestaWa<IConversacionWa>>(`${this.url}/conversaciones/${id}/atendida`, {}).pipe(map(r => r.data));
  }

  plantillas(): Observable<IPlantillasWa> {
    return this.http.get<IRespuestaWa<IPlantillasWa>>(`${this.url}/plantillas`).pipe(map(r => r.data));
  }
}
