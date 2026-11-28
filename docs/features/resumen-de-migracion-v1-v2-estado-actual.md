## RESUMEN DE MIGRACIÓN v1 → v2 (estado actual)

> **Toggle:** botón `🧪 IMG v1/v2` en el sidebar (solo admin).  
> Cuando está **amarillo = v2 activo**. Cuando está gris = v1 (deprecated).  
> **Servicio del toggle:** `src/app/services/imagen-version/imagen-version.service.ts` → `ImagenVersionService.useV2`

---

### ✅ MIGRACIÓN 1 — GET imágenes de detalle de producto (2026-05-22: migrado a micro, listar permanente)

| | v1 (deprecated) | final (✅ permanente) |
|---|---|---|
| **Endpoint** | `GET /imagen/{id}/detalle` (proyecto-key) ❌ | `GET /producto-imagen/listar/{id}?pagina=&size=` (micro 9096) |
| **Servicio** | `ProductoService.getDataImg()` / `getDataImgV2()` — sin uso | `ProductoService.getImagenesProducto()` |
| **Response** | `{ list: [], totalPaginas }` con base64 embebido | `{ listaImagenes: [], totalPaginas, pagina, totalImagenes }` con `urlImagen` |
| **Imagen** | `getImgSrc(img)` convertía base64 | `<img [src]="img.urlImagen">` — browser carga directo |

**Estado:** `DetalleProductoComponent` usa `getImagenesProducto()` (mismo que `UpdateComponent`). `ImagenVersionService` eliminado del componente. `getDataImgV2` ya no se invoca desde ningún componente.

**Cómo llegar:**
- `Mis productos` → `Ver todos` → clic en el ícono de detalle de cualquier producto
- Angular navega a `/productos/detalle/{id}` → `ngOnInit` llama `getImagenesProducto(id, 1, 8)`

**Archivos involucrados:**
- `src/app/productos/producto/detalle-producto/detalle-producto.component.ts` → `ngOnInit()` y `cargarPagina()`
- `src/app/productos/service/producto.service.ts` → `getImagenesProducto()`

---

### ✅ MIGRACIÓN 2 — GET imágenes de presentación (login/registro)

| | v1 (deprecated) | v2 (✅ conectado) |
|---|---|---|
| **Endpoint** | `GET /presentacion/imagenes?tipo=LOGIN\|REGISTRO` | `GET /presentacion/v2/imagenes?tipo=LOGIN\|REGISTRO` |
| **Servicio** | `PresentacionService.getImagenesPorTipo()` | `PresentacionService.getImagenesPorTipoV2()` |
| **Diferencia** | Devuelve `nombreArchivo` (ruta disco interno) | Devuelve `urlImagen` (URL del micro) + cacheable |

**Para que se ejecute el v2:**
1. Activar toggle `🧪 IMG v2` en sidebar
2. **Para LOGIN:** ir a la ruta `/login` → `ngOnInit` de `LoginFormComponent` carga las imágenes del panel izquierdo automáticamente
3. **Para REGISTRO:** ir a `/usuarios/registrar` → `ngOnInit` de `AddUsuariosComponent` carga las imágenes automáticamente

**Archivos involucrados:**
- `src/app/presentacion/presentacion.service.ts` → `getImagenesPorTipo()` / `getImagenesPorTipoV2()` / `getImagenV2Bytes()`
- `src/app/login/login-form/login-form.component.ts` → usa tipo `LOGIN`
- `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.ts` → usa tipo `REGISTRO`

---

### ✅ MIGRACIÓN 3 — DELETE imagen por ID

| | deprecated | ✅ final |
|---|---|---|
| **Endpoint** | `DELETE /imagen/{idImagen}` (proyecto-key 9091) | `DELETE /producto-imagen/{imagenId}` (micro 9096) |
| **Servicio** | `ImagenesService.deleteById()` | `ProductoService.deleteImagen()` |

**Estado por componente:**
- `UpdateComponent.eliminarImagen()` → ✅ migrado a `ProductoService.deleteImagen()` (2026-05-21)
- `DetalleProductoComponent.eliminarImagen()` → ✅ ya usaba `ProductoService.deleteImagen()` desde antes

**Cómo llegar:**
- Update: `Mis productos` → `Ver todos` → Editar → sección imágenes → ✕ sobre imagen
- Detalle: `Mis productos` → `Ver todos` → clic en producto → ✕ sobre imagen

---

### ✅ MIGRACIÓN 4 — DELETE lote de imágenes de producto (2026-05-22)

| | v1 (deprecated) | v2 (✅ final) |
|---|---|---|
| **Endpoint** | `DELETE /imagen/{productoId}/imagenes` | `DELETE /imagen/v2/{productoId}/imagenes` |
| **Servicio** | `ImagenesService.eliminarImagenesBatch()` | mismo servicio, URL actualizada |

**Cómo llegar:** `Mis productos` → `Ver todos` → clic en nombre del producto → marcar imágenes con `✕` → "Eliminar seleccionadas" → confirmar

**Archivo modificado:** `src/app/imagene/imagenes.service.ts` → `eliminarImagenesBatch()`

---

### ✅ MIGRACIÓN 4b — PUT marcar imagen principal de producto (2026-05-22)

| | antes | final (✅) |
|---|---|---|
| **Endpoint** | `PUT /producto-imagen/{id}/principal` (proyecto-key 9091) | mismo path → **micro 9096** |
| **Servicio** | `ImagenesService.setPrincipalProducto()` — URL corregida a `api_imagenes` | ✅ |
| **UpdateComponent** | `setPrincipal()` solo actualizaba estado local | ✅ ahora llama la API + revierte si falla |

**Archivos modificados:**
- `src/app/imagene/imagenes.service.ts` → URL de `api_Url` → `api_imagenes`
- `src/app/productos/producto/update/update.component.ts` → `setPrincipal()` agrega llamada HTTP

---

### ⏳ MIGRACIÓN 5 — DELETE todas las imágenes de varios productos (pendiente)

| | v1 | v2 (pendiente) |
|---|---|---|
| **Endpoint** | `DELETE /imagen/producto` (body: productoIds[]) | `DELETE /imagen/v2/producto` |
| **Estado front** | ⚠️ NO implementado en ningún componente todavía |

---

### ⏳ MIGRACIÓN 6 — GET limpiar caché de imágenes (pendiente)

| | v1 | v2 (pendiente) |
|---|---|---|
| **Endpoint** | `GET /imagen/cache/imagen/limpiar` | `GET /imagen/v2/cache/limpiar` |
| **Estado front** | ⚠️ NO implementado. El `/admin/cache` usa `DELETE /admin/cache` (caché general de Spring) que es DISTINTO |

**Para que se ejecute (CUANDO SE IMPLEMENTE):**
1. Activar toggle `🧪 IMG v2`
2. `Admin` → `Limpiar caché` → botón de limpiar caché de imágenes (botón a agregar)

**Archivo a modificar:** `src/app/admin/admin.service.ts` → agregar `limpiarCacheImagenesV2()`

---

### ⚠️ MÉTODO EXISTENTE SIN CONECTAR

`ImagenesService.getImagenV2(productoId)` → llama a `GET /imagen/v2/{productoId}` (micro de imágenes).
**Estado:** método creado en el servicio pero NINGÚN componente lo invoca. No tocar hasta confirmar path exacto del backend.

---

