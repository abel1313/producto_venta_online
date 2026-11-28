## MANUAL DE ENDPOINTS — IMÁGENES

> Para cada endpoint: qué hace, desde qué componente/servicio se llama, y el flujo de pantallas
> que el usuario debe recorrer para dispararlo.

---

### ⚠️ ENDPOINTS DE MIGRACIÓN (los dos más importantes)

#### GET /imagen/{id}/detalle — @Deprecated
**Estado:** deprecated, sigue funcionando, el front NO migra aún.  
**Cuándo se llama:** `DetalleProductoComponent` al abrir el detalle de un producto (`/productos/detalle/{id}`) — cuando el toggle `IMG v2` está **inactivo**.  
**Servicio:** `ProductoService.getDataImg(id, page, size)`  
**Comportamiento:** lanza error si el producto no tiene imagen (no devuelve 204).  
**Acción pendiente:** reemplazar por v2 cuando el back lo confirme — el toggle ya hace el switch.

#### GET /imagen/v2/{productoId}
**Estado:** nuevo — **en pruebas con toggle admin**.  
**Diferencia clave:** si el producto no tiene imagen en disco devuelve **HTTP 204** (sin body) en vez de error. El front no crashea — muestra lista vacía y loguea `[imagen-v2] productoId=X — sin imágenes en disco`.  
**Servicio front:** `ImagenesService.getImagenV2(productoId)` → `src/app/imagene/imagenes.service.ts`  
**⚠️ NO se usa en ningún componente todavía.** El método existe listo para cuando se migre, pero ninguna pantalla lo invoca actualmente. No tocar hasta confirmar el path exacto del backend.

---

### 1. GET /imagen/{productoId}/imagenes
**Estado:** activo  
**Servicio:** `ImagenesService.getDataGeneric(idProducto)` → `src/app/imagene/imagenes.service.ts`  
**Devuelve:** `{ listaImagenes: ImagenUpdateDto[] }` con los metadatos de cada imagen (id, nombreImagen, principal)  
**Lo usa:** `UpdateComponent` (`src/app/productos/producto/update/update.component.ts`)  

**Flujo para llegar:**
1. Ir a `Mis productos` → `Ver todos` (ruta `/productos/buscar`)
2. En la tabla de productos, hacer clic en el botón Editar de un producto
3. El `UpdateComponent` recibe el producto por `BehaviorSubject` y llama automáticamente a este endpoint al detectar un `idProducto` válido

---

### 2. GET /imagen/file/{imagenId}
**Estado:** activo  
**Servicio:** `ImagenesService.getImagenFile(imagenId)` → `src/app/imagene/imagenes.service.ts`  
**Devuelve:** blob (bytes de la imagen); el front convierte a `ObjectURL` para `<img [src]>`  
**Lo usa:** `UpdateComponent` — se llama UNA VEZ POR CADA imagen listada en el endpoint anterior  

**Flujo para llegar:** mismo que endpoint 1. Después de obtener la lista, por cada imagen se hace una segunda llamada para traer los bytes.

---

### 3. GET /
/{id}/detalle?size=&page=
**Estado:** @Deprecated (sigue funcionando, el front NO migra aún)  
**Servicio:** `ProductoService.getDataImg(id, page, size)` → `src/app/productos/service/producto.service.ts`  
**Devuelve:** `{ list: ProductImagenDto[], totalPaginas: number }` — imágenes con base64 incluido  
**Lo usa:** `DetalleProductoComponent` (`src/app/productos/producto/detalle-producto/detalle-producto.component.ts`)  

**Flujo para llegar:**
1. Ir a `Mis productos` → `Ver todos` (ruta `/productos/buscar`)
2. Hacer clic en el nombre o ícono de detalle de un producto
3. Angular navega a `/productos/detalle/{id}`
4. `ngOnInit` dispara la llamada con `page=0, size=4` automáticamente
5. Al cambiar de página en el carrusel → llama a `cargarPagina(n)` que dispara el mismo endpoint con `page=n`

---

### 4. GET /imagen/v2/{productoId}/detalle?size=&page= ✅ USAR ESTA
**Estado:** versión nueva — **migrar a esta, reemplaza el deprecated**  
**Controlador back:** `ImageneController` (proyecto-key) → método `getDetalleV2()`  
**Servicio front:** `ProductoService.getDataImgV2(id, page, size)` → `src/app/productos/service/producto.service.ts`  
**Acción pendiente front:** cambiar URL de `/imagen/{id}/detalle` → `/imagen/v2/{id}/detalle`

