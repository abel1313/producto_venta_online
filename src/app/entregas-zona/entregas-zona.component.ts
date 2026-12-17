import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { AuthService } from 'src/app/auth/auth.service';
import { ILugarEntrega } from '../lugares-entrega/models/lugar-entrega.model';
import { LugarEntregaService } from '../lugares-entrega/service/lugar-entrega.service';
import { EntregaZonaService } from './service/entrega-zona.service';
import { IEntregaZonaSemana } from './models/entrega-zona.model';
import { CENTRO_MAPA_GENERICO } from '../shared/selector-ubicacion/selector-ubicacion.component';

import { aIsoLocal, hoyIso } from '../shared/fecha.util';
import { escaparHtml } from '../shared/escapar-html.util';
import { sinSoloEspacios } from '../validador/validador';
import { MENSAJE_SIN_CODIGO, sinCodigo } from '../shared/sin-codigo.validator';
// "Entregas por zona" (2026-09-04): el cliente en el checkout solo elige la ZONA (Zacazonapan,
// Tejupilco, Luvianos...), nunca un punto exacto -- el dueño hace un viaje por semana a cada
// zona y decide un único punto de encuentro para todos los que pidieron ahí esa semana. Aquí se
// arma ese viaje: elegir zona, ver qué pedidos hay pendientes, poner fecha/hora/punto de
// encuentro, y avisarles a todos por correo de un jalón.
//
// Rango de fechas (2026-09-09): antes la pantalla SIEMPRE mostraba la semana en curso, calculada
// en el back, sin forma de pedir otra -- un pedido de la semana pasada que nunca se entregó
// quedaba invisible aquí y no había manera de avisarle a ese cliente desde esta pantalla. Ahora
// el rango se elige con dos calendarios y se manda tanto al listar como al programar, para que
// el correo le llegue exactamente a los pedidos que están a la vista.
@Component({
  selector: 'app-entregas-zona',
  templateUrl: './entregas-zona.component.html',
  styleUrls: ['./entregas-zona.component.scss']
})
export class EntregasZonaComponent implements OnInit {

  /** Lo que explica el ⓘ del título (solo roles con Ayuda contextual). */
  readonly ayudaPantalla = [
    { texto: 'Qué pedidos salen',
      ayuda: 'Todos los de la zona que todavía no se entregan: los que pidió el cliente desde su cuenta ' +
             '(🕓 Pendiente), los Apartados, los Ir pagando que no se ha llevado y los ya pagados que faltan ' +
             'por entregar. No salen los cancelados, los ya entregados ni los ramos de flores.' },
    { texto: 'Rango de fechas',
      ayuda: 'Es la fecha en que se hizo el pedido. Sin fechas, es esta semana de lunes a viernes.' },
    { texto: 'Programar la entrega',
      ayuda: 'Escoges fecha, hora y punto de encuentro (y si quieres, el punto en el mapa). A todos los ' +
             'clientes de la lista les llega un correo con esos datos.' },
    { texto: 'Ojo con los 🕓 Pendientes',
      ayuda: 'Al programar, el pedido queda con esa fecha. Si es Pendiente y pasan 2 días de la fecha sin ' +
             'entregarse, se cancela solo. Si el cliente pidió que se lo aparten, cámbialo antes a Apartado.' }
  ];

  zonas: ILugarEntrega[] = [];
  zonaId: number | null = null;
  cargandoZonas = true;

  // Rango de FECHA DE PEDIDO (yyyy-MM-dd). Arranca en la semana en curso, que es lo que la
  // pantalla mostraba antes de que el rango fuera elegible.
  desde = '';
  hasta = '';

  semana: IEntregaZonaSemana | null = null;
  cargandoSemana = false;

  form!: FormGroup;
  enviando = false;

  // Punto exacto del encuentro marcado en el mapa. Opcional: el texto de "punto de encuentro"
  // sigue siendo el dato obligatorio, esto lo complementa para que el cliente pueda trazar la
  // ruta en vez de interpretar una referencia escrita ("frente a la iglesia").
  latEncuentro: number | null = null;
  lngEncuentro: number | null = null;

  // Campo, no getter: `SelectorUbicacionComponent` recentra el mapa en su `ngOnChanges` de
  // `centroDefault`, y un getter devolvería un arreglo nuevo en cada ciclo de detección de
  // cambios -- el mapa se estaría recentrando solo mientras el admin lo arrastra.
  centroMapa: [number, number] = CENTRO_MAPA_GENERICO;

