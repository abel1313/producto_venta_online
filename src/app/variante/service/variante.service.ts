import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged, map, timeout } from 'rxjs/operators';
import { AuthService } from 'src/app/auth/auth.service';
import { environment } from 'src/environments/environment';
import { IFiltrosDisponibles, IVariante, IVarianteDto, IVarianteImagenDto, IVarianteImagenPaginable, IVarianteRequest, IVarianteResumen, IVarianteResumenPaginable } from '../models/variante.model';
import { IPedidoVarianteDTO } from '../models/pedido-variante.model';
import { IStockDisponible } from '../models/stock-disponible.model';

/** Respuesta de `PUT` y `DELETE /v1/precios/articulo/{varianteId}`. */
export interface IPreciosArticulo {
  varianteId:     number;
  precioVenta:    number;
  precioRebaja:   number;
  /** true = el artículo tiene precio propio; false = cobra el de su producto. */
  propio:         boolean;
  /** true = se vende al descuento ("Precio descuento" en el 💲). */
  usarDescuento:  boolean;
  /** Al que se vende: precioRebaja con usarDescuento, si no precioVenta. */
  precioACobrar:  number;
  vendeBajoCosto: boolean;
}

/** El precio con descuento de UN artículo, pedido al momento (R9). */
export interface IDescuentoArticulo {
  varianteId:     number;
  /** 0 si no tiene descuento. */
  precioRebaja:   number;
  tieneDescuento: boolean;
}

@Injectable({ providedIn: 'root' })
export class VarianteService {
  // Renombre variante → artículo (2026-10-01): /v2/articulos es el mismo recurso que
  // /v1/variantes (mismo controller en el back, mismas reglas de seguridad). /v1 sigue vivo.
  private readonly url = `${environment.api_Url}/v2/articulos`;

  // Para pasar la variante al componente de edición
  private _varianteUpdate = new BehaviorSubject<IVariante | null>(null);
  varianteUpdate$ = this._varianteUpdate.asObservable();

  setVarianteUpdate(v: IVariante): void { this._varianteUpdate.next(v); }
  clearVarianteUpdate(): void { this._varianteUpdate.next(null); }
  get varianteParaEditar(): IVariante | null { return this._varianteUpdate.getValue(); }

  private _cache: IVarianteResumen[] = [];
  private _paginaCache = 1;
  private _totalPaginasCache = 0;
  private _initialized = false;
  private _terminoCache = '';

  // Estado de los filtros de tienda/buscar (admin y públicos) -- independiente de _cache/
  // _initialized a propósito: antes, cada vez que había un filtro activo se llamaba
  // invalidarCache() y el resultado filtrado NUNCA se volvía a guardar, así que salir de la
  // pantalla y volver siempre perdía tanto los resultados como los checkboxes marcados
  // (reportado 2026-09-02: "si selecciono filtro y me voy a otros lados... quiero que se
  // mantenga"). Guarda un objeto de forma libre -- el componente decide qué campos manda.
  private _filtrosCache: Record<string, unknown> | null = null;
  get filtrosCache(): Record<string, unknown> | null { return this._filtrosCache; }
  setFiltrosCache(filtros: Record<string, unknown> | null): void { this._filtrosCache = filtros; }

  get variantesCache(): IVarianteResumen[] { return this._cache; }
  get paginaCache(): number { return this._paginaCache; }
  get totalPaginasCache(): number { return this._totalPaginasCache; }
  get initialized(): boolean { return this._initialized; }
  get terminoCache(): string { return this._terminoCache; }

  setCache(variantes: IVarianteResumen[], pagina: number, totalPaginas: number, termino = ''): void {
    this._cache = variantes;
    this._paginaCache = pagina;
    this._totalPaginasCache = totalPaginas;
    this._terminoCache = termino;
    this._initialized = true;
  }

  // No toca _filtrosCache -- invalidarCache() se llama tanto al filtrar (donde SÍ queremos
  // recordar el filtro para la próxima vez) como al mutar datos en otra pantalla (donde no
  // aplica). Los filtros se limpian explícitamente desde limpiarFiltrosAdmin/Publicos.
  invalidarCache(): void {
    this._initialized = false;
    this._terminoCache = '';
  }

