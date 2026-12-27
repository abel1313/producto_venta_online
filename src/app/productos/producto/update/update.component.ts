import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ImagenUpdateDto } from '../models';
import { ProductoService } from '../../service/producto.service';
import { ImagenesService } from 'src/app/imagene/imagenes.service';
import { IProductoDTORec } from '../models/producto.dto.model';
import { ProductoImagenPaginadaDto } from '../models/ProductoImagenDto.model';
import Swal from 'sweetalert2';

const PAGE_SIZE = 8;

export interface ImagenVista {
  dto:      ImagenUpdateDto;
  src:      SafeUrl | string;
  cargando: boolean;
  error:    boolean;
}

@Component({
  selector:    'app-update',
  templateUrl: './update.component.html',
  styleUrls:   ['./update.component.scss']
})
export class UpdateComponent implements OnInit, OnDestroy {

  productoActualizar: IProductoDTORec | null = null;

  displayImages:          ImagenVista[] = [];
  cargandoImagenes        = false;
  /** La lista de imágenes del producto falló (el micro de imágenes respondió con error): el formulario sigue usable y se puede reintentar. */
  errorImagenes           = false;
  eliminando              = new Set<string>();
  cambiandoPrincipal      = new Set<string>();

  private paginasCargadas         = new Set<number>();
  private cargaInicialCompletada  = false;
  totalPaginas                    = 0;
  private objectUrls: string[]    = [];
  private idProductoCargado: number | null = null;
  private destroy$                = new Subject<void>();

  responsiveOptions = [
    { breakpoint: '1400px', numVisible: 4, numScroll: 1 },
    { breakpoint: '1199px', numVisible: 3, numScroll: 1 },
    { breakpoint: '767px',  numVisible: 2, numScroll: 1 },
    { breakpoint: '575px',  numVisible: 1, numScroll: 1 },
  ];

  /** Lo que se ve debajo de cada foto: el nombre del producto, nunca el nombre del archivo como se subió. */
  get nombreDelProductoEnFotos(): string {
    return this.productoActualizar?.nombre?.trim() || 'Producto';
  }

  constructor(
    private readonly serviceProducto: ProductoService,
    private readonly router:          Router,
    private readonly sanitizer:       DomSanitizer,
    private readonly imagenesService: ImagenesService,
  ) {}

