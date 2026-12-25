import { CompartirImagenesVarianteDto } from './../producto/detalle-producto/detalle-producto.component';
import { IVentaDirectaRequest } from './../../ventas/venta-producto/models/ventaDirectaRequest.model';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from 'src/environments/environment';
import { IProducto, IProductoDTO, IProductoPaginable } from '../producto/models';
import { IGastos } from 'src/app/gastos/models';
import { ICliente } from 'src/app/clietes/models';
import { IRifa } from 'src/app/rifas/agregar-rifa/rifa/rifa.model';
import { IProductoDTOImagenes, IProductoDTORec } from '../producto/models/producto.dto.model';

@Injectable({
    providedIn: 'root'
})
export class ProductoService {
    /** Lo más largo que acepta `buscarNombreOrCodigoBarra` en el back. */
    static readonly LARGO_MAXIMO_DE_BUSQUEDA = 100;


    private readonly url: string = `${environment.api_Url}/v1/productos`;
    private readonly urlImg: string = `${environment.api_Url}/v1/imagenes`;
    private readonly microImagenes: string = `${environment.api_imagenes}/v1/producto-imagen`;

    public productoUpdate = new BehaviorSubject<IProductoDTOImagenes | null>(null);
    productoUpdate$ = this.productoUpdate.asObservable();

    // ── Caché de búsqueda ──────────────────────────────────────────
    private _prodCache: IProductoDTO[] = [];
    private _prodPagina = 1;
    private _prodTotal = 0;
    private _prodTermino = '';
    private _prodInit = false;

    get prodCache(): IProductoDTO[] { return this._prodCache; }
    get prodPaginaCache(): number { return this._prodPagina; }
    get prodTotalCache(): number { return this._prodTotal; }
    get prodTerminoCache(): string { return this._prodTermino; }
    get prodInitialized(): boolean { return this._prodInit; }

    // Estado de los filtros de productos/buscar (Modelos) -- independiente de _prodInit a
    // propósito, mismo patrón que VarianteService.filtrosCache (tienda/buscar): antes, cada
    // filtro activo invalidaba el caché sin volver a guardarlo, así que salir de la pantalla y
    // volver siempre perdía los checkboxes marcados (2026-09-02: "para tienda y producto en
    // buscar... quería que se guardara su estado").
    private _prodFiltrosCache: Record<string, unknown> | null = null;
    get prodFiltrosCache(): Record<string, unknown> | null { return this._prodFiltrosCache; }
    setProdFiltrosCache(filtros: Record<string, unknown> | null): void { this._prodFiltrosCache = filtros; }

    setProdCache(items: IProductoDTO[], pagina: number, totalPaginas: number, termino = ''): void {
        this._prodCache = items;
        this._prodPagina = pagina;
        this._prodTotal = totalPaginas;
        this._prodTermino = termino;
        this._prodInit = true;
    }

    invalidarProdCache(): void {
        this._prodInit = false;
        this._prodTermino = '';
    }

    constructor(
        private readonly http: HttpClient
    ) { }

    // 🌐 Obtener datos
    getData(page: number, size: number): Observable<IProductoPaginable<IProductoDTO[]>> {
        return this.http.get<IProductoPaginable<IProductoDTO[]>>(`${this.url}/obtenerProductos?size=${size}&page=${page}`);
    }

    // 🌐 Obtener datos
    getDataImg(id: number, page: number, size: number): Observable<any> {
        return this.http.get(`${this.urlImg}/${id}/detalle?size=${size}&page=${page}`, { responseType: 'text' }).pipe(
            map(text => JSON.parse(text.replace(/"(\w+)":\s*(\d{16,})/g, '"$1":"$2"')))
        );
    }

    getDataGeneric<R>(id: number): Observable<R> {
        return this.http.get<R>(`${this.url}/findById/${id}`);
    }


