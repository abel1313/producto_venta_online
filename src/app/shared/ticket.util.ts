import { escaparHtml } from './escapar-html.util';
export interface ITicketArticulo {
  cantidad:       number;
  productoNombre: string;
  talla?:         string | null;
  subTotal:       number;
  /** Solo si el renglón tuvo descuento (campaña o grupo): el precio de las piezas ANTES del descuento (el total del renglón, no por pieza). Sin esto el ticket sale igual que siempre. */
  subTotalNormal?: number | null;
  /** Qué descuento fue: «Precio de campaña», «Precio por cantidad»… Se imprime junto al normal tachado. */
  etiqueta?:       string | null;
}

/** Un renglón del detalle de un pedido (del back) hecho renglón de ticket; si trae `precioNormal` con precio de campaña, el ticket lo marca. */
export function articuloDeDetalle(det: { cantidad: number; productoNombre: string; talla?: string | null; subTotal: number;
                                         precioNormal?: number | null; conPrecioDeCampana?: boolean | null }): ITicketArticulo {
  const conDescuento = !!det.conPrecioDeCampana && det.precioNormal != null && det.precioNormal * det.cantidad > det.subTotal + 0.005;
  return {
    cantidad: det.cantidad, productoNombre: det.productoNombre, talla: det.talla, subTotal: det.subTotal,
    subTotalNormal: conDescuento ? +(det.precioNormal! * det.cantidad).toFixed(2) : null,
    etiqueta: conDescuento ? 'Precio de campaña' : null
  };
}

const conDescuento = (a: ITicketArticulo): boolean => a.subTotalNormal != null && a.subTotalNormal > a.subTotal + 0.005;

export interface ITicketAbonoItem {
  monto: number;
  fecha?: string | null;
}

export interface ITicketData {
  tipo:            'venta' | 'abono' | 'liquidado' | 'cancelacion';
  numero:          number;
  fecha?:          string;
  cliente:         string;
  articulos:       ITicketArticulo[];
  total?:          number | null;
  totalPagado?:    number | null;
  saldoPendiente?: number | null;
  abonoHoy?:       number | null;
  // Historial completo de abonos de este pedido, en orden (incluye el de hoy si ya se
  // registró). Si se manda, reemplaza las líneas agregadas "Abonos previos"/"Abono de
  // hoy" por un renglón "Abono N: fecha — monto" por cada uno, para que se vea en qué
  // fecha se dio cada pago, no solo el acumulado.
  abonos?:         ITicketAbonoItem[] | null;
  metodoPago:      string;
  /** Lo que salió del saldo a favor del cliente en este pago (R8 del back); el resto se cobró con `metodoPago`. */
  pagoConSaldo?:   number | null;
  montoDado?:      number | null;
  cambio?:         number | null;
  motivo?:         string | null;
  qrTienda?:       string | null;
  qrWhatsapp?:     string | null;
  qrFacebook?:     string | null;
  qrInstagram?:    string | null;
  qrTiktok?:       string | null;
}

/**
 * Datos del negocio para el encabezado de todos los tickets (LFPC arts. 12 y 76 bis III). Los
 * fija AppComponent una vez con lo que trae `GET /v1/datos-legales`; así ninguna de las pantallas
 * que imprimen tiene que pasarlos. Lo que no esté capturado no se imprime.
 */
export interface ITicketNegocio {
  nombreResponsable?: string | null;
  rfc?:               string | null;
  domicilio?:         string | null;
  telefono?:          string | null;
  correo?:            string | null;
}

let negocioTicket: ITicketNegocio | null = null;

export function fijarDatosNegocioTicket(d: ITicketNegocio | null): void {
  negocioTicket = d;
}

/**
 * Texto del pie del ticket, configurable en «⚙️ Reglas del negocio» (2026-12-22). Lo fija AppComponent
 * con `GET /v1/reglas-negocio/publicas`; mientras no llega, vale el de siempre.
 * El ticket ya no imprime la garantía (dueño, 2026-12-23): el cliente la acepta con el aviso de privacidad y los
 * términos, así que la regla TEXTO_GARANTIA_TICKET ya no sale en ningún ticket.
 */
let textoGraciasTicket = '¡Gracias por tu compra!';

export function fijarTextosDelTicket(gracias: string): void {
  textoGraciasTicket = gracias;
}

const esc = (t: unknown): string => escaparHtml(t);

