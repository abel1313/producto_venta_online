// Contrato: PLAN_API_KEYS_BACK_2026-12-29.md (repo proyecto_key).

export type ModoDeApiKey = 'SOLO_LECTURA' | 'LECTURA_Y_ESCRITURA';
export type PermisoExtra = 'CHAT_TIENDA' | 'CONTESTAR_WHATSAPP';
export type VigenciaApiKey = 'DIAS_30' | 'DIAS_90' | 'ANIO_1' | 'FECHA' | 'NUNCA';
export type EstadoApiKey = 'ACTIVA' | 'POR_VENCER' | 'VENCIDA' | 'REVOCADA';

export interface IApiKey {
  id: number;
  nombre: string;
  /** Solo viene al generar y al cambiar la clave; en lo demás llega null. */
  clave: string | null;
  ultimos4: string;
  perfil: string;
  modo: ModoDeApiKey;
  permisosExtra: PermisoExtra[];
  estado: EstadoApiKey;
  /** null = nunca vence. */
  vence: string | null;
  ultimoUso: string | null;
  creada: string;
  creadaPor: string;
}

export interface IApiKeyDatos {
  nombre: string;
  perfil: string;
  modo: ModoDeApiKey;
  permisosExtra: PermisoExtra[];
}

export interface IApiKeyVigencia {
  vigencia: VigenciaApiKey;
  /** yyyy-MM-dd, solo con FECHA. */
  fecha: string | null;
}

export type IApiKeyAlta = IApiKeyDatos & IApiKeyVigencia;

export interface IMovimientoApiKey {
  id: number;
  fecha: string;
  movimiento: 'GENERADA' | 'EDITADA' | 'MAS_TIEMPO' | 'CLAVE_CAMBIADA' | 'REVOCADA' | 'MODIFICO' | 'RECHAZADA';
  /** null cuando el movimiento lo hizo la propia clave. */
  usuario?: string | null;
  metodo?: string | null;
  ruta?: string | null;
  codigoHttp?: number | null;
}

export interface IPaginaBitacora {
  movimientos: IMovimientoApiKey[];
  hayMas: boolean;
}
