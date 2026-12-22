import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ICarritoGuardado, IGuardarCarritoRequest } from '../models/carrito-guardado.model';

/** Carritos guardados del admin (back: /v1/carritos-guardados, solo ROLE_ADMIN). */
@Injectable({ providedIn: 'root' })
export class CarritosGuardadosService {

  private readonly url = `${environment.api_Url}/v1/carritos-guardados`;

  constructor(private readonly http: HttpClient) {}

  /** Solo los que siguen guardados, el más nuevo primero. */
  listar(): Observable<ICarritoGuardado[]> {
    return this.http.get<ICarritoGuardado[]>(this.url);
  }

  /** Aparta el stock de cada línea; si a una no le alcanza responde 400 y no guarda nada. */
  guardar(request: IGuardarCarritoRequest): Observable<ICarritoGuardado> {
    return this.http.post<ICarritoGuardado>(this.url, request);
  }

  /** Devuelve el stock apartado y regresa las líneas para cargarlas en el carrito. */
  retomar(carritoId: number): Observable<ICarritoGuardado> {
    return this.http.post<ICarritoGuardado>(`${this.url}/${carritoId}/retomar`, {});
  }

  /** Devuelve el stock apartado; el carrito sale de la lista. */
  descartar(carritoId: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${carritoId}`);
  }
}
