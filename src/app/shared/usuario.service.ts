import { Injectable } from '@angular/core';
import { CrudGenericService } from '../crud-generic.service';
import { HttpClient } from '@angular/common/http';
import { IUsuarioDto } from '../usuarios/usuarios/models/usuario.dto';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ResponseGeneric } from 'src/shared/generic-response.mode';
import { environment } from 'src/environments/environment';
import { ISubmenu } from 'src/app/menu-admin/models/menu.model';

// Excepción de pantalla para un usuario individual, encima de lo que ya le da su rol --
// PLAN_PERMISOS_PANTALLAS.md sección 3. concedido=true suma una pantalla que el rol no da,
// concedido=false quita una que el rol sí daría. El back devuelve el usuario anidado también
// (UsuarioSubmenu.usuario) pero el front no lo necesita, así que no se tipa aquí.
// Pantalla que ve la persona con sesión, con su grupo del menú (GET /v1/usuarios/mi-menu,
// 2026-12-14, falla 1.1.3). grupo* vienen en null cuando la pantalla no tiene grupo.
export interface IPantallaDelMenu {
  nombre: string;
  ruta: string;
  icono: string | null;
  orden: number | null;
  grupoId: number | null;
  grupo: string | null;
  grupoIcono: string | null;
  grupoOrden: number | null;
  // Texto que sale al pasar el mouse sobre la pantalla en el menú (2026-12-22). Puede venir null.
  descripcion?: string | null;
}

