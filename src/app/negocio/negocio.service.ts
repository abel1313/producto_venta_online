import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from 'src/environments/environment';

export interface INegocioEstado {
  abierto:       boolean;
  whatsappUrl:   string | null;
  facebookUrl:   string | null;
  instagramUrl?: string | null;
  tiktokUrl?:    string | null;
  horaApertura?: string;   // "09:00"
  horaCierre?:   string;   // "21:00"
  horaAperturaFinSemana?: string | null; // sábado y domingo; null = igual que entre semana
  horaCierreFinSemana?:   string | null;
  umbralStockBajo?: number; // aviso diario por correo a los admin cuando una variante llega a esto o menos
  direccion?: string | null;
  latitud?:   number | null;
  longitud?:  number | null;
}

export interface IAlertaStockRequest {
  umbralStockBajo: number;
}

export interface IContactosRequest {
  whatsappUrl:   string;
  facebookUrl:   string;
  instagramUrl?: string;
  tiktokUrl?:    string;
}

export interface IContactosPublicos {
  whatsappUrl:   string | null;
  facebookUrl:   string | null;
  instagramUrl?: string | null;
  tiktokUrl?:    string | null;
  tiendaUrl?:    string | null;
  // Ubicacion del local -- la consumen login y registro (endpoint publico, sin sesion) para
  // pintar la miniatura del mapa y armar el link de "Como llegar".
  direccion?:    string | null;
  latitud?:      number | null;
  longitud?:     number | null;
}

export interface IUbicacionRequest {
  direccion: string | null;
  latitud:   number | null;
  longitud:  number | null;
}

/** Un filtro puesto por defecto: su valor y en cuál de las dos pantallas aplica. */
export interface IFiltroDefecto {
  valor:     string | number | boolean;
  tienda:    boolean;
  productos: boolean;
}

/** Clave = nombre del filtro (ver FILTROS_CONFIGURABLES). Sin filtros = objeto vacío. */
export interface IFiltrosPorDefecto {
  filtros: Record<string, IFiltroDefecto>;
}

export type PantallaBuscar = 'tienda' | 'productos';

/** Valores por defecto que aplican a una pantalla, listos para restaurar: {filtroCategoria: 'JUGUETES', mostrarConStock: true...}. */
export function valoresParaPantalla(f: IFiltrosPorDefecto | null | undefined, pantalla: PantallaBuscar): Record<string, string | number | boolean> {
  const salida: Record<string, string | number | boolean> = {};
  Object.entries(f?.filtros ?? {}).forEach(([clave, d]) => {
    if (d && d[pantalla] && d.valor !== null && d.valor !== undefined && d.valor !== '') salida[clave] = d.valor;
  });
  return salida;
}

/** La opción de la lista que coincide con el valor sin importar mayúsculas (el back guarda los por defecto en MAYÚSCULAS, las listas pueden traer «Juguetes»). Devuelve la de la lista, o undefined. */
export function opcionDeLista(valor: unknown, lista?: string[] | null): string | undefined {
  if (typeof valor !== 'string' || !lista) return undefined;
  const v = valor.trim().toUpperCase();
  return lista.find(o => typeof o === 'string' && o.trim().toUpperCase() === v);
}

/**
 * Mezcla lo que la persona ya tiene guardado con los filtros por defecto: LO GUARDADO MANDA y el por defecto solo llena lo vacío.
 * - Filtros de valor (categoría, talla, color, marca, precios): entra el por defecto si el guardado está vacío.
 * - Casillas `mostrar*`: las de por defecto entran solo si no hay NINGUNA casilla marcada (una casilla apagada no se distingue de "no elegida").
 */
export function mezclarConPorDefecto(guardado: Record<string, any> | null | undefined, porDefecto: Record<string, string | number | boolean>): Record<string, any> {
  const salida: Record<string, any> = { ...(guardado ?? {}) };
  const hayCasillaGuardada = Object.keys(salida).some(k => k.startsWith('mostrar') && !!salida[k]);
  Object.entries(porDefecto).forEach(([clave, valor]) => {
    if (clave.startsWith('mostrar')) {
      if (!hayCasillaGuardada) salida[clave] = valor;
    } else if (salida[clave] === undefined || salida[clave] === null || salida[clave] === '') {
      salida[clave] = valor;
    }
  });
  return salida;
}

export interface IHorarioRequest {
  horaApertura: string;
  horaCierre:   string;
  /** "" en los dos = quitar el horario de fin de semana (vuelve a valer el de entre semana). */
  horaAperturaFinSemana?: string;
  horaCierreFinSemana?:   string;
}

