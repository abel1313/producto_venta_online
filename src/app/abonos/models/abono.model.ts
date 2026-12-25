export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA' | 'SALDO_A_FAVOR';
export type TipoPedidoAbono = 'APARTADO' | 'FIADO' | 'NORMAL';

export interface INotificacionRequest {
  enviarCorreo?:   boolean;
  enviarWhatsapp?: boolean;
  correo?:         string;
  ticketHtml?:     string;
  ticketTexto?:    string;
}

export interface AbonoRequest {
  monto:          number;
  usuarioId?:     number;
  fechaPago?:     string;
  metodoPago?:    MetodoPago;
  /** Parte de `monto` que sale del saldo a favor del cliente; el resto se cobra con `metodoPago` (R8 del back, 2026-12-18). */
  montoConSaldo?: number;
  nota?:          string;
  montoDado?:     number;
  notificacion?:  INotificacionRequest;
}

export interface AbonoResponse {
  id:               number;
  monto:            number;
  fechaPago:        string;
  metodoPago:       string;
  nota:             string | null;
  /** Solo al registrar: lo que salió del saldo a favor; `monto` es el total del pago. */
  montoConSaldo?:   number | null;
  // Solo presentes en POST (registrar abono); ausentes en GET (historial)
  estadoPedido?:    string | null;
  saldoRestante?:   number | null;
  correoEnviado?:   boolean;
  whatsappEnviado?: boolean;
  erroresEnvio?:    string[];
}

/** Un pago anulado (GET /v1/abonos/{pedidoId}/anulados): lo que se dio por error y por qué se anuló. */
export interface AbonoAnulado {
  id:              number;
  pedidoId:        number;
  monto:           number;
  fechaPago:       string;
  metodoPago:      string;
  nota:            string | null;
  motivo:          string;
  fechaAnulacion:  string;
  anuladoPor:      string | null;
}

export interface AnularAbonoRespuesta {
  montoAnulado: number;
  mensaje:      string;
  pedidos: { pedidoId: number; tipoPedido: string; estadoPedido: string; totalPagado: number; saldo: number; entregado: boolean }[];
}

export interface AbonoDetalleItem {
  id:         number;
  monto:      number;
  fechaPago:  string;
  metodoPago: string;
  nota:       string | null;
  montoDado:  number | null;
  /** Las partes de un mismo pago (pago mixto con saldo a favor, pago al grupo) traen el mismo valor; null si fue un pago solo (back 2026-12-18). */
  pagoRef?:   string | null;
}

export interface PedidoDetalleResponse {
  /** Solo viene en true (back 2026-11-07): alguna línea lleva precio de campaña; pasarlo a Ir pagando la regresa a su precio normal. */
  tieneJuguetesConPrecioDeCampana?: boolean;
  /** Solo viene en true y solo para el administrador: el pedido está ligado a una persona con código de campaña (se le puede reenviar). */
  tieneCodigoDeCampana?: boolean;
  /** Solo administrador y solo en true: el pedido no tiene los datos de un cliente (se le pueden agregar desde el detalle). */
  sinDatosDelCliente?: boolean;
  /** Solo administrador, y solo si el cliente del pedido es un «cliente sin registro»: sus datos completos para corregirlos. */
  clienteSinRegistro?: { id: number; nombre?: string; segundoNombre?: string; apellido?: string; apellidoMaterno?: string; fechaNacimiento?: string; sexo?: string; correo?: string; telefono?: string };
  /** Solo administrador: el pedido tiene un cliente real con nombre (no la cuenta de quien cobra). */
  tieneDatosDeCliente?: boolean;
  /** Solo administrador: nombre del titular del pedido (cliente sin registro o cuenta), sin caer al de quien recibe. */
  clienteTitular?: string | null;
  /** Solo administrador: el cliente sin registro de este pedido se puede corregir desde aquí (no es la cuenta de un cliente). */
  puedeEditarCliente?: boolean;
  /** CLIENTE o RECEPTOR: cuál dato se muestra del pedido (sin valor = se muestran los dos). */
  datosVisibles?: 'CLIENTE' | 'RECEPTOR' | null;
  pedidoId:          number;
  tipoPedido:        string;
  estadoPedido:      string;
  totalPedido:       number;
  totalPagado:       number;
  saldoPendiente:    number;
  /** Ya se lo llevó (aparte del pago, dominio entrega del back 2026-10-06). */
  entregado?:        boolean;
  fechaPedido:       string;
  // Fecha+hora completa de la compra (ISO). En pedidos anteriores a 2026-07-07 no hay hora
  // real registrada y el back rellena con medianoche.
  fechaHoraRegistro?: string;
  clienteNombre:     string;
  clienteTelefono:   string;
  clienteCorreo?:    string | null;
  metodoPago?:       string | null;
  montoDado?:        number | null;
  abonos?:           AbonoDetalleItem[];
  /** `true` si el pedido es un ramo de flores. Reemplaza al parche de mirar el nombre. */
  esRamoFlores?:     boolean;
  detalles:          PedidoDetalleItem[];
  // Datos de entrega (2026-07-23) — nombreReceptor/direccionEntrega nuevos; fechaRecogida se
  // reutiliza como fecha en que se va a entregar el pedido. Se editan con
  // PUT /v1/pedidos/{id}/entrega (PedidosService.actualizarEntrega()).
  observaciones?:     string | null;
  nombreReceptor?:    string | null;
  direccionEntrega?:  string | null;
  fechaRecogida?:     string | null;
  // Hora y punto de encuentro del viaje semanal a la zona (2026-09-08) — solo si "Entregas por
  // zona" ya programó este pedido. `fechaHoraEntregaRamo` es la fecha+hora exacta de un ramo de
  // flores eternas (RamoPedidoDetalle.fechaHoraEntrega) — antes se guardaba pero nunca se le
  // mostraba al cliente en su propio pedido.
  horaRecogida?:        string | null;
  puntoEncuentro?:      string | null;
  // Punto exacto del encuentro marcado en el mapa al programar el viaje (2026-09-09). Es A DONDE
  // TIENE QUE IR EL CLIENTE — no confundir con `latitud`/`longitud` de más abajo, que son las de
  // su propia casa. Ausentes si el viaje se programó sin marcar el mapa.
  latitudEncuentro?:    number | null;
  longitudEncuentro?:   number | null;
  fechaHoraEntregaRamo?: string | null;
  // Lugar de entrega + link de Facebook (2026-07-24) — solo aparecen si el pedido los tiene
  // asignados (el back usa @JsonInclude(NON_NULL) en este DTO).
  lugarEntregaId?:     number | null;
  lugarEntregaNombre?: string | null;
  /** Sin lugar de entrega o con un lugar "recoger en tienda": "Cómo llegar" lleva al local. */
  recogeEnLocal?: boolean | null;
  urlFacebook?:        string | null;
  // Ubicación exacta de la casa del cliente (2026-08-22) — distinto de LugarEntrega, que es
  // la zona/pueblo. Ausentes (no `null`) si nunca se capturó — el back usa @JsonInclude(NON_NULL).
  latitud?:            number | null;
  longitud?:           number | null;
  referencias?:        string | null;
}