  constructor(private readonly http: HttpClient, authService: AuthService) {
    // La lista trae el precio con descuento solo si quien la pidió es admin. Al entrar o salir
    // como admin se tira la que haya en memoria: si no, el admin reusaba la que cargó como
    // visitante (sin descuento, y el carrito mostraba "—") y el siguiente en usar el equipo
    // heredaba la del admin.
    authService.userRoles$.pipe(
      map(roles => roles.includes('ROLE_ADMIN')),
      distinctUntilChanged()
    ).subscribe(() => {
      this.invalidarCache();
      this._cache = [];
      this._filtrosCache = null;
    });
  }

  getPaginado(pagina: number, size: number): Observable<IVarianteResumenPaginable> {
    return this.http.get<{ data: IVarianteResumenPaginable }>(`${this.url}/paginado?pagina=${pagina}&size=${size}`)
      .pipe(map(res => res.data));
  }

  // ⚠️ ADMIN-only desde 2026-08-11 (devuelve la entidad cruda, con `precioCosto`). No usarlo
  // desde ninguna pantalla pública — ver `resolverProductoId()` justo abajo.
  getOne(id: number): Observable<IVariante> {
    return this.http.get<{ data: IVariante }>(`${this.url}/getOne/${id}`)
      .pipe(map(res => res.data));
  }

  /**
   * Resuelve a qué producto pertenece una variante. **Público** — existe justamente para que la
   * ficha de producto no tenga que llamar `getOne` (que ya es ADMIN-only) solo para conseguir
   * este dato. Es lo único que hace falta cuando alguien entra por un link directo.
   */
  resolverProductoId(varianteId: number): Observable<number> {
    return this.http
      .get<{ data: { productoId: number } }>(`${this.url}/${varianteId}/producto-id`)
      .pipe(map(res => res.data.productoId));
  }

  getPorProducto(productoId: number): Observable<IVarianteDto[]> {
    return this.http.get<{ data: IVarianteDto[] }>(`${this.url}/porProducto/${productoId}`)
      .pipe(map(res => res.data));
  }

  getPorProductoPaginadoResumen(productoId: number, pagina: number, size: number): Observable<IVarianteResumenPaginable> {
    return this.http.get<{ data: IVarianteResumenPaginable }>(
      `${this.url}/porProducto/${productoId}/paginado/resumen?pagina=${pagina}&size=${size}`
    ).pipe(map(res => res.data));
  }

  buscar(params: { termino: string; pagina?: number; size?: number }): Observable<IVarianteResumenPaginable> {
    const { termino, pagina = 1, size = 10 } = params;
    const q = `termino=${encodeURIComponent(termino)}&pagina=${pagina}&size=${size}`;
    return this.http.get<{ data: IVarianteResumenPaginable }>(`${this.url}/buscar?${q}`)
      .pipe(map(res => res.data));
  }

  // Buscador de "Agregar / Cambiar artículo" del detalle de pedido: solo artículos con stock y
  // habilitados (artículo y modelo), sin caché en el back. Nunca 404: sin resultados, t: [].
  buscarParaPedido(params: { termino: string; pagina?: number; size?: number }): Observable<IVarianteResumenPaginable> {
    const { termino, pagina = 1, size = 20 } = params;
    const httpParams = new HttpParams().set('termino', termino).set('pagina', String(pagina)).set('size', String(size));
    return this.http.get<{ data: IVarianteResumenPaginable }>(`${this.url}/para-pedido`, { params: httpParams })
      .pipe(map(res => res.data));
  }

  // Catálogo público con filtros combinables (AND). Todos los parámetros son opcionales — a
  // diferencia de /buscar, nunca 404: sin resultados devuelve t: [].
  buscarFiltrado(
    filtros: { termino?: string; precioMin?: number; precioMax?: number; talla?: string; color?: string; marca?: string; categoria?: string },
    pagina = 1, size = 10
  ): Observable<IVarianteResumenPaginable> {
    let params = new HttpParams().set('pagina', String(pagina)).set('size', String(size));
    if (filtros.termino)   params = params.set('termino', filtros.termino);
    if (filtros.precioMin !== undefined) params = params.set('precioMin', String(filtros.precioMin));
    if (filtros.precioMax !== undefined) params = params.set('precioMax', String(filtros.precioMax));
    if (filtros.talla)  params = params.set('talla', filtros.talla);
    if (filtros.color)  params = params.set('color', filtros.color);
    if (filtros.marca)  params = params.set('marca', filtros.marca);
    if (filtros.categoria) params = params.set('categoria', filtros.categoria);

    return this.http.get<{ data: IVarianteResumenPaginable }>(`${this.url}/buscar-filtrado`, { params })
      .pipe(map(res => res.data));
  }