**Params:** iguales a v1 — `productoId` (path), `page` + `size` (query)

**Response 200:** misma estructura `PageableDto`:
```json
{ idProducto, idImagen, name, price, inventoryStatus, extencion, image }
```

**Diferencia clave vs v1:**
- `name`, `price`, `inventoryStatus`, `extencion` → siguen saliendo de la **BD local de proyecto-key**
- `image` (bytes) → ahora vienen del **microservicio de imágenes** (antes era del disco local del mono)
- Si la imagen no existe en el micro → `image: null` + log en servidor (el front ya maneja null sin crash)

**Flujo interno (back):**
```
Front → ImageneController.getDetalleV2()
          └─► IImagenService.findImagenPrincipalPorProductoIdsV2()
                  ├─► consulta BD local (nombre, precio, stock, imagenId)
                  └─► por cada imagen: ImagenPort.getOne(imagenId)
                              └─► HTTP → microservicio de imágenes → bytes del disco del micro
```

**Cómo probar en front:**
1. Login como admin → activar toggle `🧪 IMG v2` en sidebar (se pone amarillo)
2. Ir a `Mis productos` → `Ver todos` → clic en Detalle de cualquier producto
3. Las imágenes ahora las sirve el microservicio, no el disco local
4. Si `image` llega null → el front muestra el item sin imagen, sin crash

---

---

### ⚠️ ENDPOINTS 5–8 — MICROSERVICIO DE IMÁGENES (pendientes de migrar en front)

> Estos endpoints pertenecen al **microservicio de imágenes** (puerto 9096, `environment.api_imagenes`).
> El front actualmente NO los cambia — la migración se está haciendo primero en `proyecto-key`.
> Cuando proyecto-key confirme que v2 está listo, ENTONCES migrar el front.
> El toggle `🧪 IMG v2` del sidebar deberá activar también estos endpoints cuando llegue el momento.

---

### 5. DELETE /imagen/{idImagen} ❌ Deprecated → DELETE /imagen/v2/{idImagen} ✅
**Micro:** microservicio de imágenes (`environment.api_imagenes`)  
**Controlador back:** `ImageneController.deleteById()` → v2: `ImageneController.deleteByIdV2()`  
**Diferencia:** v1 solo borra de BD local | v2 borra de BD local **+ archivo en el micro**  
**Response:** HTTP 202 `{ message }` — igual en ambos  
**Servicio front actual:** `ImagenesService.deleteById(idImagen)` y `ProductoService.deleteImagen(id)`  
**Lo usa:** `DetalleProductoComponent.eliminarImagen()` y `UpdateComponent.eliminarImagen()`  
**Acción pendiente front:** cuando se migre, cambiar URL a `/imagen/v2/{id}` y conectar al toggle v2  
**RabbitMQ:** TODO — candidato para evento `imagen.eliminada`

**Flujo actual:** Detalle de producto / Editar producto → clic en ✕ sobre una imagen → confirmar → se llama el endpoint.

---

### 6. DELETE /imagen/{productoId}/imagenes ❌ Deprecated → DELETE /imagen/v2/{productoId}/imagenes ✅
**Micro:** microservicio de imágenes (`environment.api_imagenes`)  
**Controlador back:** `eliminarImagenesEspecificas()` → v2: `eliminarImagenesEspecificasV2()`  
**Body:** `[imagenId1, imagenId2, ...]` (Long[])  
**Response:** HTTP 200 `{ message }` — igual  
**Servicio front actual:** `ImagenesService.eliminarImagenesBatch(productoId, ids)`  
**Lo usa:** `DetalleProductoComponent.confirmarEliminarBatch()`  
**Acción pendiente front:** cambiar URL a `/imagen/v2/{productoId}/imagenes` y conectar al toggle v2  

**Flujo actual:** Detalle de producto → marcar varias imágenes con ✕ → "Eliminar seleccionadas" → confirmar.

---