export interface PedidoDetalleItem {
  id?:                   number;
  // Id real del producto (ya resuelto por el back incluso en líneas de promoción/variante).
  // Úsalo para armar la URL de imagen: GET /imagen/v1/{productoId}.
  productoId?:            number;
  varianteId:             number;
  productoNombre:         string;
  talla:                  string | null;
  color:                  string | null;
  descripcion?:           string | null;
  codigoBarras?:          string | null;
  cantidad:               number;
  precioUnitario:         number;
  subTotal:               number;
  promocionId?:           number | null;
  promocionDescripcion?:  string | null;
  /** Solo en líneas cobradas con precio de campaña (back 2026-11-08): el precio de antes del descuento y la marca. */
  precioNormal?:          number | null;
  conPrecioDeCampana?:    boolean | null;
  /**
   * `true` solo en la línea del papel de un ramo. Sustituye a detectarlo por el nombre del
   * producto, que era frágil. Sirve para no mostrársela al cliente: el papel va incluido, él no
   * lo elige ni lo puede quitar.
   */
  esLineaInterna?:        boolean;
}

export interface EstadoCuenta {
  pedidoId: number;
  tipoPedido: string;
  estadoPedido: string;
  cliente: string;
  telefono: string;
  totalPedido: number;
  totalPagado: number;
  saldo: number;
  fechaPedido: string;
  /** Si el cliente ya se lo llevó. Un back anterior al 2026-12-25 no lo manda. */
  entregado?: boolean;
  abonos: AbonoResponse[];
}

export interface PedidoPagado {
  pedidoId: number;
  tipoPedido: string;
  cliente: string;
  telefono: string;
  totalPedido: number;
  fechaPedido: string;
  fechaUltimoPago: string;
  abonos: AbonoResponse[];
}

export interface CancelarAbonoRequest {
  motivo?:       string;
  notificacion?: INotificacionRequest;
  /** R-D1: REGRESARLO o DEJARLO_A_FAVOR; sin él, el back deja el dinero a favor del cliente. */
  destinoDinero?: 'REGRESARLO' | 'DEJARLO_A_FAVOR';
}

export interface CancelarAbonoResponse {
  pedidoId: number;
  tipoPedido: string;
  estadoPedido: string;
  totalPagado: number;
  totalPendiente: number;
  stockDevuelto: boolean;
  mensaje: string;
  /** Solo si había dinero: qué se hizo con él, cuánto y lo que el cliente tiene a favor después. */
  destinoDinero?: 'REGRESARLO' | 'DEJARLO_A_FAVOR';
  montoDelCliente?: number;
  saldoAFavor?: number;
}

export interface TransferirAbonoRequest {
  nuevaVarianteId: number;
  cantidad: number;
  precioUnitario: number;
  usuarioId: number;
}

export interface TransferirAbonoResponse {
  nuevoPedidoId: number;
  totalNuevo: number;
  montoTransferido: number;
  saldoPendiente: number;
  estadoNuevoPedido: string;
  mensaje: string;
}

export interface ReporteCancelado {
  pedidoId: number;
  tipoPedido: string;
  cliente: string;
  telefono: string;
  totalPedido: number;
  totalPagado: number;
  saldoAFavor: number;
  deudaPendiente: number;
  motivo: string | null;
  fechaPedido: string;
  fechaCancelacion: string | null;
  puedeTransferir: boolean;
  abonos: AbonoResponse[];
}