  constructor(
    private readonly lugarEntregaService: LugarEntregaService,
    private readonly entregaZonaService: EntregaZonaService,
    private readonly fb: FormBuilder,
    private readonly authService: AuthService
  ) {}

  // Permisos finos (Fase 3, 2026-09-05): recién se le dio pantalla propia a esta pantalla -- ver
  // migration_submenu_entregas_zona.sql. Ver zona/pendientes es el View general de la pantalla
  // (PantallaGuard ya lo cubre); "programar" (el botón que manda correos reales a los clientes)
  // es la única acción de escritura -- no hay nada más que separar en esta pantalla.
  readonly mensajeSinCodigo = MENSAJE_SIN_CODIGO;

  /** El viaje no puede ser antes de hoy: el back también lo rechaza. */
  get hoy(): string {
    return hoyIso();
  }

  get ctrlPunto() { return this.form.get('puntoEncuentro'); }

    get puedeProgramar(): boolean {
    return this.authService.tieneEscritura('entregas-zona');
  }

  ngOnInit(): void {
    this.form = this.fb.group({
      fecha: ['', Validators.required],
      hora: ['', Validators.required],
      // 2026-12-17 (QA de Envíos): el punto va dentro del correo a todos los clientes de la zona.
      // El back ya rechaza código y escapa el correo; aquí se avisa antes de mandarlo.
      puntoEncuentro: ['', [Validators.required, sinSoloEspacios, sinCodigo, Validators.maxLength(255)]]
    });

    this.aplicarSemanaEnCurso();

    this.lugarEntregaService.getAll().subscribe({
      next: data => {
        // Solo zonas reales -- "recoger en tienda" no aplica, ese cliente ya elige su propia
        // fecha en el checkout (ver venta-variante.component.ts).
        this.zonas = data.filter(l => !l.esRecogerEnTienda);
        this.cargandoZonas = false;
      },
      error: () => { this.cargandoZonas = false; }
    });
  }