function encabezadoNegocio(): string {
  const n = negocioTicket;
  if (!n) return '';
  const tel = (n.telefono ?? '').replace(/\D/g, '');
  const lineas = [
    n.nombreResponsable,
    n.rfc ? `RFC ${n.rfc}` : null,
    n.domicilio,
    tel.length === 10 ? `Tel. ${tel.slice(0, 2)} ${tel.slice(2, 6)} ${tel.slice(6)}` : null,
    n.correo
  ].filter((x): x is string => !!x);
  return lineas.length ? `<div class="centro" style="font-size:9px">${lineas.map(esc).join('<br>')}</div>` : '';
}

const fmt = (n: number | null | undefined): string =>
  n != null ? `$${n.toFixed(2)}` : '';

/**
 * dd/MM/yyyy — siempre 2 dígitos día y mes, 4 dígitos año.
 * Acepta: una fecha ISO (`2026-11-15`, con o sin hora), un texto ya formateado «dd/MM/yyyy[, hh:mm]» (como lo arma `formatearFechaTicket` de los
 * detalles de pedido: `new Date('15/11/2026')` da «Invalid Date» y el ticket decía NaN/NaN/NaN, o peor, con día ≤ 12 volteaba día y mes) o nada
 * (hoy). Si no se puede leer, usa hoy: nunca imprime NaN.
 */
export function fmtFecha(raw?: string | null): string {
  const texto = (raw ?? '').toString().trim();
  const formateada = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(texto);
  if (formateada) {
    return `${formateada[1].padStart(2, '0')}/${formateada[2].padStart(2, '0')}/${formateada[3]}`;
  }
  // `yyyy-MM-dd` solo (sin hora) se lee con el calendario LOCAL: new Date('2026-11-15') es medianoche UTC y en México caía el día anterior.
  const soloDia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  let d = soloDia ? new Date(Number(soloDia[1]), Number(soloDia[2]) - 1, Number(soloDia[3])) : (texto ? new Date(texto) : new Date());
  if (isNaN(d.getTime())) {
    d = new Date();
  }
  const dd   = String(d.getDate()).padStart(2, '0');
  const mm   = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * HH:mm (24 horas) de una fecha, para el ticket. Acepta lo mismo que `fmtFecha`: un texto «dd/MM/yyyy, hh:mm a. m./p. m.»
 * (como lo arma `formatearFechaTicket` con `es-MX`), una fecha ISO con hora o nada (ahora). Una fecha ISO sin hora no trae
 * hora, así que da texto vacío en vez de inventar «00:00».
 */
export function fmtHora(raw?: string | null): string {
  const texto = (raw ?? '').toString().trim();
  if (!texto) {
    return horaDe(new Date());
  }
  const formateada = /^\d{1,2}\/\d{1,2}\/\d{4}\D+(\d{1,2}):(\d{2})\s*([ap])?/i.exec(texto);
  if (formateada) {
    return horaDeTexto(Number(formateada[1]), formateada[2], formateada[3]);
  }
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(texto) || /^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    return '';
  }
  const fecha = new Date(texto);
  return isNaN(fecha.getTime()) ? '' : horaDe(fecha);
}

/** Fecha y hora del momento en que se arma el ticket: lo que dice «Ticket del …» (cuándo se imprimió o se envió). */
export function fechaHoraDeAhora(): string {
  const ahora = new Date();
  return `${fmtFecha(ahora.toISOString())} ${horaDe(ahora)} hrs`;
}