  // Valores reales del catálogo visible (para armar dropdowns/slider sin adivinar opciones).
  filtrosDisponibles(): Observable<IFiltrosDisponibles> {
    return this.http.get<{ data: IFiltrosDisponibles }>(`${this.url}/filtros-disponibles`)
      .pipe(map(res => res.data));
  }

  /** Agrega fotos a un artículo que ya existe SIN tocar nada más de él. Devuelve cuántas se agregaron. */
  agregarImagenes(varianteId: number, imagenes: Array<{ base64: string; extension: string; nombreImagen: string }>): Observable<number> {
    return this.http.post<{ data: number }>(`${this.url}/${varianteId}/imagenes`, imagenes).pipe(map(r => r.data));
  }

  /** Crea/actualiza una o varias variantes en una sola petición. */
  save(data: IVarianteRequest[]): Observable<{ data: IVariante[] }> {
    return this.http.post<{ data: IVariante[] }>(`${this.url}/guardarConImagenes`, data);
  }

  update(id: number, data: IVarianteRequest): Observable<{ data: IVariante[] }> {
    return this.http.post<{ data: IVariante[] }>(`${this.url}/guardarConImagenes`, [{ ...data, id }]);
  }

  /**
   * Baja logica del modelo: lo deja en habilitado=0 y le borra las imagenes. NO borra la fila --
   * hay 13 tablas que apuntan a variante (pedidos, ventas, resenas, favoritos...) y el historial
   * quedaria roto.
   *
   * Antes apuntaba a /delete, que es el metodo heredado del AbstractController del back: un stub
   * vacio que devuelve null sin hacer nada.
   */
  darDeBaja(id: number): Observable<any> {
    return this.http.delete(`${this.url}/deleteBy/${id}`);
  }

  /**
   * Precio propio de UN artículo: los demás del producto no cambian (2026-09-29).
   * `precioRebaja` 0 = sin descuento. Lo ya vendido conserva su precio.
   */
  /**
   * El descuento ya no viaja en la lista de la tienda (R9): se pide cuando el admin lo destapa, lo
   * aplica o abre el 💲. Quien lo pide lo usa y lo suelta; no se guarda en el servicio.
   */
  descuentoArticulo(varianteId: number): Observable<IDescuentoArticulo> {
    return this.http.get<IDescuentoArticulo>(`${environment.api_Url}/v1/precios/articulo/${varianteId}/descuento`);
  }

  cambiarPrecioArticulo(varianteId: number, precioVenta: number, precioRebaja: number,
                        usarDescuento: boolean): Observable<IPreciosArticulo> {
    return this.http.put<IPreciosArticulo>(
      `${environment.api_Url}/v1/precios/articulo/${varianteId}`, { precioVenta, precioRebaja, usarDescuento });
  }

  /** Le quita el precio propio al artículo: vuelve a cobrar el de su producto. */
  usarPrecioDelProducto(varianteId: number): Observable<IPreciosArticulo> {
    return this.http.delete<IPreciosArticulo>(`${environment.api_Url}/v1/precios/articulo/${varianteId}`);
  }

  eliminarImagenes(varianteId: number, imageIds: string[]): Observable<{ data: string }> {
    return this.http.delete<{ data: string }>(`${this.url}/${varianteId}/imagenes`, { body: imageIds });
  }

  eliminarImagenesV2(varianteId: number, imageIds: string[]): Observable<{ data: string }> {
    return this.http.delete<{ data: string }>(`${this.url}/${varianteId}/imagenes`, { body: imageIds });
  }

  eliminarTodasImagenesVariantes(varianteIds: number[]): Observable<{ data: string }> {
    return this.http.delete<{ data: string }>(`${this.url}/imagenes`, { body: varianteIds });
  }

  eliminarTodasImagenesVariantesV2(varianteIds: number[]): Observable<{ data: string }> {
    return this.http.delete<{ data: string }>(`${this.url}/imagenes`, { body: varianteIds });
  }

  getImagenesPaginado(id: number, pagina: number, size: number): Observable<IVarianteImagenPaginable> {
    return this.http.get<{ data: IVarianteImagenPaginable }>(
      `${this.url}/imagenes/${id}/paginado?pagina=${pagina}&size=${size}`
    ).pipe(map(res => res.data));
  }

