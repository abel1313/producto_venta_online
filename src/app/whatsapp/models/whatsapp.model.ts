/**
 * Contrato de `/v1/whatsapp/...` (back: `hexagonal/whatsapp`, ver su README y `CAMBIOS_FRONT.md`
 * BUG-KEY-47). Todas las fechas llegan en UTC, ISO-8601 con «Z»: `new Date(iso)` las pasa a la hora
 * local del navegador sola.
 */

/** Una conversación (un número de cliente) en la lista de la pantalla. */
export interface IConversacionWa {
  id: number;
  telefono: string;
  nombre: string | null;
  ultimoMensaje: string | null;
  ultimaActividad: string | null;
  ultimoMensajeDelCliente: string | null;
  /** La ventana de 24 h desde el último mensaje del cliente sigue abierta. */
  ventanaAbierta: boolean;
  /** Cuándo se cierra; `null` si ya está cerrada. */
  ventanaCierraEn: string | null;
  /** Una persona atiende (tomada, o contestó hace poco): el bot no contesta. */
  botPausado: boolean;
  /** Hay algo que revisar (el bot pasó la conversación, un mensaje no salió, llegó una foto…). */
  requiereAtencion: boolean;
  sinResponder: number;
}

export type DireccionWa = 'ENTRANTE' | 'SALIENTE';
export type OrigenWa = 'CLIENTE' | 'BOT' | 'PERSONA' | 'SISTEMA';

/**
 * En qué quedó un mensaje. `FALLIDO`, `BLOQUEADO_VENTANA`, `BLOQUEADO_SIN_PAGO` y
 * `PENDIENTE_PLANTILLA` traen `motivo` (y `codigoError` si lo dio Meta, ej. 131047): mostrarlo.
 */
export type EstadoWa =
  | 'RECIBIDO' | 'ENVIADO' | 'ENTREGADO' | 'LEIDO'
  | 'FALLIDO' | 'BLOQUEADO_VENTANA' | 'BLOQUEADO_SIN_PAGO' | 'PENDIENTE_PLANTILLA';

export interface IMensajeWa {
  id: number;
  direccion: DireccionWa;
  origen: OrigenWa;
  /** `text`, `image`, `template`, `audio`… */
  tipo: string;
  contenido: string | null;
  estado: EstadoWa;
  motivo: string | null;
  codigoError: number | null;
  plantilla: string | null;
  fecha: string;
}

/** Página de resultados. `pagina` empieza en 0. */
export interface IPaginaWa<T> {
  elementos: T[];
  pagina: number;
  size: number;
  total: number;
  totalPaginas: number;
}

export interface IPlantillaWa {
  nombre: string;
  idioma: string;
  categoria: string;
  /** Texto con las variables como {{1}}, {{2}}… */
  cuerpo: string;
  /** Qué es cada variable, en orden (la primera es {{1}}). */
  variables: string[];
  pie: string | null;
}

/** `GET /v1/whatsapp/pendientes`: lo que mira el icono de sobre de la aplicación (back R26). */
export interface IPendientesWa {
  /** Conversaciones marcadas «requiere atención» (esperan a una persona). */
  cantidad: number;
  /** Ahora cae dentro del horario de atención configurado en el negocio (el botón Abrir/Cerrar no cuenta). */
  dentroDeHorario: boolean;
  /** `cantidad > 0` y dentro de horario: el back ya lo decide, el front solo lo obedece. */
  mostrarIcono: boolean;
}

export interface IPlantillasWa {
  /** `false` mientras la cuenta no tenga método de pago válido en Meta. */
  puedeEnviarPlantillas: boolean;
  plantillas: IPlantillaWa[];
}

export interface IEnviarPlantillaWa {
  nombre: string;
  idioma: string;
  parametros: string[];
}

/** Respuesta envuelta del back (`ResponseGeneric`). */
export interface IRespuestaWa<T> {
  mensaje: string;
  code: number;
  data: T;
}