    /**
     * GET /v1/imagenes/{id}/detalle
     * Devuelve 204 (null) si el producto no tiene imágenes en disco en vez de lanzar error.
     * El front NO crashea; solo se loguea el aviso.
     */
    getDataImgV2(id: number, page: number, size: number): Observable<any | null> {
        return this.http.get(
            `${this.urlImg}/${id}/detalle?size=${size}&page=${page}`,
            { observe: 'response', responseType: 'text' }
        ).pipe(
            map(response => {
                if (response.status === 204) {
                    console.log(`[imagen-v2] productoId=${id} — sin imágenes en disco`);
                    return null;
                }
                return JSON.parse(response.body!.replace(/"(\w+)":\s*(\d{16,})/g, '"$1":"$2"'));
            }),
            catchError(err => {
                console.error(`[imagen-v2] Error al obtener imágenes del productoId=${id}`, err);
                return of(null);
            })
        );
    }

    // 🌐 Obtener datos
    /**
     * `todos`: Agregar artículo pide también los modelos sin stock, deshabilitados y dados de baja.
     * El back solo lo respeta con el permiso "ver-todos-los-modelos" (o admin); si no, lo ignora.
     */
    getDataNombreCodigoBarra(page: number, size: number, buscar: string, todos = false): Observable<IProductoPaginable<IProductoDTO[]>> {
        const extra = todos ? '&todos=true' : '';
        // X4 (QA 2026-12-12): el back responde 400 con más de 100 caracteres. Se recorta aquí,
        // en el único lugar que arma esta URL, para que ningún buscador llegue a ese error.
        const textoBuscado = (buscar ?? '').slice(0, ProductoService.LARGO_MAXIMO_DE_BUSQUEDA);
        return this.http.get<IProductoPaginable<IProductoDTO[]>>(`${this.url}/buscarNombreOrCodigoBarra?size=${size}&page=${page}&nombre=${encodeURIComponent(textoBuscado)}${extra}`);
    }

    // 🌐 Obtener datos
    saveVenta(request: IVentaDirectaRequest): Observable<any> {
        return this.http.post(`${environment.api_Url}/v1/ventas/save`, request);
    }

    // 🌐 Obtener datos
    getTotalVenta(): Observable<any> {
        return this.http.get(`${environment.api_Url}/v1/ventas/getTotalVentas`);
    }

    // 🌐 Obtener datos
    saveGasto(det: IGastos): Observable<any> {
        return this.http.post(`${environment.api_Url}/v1/gastos/save`, det);
    }
    getDataGastos(page: number, size: number): Observable<IProductoPaginable<IGastos[]>> {
        return this.http.get<IProductoPaginable<IGastos[]>>(`${environment.api_Url}/v1/gastos/getGastos?size=${size}&page=${page}`);
    }

    // 🌐 Obtener datos
    saveProducto(det: IProducto): Observable<any> {
        return this.http.post(`${environment.api_Url}/v1/productos/save`, det);
    }


    // 🌐 Obtener datos
    saveCliente(det: ICliente): Observable<any> {
        return this.http.post(`${environment.api_Url}/v1/clientes/save`, det);
    }

    // 🌐 Obtener datos
    getClientesRifaPorHora(inicio: string, fin: string, palabraRifa: string): Observable<any> {
        return this.http.get(`${environment.api_Url}/v1/rifa/getRifasPorHora?inicio=${inicio}&fin=${fin}&palabraRifa=${palabraRifa}`);
    }

    // 🌐 Obtener datos
    saveRifa(det: IRifa): Observable<any> {
        return this.http.post(`${environment.api_Url}/v1/rifa/save`, det);
    }

    deleteImagen(id: string): Observable<any> {
        return this.http.delete(`${this.microImagenes}/${id}`);
    }

    getImagenesProducto(productoId: number, pagina = 1, size = 8): Observable<any> {
        return this.http.get(`${this.microImagenes}/listar/${productoId}?pagina=${pagina}&size=${size}`);
    }

    getImagenFileMicro(url: string, mimeType = 'image/jpeg'): Observable<string> {
        return this.http.get(url, { responseType: 'blob', observe: 'response' })
            .pipe(map(response => {
                if (response.status === 204 || !response.body) throw new Error('sin-imagen');
                // El back devuelve application/octet-stream — se fuerza el MIME type real
                const typedBlob = new Blob([response.body], { type: mimeType });
                return URL.createObjectURL(typedBlob);
            }));
    }