@Injectable({ providedIn: 'root' })
export class NegocioService {
  private readonly url = `${environment.api_Url}/v1/negocio`;

  /**
   * Estado abierto/cerrado compartido por toda la app. Existe porque los botones flotantes de
   * contacto (WhatsApp/Facebook/Instagram/TikTok del chatbot) solo deben verse con el negocio
   * CERRADO, pero el chatbot leía el estado una sola vez en su ngOnInit: al abrir o cerrar el
   * negocio desde el menú, los botones se quedaban como estaban hasta recargar o volver a
   * entrar. Ahora `abrir()`/`cerrar()`/`getEstado()` empujan aquí el valor nuevo y cualquier
   * pantalla suscrita reacciona en el momento. `null` = todavía no se sabe (no responde aún
   * `/estado`), que no es lo mismo que "cerrado".
   */
  private readonly abiertoSubject = new BehaviorSubject<boolean | null>(null);
  readonly abierto$ = this.abiertoSubject.asObservable();

  constructor(private readonly http: HttpClient) {}

  /**
   * ⚠️ Estos dos responden **envueltos** en `ResponseGeneric`: `{ mensaje, code, data, lista }`.
   * Se desenvuelven aquí para que ningún componente pueda leer el nivel equivocado — que es
   * justo el bug que dejó la pantalla de configuración con el horario en sus valores por
   * defecto y las URLs vacías (comprobado contra QA: `/estado` y `/contactos` traen todo
   * dentro de `data`).
   */
  getEstado(): Observable<INegocioEstado> {
    return this.http.get<any>(`${this.url}/estado`).pipe(
      map(r => (r?.data ?? r) as INegocioEstado),
      tap(estado => this.abiertoSubject.next(!!estado?.abierto))
    );
  }

  getConfig(): Observable<INegocioEstado> {
    return this.http.get<any>(`${this.url}/config`).pipe(map(r => (r?.data ?? r) as INegocioEstado));
  }

  abrir(): Observable<any> {
    return this.http.post(`${this.url}/abrir`, {}).pipe(tap(() => this.abiertoSubject.next(true)));
  }

  cerrar(): Observable<any> {
    return this.http.post(`${this.url}/cerrar`, {}).pipe(tap(() => this.abiertoSubject.next(false)));
  }

  getContactosPublicos(): Observable<IContactosPublicos> {
    return this.http.get<any>(`${this.url}/contactos`).pipe(
      map(r => {
        // Maneja respuesta directa { whatsappUrl, facebookUrl } o envuelta { data: {...} }
        const d = r?.data ?? r;
        return {
          whatsappUrl:  d?.whatsappUrl  ?? null,
          facebookUrl:  d?.facebookUrl  ?? null,
          instagramUrl: d?.instagramUrl ?? null,
          tiktokUrl:    d?.tiktokUrl    ?? null,
          tiendaUrl:    d?.tiendaUrl    ?? null,
          direccion:    d?.direccion    ?? null,
          latitud:      d?.latitud      ?? null,
          longitud:     d?.longitud     ?? null
        } as IContactosPublicos;
      })
    );
  }

  actualizarContactos(data: IContactosRequest): Observable<any> {
    return this.http.put(`${this.url}/contactos`, data);
  }

  actualizarHorario(data: IHorarioRequest): Observable<any> {
    return this.http.put(`${this.url}/horario`, data);
  }

  actualizarUbicacion(data: IUbicacionRequest): Observable<any> {
    return this.http.put(`${this.url}/ubicacion`, data);
  }

  /** Lo lee cualquier sesión (el personal que abre tienda/buscar o productos/buscar). Sin nada guardado: `{ filtros: {} }`. */
  getFiltrosPorDefecto(): Observable<IFiltrosPorDefecto> {
    return this.http.get<any>(`${this.url}/filtros-por-defecto`).pipe(
      map(r => ({ filtros: (r?.data ?? r)?.filtros ?? {} } as IFiltrosPorDefecto))
    );
  }

  /** Solo admin. Reemplaza TODOS los filtros por defecto con lo que se manda (lo que falta se quita). */
  actualizarFiltrosPorDefecto(data: IFiltrosPorDefecto): Observable<IFiltrosPorDefecto> {
    return this.http.put<any>(`${this.url}/filtros-por-defecto`, data).pipe(
      map(r => ({ filtros: (r?.data ?? r)?.filtros ?? {} } as IFiltrosPorDefecto))
    );
  }

  actualizarUmbralStockBajo(data: IAlertaStockRequest): Observable<any> {
    return this.http.put(`${this.url}/alertas-stock`, data);
  }
}