### 7. DELETE /imagen/producto ❌ Deprecated → DELETE /imagen/v2/producto ✅
**Micro:** microservicio de imágenes (`environment.api_imagenes`)  
**Controlador back:** `eliminarImagenesDeProductos()` → v2: `eliminarImagenesDeProductosV2()`  
**Body:** `[productoId1, productoId2, ...]` (Integer[])  
**Response:** HTTP 200 `{ message }` — igual  
**Servicio front actual:** ⚠️ NO implementado en el front todavía — ningún componente usa este endpoint  
**Acción pendiente front:** agregar método en `ImagenesService` y conectar al componente que lo necesite  

---

### 8. GET /imagen/cache/imagen/limpiar ❌ Deprecated → GET /imagen/v2/cache/limpiar ✅
**Micro:** microservicio de imágenes (`environment.api_imagenes`)  
**Controlador back:** `limpiarTodaLaCacheDeImagenes()` → v2: `limpiarCacheImagenesV2()`  
**Diferencia:** v2 evicta más cachés (`imagenes`, `detalleImagen`, `detalle`, `detalle-v2`, `buscarImagenIdCache`)  
**Response:** v1 void | v2 HTTP 204 No Content  
**Servicio front actual:** ⚠️ NO implementado — `AdminService.limpiarCache()` llama a `DELETE /admin/cache` que es la caché GENERAL de Spring Boot, NO este endpoint  
**Acción pendiente front:** agregar método en `ImagenesService` o `AdminService`, agregar botón en `/admin/cache`  
**RabbitMQ:** TODO — publicar evento para invalidar caché en todos los nodos

---

### 6. DELETE /imagen/{productoId}/imagenes (body: string[])
**Estado:** activo  
**Servicio:** `ImagenesService.eliminarImagenesBatch(productoId, ids)`  
**Lo usa:** `DetalleProductoComponent.confirmarEliminarBatch()`  

**Flujo:** Ir a detalle de producto (admin) → marcar varias imágenes con checkbox → clic en "Eliminar seleccionadas" → confirmar.

---

### 7. PUT /producto-imagen/{imagenId}/principal
**Estado:** activo  
**Servicio:** `ImagenesService.setPrincipalProducto(imagenId)`  
**Lo usa:** `UpdateComponent.setPrincipal()`  

**Flujo:** Ir a editar producto → en la sección de imágenes, clic en "Marcar como principal" sobre una imagen.

---

### 8. GET /variantes/imagenes/{varianteId}/paginado?pagina=&size=
**Estado:** activo  
**Servicio:** `VarianteService.getImagenesPaginado(id, pagina, size)` → `src/app/variante/service/variante.service.ts`  
**Lo usa:** componentes de edición de variantes  

**Flujo:** `Mis productos` → `Gestionar variantes` → seleccionar variante → sección de imágenes.

---

### 9. PUT /variantes/imagenes/{imagenId}/principal
**Estado:** activo  
**Servicio:** `VarianteService.setPrincipalVariante(imagenId)`  

**Flujo:** igual que endpoint 8, clic en "Marcar como principal" en la variante.

---

### 10. DELETE /variantes/{varianteId}/imagenes (body: string[])
**Estado:** activo  
**Servicio:** `VarianteService.eliminarImagenes(varianteId, imageIds)`  

**Flujo:** editar variante → marcar imágenes → eliminar lote.

---

### 9. GET /presentacion/imagenes?tipo= — @Deprecated → GET /presentacion/v2/imagenes?tipo= ✅
**Usado en:** login (`login-form.component.ts`) y registro (`add-usuarios.component.ts`)
**Servicio:** `PresentacionService` → `src/app/presentacion/presentacion.service.ts`
**v1:** devuelve `nombreArchivo` (ruta de disco interno) — deprecated
**v2:** devuelve `urlImagen` → apunta a GET /presentacion/v2/imagenes/{id}/imagen (bytes del micro)
**Toggle:** cuando `IMG v2` activo → usa `getImagenesPorTipoV2()` + bytes via `getImagenV2Bytes(id)`
**Cache back:** @Cacheable("presentacion-imagenes") — menor carga en BD

---

### 10. GET /presentacion/imagenes/{id}/imagen — @Deprecated → GET /presentacion/v2/imagenes/{id}/imagen ✅