  // Este endpoint sale a la red por dentro: el back le pregunta al micro de imagenes que ids
  // siguen existiendo antes de contestar. Si el micro no responde, sin este timeout el
  // observable se queda colgado para siempre -- y el overlay global del LoadingInterceptor,
  // que solo se baja en finalize(), deja la pantalla entera sin responder a un clic.
  getImagenesVariante(varianteId: number): Observable<IVarianteImagenDto[]> {
    return this.http.get<{ data: IVarianteImagenDto[] }>(`${this.url}/imagenes/${varianteId}`)
      .pipe(timeout(15000), map(res => res?.data ?? []));
  }

  getImagenesVarianteV2(varianteId: number): Observable<IVarianteImagenDto[]> {
    return this.http.get<{ data: IVarianteImagenDto[] }>(`${this.url}/imagenes/${varianteId}`)
      .pipe(map(res => res?.data ?? []));
  }

  setPrincipalVariante(imagenId: string): Observable<any> {
    return this.http.put<any>(`${this.url}/imagenes/${imagenId}/principal`, null);
  }

  getAll(page: number, size: number): Observable<IVarianteResumenPaginable> {
    return this.http.get<{ data: IVarianteResumenPaginable }>(`${this.url}/getAll?page=${page}&size=${size}`)
      .pipe(map(res => res.data));
  }

  // Filtro combinado de admin: cada dimension es independiente y tri-estado (true/false/omitido
  // = cualquiera), se combinan entre si con AND. nombreOCodigo se combina libremente con los 3.
  adminFiltrar(
    filtros: { nombreOCodigo?: string; conStock?: boolean; conImagenes?: boolean; habilitado?: boolean;
               codigoGenerado?: boolean; todosLosCodigos?: boolean; fechaDesde?: string; fechaHasta?: string;
               talla?: string; color?: string; marca?: string; categoria?: string; precioMin?: number; precioMax?: number },
    pagina: number, size: number
  ): Observable<IVarianteResumenPaginable> {
    let params = new HttpParams()
      .set('pagina', String(pagina))
      .set('size', String(size));

    if (filtros.nombreOCodigo) params = params.set('nombreOCodigo', filtros.nombreOCodigo);
    if (filtros.conStock !== undefined) params = params.set('conStock', String(filtros.conStock));
    if (filtros.conImagenes !== undefined) params = params.set('conImagenes', String(filtros.conImagenes));
    if (filtros.habilitado !== undefined) params = params.set('habilitado', String(filtros.habilitado));
    // true = solo borradores de carga rápida con código autogenerado (BRD-...);
    // false u omitido = solo código real. Filtra por el producto padre.
    if (filtros.codigoGenerado !== undefined) params = params.set('codigoGenerado', String(filtros.codigoGenerado));
    // true = las dos casillas marcadas: generados y reales juntos (el back ignora codigoGenerado).
    if (filtros.todosLosCodigos) params = params.set('todosLosCodigos', 'true');
    // Rango de fecha de creacion (yyyy-MM-dd) — independientes entre si, se combinan con AND.
    if (filtros.fechaDesde) params = params.set('fechaDesde', filtros.fechaDesde);
    if (filtros.fechaHasta) params = params.set('fechaHasta', filtros.fechaHasta);
    // Los del catálogo también aquí (2026-10-08): Tienda combina todos los filtros en una búsqueda.
    if (filtros.talla) params = params.set('talla', filtros.talla);
    if (filtros.color) params = params.set('color', filtros.color);
    if (filtros.marca) params = params.set('marca', filtros.marca);
    if (filtros.categoria) params = params.set('categoria', filtros.categoria);
    if (filtros.precioMin !== undefined && filtros.precioMin !== null) params = params.set('precioMin', String(filtros.precioMin));
    if (filtros.precioMax !== undefined && filtros.precioMax !== null) params = params.set('precioMax', String(filtros.precioMax));

    return this.http.get<{ mensaje: string; data: IVarianteResumenPaginable }>(`${this.url}/admin/filtrar`, { params })
      .pipe(map(res => res.data));
  }

  habilitarVariante(id: number, habilitar: boolean): Observable<any> {
    return this.http.put(`${this.url}/${id}/habilitar?habilitar=${habilitar}`, {});
  }

