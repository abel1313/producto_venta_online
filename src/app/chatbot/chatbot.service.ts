import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of, Subject } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';

export interface IMensajeChat {
  rol: string;
  contenido: string;
}

export interface IChatbotProducto {
  varianteId:   number;
  nombre:       string;
  marca:        string | null;
  talla:        string | null;
  color:        string | null;
  precio:       number;
  /** Solo llega para el administrador; al cliente se le manda solo `disponible` (no se le dice cuántas piezas hay). */
  stock?:       number;
  disponible?:  boolean;
  descripcion?: string | null;
  codigoBarras?: string | null;
}

export interface IChatbotBuscarResponse {
  productos:      IChatbotProducto[];
  hayMas:         boolean;
  busquedaQuery:  string;
  busquedaOffset: number;
}

export interface IChatbotResponse {
  respuesta:       string;
  sesionId?:       string;
  bloqueado:       boolean;
  segundosEspera:  number;
  productos?:      IChatbotProducto[];
  hayMas?:         boolean;
  busquedaQuery?:  string;
  busquedaOffset?: number;
}

@Injectable({ providedIn: 'root' })
export class ChatbotService {
  private readonly urlMensaje  = `${environment.api_Url}/v1/chatbot/mensaje`;
  private readonly urlBuscar   = `${environment.api_Url}/v1/chatbot/buscar`;
  private readonly urlImagenes = `${environment.api_Url}/v2/articulos/imagenes`;

  /** Pedidos de abrir el chat con un texto ya escrito (por ejemplo, desde la cinta de anuncios). */
  private readonly _abrirConTexto = new Subject<string>();
  readonly abrirConTexto$: Observable<string> = this._abrirConTexto.asObservable();

  constructor(private readonly http: HttpClient) {}

  /** Abre el chat y deja el texto en la caja, sin mandarlo: el cliente decide si lo envía. */
  abrirCon(texto: string): void {
    this._abrirConTexto.next(texto);
  }

  enviar(mensaje: string, historial: IMensajeChat[], sesionId: string | null): Observable<IChatbotResponse> {
    return this.http.post<IChatbotResponse>(this.urlMensaje, { mensaje, historial, sesionId });
  }

  buscar(q: string, offset: number): Observable<IChatbotBuscarResponse> {
    return this.http.get<IChatbotBuscarResponse>(
      `${this.urlBuscar}?q=${encodeURIComponent(q)}&offset=${offset}`
    );
  }

  getImagenVariante(varianteId: number): Observable<string | null> {
    return this.http.get<{ data: { urlImagen: string; principal: boolean }[] }>(
      `${this.urlImagenes}/${varianteId}`
    ).pipe(
      map(res => {
        const imgs = res?.data ?? [];
        const img  = imgs.find(i => i.principal) ?? imgs[0];
        return img?.urlImagen ?? null;
      }),
      catchError(() => of(null))
    );
  }
}
