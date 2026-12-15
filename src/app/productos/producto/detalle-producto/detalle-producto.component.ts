import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IProductoDTO, IProductoPaginable, ImagenUpdateDto } from '../models';
import { ProductoImagenPaginadaDto } from '../models/ProductoImagenDto.model';
import { ProductoService } from '../../service/producto.service';
import { IconService } from 'src/app/Icon/icon.service';
import { IDetalleProducto } from 'src/app/models';
import { CarritoService } from 'src/app/services/carrito/carrito.service';
import { ConfirmationService } from 'primeng/api';
import { AuthService } from 'src/app/auth/auth.service';
import { ImagenesService } from 'src/app/imagene/imagenes.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-detalle-producto',
  templateUrl: './detalle-producto.component.html',
  styleUrls: ['./detalle-producto.component.scss']
})
export class DetalleProductoComponent implements OnInit {
  idProducto!: number;
  products: Product[] | any;
  paginacion?: IProductoPaginable<IProductoDTO[]>;
  responsiveOptions: any[] | any;

  productoDtoImagen: ImagenUpdateDto[] = [];
  producto: any;
  // ── Eliminación por lotes ─────────────────────────────────────────
  // QA 2026-12-15: antes estos botones salían con roles.includes('ROLE_ADMIN') y no se podían
  // dar a otro perfil. Ahora son acciones de productos/buscar que se dan en Gestión de roles
  // (migration_accion_productos_detalle.sql del back).
  get puedeQuitarImagenes(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'quitar-imagenes');
  }
  get puedeCompartirConArticulos(): boolean {
    return this.authService.tieneAccion('productos/buscar', 'compartir-imagenes-articulos');
  }
  imagenesParaEliminar = new Set<ImagenUpdateDto>();
  eliminando = false;
  get totalMarcadas(): number { return this.imagenesParaEliminar.size; }

  existeImagenes: boolean = false;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly service: ProductoService,
    public readonly serviceIcon: IconService,
    public iconImagen: IconService,
    private readonly serviceCarrito: CarritoService,
    private readonly confirmationService: ConfirmationService,
    private readonly authService: AuthService,
    private readonly imagenesService: ImagenesService,
  ) { }

  ngOnInit(): void {
  this.idProducto = +this.route.snapshot.paramMap.get('id')!;
  this.service.getImagenesProducto(this.idProducto, 1, 8).subscribe({
    next: (data: ProductoImagenPaginadaDto) => {
      this.productoDtoImagen = data.listaImagenes ?? [];
      this.existeImagenes = this.imagenesPorProducto();
      this.totalPaginas = data.totalPaginas ?? 1;
      this.paginasCargadas.add(0);
      this.cargaInicialCompletada = true;
    },
    error: () => {
      this.productoDtoImagen = [];
      this.existeImagenes = false;
      this.cargaInicialCompletada = true;
    }
  });

    this.serviceCarrito.carritoDetalle$.subscribe(detalle => {
    this.detalle = detalle;
  });

  this.service.getDataGeneric(this.idProducto).subscribe({
    next: data => { this.producto = data; },
    // QA 2026-12-15: con un id que no existe el back ahora responde 404 «Ese producto no existe.»
    // (antes tronaba con 500 y la pantalla se quedaba en blanco sin decir nada).
    error: err => {
      Swal.fire({ icon: 'info', title: err?.error?.mensaje || err?.error?.message || 'Ese producto no existe.', timer: 2500, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
      this.router.navigate(['/productos/buscar']);
    }
  });


    this.responsiveOptions = [
      { breakpoint: '1199px', numVisible: 3, numScroll: 1 },
      { breakpoint: '767px',  numVisible: 2, numScroll: 1 },
      { breakpoint: '575px',  numVisible: 1, numScroll: 1 }
    ];

  }

  compartirImagnesVariante(imagenes: ImagenUpdateDto[]) {
    if(!this.existeImagenes) {
      Swal.fire({ icon: 'info', title: 'No hay imágenes para compartir', timer: 2000, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
      return;
    }
    Swal.fire({
      title: 'Compartir imágenes',
      text: '¿Deseas compartir las imágenes de este producto con sus artículos?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, compartir',
      cancelButtonText: 'No, cancelar'
    }).then((res) => {
      if(!res.isConfirmed){
        Swal.fire({ icon: 'info', title: 'Acción cancelada', timer: 1500, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        return;
      }
      const compartirImagenesVarianteDto: CompartirImagenesVarianteDto = {
        idProducto: this.idProducto
      };
      this.service.compartirImagenesVariante(compartirImagenesVarianteDto).subscribe((result) => {
          Swal.fire({ icon: 'success', title: 'Imágenes compartidas exitosamente', timer: 2000, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        // Handle the result if needed
        }, error=>{
          console.error('Error al compartir imágenes', error);
          Swal.fire({ icon: 'error', title: 'Error al compartir imágenes', timer: 2000, showConfirmButton: false, background: '#0F2A20', color: '#fff' });    
        });
    });
  }

  get cantidadEnCarrito(): number {
    if (!this.producto) return 0;
    return this.detalle.find(i => i.codigoBarras === this.producto.codigoBarras)?.cantidad ?? 0;
  }

  get stockAgotado(): boolean {
    if (!this.producto) return true;
    return this.cantidadEnCarrito >= this.producto.stock;
  }

  detalle: IDetalleProducto[] = [];
  /** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */
  isProductoEnCarrito(): boolean {
    return this.detalle.some(item =>
       item?.codigoBarras === this.producto?.codigoBarras && item.nombre === this.producto.nombre
    );
  }
/** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */
addCarrito() {
  const { idProducto, nombre, descripcion, stock, precioVenta, codigoBarras } = this.producto;
  const prod: IDetalleProducto = {
    idProducto,
    nombre,
    descripcion,
    stock,
    precioVenta,
    codigoBarras,
    cantidad: 1,
    total: precioVenta,
    tieneImagen: this.existeImagenes
  };

  this.serviceCarrito.agregarProducto(prod);
}
  
/** @deprecated 2026-10-14 — carrito de producto base, sin uso (solo hay carrito de artículos). */
  
removeCarrito() {
  this.serviceCarrito.eliminarProducto(this.producto);
}

toggleMarcar(img: ImagenUpdateDto): void {
    const next = new Set(this.imagenesParaEliminar);
    if (next.has(img)) {
      next.delete(img);
    } else {
      next.add(img);
    }
    this.imagenesParaEliminar = next;
  }

  estaMarcada(img: ImagenUpdateDto): boolean {
    return this.imagenesParaEliminar.has(img);
  }

  confirmarEliminarBatch(): void {
    if (this.imagenesParaEliminar.size === 0) return;
    Swal.fire({
      title: `¿Eliminar ${this.imagenesParaEliminar.size} imagen(es)?`,
      text: 'Esta acción no se puede deshacer.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-danger)'
    }).then(result => {
      if (!result.isConfirmed) return;
      this.eliminando = true;
      const marcadas = Array.from(this.imagenesParaEliminar);
      const ids = Array.from(new Set(
        marcadas.map(img => img?.id).filter((id): id is string => !!id)
      ));
      this.imagenesService.eliminarImagenesBatch(this.idProducto, ids).subscribe({
        next: () => {
          const marcadasEliminadas = new Set(this.imagenesParaEliminar);
          this.productoDtoImagen = this.productoDtoImagen.filter(
            img => !marcadasEliminadas.has(img)
          );
          this.imagenesParaEliminar = new Set();
          this.eliminando = false;
          this.existeImagenes = this.imagenesPorProducto();
          // Si quedan páginas sin cargar, traer la siguiente para llenar huecos
          if (this.paginasCargadas.size < this.totalPaginas) {
            for (let i = 0; i < this.totalPaginas; i++) {
              if (!this.paginasCargadas.has(i)) { this.cargarPagina(i); break; }
            }
          }
          Swal.fire({ icon: 'success', title: 'Imágenes eliminadas', timer: 1500, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        },
        error: () => {
          this.eliminando = false;
          Swal.fire({ icon: 'error', title: 'Error al eliminar', timer: 2000, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        }
      });
    });
  }

  eliminarImagen(product: ImagenUpdateDto) {
  this.confirmationService.confirm({
    message: '¿Estás seguro de que deseas eliminar esta imagen?',
    header: 'Confirmar eliminación',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Sí, eliminar',
    rejectLabel: 'Cancelar',
    accept: () => {
      // Por el back (relación local, cachés y micro), igual que el borrado en lote: el borrado directo al micro no encontraba la imagen y no borraba nada.
      this.imagenesService.eliminarImagenesBatch(this.idProducto, [product.id!]).subscribe({
        next: () => {
          this.productoDtoImagen = this.productoDtoImagen.filter(
            (img: ImagenUpdateDto) => img.id !== product.id
          );
        },
        error: (err) => Swal.fire({ icon: 'error', title: 'Error al eliminar imagen', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'No se pudo eliminar la imagen.' })
      });
    }
  });
}

  cargaInicialCompletada = false;

  currentPage = 0;
  totalPaginas: number = 0;
  paginasValidas: number[] = [];
  paginasCargadas = new Set<number>();

handlePageChange(event: any): void {
  if (!this.cargaInicialCompletada) return;
  if (this.paginasCargadas.size >= this.totalPaginas) return;

  const puntoSeleccionado = event.page; // API base-0

  if (!this.paginasCargadas.has(puntoSeleccionado) && puntoSeleccionado < this.totalPaginas) {
    this.cargarPagina(puntoSeleccionado);
    return;
  }

  for (let i = 0; i < this.totalPaginas; i++) {
    if (!this.paginasCargadas.has(i)) {
      this.cargarPagina(i);
      break;
    }
  }
}



cargarPagina(pagina: number) {
  this.paginasCargadas.add(pagina);
  this.service.getImagenesProducto(this.idProducto, pagina + 1, 8).subscribe({
    next: (data: ProductoImagenPaginadaDto) => {
      const nuevas = data.listaImagenes ?? [];
      this.productoDtoImagen = [...this.productoDtoImagen, ...nuevas];
      this.existeImagenes = this.imagenesPorProducto();
    },
    error: () => {
      this.paginasCargadas.delete(pagina);
    }
  });
}

  imagenesPorProducto(): boolean {
    return this.productoDtoImagen.length > 0;
  }


  getSeverity(status: string) {
    switch (status) {
      case 'INSTOCK':
        return 'success';
      case 'LOWSTOCK':
        return 'warn';
      case 'OUTOFSTOCK':
        return 'danger';
      default: "danger"
    }

    return 'danger';
  }


}
export interface Product {
  id?: string;
  code?: string;
  name?: string;
  description?: string;
  price?: number;
  quantity?: number;
  inventoryStatus?: string;
  category?: string;
  image?: string;
  rating?: number;
}


export interface PageableDto {
  list: ProductImagenDto[];
  totalPaginas: number;
}
export interface ProductImagenDto {
  idProducto?: string;
  idImagen?: string;
  name?: string;
  price?: number;
  inventoryStatus?: string;
  extencion?: string;
  image?: string;
}

export interface CompartirImagenesVarianteDto {
  idProducto: number;
}