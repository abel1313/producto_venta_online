import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import Swal from 'sweetalert2';
import { IMenu, ISubmenu, OPCIONES_QUIEN_LA_VE, QuienVeLaPantalla } from '../models/menu.model';
import { MenuAdminService } from '../service/menu.service';
import { Router } from '@angular/router';
import { rutaExisteEnLaApp } from 'src/app/shared/rutas-de-la-app';

// Admin de Menu/Submenu -- ver PLAN_PERMISOS_PANTALLAS.md (repo compartido, Fase 1). Reemplaza
// el array fijo GROUP_ROUTES de navbar.component.ts por un catálogo editable: "Menu" es el
// grupo del acordeón (ej. "Catálogo"), "Submenu" es el item real que navega a una pantalla
// (ej. "Modelos" -> productos/buscar). Los submenus sin grupo (menu=null) son los que hoy
// viven sueltos en el sidebar (Home, Tienda, Favoritos, Chat, QR, Login).
@Component({
  selector: 'app-gestion-menu',
  templateUrl: './gestion-menu.component.html',
  styleUrls: ['./gestion-menu.component.scss']
})
export class GestionMenuComponent implements OnInit {

  menus: IMenu[] = [];
  cargandoMenus = false;
  guardandoMenu = false;
  editandoMenuId: number | null = null;
  menuForm!: FormGroup;

  // Submenu -- ninguno seleccionado = pantalla vacía a la derecha, hasta que se elija un menú
  // (o "Sin grupo") de la lista de la izquierda.
  menuSeleccionado: IMenu | null = null;
  viendoSinGrupo = false;
  submenus: ISubmenu[] = [];
  cargandoSubmenus = false;
  guardandoSubmenu = false;
  editandoSubmenuId: number | null = null;
  // Se guarda para no perder tieneEscritura al actualizar: el back guarda la fila completa.
  private submenuEnEdicion: ISubmenu | null = null;
  readonly opcionesQuienLaVe = OPCIONES_QUIEN_LA_VE;
  submenuForm!: FormGroup;

  constructor(
    private readonly svc: MenuAdminService,
    private readonly fb: FormBuilder,
    private readonly router: Router
  ) {}

  // Falla 1.1.3 de QA (2026-12-14): una pantalla dada de alta con una ruta que la app no tiene
  // no puede abrir nada. Se avisa en la tabla y al guardar, sin impedirlo.
  rutaExiste(ruta: string): boolean {
    return rutaExisteEnLaApp(this.router.config, ruta);
  }