function horaDe(fecha: Date): string {
  return `${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
}

/** «05:26 p. m.» → «17:26»; «12:10 a. m.» → «00:10»; sin a. m./p. m. se deja como viene. */
function horaDeTexto(horas: number, minutos: string, mananaOTarde?: string): string {
  let horas24 = horas;
  const marca = (mananaOTarde ?? '').toLowerCase();
  if (marca === 'p' && horas < 12) horas24 = horas + 12;
  if (marca === 'a' && horas === 12) horas24 = 0;
  return `${String(horas24).padStart(2, '0')}:${minutos}`;
}

/** «20/12/2026 17:26 hrs», o solo la fecha si no se sabe la hora. */
function fechaConHora(raw?: string | null): string {
  const hora = fmtHora(raw);
  return hora ? `${fmtFecha(raw)} ${hora} hrs` : fmtFecha(raw);
}

/** Lo que se imprime de la forma de pago al reimprimir o reenviar el ticket de un pedido que ya existe. */
export interface PagoParaReimprimir {
  metodoPago: string;
  montoDado:  number | null;
  cambio:     number | null;
}

/** Abono que se pagó del saldo a favor del cliente (no entró dinero). */
const ABONO_DEL_SALDO = 'SALDO_A_FAVOR';

/**
 * La forma de pago que lleva el ticket reimpreso de un pedido. Un Apartado o un Ir pagando no guarda la forma de pago en
 * el pedido sino en cada abono, y por eso su ticket decía «MÉTODO: N/A» aunque se cobró en efectivo (prueba 32, 2026-12-20).
 * Orden: la que eligió quien imprime, la del pedido y, si no hay, la del último abono que sí trajo dinero. Si todos los abonos
 * salieron del saldo a favor, dice «SALDO A FAVOR».
 */
export function pagoParaReimprimir(
  pedido: { metodoPago?: string | null; montoDado?: number | null; totalPedido: number;
            abonos?: { id: number; monto: number; metodoPago: string; montoDado: number | null }[] | null },
  metodoElegido?: string | null
): PagoParaReimprimir {
  const metodoDelPedido = metodoElegido || pedido.metodoPago;
  if (metodoDelPedido) {
    const montoDado = metodoDelPedido === 'EFECTIVO' && pedido.montoDado ? pedido.montoDado : null;
    return { metodoPago: metodoDelPedido, montoDado, cambio: cambioDe(montoDado, pedido.totalPedido) };
  }
  const abonosDelMasViejoAlMasNuevo = [...(pedido.abonos ?? [])].sort((a, b) => a.id - b.id);
  const ultimoAbonoConDinero = abonosDelMasViejoAlMasNuevo.filter(abono => abono.metodoPago !== ABONO_DEL_SALDO).pop();
  if (ultimoAbonoConDinero) {
    const montoDado = ultimoAbonoConDinero.metodoPago === 'EFECTIVO' && ultimoAbonoConDinero.montoDado ? ultimoAbonoConDinero.montoDado : null;
    return { metodoPago: ultimoAbonoConDinero.metodoPago, montoDado, cambio: cambioDe(montoDado, ultimoAbonoConDinero.monto) };
  }
  return { metodoPago: abonosDelMasViejoAlMasNuevo.length ? 'SALDO A FAVOR' : '', montoDado: null, cambio: null };
}

function cambioDe(montoDado: number | null, montoCobrado: number): number | null {
  return montoDado && montoDado > montoCobrado ? +(montoDado - montoCobrado).toFixed(2) : null;
}

export function generarHtmlTicket(d: ITicketData): string {
  const hoy = fechaConHora(d.fecha);
  // Un ticket de un pedido que ya existe (reimpreso o reenviado) dice además cuándo se imprimió o se envió (pedido del dueño, 2026-12-20).
  const filaTicketDel = d.fecha
    ? `<div class="fila"><span>Ticket del:</span><span>${fechaHoraDeAhora()}</span></div>` : '';

  let encabezado = '';
  if (d.tipo === 'venta')       encabezado = 'COMPROBANTE DE VENTA';
  if (d.tipo === 'abono')       encabezado = 'COMPROBANTE DE ABONO';
  if (d.tipo === 'liquidado')   encabezado = '¡APARTADO LIQUIDADO!';
  if (d.tipo === 'cancelacion') encabezado = 'CANCELACIÓN DE PEDIDO';

  const filasArticulos = d.articulos.map(a =>
    `<div class="fila"><span>${esc(a.cantidad)}x ${esc(a.productoNombre)}${a.talla ? ' ' + esc(a.talla) : ''}</span><span>${fmt(a.subTotal)}</span></div>`
    + (conDescuento(a)
      ? `<div class="fila" style="font-size:9px"><span>🎁 ${esc(a.etiqueta || 'Descuento')}</span><span><s>${fmt(a.subTotalNormal)}</s></span></div>`
      : '')
  ).join('');

  // ENTREGÓ y CAMBIO solo si se sabe cuánto dio; si no, se dice la forma de pago (antes salían los dos renglones vacíos).
  const filaPago = (d.metodoPago ?? '').toUpperCase() === 'EFECTIVO' && d.montoDado != null && d.montoDado > 0
    ? `<div class="fila"><span>ENTREGÓ:</span><span>${fmt(d.montoDado)}</span></div>
       <div class="fila"><span>CAMBIO:</span><span>${fmt(d.cambio)}</span></div>`
    : `<div class="fila"><span>MÉTODO:</span><span>${esc((d.metodoPago || 'N/A').replace(/_/g, ' ').toUpperCase())}</span></div>`;

  const filaSaldoAFavor = d.pagoConSaldo != null && d.pagoConSaldo > 0
    ? `<div class="fila"><span>DEL SALDO A FAVOR:</span><span>${fmt(d.pagoConSaldo)}</span></div>` : '';

  const filaTotal = d.total != null ? `<div class="fila total"><span>TOTAL:</span><span>${fmt(d.total)}</span></div>` : '';

  // Si hay historial completo, se listan los abonos uno por uno con su fecha ("Abono 1",
  // "Abono 2"...) en vez de solo el acumulado — así se ve en qué fecha se dio cada pago.
  const filaHistorialAbonos = (d.abonos && d.abonos.length)
    ? d.abonos.map((a, i) =>
        `<div class="fila"><span>Abono ${i + 1} (${fmtFecha(a.fecha)}):</span><span>${fmt(a.monto)}</span></div>`
      ).join('')
    : '';

  // Fallback (sin historial detallado): línea agregada, como antes. "Abonos previos" en
  // vez de "Ya pagado" — ese número es lo pagado ANTES del abono de hoy, no el total.
  const labelPagado     = d.tipo === 'abono' ? 'Abonos previos:' : 'Ya pagado:';
  const filaTotalPagado = !filaHistorialAbonos && d.totalPagado != null && d.tipo !== 'liquidado'
    ? `<div class="fila"><span>${labelPagado}</span><span>${fmt(d.totalPagado)}</span></div>` : '';
  const filaAbono       = !filaHistorialAbonos && d.abonoHoy != null
    ? `<div class="fila"><span>Abono de hoy:</span><span>${fmt(d.abonoHoy)}</span></div>` : '';

  const filaSaldo       = d.saldoPendiente != null && d.saldoPendiente > 0
    ? `<div class="fila"><span>Saldo pendiente:</span><span>${fmt(d.saldoPendiente)}</span></div>` : '';
  const filaLiquidado   = d.tipo === 'liquidado' ? `<div class="centro bold">✅ PAGADO COMPLETAMENTE</div>` : '';
  const filaMotivo      = d.motivo ? `<div>Motivo: ${esc(d.motivo)}</div>` : '';
  // LFPC art. 66: en Apartado e Ir pagando no se cobran intereses; el comprobante lo dice.
  const filaSinIntereses = (d.tipo === 'abono' || d.tipo === 'liquidado')
    ? `<div class="centro" style="font-size:9px">Abonos sin intereses (CAT 0%)</div>` : '';

  const qrUrl = (url: string) =>
    `https://api.qrserver.com/v1/create-qr-code/?size=80x80&ecc=L&data=${encodeURIComponent(url)}`;

  const qrs: string[] = [];
  if (d.qrTienda)   qrs.push(`<div class="qr-item"><img src="${qrUrl(d.qrTienda)}" width="80" height="80"><div class="qr-label">Tienda</div></div>`);
  if (d.qrWhatsapp) qrs.push(`<div class="qr-item"><img src="${qrUrl(d.qrWhatsapp)}" width="80" height="80"><div class="qr-label">WhatsApp</div></div>`);
  if (d.qrFacebook) qrs.push(`<div class="qr-item"><img src="${qrUrl(d.qrFacebook)}" width="80" height="80"><div class="qr-label">Facebook</div></div>`);
  if (d.qrInstagram) qrs.push(`<div class="qr-item"><img src="${qrUrl(d.qrInstagram)}" width="80" height="80"><div class="qr-label">Instagram</div></div>`);
  if (d.qrTiktok)   qrs.push(`<div class="qr-item"><img src="${qrUrl(d.qrTiktok)}" width="80" height="80"><div class="qr-label">TikTok</div></div>`);
  const seccionQr = qrs.length
    ? `<div class="linea"></div><p class="centro" style="font-size:9px;margin:4px 0">Síguenos</p><div class="qr-row">${qrs.join('')}</div>`
    : '';

  return `
    <div class="titulo">NOVEDADES JADE</div>
    ${encabezadoNegocio()}
    <div class="subtitulo">${encabezado}</div>
    <div class="linea"></div>
    <div class="fila"><span>Folio #${d.numero}</span><span>${hoy}</span></div>
    ${filaTicketDel}
    <div class="cliente">Cliente: ${esc(d.cliente)}</div>
    <div class="linea"></div>
    ${filasArticulos}
    <div class="linea"></div>
    ${filaTotal}${filaHistorialAbonos}${filaTotalPagado}${filaAbono}${filaSaldo}${filaLiquidado}${filaMotivo}${filaSinIntereses}
    <div class="linea"></div>
    ${filaSaldoAFavor}${filaPago}
    <div class="linea"></div>
    <div class="centro">${esc(textoGraciasTicket)}</div>
    ${seccionQr}
  `;
}