  ngOnInit(): void {
    this.serviceProducto.productoUpdate$
      .pipe(takeUntil(this.destroy$))
      .subscribe(producto => {
        if (!producto?.idProducto) {
          this.router.navigate(['/productos/buscar']);
          return;
        }
        this.productoActualizar = producto as IProductoDTORec | null;
        const nuevoId = producto.idProducto;
        if (nuevoId !== this.idProductoCargado) {
          this.idProductoCargado = nuevoId;
          this.resetCarrusel();
          this.cargarPagina(0, nuevoId);
          // Fetch full product to get palabraClave (not included in list endpoint)
          this.serviceProducto.getDataGeneric<any>(nuevoId)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (res: any) => {
                const full = res?.data ?? res;
                if (full?.palabraClave !== undefined && this.productoActualizar) {
                  this.productoActualizar = { ...this.productoActualizar, palabraClave: full.palabraClave ?? null };
                }
              },
              error: () => {}
            });
        }
      });
  }

  private resetCarrusel(): void {
    this.displayImages = [];
    this.paginasCargadas = new Set<number>();
    this.cargaInicialCompletada = false;
    this.totalPaginas = 0;
    this.objectUrls.forEach(u => URL.revokeObjectURL(u));
    this.objectUrls = [];
  }

  private cargarPagina(pagina: number, productoId?: number): void {
    const id = productoId ?? this.idProductoCargado;
    if (!id || this.paginasCargadas.has(pagina)) return;
    this.paginasCargadas.add(pagina);

    if (pagina === 0) { this.cargandoImagenes = true; this.errorImagenes = false; }

    // API es base-1, internamente usamos base-0 igual que detalle-producto
    this.serviceProducto.getImagenesProducto(id, pagina + 1, PAGE_SIZE).subscribe({
      next: (data: ProductoImagenPaginadaDto) => {
        if (pagina === 0) {
          this.cargandoImagenes       = false;
          this.totalPaginas           = data.totalPaginas ?? 1;
          this.cargaInicialCompletada = true;

          const principal = data.listaImagenes?.find(d => d.principal);
          if (principal && this.productoActualizar) {
            this.productoActualizar.imagenPrincipalId = principal.id;
          }
        }

        const nuevas: ImagenVista[] = (data.listaImagenes ?? [])
          .filter(dto => !this.displayImages.some(v => v.dto.id === dto.id))
          .map(dto => ({ dto, src: '', cargando: true, error: false }));

        this.displayImages = [...this.displayImages, ...nuevas];

        nuevas.forEach(item => {
          const urlImagen = item.dto.urlImagen;
          if (!urlImagen) { this.displayImages = this.displayImages.filter(v => v !== item); return; }
          this.serviceProducto.getImagenFileMicro(urlImagen, item.dto.extension || 'image/jpeg').subscribe({
            next: url => {
              this.objectUrls.push(url);
              item.src      = this.sanitizer.bypassSecurityTrustUrl(url);
              item.cargando = false;
            },
            error: () => {
              this.displayImages = this.displayImages.filter(v => v !== item);
            }
          });
        });
      },
      error: () => {
        // La primera página es la 0 (base-0): antes se comparaba con 1 y el indicador «cargando» se quedaba para siempre si el listado fallaba.
        if (pagina === 0) { this.cargandoImagenes = false; this.errorImagenes = true; }
        this.paginasCargadas.delete(pagina);
      }
    });
  }

  /** Botón «Reintentar» cuando falló el listado de imágenes. */
  reintentarImagenes(): void {
    this.errorImagenes = false;
    this.cargarPagina(0);
  }

  handlePageChange(event: any): void {
    if (!this.cargaInicialCompletada) return;
    if (this.paginasCargadas.size >= this.totalPaginas) return;

    const puntoSeleccionado = event.page; // base-0, igual que detalle-producto

    if (!this.paginasCargadas.has(puntoSeleccionado) && puntoSeleccionado < this.totalPaginas) {
      this.cargarPagina(puntoSeleccionado);
      return;
    }

    for (let i = 0; i < this.totalPaginas; i++) {
      if (!this.paginasCargadas.has(i)) { this.cargarPagina(i); break; }
    }
  }

  // ── Eliminar ───────────────────────────────────────────────────────
  eliminarImagen(item: ImagenVista): void {
    if (this.eliminando.has(item.dto.id)) return;

    Swal.fire({
      title: '¿Eliminar imagen?',
      text: `Se quitará esta foto de «${this.nombreDelProductoEnFotos}».`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-danger)'
    }).then(result => {
      if (!result.isConfirmed) return;
      this.eliminando.add(item.dto.id);

      // Se borra por el back (igual que el borrado en lote): quita la relación local, limpia las cachés y avisa al micro. Antes se llamaba directo al
      // micro con el id de la IMAGEN en un endpoint que espera el de la relación: no encontraba nada, no borraba y respondía éxito.
      const productoId = this.productoActualizar?.idProducto ?? this.idProductoCargado;
      if (productoId == null) { this.eliminando.delete(item.dto.id); return; }
      this.imagenesService.eliminarImagenesBatch(productoId, [item.dto.id]).subscribe({
        next: (res: any) => {
          this.eliminando.delete(item.dto.id);
          this.displayImages = this.displayImages.filter(v => v.dto.id !== item.dto.id);
          Swal.fire({ icon: 'success', title: res?.data ?? 'Imagen eliminada', timer: 1500, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        },
        error: () => {
          this.eliminando.delete(item.dto.id);
          Swal.fire({ icon: 'error', title: 'Error al eliminar', timer: 2000, showConfirmButton: false, background: '#0F2A20', color: '#fff' });
        }
      });
    });
  }

  estaEliminando(id: string): boolean { return this.eliminando.has(id); }

  // ── Principal ──────────────────────────────────────────────────────
  setPrincipal(item: ImagenVista): void {
    if (item.dto.principal) return;
    this.displayImages.forEach(v => v.dto.principal = false);
    item.dto.principal = true;
    if (this.productoActualizar) {
      this.productoActualizar.imagenPrincipalId = item.dto.id;
    }
    const productoId = this.productoActualizar?.idProducto ?? this.idProductoCargado ?? undefined;
    this.imagenesService.setPrincipalProducto(item.dto.id, productoId).subscribe({
      error: () => { item.dto.principal = false; }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    // Al salir se suelta el producto (ya sin suscripción, para no redirigir): antes se quedaba el anterior guardado en el servicio.
    this.serviceProducto.productoUpdate.next(null);
    this.objectUrls.forEach(url => URL.revokeObjectURL(url));
  }
}
