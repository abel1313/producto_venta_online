import { Injectable, InjectionToken } from '@angular/core';
import { CrudGenericService } from '../crud-generic.service';
import { HttpClient } from '@angular/common/http';
import { ICliente } from './mis-datos/models/index.model';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { ResponseGeneric } from 'src/shared/generic-response.mode';
import { IPageableClientes } from '../productos/producto/detalle-productos/models/pedidos.model';

@Injectable({
  providedIn: 'root'
})
export class ClienteService extends CrudGenericService<ICliente> {

  constructor(
    http: HttpClient
  ) {
    super(http, 'v1/clientes');
   }


   getCodigoPostal(codigoPostal: string){
      return this.http.get<any>(`${this.url}/v1/dipomex/getCodigoPostal/${codigoPostal}`);
   }

   /**
    * Municipio, estado y colonias de un código postal, sin tronar nunca (QA 2026-10-14).
    *
    * Antes Mis datos leía `res.codigo_postal.municipio` sin revisar nada: si el servicio de
    * códigos postales no contestaba, o contestaba "no existe", no pasaba nada en pantalla (solo
    * el spinner) y el municipio se quedaba vacío sin decir por qué. Aquí siempre regresa algo
    * que la pantalla puede mostrar.
    */
   buscarCodigoPostal(codigoPostal: string): Observable<ICodigoPostalInfo> {
      const noEncontrado: ICodigoPostalInfo = {
        encontrado: false, municipio: '', estado: '', colonias: [],
        mensaje: 'No encontramos ese código postal. Revisa los 5 dígitos o escribe el municipio tú.'
      };
      return this.getCodigoPostal(codigoPostal).pipe(
        map((res: any) => {
          const cp = res?.codigo_postal;
          if (res?.error || !cp?.municipio) return noEncontrado;
          return {
            encontrado: true,
            municipio: cp.municipio,
            estado: cp.estado ?? '',
            colonias: Array.isArray(cp.colonias) ? cp.colonias : [],
            mensaje: ''
          };
        }),
        catchError(err => of(err?.status === 404 ? noEncontrado : {
          ...noEncontrado,
          mensaje: 'No pudimos buscar el código postal en este momento. Escribe el municipio tú.'
        }))
      );
   }
  getDataOneCliente(idCliente: number): Observable<ResponseGeneric<ICliente>> {
    return this.http.get<ResponseGeneric<ICliente>>(`${this.url}/v1/clientes/buscarPorIdCliente/${idCliente}`);
  }

  // Detalle completo para la pantalla admin de ver/editar cliente -- a diferencia de
  // getDataOneCliente, SÍ trae usuarioId/username (Cliente.usuario no viaja en el JSON normal,
  // ver ClienteAdminDetalleDto en el back). Sin el usuarioId no se puede guardar después:
  // ClienteControllerImpl.save() lo necesita para saber a qué usuario pertenece el cliente.
  obtenerDetalleAdmin(idCliente: number): Observable<ResponseGeneric<{ cliente: ICliente; usuarioId: number; username: string }>> {
    return this.http.get<ResponseGeneric<{ cliente: ICliente; usuarioId: number; username: string }>>(
      `${this.url}/v1/clientes/admin/detalle/${idCliente}`
    );
  }

  // activos=true (por defecto) trae solo clientes vigentes; false trae los dados de baja,
  // para la vista "Ver dados de baja" desde donde se pueden reactivar.
  buscarClientes(nombre: string, page: number, size: number, activos: boolean = true): Observable<ResponseGeneric<IPageableClientes>> {
    return this.http.get<ResponseGeneric<IPageableClientes>>(
      `${this.url}/v1/clientes/buscar?nombre=${encodeURIComponent(nombre)}&page=${page}&size=${size}&activos=${activos}`
    );
  }

  // Baja lógica: no borra nada. El cliente deja de salir en listas y búsquedas, deja de recibir
  // correos y su nombre se muestra como "Cliente dado de baja" en ventas, tickets y reportes.
  darDeBaja(clienteId: number): Observable<ResponseGeneric<string>> {
    return this.http.put<ResponseGeneric<string>>(`${this.url}/v1/clientes/${clienteId}/baja`, {});
  }

  reactivar(clienteId: number): Observable<ResponseGeneric<string>> {
    return this.http.put<ResponseGeneric<string>>(`${this.url}/v1/clientes/${clienteId}/reactivar`, {});
  }

  // Manda el codigo al correo NUEVO -- el real no cambia hasta confirmar con verificarCorreo().
  // A diferencia de enviarCodigoVerificacion() (que manda al correo YA registrado), este es para
  // cuando el cliente escribe un correo distinto al que ya tiene verificado.
  solicitarCambioCorreo(clienteId: number, correoNuevo: string): Observable<ResponseGeneric<string>> {
    return this.http.post<ResponseGeneric<string>>(
      `${this.url}/v1/clientes/${clienteId}/solicitar-cambio-correo`, { correoNuevo }
    );
  }

  enviarCodigoVerificacion(clienteId: number): Observable<ResponseGeneric<string>> {
    return this.http.post<ResponseGeneric<string>>(
      `${this.url}/v1/clientes/${clienteId}/enviar-codigo-verificacion`, {}
    );
  }

  verificarCorreo(clienteId: number, codigo: string): Observable<ResponseGeneric<string>> {
    return this.http.post<ResponseGeneric<string>>(
      `${this.url}/v1/clientes/${clienteId}/verificar-correo`, { codigo }
    );
  }

  resetVerificacion(clienteId: number): Observable<ResponseGeneric<string>> {
    return this.http.delete<ResponseGeneric<string>>(
      `${this.url}/v1/clientes/${clienteId}/verificacion-correo`
    );
  }

  // Toggle de correos no transaccionales (seguimiento de pedido, alerta de stock de favoritos).
  // No afecta el ticket de compra ni los códigos de verificación/reset, que siguen enviándose
  // siempre. Lo puede llamar el propio cliente o un ADMIN sobre cualquier cliente.
  actualizarPreferenciaCorreo(clienteId: number, recibirCorreos: boolean): Observable<ResponseGeneric<string>> {
    return this.http.put<ResponseGeneric<string>>(
      `${this.url}/v1/clientes/${clienteId}/preferencias-correo`, { recibirCorreos }
    );
  }

  // Checkbox independiente del de arriba -- solo controla si le llega el correo cuando el admin
  // envía una promoción nueva.
  actualizarPreferenciaPromociones(clienteId: number, recibirPromociones: boolean): Observable<ResponseGeneric<string>> {
    return this.http.put<ResponseGeneric<string>>(
      `${this.url}/v1/clientes/${clienteId}/preferencias-promociones`, { recibirPromociones }
    );
  }

}

/** Lo que regresa `buscarCodigoPostal`: con `encontrado: false`, `mensaje` dice qué hacer. */
export interface ICodigoPostalInfo {
  encontrado: boolean;
  municipio: string;
  estado: string;
  colonias: string[];
  mensaje: string;
}