export function generarTextoWhatsapp(d: ITicketData): string {
  const hoy = fechaConHora(d.fecha);
  const tipo = d.tipo;

  const lineas: string[] = [
    '🛍️ NOVEDADES JADE',
    tipo === 'venta'       ? 'Comprobante de venta' :
    tipo === 'abono'       ? 'Comprobante de abono' :
    tipo === 'liquidado'   ? '✅ Apartado liquidado' :
                             '❌ Cancelación de pedido',
    `Folio #${d.numero} — ${hoy}`,
    ...(d.fecha ? [`Ticket del ${fechaHoraDeAhora()}`] : []),
    `Cliente: ${d.cliente}`,
    '─────────────────────',
    ...d.articulos.map(a =>
      `• ${a.cantidad}x ${a.productoNombre}${a.talla ? ' ' + a.talla : ''} — ${fmt(a.subTotal)}`
      + (conDescuento(a) ? ` (${a.etiqueta || 'Descuento'}; antes ${fmt(a.subTotalNormal)})` : '')
    ),
    '─────────────────────',
  ];

  if (d.total != null)                              lineas.push(`Total: ${fmt(d.total)}`);
  if (d.abonoHoy != null)                           lineas.push(`Abono de hoy: ${fmt(d.abonoHoy)}`);
  if (d.saldoPendiente != null && d.saldoPendiente > 0) lineas.push(`Saldo pendiente: ${fmt(d.saldoPendiente)}`);
  if (tipo === 'liquidado')                          lineas.push('✅ PAGADO COMPLETAMENTE');
  if (d.motivo)                                     lineas.push(`Motivo cancelación: ${d.motivo}`);

  lineas.push('─────────────────────');
  if (d.pagoConSaldo != null && d.pagoConSaldo > 0) lineas.push(`Del saldo a favor: ${fmt(d.pagoConSaldo)}`);
  lineas.push(`Método: ${d.metodoPago}`);
  if ((d.metodoPago ?? '').toUpperCase() === 'EFECTIVO' && d.montoDado) {
    lineas.push(`Entregó: ${fmt(d.montoDado)}`);
    lineas.push(`Cambio: ${fmt(d.cambio)}`);
  }
  lineas.push(`${textoGraciasTicket} 🙏`);

  return lineas.join('\n');
}