  /** Lunes a viernes de esta semana -- el rango que la pantalla usaba fijo hasta ahora. */
  aplicarSemanaEnCurso(): void {
    const hoy = new Date();
    // getDay(): 0 = domingo. La semana de trabajo arranca en lunes.
    const lunes = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - ((hoy.getDay() + 6) % 7));
    const viernes = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + 4);
    this.desde = aIsoLocal(lunes);
    this.hasta = aIsoLocal(viernes);
    this.recargar();
  }

  aplicarUltimos(dias: number): void {
    const hoy = new Date();
    const inicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - (dias - 1));
    this.desde = aIsoLocal(inicio);
    this.hasta = aIsoLocal(hoy);
    this.recargar();
  }


  get problemaConElRango(): string | null {
    if (!this.desde || !this.hasta) return 'Selecciona el rango de fechas de los pedidos.';
    if (this.desde > this.hasta) return 'La fecha inicial no puede ser posterior a la final.';
    return null;
  }

  /**
   * Los dos calendarios aceptan CUALQUIER día -- ninguno le pone `min`/`max` al otro.
   *
   * Antes "Hasta" tenía `[min]="desde"`, y como el rango arranca en la semana en curso, mover la
   * consulta hacia atrás significaba abrir ese calendario y encontrarse todos los días anteriores
   * tachados: la única salida era adivinar que primero había que mover "Desde". En vez de
   * bloquear el clic, se arrastra el otro extremo al día elegido, así que un solo clic siempre
   * deja un rango válido y desde ahí se abre hacia donde haga falta.
   */
  onDesdeChange(valor: string): void {
    this.desde = valor;
    if (this.desde && this.hasta && this.desde > this.hasta) this.hasta = this.desde;
    this.recargar();
  }

  onHastaChange(valor: string): void {
    this.hasta = valor;
    if (this.desde && this.hasta && this.hasta < this.desde) this.desde = this.hasta;
    this.recargar();
  }

  onUbicacionEncuentro(punto: { lat: number; lng: number }): void {
    this.latEncuentro = punto.lat;
    this.lngEncuentro = punto.lng;
  }

  get hayPuntoEnElMapa(): boolean {
    return this.latEncuentro != null && this.lngEncuentro != null;
  }

  // Cambiar de zona sí tira lo capturado: el día sugerido, el punto de encuentro y el punto del
  // mapa son de ESA zona, no del viaje en general. Mover el rango de fechas (que solo cambia a
  // QUIÉNES se les avisa) ya no lo borra -- antes cualquier ajuste del filtro dejaba el
  // formulario en blanco y había que recapturar todo.
  onZonaChange(): void {
    this.form.reset();
    this.latEncuentro = null;
    this.lngEncuentro = null;
    const zona = this.zonas.find(z => z.id === this.zonaId);
    this.centroMapa = (zona?.latitud != null && zona?.longitud != null)
      ? [zona.latitud, zona.longitud]
      : CENTRO_MAPA_GENERICO;
    this.recargar();
  }

  /** Se dispara al cambiar la zona o cualquiera de las dos fechas -- el filtro es la combinación. */
  recargar(): void {
    this.semana = null;
    if (this.zonaId == null || this.problemaConElRango) return;

    this.cargandoSemana = true;
    this.entregaZonaService.pendientes(this.zonaId, this.desde, this.hasta).subscribe({
      next: res => {
        this.semana = res;
        this.cargandoSemana = false;
        // Ya no se prellena la fecha con `fechaSugerida` (día fijo de la zona, quitado 2026-10-07):
        // la fecha del viaje la escoge el admin aquí y esa fecha ya dice el día.
      },
      error: err => {
        this.cargandoSemana = false;
        Swal.fire({ icon: 'error', title: 'Error al cargar', text: (err?.error?.mensaje ?? err?.error?.message) ?? undefined });
      }
    });
  }

  get nombreZonaActual(): string {
    return this.zonas.find(z => z.id === this.zonaId)?.nombre ?? '';
  }

  programar(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    if (!this.zonaId || !this.semana || this.semana.pedidos.length === 0) return;

    const { fecha, hora, puntoEncuentro } = this.form.value;
    const n = this.semana.pedidos.length;

    Swal.fire({
      title: `¿Avisar a ${n} cliente${n === 1 ? '' : 's'}?`,
      // Zona, hora y punto se escapan: el aviso usa html y antes pintaba como HTML lo que se
      // escribiera en el punto de encuentro (QA 2026-12-17).
      html: `<p>Se les avisará que la entrega en <b>${escaparHtml(this.nombreZonaActual)}</b> es el ` +
            `<b>${escaparHtml(fecha)}</b> a las <b>${escaparHtml(hora)}</b>, en <b>${escaparHtml(puntoEncuentro)}</b>.</p>` +
            (this.hayPuntoEnElMapa
              ? `<p>Les llega también el botón <b>Cómo llegar</b> con la ruta al punto marcado.</p>`
              : `<p>Sin ubicación en el mapa solo verán la referencia escrita — márcala si la zona es difícil de explicar.</p>`),
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, enviar avisos',
      cancelButtonText: 'Cancelar',}).then(result => {
      if (!result.isConfirmed || !this.zonaId) return;
      this.enviando = true;
      // Va el mismo rango que se listó: si no, el back recalcularía la semana en curso y el
      // correo le llegaría a un conjunto de pedidos distinto del que está en pantalla.
      this.entregaZonaService.programar(this.zonaId, {
        fecha, hora, puntoEncuentro,
        latitud: this.latEncuentro, longitud: this.lngEncuentro,
        desde: this.desde, hasta: this.hasta
      }).subscribe({
        next: enviados => {
          this.enviando = false;
          // La fecha se guarda en todos los pedidos de la lista, tengan correo o no.
          Swal.fire({ icon: 'success', title: 'Listo',
            text: `Se avisó por correo a ${enviados} cliente(s). La fecha de entrega quedó guardada en ` +
                  `los ${n} pedido(s): se ve en Mis pedidos y en el detalle de cada uno.` });
          // El viaje ya se avisó: se limpia para no reenviar el mismo por accidente. Antes esto
          // pasaba de rebote porque `recargar()` reseteaba el form en cada llamada.
          this.form.reset();
          this.latEncuentro = null;
          this.lngEncuentro = null;
          this.recargar();
        },
        error: err => {
          this.enviando = false;
          Swal.fire({ icon: 'error', title: 'Error al programar', text: (err?.error?.mensaje ?? err?.error?.message) ?? undefined });
        }
      });
    });
  }
}