| | v1 (deprecated) | v2 (✅ conectado) |
|---|---|---|
| **Endpoint** | `GET /presentacion/imagenes/{id}/imagen` | `GET /presentacion/v2/imagenes/{id}/imagen` |
| **Servicio** | `PresentacionService.getImagenUrl(id)` → devuelve URL string | `PresentacionService.getImagenV2Bytes(id)` → devuelve `Observable<string>` (ObjectURL blob) |
| **Response OK** | `byte[]` con `Content-Type: image/*` | igual |
| **Response error** | HTTP 500 si archivo no existe en disco | HTTP 204 sin body — no explota |
| **Toggle** | Se llama cuando `IMG v2` está **inactivo** (v1 path en `imgSrc()`) | Se llama cuando `IMG v2` está **activo** (v2 path en `imgSrc()`) |

**Estado front:** ✅ Ya conectado.

**Fix aplicado (2026-05-21):** El enfoque blob (HttpClient → ObjectURL → SafeUrl) fallaba silenciosamente en todos los componentes. Se reemplazó por URL directa igual que v1. `getImagenUrlV2(id)` devuelve `${urlV2}/${id}/imagen` como string — el browser hace el GET igual que en v1.

**Flujo v1:** `imgSrc(orden)` → `getImagenUrl(img.id)` → string URL directa en `<img [src]>`
**Flujo v2:** `imgSrc(orden)` → `getImagenUrlV2(img.id)` → string URL directa en `<img [src]>`

**Componentes que lo usan:**
- `src/app/login/login-form/login-form.component.ts` → tipo `LOGIN`
- `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.ts` → tipo `REGISTRO`

**Cómo llegar (login):** ir a `/login` → las imágenes del panel izquierdo usan este endpoint.
**Cómo llegar (registro):** ir a `/usuarios/registrar` → mismo panel izquierdo.

---

### 11. GET /presentacion/imagenes/todas — @Deprecated → GET /presentacion/v2/imagenes/todas ✅ (ADMIN)

| | v1 (deprecated) | v2 (✅ conectado) |
|---|---|---|
| **Endpoint** | `GET /presentacion/imagenes/todas` | `GET /presentacion/v2/imagenes/todas` |
| **Servicio** | `PresentacionService.getTodasImagenes()` | `PresentacionService.getTodasImagenesV2()` |
| **Response** | `{ data: IImagenPresentacion[] }` con `nombreArchivo` | `{ data: IImagenPresentacionV2Dto[] }` con `urlImagen` |
| **Auth** | Bearer token requerido | igual |
| **Toggle** | Inactivo → v1 | Activo → v2 |

**Estado front:** ✅ Conectado. `PresentacionImagenesComponent` chequea toggle en `cargar()`.

**Flujo v2:** `cargar()` llama `getTodasImagenesV2()` → puebla `imagenes` → `imagenSrc()` llama `getImagenUrlV2(img.id)` → URL directa en `<img [src]>` (mismo patrón que v1).

**Componente:** `src/app/admin/presentacion-imagenes/presentacion-imagenes.component.ts`  
**Cómo llegar:** Login como admin → sidebar → `Admin` → `Imágenes de presentación`.

---

### 12. PUT /presentacion/imagenes/{id} — @Deprecated → PUT /presentacion/v2/imagenes/{id} ✅ (ADMIN)

| | v1 (deprecated) | v2 (✅ conectado) |
|---|---|---|
| **Endpoint** | `PUT /presentacion/imagenes/{id}` | `PUT /presentacion/v2/imagenes/{id}` |
| **Servicio** | `PresentacionService.actualizarImagen()` | `PresentacionService.actualizarImagenV2()` |
| **Body** | igual en ambas versiones | igual |
| **Response** | `{ data: IImagenPresentacion }` con `nombreArchivo` | `{ data: IImagenPresentacionV2Dto }` con `urlImagen` |
| **Toggle** | Inactivo → v1 | Activo → v2 |

**Estado front:** ✅ Conectado. `PresentacionImagenesComponent.guardar()` elige el método según toggle.

**Componente:** `src/app/admin/presentacion-imagenes/presentacion-imagenes.component.ts`  
**Cómo llegar:** Admin → Imágenes de presentación → editar descripción / subir imagen → botón Guardar.

---

### 13. GET /variantes/imagenes/{varianteId} — @Deprecated → GET /variantes/v2/imagenes/{varianteId} ✅

