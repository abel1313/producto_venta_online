import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from 'src/environments/environment';

/** Las reglas que cualquiera puede leer (sin sesión). Si el back no responde, valen las de fábrica. */
export interface IReglasPublicas {
  diasParaRecoger: number;
  porcentajeAnticipoFlores: number;
  pagoEnLineaClientes: boolean;
  textoGraciasTicket: string;
  textoGarantiaTicket: string;
}

/** Los mismos valores de fábrica que el back (ReglaDelNegocio): así nada cambia si la tabla aún no existe. */
export const REGLAS_PUBLICAS_DE_FABRICA: IReglasPublicas = {
  diasParaRecoger: 3,
  porcentajeAnticipoFlores: 50,
  pagoEnLineaClientes: false,
  textoGraciasTicket: '¡Gracias por tu compra!',
  textoGarantiaTicket: 'Garantía de 90 días desde que lo recibes',
};

export type GrupoDeReglas = 'PEDIDOS' | 'REVISION' | 'AUTOMATICOS' | 'TEXTOS';
export type TipoDeValor = 'ENTERO' | 'SI_NO' | 'TEXTO';

export interface IRegla {
  clave: string;
  grupo: GrupoDeReglas;
  tituloGrupo: string;
  tipo: TipoDeValor;
  etiqueta: string;
  ayuda: string;
  valor: string;
  valorDeFabrica: string;
  esDeFabrica: boolean;
  minimo: number | null;
  maximo: number | null;
  actualizado: string | null;
  actualizadoPor: string | null;
}

export interface IPorcentajeDelCatalogo { id: number; valor: number; descripcion: string; usadaEnPlanes: number; }
export interface IPlanDePago { id: number; pagos: number; descripcion: string; tarifaId: number | null; ivaId: number | null; }
export interface IFormaDePago { id: number; nombre: string; planes: { opcionId: number; plan: IPlanDePago }[]; }
export interface ICatalogoDePagos { tarifas: IPorcentajeDelCatalogo[]; ivas: IPorcentajeDelCatalogo[]; formas: IFormaDePago[]; }

/**
 * «⚙️ Reglas del negocio» (2026-12-22). Las públicas se piden una sola vez por pestaña y se comparten.
 * El resto (lista completa, cambios y el catálogo de comisiones/IVA/meses) es de la pantalla de administración.
 */
@Injectable({ providedIn: 'root' })
export class ReglasNegocioService {

  private readonly url = `${environment.api_Url}/v1/reglas-negocio`;
  private readonly urlCatalogo = `${environment.api_Url}/v1/catalogo-pagos`;

  /** Una sola petición por pestaña; si falla, valores de fábrica. */
  readonly publicas$: Observable<IReglasPublicas> = this.http.get<Record<string, string>>(`${this.url}/publicas`).pipe(
    map(valores => reglasPublicasDe(valores)),
    catchError(() => of(REGLAS_PUBLICAS_DE_FABRICA)),
    shareReplay({ bufferSize: 1, refCount: false })
  );

  constructor(private readonly http: HttpClient) {}

  todas(): Observable<IRegla[]> {
    return this.http.get<IRegla[]>(this.url);
  }

  cambiar(clave: string, valor: string): Observable<IRegla> {
    return this.http.put<IRegla>(`${this.url}/${encodeURIComponent(clave)}`, { valor });
  }

  volverAlValorDeFabrica(clave: string): Observable<IRegla> {
    return this.http.delete<IRegla>(`${this.url}/${encodeURIComponent(clave)}`);
  }

  catalogoDePagos(): Observable<ICatalogoDePagos> {
    return this.http.get<ICatalogoDePagos>(this.urlCatalogo);
  }

  cambiarTarifa(tarifaId: number, valor: number, descripcion: string): Observable<ICatalogoDePagos> {
    return this.http.put<ICatalogoDePagos>(`${this.urlCatalogo}/tarifas/${tarifaId}`, { valor, descripcion });
  }

  agregarTarifa(valor: number, descripcion: string): Observable<ICatalogoDePagos> {
    return this.http.post<ICatalogoDePagos>(`${this.urlCatalogo}/tarifas`, { valor, descripcion });
  }

  cambiarIva(ivaId: number, valor: number, descripcion: string): Observable<ICatalogoDePagos> {
    return this.http.put<ICatalogoDePagos>(`${this.urlCatalogo}/ivas/${ivaId}`, { valor, descripcion });
  }

  agregarIva(valor: number, descripcion: string): Observable<ICatalogoDePagos> {
    return this.http.post<ICatalogoDePagos>(`${this.urlCatalogo}/ivas`, { valor, descripcion });
  }

  cambiarPlan(planId: number, plan: Omit<IPlanDePago, 'id'>): Observable<ICatalogoDePagos> {
    return this.http.put<ICatalogoDePagos>(`${this.urlCatalogo}/planes/${planId}`, plan);
  }

  agregarPlan(formaDePagoId: number, plan: Omit<IPlanDePago, 'id'>): Observable<ICatalogoDePagos> {
    return this.http.post<ICatalogoDePagos>(`${this.urlCatalogo}/formas/${formaDePagoId}/planes`, plan);
  }
}

/** Convierte el mapa clave → texto del back; lo que falte o no se entienda queda en su valor de fábrica. */
export function reglasPublicasDe(valores: Record<string, string> | null | undefined): IReglasPublicas {
  const de = REGLAS_PUBLICAS_DE_FABRICA;
  const entero = (clave: string, siFalta: number): number => {
    const numero = Number.parseInt(valores?.[clave] ?? '', 10);
    return Number.isFinite(numero) ? numero : siFalta;
  };
  const texto = (clave: string, siFalta: string): string => (valores?.[clave] ?? '').trim() || siFalta;
  return {
    diasParaRecoger: entero('DIAS_PARA_RECOGER', de.diasParaRecoger),
    porcentajeAnticipoFlores: entero('PORCENTAJE_ANTICIPO_FLORES', de.porcentajeAnticipoFlores),
    pagoEnLineaClientes: valores?.['PAGO_EN_LINEA_CLIENTES'] != null
      ? valores['PAGO_EN_LINEA_CLIENTES'] === 'true' : de.pagoEnLineaClientes,
    textoGraciasTicket: texto('TEXTO_GRACIAS_TICKET', de.textoGraciasTicket),
    textoGarantiaTicket: texto('TEXTO_GARANTIA_TICKET', de.textoGarantiaTicket),
  };
}
