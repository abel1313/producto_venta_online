import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { IApiKey, IApiKeyAlta, IApiKeyDatos, IApiKeyVigencia, IMovimientoApiKey, IPaginaBitacora } from './api-keys.model';

@Injectable({ providedIn: 'root' })
export class ApiKeysService {

  private readonly url = `${environment.api_Url}/v1/api-keys`;

  constructor(private readonly http: HttpClient) {}

  listar(): Observable<IApiKey[]> {
    return this.http.get<{ lista?: IApiKey[] }>(this.url).pipe(map(r => r.lista ?? []));
  }

  generar(alta: IApiKeyAlta): Observable<IApiKey> {
    return this.http.post<{ data: IApiKey }>(this.url, alta).pipe(map(r => r.data));
  }

  editar(id: number, datos: IApiKeyDatos): Observable<IApiKey> {
    return this.http.put<{ data: IApiKey }>(`${this.url}/${id}`, datos).pipe(map(r => r.data));
  }

  darMasTiempo(id: number, vigencia: IApiKeyVigencia): Observable<IApiKey> {
    return this.http.put<{ data: IApiKey }>(`${this.url}/${id}/vigencia`, vigencia).pipe(map(r => r.data));
  }

  cambiarClave(id: number): Observable<IApiKey> {
    return this.http.post<{ data: IApiKey }>(`${this.url}/${id}/cambiar-clave`, {}).pipe(map(r => r.data));
  }

  revocar(id: number): Observable<IApiKey> {
    return this.http.put<{ data: IApiKey }>(`${this.url}/${id}/revocar`, {}).pipe(map(r => r.data));
  }

  bitacora(id: number, pagina: number, tamano = 20): Observable<IPaginaBitacora> {
    return this.http
      .get<{ data: any }>(`${this.url}/${id}/bitacora?pagina=${pagina}&tamano=${tamano}`)
      .pipe(map(r => aPagina(r.data, pagina, tamano)));
  }
}

// El plan del back solo dice "en data": se aceptan las formas de página que ya usa el back.
function aPagina(data: any, pagina: number, tamano: number): IPaginaBitacora {
  const movimientos: IMovimientoApiKey[] = Array.isArray(data)
    ? data
    : data?.elementos ?? data?.items ?? data?.t ?? data?.content ?? data?.filas ?? [];
  const totalPaginas: number | undefined = data?.totalPaginas ?? data?.totalPages;
  return {
    movimientos,
    hayMas: totalPaginas != null ? pagina + 1 < totalPaginas : movimientos.length === tamano
  };
}