| | v1 (deprecated) | v2 (✅ en servicio) |
|---|---|---|
| **Endpoint** | `GET /variantes/imagenes/{varianteId}` | `GET /variantes/v2/imagenes/{varianteId}` |
| **Servicio** | `VarianteService.getImagenesVariante(id)` | `VarianteService.getImagenesVarianteV2(id)` |
| **Response OK** | `{ data: IVarianteImagenDto[] }` — puede traer `urlImagen` rotas | `{ data: IVarianteImagenDto[] }` — retorna `[]` en lugar de URLs rotas |
| **Sin imágenes** | puede lanzar error | `{ data: [] }` — nunca explota |

**Estado front:** ⚠️ MÉTODOS CREADOS PERO SIN USAR — ningún componente los llama.

**Importante — no confundir con el endpoint paginado:**
- Este endpoint 13 (`/variantes/imagenes/{id}`) → NO paginado, devuelve todas las imágenes de una vez. **No está en uso.**
- El endpoint paginado (`/variantes/imagenes/{id}/paginado`) → es un endpoint DISTINTO, usado por `detalle-variante` y `update-variante` via `getImagenesPaginado()`. Ese tiene su propia migración pendiente.

**Pendiente:** cuando el back confirme quién debe usar este no-paginado, conectar con toggle en el componente correspondiente.

---

### 14. DELETE /variantes/imagenes — @Deprecated → DELETE /variantes/v2/imagenes ✅ (ADMIN)

| | v1 (deprecated) | v2 (✅ en servicio) |
|---|---|---|
| **Endpoint** | `DELETE /variantes/imagenes` | `DELETE /variantes/v2/imagenes` |
| **Servicio** | `VarianteService.eliminarTodasImagenesVariantes(ids[])` | `VarianteService.eliminarTodasImagenesVariantesV2(ids[])` |
| **Body** | `[varianteId1, varianteId2, ...]` (Integer[]) | igual |
| **Response 200** | `{ data: "Imágenes eliminadas correctamente" }` | igual |
| **Diferencia** | misma lógica | solo cambia la URL |

**⚠️ NO confundir con `eliminarImagenes(varianteId, imageIds[])`** → ese es `DELETE /variantes/{varianteId}/imagenes` (body: imageIds string[]) — borra imágenes específicas de UNA variante. Ya usado en `detalle-variante` y `update-variante`.

**Estado front:** ⚠️ MÉTODOS CREADOS PERO SIN USAR — ningún componente llama a este endpoint aún. Es una operación masiva admin (borrar TODAS las imágenes de varias variantes a la vez). Pendiente de UI y confirmación del back.

---

### 15. DELETE /variantes/{varianteId}/imagenes — @Deprecated → DELETE /variantes/v2/{varianteId}/imagenes ✅

| | v1 (deprecated) | v2 (✅ conectado) |
|---|---|---|
| **Endpoint** | `DELETE /variantes/{varianteId}/imagenes` | `DELETE /variantes/v2/{varianteId}/imagenes` |
| **Servicio** | `VarianteService.eliminarImagenes(id, imageIds[])` | `VarianteService.eliminarImagenesV2(id, imageIds[])` |
| **Body** | `[imagenId1, imagenId2, ...]` (Long[]) | igual |
| **Response 200** | `{ data: "Imágenes eliminadas correctamente" }` | igual |
| **Toggle** | Inactivo → v1 | Activo → v2 |

**⚠️ No confundir con endpoint 14** (`DELETE /variantes/imagenes` body: varianteIds[]) — ese borra TODAS las imágenes de varias variantes y no está en uso.

**Componentes que lo usan:**
- `src/app/variante/detalle-variante/detalle-variante.component.ts` → `confirmarEliminar()` — selección múltiple de imágenes
- `src/app/variante/update-variante/update-variante.component.ts` → botón ✕ por imagen individual

**Cómo llegar (detalle):** Gestionar variantes → seleccionar variante → marcar imágenes → Eliminar seleccionadas.
**Cómo llegar (update):** Mis variantes → Editar → sección imágenes → ✕ sobre una imagen.

---

### Servicio de toggle de versión
**Archivo:** `src/app/services/imagen-version/imagen-version.service.ts`  
`ImagenVersionService.useV2` → `boolean` — indica si se usa v2  
`ImagenVersionService.toggle()` → cambia entre v1 y v2  
El estado es en memoria (se resetea al recargar la página), diseñado solo para pruebas en sesión.

---