export function imprimirTicket(htmlTicket: string): void {
  const ventana = window.open('', '_blank', 'width=320,height=650');
  if (!ventana) return;
  ventana.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>Ticket</title>
        <style>
          @page {
            size: 80mm auto;
            margin: 4mm 3mm;
          }
          * { box-sizing: border-box; }
          body {
            font-family: 'Courier New', Courier, monospace;
            font-size: 11px;
            width: 72mm;
            margin: 0 auto;
            padding: 0;
            color: #000;
            background: #fff;
          }
          .titulo   { text-align: center; font-weight: bold; font-size: 15px; margin: 2px 0; }
          .subtitulo{ text-align: center; font-weight: bold; font-size: 12px; margin: 2px 0; }
          .cliente  { font-size: 11px; margin: 2px 0; }
          .linea    { border: none; border-top: 1px dashed #000; margin: 5px 0; }
          .fila     { display: flex; justify-content: space-between; margin: 1px 0; }
          .total    { font-weight: bold; font-size: 12px; }
          .centro   { text-align: center; }
          .bold     { font-weight: bold; }
          /* Los QR van de 2 en 2 (dueño, 2026-12-23): con 4 salen dos filas de 2; si son impares, el último va centrado. */
          .qr-row   { display: grid; grid-template-columns: repeat(2, auto); justify-content: center; column-gap: 24px; row-gap: 6px; padding: 5px 0; }
          .qr-item:last-child:nth-child(odd) { grid-column: 1 / -1; }
          .qr-item  { display: flex; flex-direction: column; align-items: center; }
          .qr-label { font-size: 9px; text-align: center; margin-top: 2px; }
        </style>
      </head>
      <body>
        ${htmlTicket}
        <script>
          (function() {
            var imgs = document.querySelectorAll('img');
            if (!imgs.length) { window.print(); return; }
            var pending = imgs.length;
            function tryPrint() {
              pending--;
              if (pending <= 0) { setTimeout(function(){ window.print(); }, 100); }
            }
            for (var i = 0; i < imgs.length; i++) {
              if (imgs[i].complete) { tryPrint(); }
              else { imgs[i].onload = imgs[i].onerror = tryPrint; }
            }
          })();
        <\/script>
      </body>
    </html>
  `);
  ventana.document.close();
}
