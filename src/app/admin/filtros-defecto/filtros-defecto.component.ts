import { Component, OnInit } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import Swal from 'sweetalert2';
import { IFiltroDefecto, IFiltrosPorDefecto, NegocioService } from 'src/app/negocio/negocio.service';
import { ProductoService } from 'src/app/productos/service/producto.service';
import { VarianteService } from 'src/app/variante/service/variante.service';

type TipoFiltro = 'bool' | 'texto' | 'numero';

interface FilaFiltro {
  clave: string;
  etiqueta: string;
  ayuda?: string;
  tipo: TipoFiltro;
  /** Solo existe en Tienda → Buscar: la casilla «Productos» no se puede marcar. */
  soloTienda: boolean;
  opciones: string[];
  valor: string | number | boolean | null;
  tienda: boolean;
  productos: boolean;
}

/**
 * Configuración → Filtros por defecto (solo administrador). Por cada filtro de Tienda → Buscar y Productos → Buscar se elige su valor y en cuál
 * de las dos pantallas viene puesto al abrir (casilla «Tienda», «Productos» o las dos). Antes «JUGUETES» estaba fijo en el código.
 * Lo guarda `PUT /v1/negocio/filtros-por-defecto`, que REEMPLAZA todo: por eso no se deja guardar hasta haber cargado lo que ya había.
 */
@Component({
  selector: 'app-filtros-defecto',
  templateUrl: './filtros-defecto.component.html',
  styleUrls: ['./filtros-defecto.component.scss']
})
export class FiltrosDefectoComponent implements OnInit {

  filas: FilaFiltro[] = [];
  cargado = false;
  guardando = false;

  constructor(
    private readonly negocio: NegocioService,
    private readonly productos: ProductoService,
    private readonly variantes: VarianteService
  ) {}

  ngOnInit(): void {
    forkJoin([
      this.variantes.filtrosDisponibles().pipe(catchError(() => of(null))),
      this.productos.categoriasAdmin().pipe(catchError(() => of([] as string[]))),
      this.negocio.getFiltrosPorDefecto().pipe(catchError(() => of(null)))
    ]).subscribe(([disp, categoriasAdmin, guardados]) => {
      if (guardados === null) {
        Swal.fire({ icon: 'error', title: 'No se pudo cargar', text: 'No se pudo leer lo que ya estaba guardado. Recarga la pantalla.' });
        return;
      }
      const categorias = [...new Set([...(disp?.categorias ?? []), ...categoriasAdmin])].sort();
      this.filas = this.armarFilas(guardados, {
        categorias, tallas: disp?.tallas ?? [], colores: disp?.colores ?? [], marcas: disp?.marcas ?? []
      });
      this.cargado = true;
    });
  }

  private armarFilas(g: IFiltrosPorDefecto, o: { categorias: string[]; tallas: string[]; colores: string[]; marcas: string[] }): FilaFiltro[] {
    const f = (clave: string, etiqueta: string, tipo: TipoFiltro, soloTienda: boolean, opciones: string[] = [], ayuda?: string): FilaFiltro => {
      const d: IFiltroDefecto | undefined = g.filtros?.[clave];
      // Un valor guardado que ya no está en las opciones se agrega para que se vea (y no se pierda al guardar).
      const opc = typeof d?.valor === 'string' && !opciones.includes(d.valor) ? [...opciones, d.valor] : opciones;
      return { clave, etiqueta, ayuda, tipo, soloTienda, opciones: opc, valor: d ? d.valor : (tipo === 'bool' ? true : null), tienda: !!d?.tienda, productos: !!d?.productos };
    };
    return [
      f('filtroCategoria', 'Categoría', 'texto', false, o.categorias),
      f('filtroTalla', 'Talla', 'texto', true, o.tallas),
      f('filtroColor', 'Color', 'texto', true, o.colores),
      f('filtroMarca', 'Marca', 'texto', true, o.marcas),
      f('filtroPrecioMin', 'Precio mínimo ($)', 'numero', true),
      f('filtroPrecioMax', 'Precio máximo ($)', 'numero', true),
      f('mostrarConStock', 'Con stock', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarSinStock', 'Sin stock', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarConImagenes', 'Con imágenes', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarSinImagenes', 'Sin imágenes', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarHabilitados', 'Habilitados', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarNoHabilitados', 'No habilitados', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarCodigoGenerado', 'Código generado', 'bool', false, [], 'Casilla del panel de Filtros (admin)'),
      f('mostrarCodigoReal', 'Código real', 'bool', false, [], 'Casilla del panel de Filtros (admin)')
    ];
  }

  get filasSelect(): FilaFiltro[] { return this.filas.filter(x => x.tipo !== 'bool'); }
  get filasCasillas(): FilaFiltro[] { return this.filas.filter(x => x.tipo === 'bool'); }

  private tieneValor(x: FilaFiltro): boolean {
    if (x.tipo === 'bool') return true;
    if (x.tipo === 'numero') return x.valor !== null && x.valor !== '' && !isNaN(Number(x.valor));
    return !!x.valor;
  }

  /** Cuántos filtros quedan puestos (al menos en una pantalla). */
  get totalActivos(): number { return this.filas.filter(x => x.tienda || x.productos).length; }

  quitarTodos(): void { this.filas.forEach(x => { x.tienda = false; x.productos = false; }); }

  guardar(): void {
    const sinValor = this.filas.filter(x => (x.tienda || x.productos) && !this.tieneValor(x));
    if (sinValor.length) {
      Swal.fire({ icon: 'warning', title: 'Falta elegir el valor', text: 'Elige el valor de: ' + sinValor.map(x => x.etiqueta).join(', ') + ' (o quita sus casillas).' });
      return;
    }
    const filtros: Record<string, IFiltroDefecto> = {};
    this.filas.filter(x => x.tienda || x.productos).forEach(x => {
      filtros[x.clave] = { valor: x.tipo === 'numero' ? Number(x.valor) : (x.tipo === 'bool' ? true : String(x.valor)), tienda: x.tienda, productos: x.productos };
    });
    this.guardando = true;
    this.negocio.actualizarFiltrosPorDefecto({ filtros }).subscribe({
      next: () => {
        this.guardando = false;
        // Las dos pantallas recuerdan en memoria lo último que mostraron (sin la categoría nueva): se olvida para que al abrirlas entren los nuevos.
        this.variantes.setFiltrosCache(null);
        this.variantes.invalidarCache();
        this.productos.setProdFiltrosCache(null);
        this.productos.invalidarProdCache();
        Swal.fire({ icon: 'success', title: '¡Filtros por defecto guardados!', text: 'Se aplican la próxima vez que se abra cada pantalla.', timer: 2000, showConfirmButton: false });
      },
      error: (err) => {
        this.guardando = false;
        Swal.fire({ icon: 'error', title: 'No se guardó', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudieron guardar los filtros por defecto.' });
      }
    });
  }
}