  ngOnInit(): void {
    this.menuForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.maxLength(60)]],
      icono: ['', [Validators.maxLength(10)]],
      orden: [null]
    });
    this.submenuForm = this.fb.group({
      nombre: ['', [Validators.required, Validators.maxLength(80)]],
      ruta: ['', [Validators.required, Validators.maxLength(150)]],
      icono: ['', [Validators.maxLength(10)]],
      // Texto del botón ℹ️ en Gestión de roles (2026-08-28) -- qué es esta pantalla y dónde vive
      // en el menú. Opcional: si se deja vacío, el popup dice "Todavía no tiene descripción".
      descripcion: ['', [Validators.maxLength(255)]],
      // Texto del botón ℹ️ propio de "Editar" (2026-09-04) -- ver comentario en el HTML.
      descripcionEscritura: ['', [Validators.maxLength(255)]],
      orden: [null],
      // Quién la ve y si sale en el menú (2026-12-22): el menú izquierdo se pinta con esto.
      quienLaVe: ['CON_PERMISO'],
      enMenu: [true]
    });
    this.cargarMenus();
  }

  // ── Menu ──────────────────────────────────────────────────────────

  cargarMenus(): void {
    this.cargandoMenus = true;
    this.svc.getMenus().subscribe({
      next: data => {
        this.menus = [...data].sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
        this.cargandoMenus = false;
      },
      error: () => { this.cargandoMenus = false; }
    });
  }

  iniciarEdicionMenu(m: IMenu): void {
    this.editandoMenuId = m.id;
    this.menuForm.patchValue({ nombre: m.nombre, icono: m.icono ?? '', orden: m.orden ?? null });
  }

  cancelarEdicionMenu(): void {
    this.editandoMenuId = null;
    this.menuForm.reset();
  }

  guardarMenu(): void {
    if (this.menuForm.invalid) { this.menuForm.markAllAsTouched(); return; }
    this.guardandoMenu = true;
    const body = {
      nombre: this.menuForm.value.nombre.trim(),
      icono: this.menuForm.value.icono?.trim() || null,
      orden: this.menuForm.value.orden
    };
    const op$ = this.editandoMenuId !== null
      ? this.svc.updateMenu(this.editandoMenuId, body)
      : this.svc.saveMenu(body);
    op$.subscribe({
      next: () => {
        this.guardandoMenu = false;
        this.cancelarEdicionMenu();
        this.cargarMenus();
        Swal.fire({ icon: 'success', title: 'Guardado', timer: 1200, showConfirmButton: false });
      },
      error: err => {
        this.guardandoMenu = false;
        Swal.fire({ icon: 'error', title: err?.error?.mensaje ?? 'Error al guardar' });
      }
    });
  }

  eliminarMenu(m: IMenu): void {
    Swal.fire({
      title: `¿Eliminar el menú "${m.nombre}"?`,
      text: 'Sus submenús se eliminan también (quedan sin grupo si prefieres conservarlos, muévelos antes).',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-danger)'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.svc.deleteMenu(m.id).subscribe({
        next: () => {
          if (this.menuSeleccionado?.id === m.id) this.menuSeleccionado = null;
          this.cargarMenus();
          Swal.fire({ icon: 'success', title: 'Eliminado', timer: 1200, showConfirmButton: false });
        },
        error: err => Swal.fire({ icon: 'error', title: 'Error al eliminar', text: err?.error?.mensaje })
      });
    });
  }

  // ── Selección de menú (o "Sin grupo") para ver/editar sus submenús ──

  seleccionarMenu(m: IMenu): void {
    this.menuSeleccionado = m;
    this.viendoSinGrupo = false;
    this.cancelarEdicionSubmenu();
    this.cargarSubmenusDeMenu(m.id);
  }

  seleccionarSinGrupo(): void {
    this.menuSeleccionado = null;
    this.viendoSinGrupo = true;
    this.cancelarEdicionSubmenu();
    this.cargandoSubmenus = true;
    // No hay endpoint dedicado para "solo los que no tienen grupo" -- se filtra del listado
    // completo, que en este catálogo (decenas de filas, no miles) es barato.
    this.svc.getSubmenus().subscribe({
      next: data => {
        this.submenus = data.filter(s => !s.menu).sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
        this.cargandoSubmenus = false;
      },
      error: () => { this.cargandoSubmenus = false; }
    });
  }

  private cargarSubmenusDeMenu(menuId: number): void {
    this.cargandoSubmenus = true;
    this.svc.getSubmenusPorMenu(menuId).subscribe({
      next: data => {
        this.submenus = [...data].sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
        this.cargandoSubmenus = false;
      },
      error: () => { this.cargandoSubmenus = false; }
    });
  }

  // ── Submenu ───────────────────────────────────────────────────────

  iniciarEdicionSubmenu(s: ISubmenu): void {
    this.editandoSubmenuId = s.id;
    this.submenuEnEdicion = s;
    this.submenuForm.patchValue({
      nombre: s.nombre,
      ruta: s.ruta,
      icono: s.icono ?? '',
      descripcion: s.descripcion ?? '',
      descripcionEscritura: s.descripcionEscritura ?? '',
      orden: s.orden ?? null,
      quienLaVe: s.quienLaVe ?? 'CON_PERMISO',
      enMenu: s.enMenu !== false
    });
  }

  cancelarEdicionSubmenu(): void {
    this.editandoSubmenuId = null;
    this.submenuEnEdicion = null;
    this.submenuForm.reset({ quienLaVe: 'CON_PERMISO', enMenu: true });
  }

  guardarSubmenu(): void {
    if (this.submenuForm.invalid) { this.submenuForm.markAllAsTouched(); return; }
    this.guardandoSubmenu = true;
    const body = {
      menu: this.menuSeleccionado ? { id: this.menuSeleccionado.id } : null,
      nombre: this.submenuForm.value.nombre.trim(),
      ruta: this.submenuForm.value.ruta.trim().replace(/^\//, ''),
      icono: this.submenuForm.value.icono?.trim() || null,
      descripcion: this.submenuForm.value.descripcion?.trim() || null,
      descripcionEscritura: this.submenuForm.value.descripcionEscritura?.trim() || null,
      orden: this.submenuForm.value.orden,
      tieneEscritura: this.submenuEnEdicion?.tieneEscritura !== false,
      quienLaVe: this.submenuForm.value.quienLaVe ?? 'CON_PERMISO',
      enMenu: this.submenuForm.value.enMenu !== false
    };
    const op$ = this.editandoSubmenuId !== null
      ? this.svc.updateSubmenu(this.editandoSubmenuId, body)
      : this.svc.saveSubmenu(body);
    op$.subscribe({
      next: () => {
        this.guardandoSubmenu = false;
        this.cancelarEdicionSubmenu();
        if (this.viendoSinGrupo) this.seleccionarSinGrupo();
        else if (this.menuSeleccionado) this.cargarSubmenusDeMenu(this.menuSeleccionado.id);
        if (!body.enMenu || this.rutaExiste(body.ruta)) {
          Swal.fire({ icon: 'success', title: 'Guardado', timer: 1200, showConfirmButton: false });
        } else {
          Swal.fire({
            icon: 'warning',
            title: 'Guardado, pero la ruta no existe en la tienda',
            text: `La app no tiene ninguna pantalla en "/${body.ruta}", así que no saldrá en el menú y no abriría nada. Revisa que la ruta esté bien escrita.`
          });
        }
      },
      error: err => {
        this.guardandoSubmenu = false;
        Swal.fire({ icon: 'error', title: err?.error?.mensaje ?? 'Error al guardar' });
      }
    });
  }

  textoQuienLaVe(quienLaVe: QuienVeLaPantalla): string {
    return OPCIONES_QUIEN_LA_VE.find(opcion => opcion.valor === quienLaVe)?.texto ?? quienLaVe;
  }

  // Muestra la explicación (ℹ️) de la pantalla, la misma que ve el admin en Gestión de roles.
  verDescripcion(s: ISubmenu): void {
    Swal.fire({
      icon: 'info',
      title: `${s.icono ?? ''} ${s.nombre}`.trim(),
      html: s.descripcion || 'Todavía no tiene descripción cargada.',
      confirmButtonText: 'Entendido'
    });
  }

  eliminarSubmenu(s: ISubmenu): void {
    Swal.fire({
      title: `¿Eliminar "${s.nombre}"?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--pk-danger)'
    }).then(r => {
      if (!r.isConfirmed) return;
      this.svc.deleteSubmenu(s.id).subscribe({
        next: () => {
          if (this.viendoSinGrupo) this.seleccionarSinGrupo();
          else if (this.menuSeleccionado) this.cargarSubmenusDeMenu(this.menuSeleccionado.id);
          Swal.fire({ icon: 'success', title: 'Eliminado', timer: 1200, showConfirmButton: false });
        },
        error: err => Swal.fire({ icon: 'error', title: 'Error al eliminar', text: err?.error?.mensaje })
      });
    });
  }
}