  habilitarLote(ids: number[], habilitar: boolean): Observable<any> {
    return this.http.put(`${this.url}/admin/habilitar-lote`, { ids, habilitar });
  }

  inicializarDesdeProducto(form: FormData): Observable<{ mensaje: string; data: any[] }> {
    return this.http.post<{ mensaje: string; data: any[] }>(`${this.url}/inicializarDesdeProducto`, form);
  }

  independizar(varianteId: number, body: IIndependizarRequest): Observable<{ mensaje: string; data: IIndependizarResponse }> {
    return this.http.post<{ mensaje: string; data: IIndependizarResponse }>(
      `${this.url}/${varianteId}/independizar`, body
    );
  }

  diagnosticoImagenes(varianteId: number): Observable<any> {
    return this.http.get(`${this.url}/admin/diagnostico-imagenes/${varianteId}`);
  }

  guardarPedidoVariante(data: IPedidoVarianteDTO): Observable<any> {
    return this.http.post<any>(`${environment.api_Url}/v1/pedidos/savePedido`, data);
  }

  saveVentaDirecta(data: IVentaDirectaRequest): Observable<IVentaDirectaResponse> {
    return this.http.post<IVentaDirectaResponse>(`${environment.api_Url}/v1/ventas/save`, data);
  }

  // "Agregar mi compra" — el cliente vincula a su cuenta una venta de mostrador que se
  // registró con clienteSinRegistro. Requiere sesión (cualquier cliente, no admin).
  reclamarVenta(codigo: string): Observable<{ data: string }> {
    return this.http.post<{ data: string }>(`${environment.api_Url}/v1/ventas/reclamar`, { codigo });
  }

  // ── Cliente sin registro con verificación de correo (2026-07-22) ─────────
  // Antes "Agregar cliente sin registro" solo guardaba el formulario en memoria y se
  // mandaba embebido (clienteSinRegistroDto) hasta el POST de la venta — sin verificar
  // nada. Ahora se crea primero (con correoVerificado=false) para poder verificar el
  // correo ANTES de cobrar; solo cuenta para la elegibilidad de rifa si queda verificado
  // o si el cliente dio teléfono.
  crearClienteSinRegistro(dto: IClienteSinRegistro): Observable<IClienteSinRegistroCreado> {
    return this.http.post<{ data: IClienteSinRegistroCreado }>(`${environment.api_Url}/v1/clientes-sin-registro`, dto)
      .pipe(map(r => r.data));
  }

  /** Clientes sin registro que ya compraron, por nombre completo o teléfono (3 letras o más). Para usar su saldo a favor en Venta directa. */
  buscarClientesSinRegistro(texto: string): Observable<IClienteSinRegistroEncontrado[]> {
    return this.http.get<{ data: IClienteSinRegistroEncontrado[] }>(`${environment.api_Url}/v1/clientes-sin-registro/buscar`,
      { params: { texto } }).pipe(map(respuesta => respuesta.data ?? []));
  }

  enviarCodigoClienteSinRegistro(id: number): Observable<any> {
    return this.http.post<any>(`${environment.api_Url}/v1/clientes-sin-registro/${id}/enviar-codigo`, {});
  }

  verificarCodigoClienteSinRegistro(id: number, codigo: string): Observable<any> {
    return this.http.post<any>(`${environment.api_Url}/v1/clientes-sin-registro/${id}/verificar-codigo`, { codigo });
  }

  /**
   * Cuánto stock del producto queda sin repartir entre sus artículos.
   *
   * No es público: expone el inventario real del negocio. Cuelga del permiso de pantalla que
   * ya existe (`productos/buscar`, `productos/agregar`, `tienda/venta`, `tienda/update`), así
   * que no hace falta ninguna migración.
   */
  // El back responde la disponibilidad directo, sin envolverla en `data`. Antes se leía `r.data`
  // (undefined) y el recuadro de stock del modelo nunca aparecía en Agregar artículo (2026-10-08).
  stockDisponible(productoId: number): Observable<IStockDisponible> {
    return this.http.get<IStockDisponible | { data: IStockDisponible }>(`${environment.api_Url}/v1/stock/producto/${productoId}`)
      .pipe(map(r => ('data' in r ? r.data : r)));
  }

  /** Agregar (+) o quitar (−) stock al modelo, al momento (Agregar artículo, 2026-10-08). */
  ajustarStockModelo(productoId: number, ajuste: number): Observable<IStockDisponible> {
    return this.http.put<IStockDisponible>(`${environment.api_Url}/v1/stock/producto/${productoId}/ajuste`, { ajuste });
  }
}