export interface IExcepcionSubmenu {
  id: number;
  submenu: ISubmenu;
  concedido: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class UsuarioService extends CrudGenericService<IUsuarioDto> {

  public userUpdate = new BehaviorSubject<IUsuarioDto>({
    email: '',
    enabled: false,
    rol: '',
    username: ''
  }
  );
  userUpdate$ = this.userUpdate.asObservable();

  constructor(httpClient: HttpClient) {
    super(httpClient, 'v1/usuarios');
  }


  getDataPage(page: number, size: number, buscar: string, activos: boolean = true): Observable<ResponseGeneric<IUsuarioDto>> {
    return this.http.get<ResponseGeneric<IUsuarioDto>>(`${this.url}/v1/usuarios/getAllPage?buscar=${buscar}&page=${page}&size=${size}&activos=${activos}`);
  }

  restablecerContra(data: any, tipoDato: number) {
    return this.http.put<any>(`${environment.api_Url}/v1/usuarios/updateUsuario/${tipoDato}`, data);
  }
  eliminarUsuarioDto(tipoDato: number) {
    return this.http.delete<any>(`${environment.api_Url}/v1/usuarios/eliminarUsuarioDto/${tipoDato}`);
  }
  // Contraparte de eliminarUsuarioDto -- reactiva a alguien a quien se le hizo soft-delete.
  activarUsuario(tipoDato: number) {
    return this.http.put<any>(`${environment.api_Url}/v1/usuarios/${tipoDato}/activar`, {});
  }

  // El catálogo de roles ya existía (creado en otra sesión, nunca conectado al front) -- devuelve
  // el arreglo plano de Roles directo, sin envolver en ResponseGeneric.
  getRoles(): Observable<{ id: number; nombreRol: string }[]> {
    return this.http.get<{ id: number; nombreRol: string }[]>(`${environment.api_Url}/v1/usuarios/roles`);
  }

  // Idem -- ya existía en el back (PUT /{usuarioId}/rol/{rolId}) pero el front nunca lo llamaba;
  // el campo "Rol" de Actualizar usuario era un input de texto suelto que no guardaba nada.
  cambiarRol(usuarioId: number, rolId: number) {
    return this.http.put<any>(`${environment.api_Url}/v1/usuarios/${usuarioId}/rol/${rolId}`, {});
  }
  // ⚠️ El nombre del endpoint (y de este método) sugiere que devuelve un boolean, pero el back
  // (`UsuarioServiceImpl.existeClientePorIdUsuario` → `SELECT u.cliente.id FROM Usuario u...`)
  // en realidad devuelve el **id real del Cliente** vinculado al usuario, o `null` si no tiene
  // uno. Se tipaba como `boolean` acá, lo cual llevó a usar el valor como bandera en un lugar del
  // carrito y como id numérico en otro -- ver `detalle-productos.component.ts#generarPedido()`.
  buscarClientePorIdUsuario(idUsuario: number): Observable<number | null> {
    return this.http.get<number | null>(`${environment.api_Url}/v1/usuarios/buscarClientePorIdUsuario/${idUsuario}`);
  }

  /**
   * Mismo tratamiento que `AccederService.cambiarPassword` — ver el comentario largo allá.
   * Angular parsea como JSON por default; si el back contesta la contraseña temporal como texto
   * suelto, el parseo revienta y salta el error **con status 200**. Se pide como texto y se
   * convierte solo si de verdad es JSON, así el componente sigue leyendo `res?.data` igual.
   */
  resetearPassword(id: number) {
    return this.http
      .put(`${environment.api_Url}/v1/usuarios/${id}/resetear-password`, {}, { responseType: 'text' })
      .pipe(map(raw => {
        if (raw == null || raw === '') return null as any;
        try { return JSON.parse(raw); } catch { return { mensaje: raw, data: raw }; }
      }));
  }

  solicitarCambioCorreoAdmin(id: number, correoNuevo: string) {
    return this.http.post<any>(`${environment.api_Url}/v1/usuarios/${id}/solicitar-cambio-correo`, { correoNuevo });
  }

  confirmarCambioCorreoAdmin(id: number, codigo: string) {
    return this.http.post<any>(`${environment.api_Url}/v1/usuarios/${id}/confirmar-cambio-correo`, { codigo });
  }

  cambioCorreoPendienteAdmin(id: number) {
    return this.http.get<any>(`${environment.api_Url}/v1/usuarios/${id}/cambio-correo-pendiente`);
  }

  // ── Excepciones de pantalla por usuario individual (encima del rol) ────────────────────
  // Backend ya existía (UsuarioController), sin front todavía hasta esta pantalla.

  listarExcepcionesSubmenu(usuarioId: number): Observable<IExcepcionSubmenu[]> {
    return this.http
      .get<{ data: IExcepcionSubmenu[] }>(`${environment.api_Url}/v1/usuarios/${usuarioId}/submenus/excepciones`)
      .pipe(map(res => res.data ?? []));
  }

  agregarExcepcionSubmenu(usuarioId: number, submenuId: number, concedido: boolean): Observable<IExcepcionSubmenu> {
    return this.http
      .post<{ data: IExcepcionSubmenu }>(
        `${environment.api_Url}/v1/usuarios/${usuarioId}/submenus/${submenuId}?concedido=${concedido}`, {})
      .pipe(map(res => res.data));
  }

  quitarExcepcionSubmenu(usuarioId: number, submenuId: number): Observable<void> {
    return this.http.delete<void>(`${environment.api_Url}/v1/usuarios/${usuarioId}/submenus/${submenuId}`);
  }

  // Pantallas que ve quien tiene la sesión, con su grupo, para el menú izquierdo.
  miMenu(): Observable<IPantallaDelMenu[]> {
    return this.http
      .get<{ data: IPantallaDelMenu[] }>(`${environment.api_Url}/v1/usuarios/mi-menu`)
      .pipe(map(res => res.data ?? []));
  }

  // Menú de quien no ha entrado (2026-12-22): Inicio, Código QR, Login… lo que la base marque así.
  menuSinSesion(): Observable<IPantallaDelMenu[]> {
    return this.http
      .get<{ data: IPantallaDelMenu[] }>(`${environment.api_Url}/v1/menu-lateral/sin-sesion`)
      .pipe(map(res => res.data ?? []));
  }

  // ── Excepciones de ✏️ Editar por persona (2026-12-14, falla 1.3.4 de QA) ─────────────────
  // Mismo esquema que las de Ver: concedido=true le da Editar aunque su perfil no lo dé,
  // concedido=false se lo quita aunque su perfil sí. Editar siempre queda dentro de Ver.

  listarExcepcionesEditar(usuarioId: number): Observable<IExcepcionSubmenu[]> {
    return this.http
      .get<{ data: IExcepcionSubmenu[] }>(`${environment.api_Url}/v1/usuarios/${usuarioId}/submenus/escritura/excepciones`)
      .pipe(map(res => res.data ?? []));
  }

  agregarExcepcionEditar(usuarioId: number, submenuId: number, concedido: boolean): Observable<IExcepcionSubmenu> {
    return this.http
      .post<{ data: IExcepcionSubmenu }>(
        `${environment.api_Url}/v1/usuarios/${usuarioId}/submenus/${submenuId}/escritura?concedido=${concedido}`, {})
      .pipe(map(res => res.data));
  }

  quitarExcepcionEditar(usuarioId: number, submenuId: number): Observable<void> {
    return this.http.delete<void>(`${environment.api_Url}/v1/usuarios/${usuarioId}/submenus/${submenuId}/escritura`);
  }
}