    agregarProducto(producto: IProductoDTOImagenes) {
        this.productoUpdate.next(producto);
    }

    limpiarCarrito() {
        this.productoUpdate.next(null);
    }

    get obtenerProducto(): IProductoDTOImagenes | null {
        return this.productoUpdate.getValue();
    }

    deleteProductoPorId(id: number): Observable<any> {
        return this.http.delete(`${this.url}/deleteBy/${id}`);
    }

    // Filtro combinado de admin: cada dimension es independiente y tri-estado (true/false/omitido
    // = cualquiera), se combinan entre si con AND. nombreOCodigo se combina libremente con los 3.
    adminFiltrar(
        filtros: { nombreOCodigo?: string; conStock?: boolean; conImagenes?: boolean; habilitado?: boolean; codigoGenerado?: boolean; todosLosCodigos?: boolean;
                   fechaDesde?: string; fechaHasta?: string; categoria?: string; sinCategoria?: boolean; stockPrimero?: boolean },
        page: number, size: number
    ): Observable<IProductoPaginable<IProductoDTO[]>> {
        let params = new HttpParams()
            .set('page', String(page))
            .set('size', String(size));

        if (filtros.nombreOCodigo) params = params.set('nombreOCodigo', filtros.nombreOCodigo);
        if (filtros.conStock !== undefined) params = params.set('conStock', String(filtros.conStock));
        if (filtros.conImagenes !== undefined) params = params.set('conImagenes', String(filtros.conImagenes));
        if (filtros.habilitado !== undefined) params = params.set('habilitado', String(filtros.habilitado));
        if (filtros.codigoGenerado !== undefined) params = params.set('codigoGenerado', String(filtros.codigoGenerado));
        if (filtros.todosLosCodigos) params = params.set('todosLosCodigos', 'true');
        // Rango de fecha de creacion (yyyy-MM-dd, dia calendario) — pensado para encontrar
        // "lo que se cargo hoy" en carga rapida de imagenes. Los 2 son independientes entre si.
        if (filtros.fechaDesde) params = params.set('fechaDesde', filtros.fechaDesde);
        if (filtros.fechaHasta) params = params.set('fechaHasta', filtros.fechaHasta);
        if (filtros.categoria) params = params.set('categoria', filtros.categoria);
        // "Otros" = productos sin categoría (back entrega 5 de fletes).
        if (filtros.sinCategoria) params = params.set('sinCategoria', 'true');
        // Los de stock > 0 primero y los agotados al final.
        if (filtros.stockPrimero) params = params.set('stockPrimero', 'true');

        return this.http.get<IProductoPaginable<IProductoDTO[]>>(`${this.url}/admin/filtrar`, { params });
    }

    habilitarProducto(id: number, habilitar: boolean): Observable<any> {
        return this.http.put(`${this.url}/${id}/habilitar?habilitar=${habilitar}`, {});
    }

    habilitarLote(ids: number[], habilitar: boolean): Observable<any> {
        return this.http.put(`${this.url}/admin/habilitar-lote`, { ids, habilitar });
    }

    descargarReporteExcel(): Observable<Blob> {
        return this.http.get(`${this.url}/admin/sin-articulos/reporte`, { responseType: 'blob' });
    }

    diagnosticoImagenes(productoId: number): Observable<any> {
        return this.http.get(`${this.url}/admin/diagnostico-imagenes/${productoId}`);
    }

    /**
     * Categorías para el selector de Productos → Buscar (back 2026-11-10): arreglo JSON plano de strings en MAYÚSCULAS, incluye productos sin
     * artículos o deshabilitados (filtros-disponibles solo trae las de artículos a la venta). Quien llama hace el fallback si falla.
     */
    categoriasAdmin(): Observable<string[]> {
        return this.http.get<string[]>(`${this.url}/admin/categorias`).pipe(
            map(r => Array.isArray(r) ? r.filter((c): c is string => typeof c === 'string' && !!c.trim()) : []));
    }

    compartirImagenesVariante(compartirImagenesVarianteDto: CompartirImagenesVarianteDto): Observable<any> {
        return this.http.post(`${this.url}/compartir-imagenes-articulos`, compartirImagenesVarianteDto);
    }
}