export interface IVentaDirectaRequest {
  /** "¿Ya se lo llevó?" (back 2026-10-06). Sin mandar: contado e Ir pagando sí, Apartado no. */
  entregado?:    boolean;
  usuarioId:     number;
  clienteId:     number;
  pagosYMesesId?: number;
  montoDado?:    number;
  /** Parte del total de contado que sale del saldo a favor del cliente sin registro (R12 del back, 2026-12-20). */
  montoConSaldo?: number;
  tipoPedido?:   'NORMAL' | 'APARTADO' | 'FIADO';
  observaciones?: string;
  nombreReceptor?: string;
  direccionEntrega?: string;
  fechaEntrega?: string;
  lugarEntregaId?: number;
  urlFacebook?: string;
  clienteSinRegistroDto?: IClienteSinRegistro,
  // Preferido: id de un ClienteSinRegistro ya creado/verificado (POST /v1/clientes-sin-registro).
  // clienteSinRegistroDto queda como fallback por compatibilidad — el flujo nuevo del front
  // siempre manda el id una vez que el modal ya lo creó.
  clienteSinRegistroId?: number,
  /** Campaña vigente (back 2026-11-07): código del cliente, check «Cliente recurrente» y aviso de privacidad. */
  campana?: { codigo?: string; recurrenteManual: boolean; aceptaPrivacidad: boolean };
  detalles: {
    productoId:   number;
    varianteId:   number | null;
    cantidad:     number;
    precioVenta:  number;
    subTotal:     number;
    promocionId?: number;
  }[];
  notificacion?: {
    enviarCorreo?:   boolean;
    correo?:         string;
    ticketHtml?:     string;
  };
}

export interface IClienteSinRegistro {
      nombre_persona: string;
      segundo_nombre: string;
      apeido_Paterno: string;
      apeido_Materno: string;
      fecha_Nacimiento: string;
      sexo: string;
      correo_Electronico: string;
      numero_Telefonico: string;
}

// Response de POST /v1/clientes-sin-registro — misma entidad, en camelCase real
// (el request sigue en snake_case porque así lo espera el back en ese endpoint).
export interface IClienteSinRegistroEncontrado {
  id: number;
  nombrePersona: string;
  apeidoPaterno: string | null;
  nombreCompleto: string;
  numeroTelefonico: string | null;
  correoElectronico: string | null;
  correoVerificado: boolean;
}

export interface IClienteSinRegistroCreado {
  id: number;
  nombrePersona: string;
  segundoNombre: string | null;
  apeidoPaterno: string | null;
  apeidoMaterno: string | null;
  fechaNacimiento: string | null;
  sexo: string | null;
  correoElectronico: string | null;
  numeroTelefonico: string | null;
  correoVerificado: boolean;
  codigoVerificacion: string | null;
  codigoVerificacionExpira: string | null;
}
export interface IIndependizarRequest {
  nombre: string;
  descripcion?: string;
  marca?: string;
  color?: string;
  contenido?: string;
  piezas?: number;
  precioCosto: number;
  precioVenta: number;
  precioRebaja?: number;
  palabraClaveId?: number | null;
  codigoBarras: string;
  imagenPrincipalId?: string | null;
}

export interface IIndependizarResponse {
  productoNuevoId: number;
  codigoBarras: string;
  stockProductoOrigenRestante: number;
}

export interface IVentaDirectaResponse {
  ventaId:          number | null;
  pedidoId:         number | null;
  tipoPago:         string | null;
  requiereTerminal: boolean;
  totalVenta:       number;
  meses:            string | null;
  descripcionPago:  string | null;
  correoEnviado?:   boolean;
  whatsappEnviado?: boolean;
  erroresEnvio?:    string[];
  /** true: la venta quedó como pedido Pendiente y se cobra por /v1/pagos-tarjeta (módulo nuevo) con `pedidoId`. */
  cobroConModuloNuevo?: boolean;
  /** Los renglones tal como los cobró el back (back 2026-11-08), para el ticket: precio normal y precio cobrado. */
  renglones?: { nombre: string; cantidad: number; precioNormal: number; precioCobrado: number;
                conDescuentoDeCampana?: boolean; conDescuentoDeGrupo?: boolean }[];
}
