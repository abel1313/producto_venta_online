## SIDEBAR (navbar rediseñado)


### Archivos
- `src/app/navbar/navbar.component.html` — HTML del sidebar
- `src/app/navbar/navbar.component.ts` — lógica: hover expand, accordion, mobile, theme toggle
- `src/app/navbar/navbar.component.scss` — estilos con `:host-context` para dark/light
- `src/app/app.component.html` — layout sin `nb-layout-header`
- `src/app/app.component.scss` — `margin-left: 70px` desktop, `0` móvil, variables de tema en Nebular

### Comportamiento
- **Desktop:** sidebar fijo a 70px (solo iconos). Hover → expande a 262px. Mouse fuera → colapsa y cierra accordions.
- **Accordion:** clic en item con hijos → despliega hacia abajo. Otro clic → cierra.
- **Móvil (< 768px):** sidebar oculto. Hamburger (top-left) lo abre como overlay. Clic fuera o en link → cierra.
- **Footer:** botones de carrito + avatar con inicial + nombre + "Mis datos" + "Salir".

### Estilos por tema
| | Dark mode | Light mode |
|---|---|---|
| Fondo sidebar | `rgba(0,0,0,0.82)` semitransparente | `rgba(255,255,255,0.97)` blanco |
| Texto | `#ffffff` blanco | `#1e293b` oscuro |
| Subitems | `#e2e8f0` | `#475569` gris oscuro |
| Hover item | `rgba(255,255,255,0.06)` | `rgba(0,0,0,0.05)` |
| Acento activo | `rgba(99,102,241,0.22)` | `rgba(99,102,241,0.10)` índigo suave |
| Hamburger | índigo | índigo |

Implementado con `:host-context(body.theme-dark)` y `:host-context(body.theme-light)` en navbar.component.scss.

### Sistema de temas (dark/light automático por hora)
- **Servicio:** `src/app/services/theme/theme.service.ts`
- **Lógica:** 6:00–18:59 → light | 19:00–5:59 → dark
- **Init:** en constructor de `AppComponent` (antes de pintar la vista)
- **Mecanismo:** agrega clase `theme-dark` o `theme-light` a `document.body`
- **Toggle manual:** botón `🌙/☀️` en el sidebar (disponible para todos los usuarios)
- **CSS global:** variables `--app-bg`, `--app-surface`, `--app-text`, `--app-border`, `--app-accent` definidas en `styles.scss` para `body.theme-dark` y `body.theme-light`
- **Componentes que responden al tema:** Nebular layout, Bootstrap cards/tables/forms/modals, PrimeNG, AG Grid, login, registro

### Páginas login y registro
- Usan `:host-context(body.theme-dark / theme-light)` en sus propios SCSS
- **Dark:** panel de formulario `rgba(13,17,23,0.97)`, inputs glassmorphism, texto blanco
- **Light:** panel blanco, inputs `#f9fafb`, texto oscuro — diseño pink/rosa original conservado
- Archivos: `login-form.component.scss` y `add-usuarios.component.scss`

### Carrusel de imágenes — DetalleProductoComponent
**Archivo:** `src/app/productos/producto/detalle-producto/detalle-producto.component.ts`

- **Carga inicial:** `page=0, size=4` — primeras 4 imágenes
- **Paginación lazy:** `handlePageChange(event)` sigue el mismo patrón que `detalle-variante`:
  - Si `event.page` no está en `paginasCargadas` y hay más páginas → carga esa página
  - For loop como fallback para la primera página no cargada
  - Cuando `paginasCargadas.size >= totalPaginas` → no más llamadas, carrusel llega a su fin natural
- **Sin filtro por idImagen:** el filtro anti-duplicados fue eliminado porque el back puede devolver el mismo `idImagen` en múltiples items — se agregan todos sin filtrar
- **`totalPaginas`** en la respuesta = número de páginas (ej: 96 páginas × 4 items = 384 imágenes)

### UpdateComponent — Mis productos → Editar
**Archivo:** `src/app/productos/producto/update/update.component.ts` + `.html`

- **Botón "Mis productos"** agregado arriba del formulario → navega a `/productos/buscar`
- **Imágenes:** carga via `GET /producto-imagen/listar/{id}` (micro 9096), luego por cada imagen `GET {urlImagen}` como blob → ObjectURL → `<img [src]>`
- **Carrusel:** `p-carousel` debajo del formulario — lazy loading paginado (8 por página), botones ⭐ principal y ✕ eliminar por slide

### UpdateVarianteComponent — Variantes → Editar
**Archivo:** `src/app/variante/update-variante/update-variante.component.ts` + `.html`

- **Carrusel de imágenes existentes** (2026-05-22): sección "Imágenes actuales" movida AL FINAL, fuera del card del formulario, como `p-carousel` igual al patrón de `UpdateComponent`
- **Orden de la página:** producto → campos → categoría → subir nuevas imágenes → botón Actualizar → **carrusel imágenes existentes**
- **Carrusel:** `p-carousel` con `numVisible=3`, responsive (2 en tablet, 1 en móvil), cada slide tiene botón ⭐ principal y ✕ eliminar
- **Imágenes:** se muestran con `img.urlImagen | imagenSrc | async` (mismo patrón que buscar variantes)
- **Categoría:** selector `app-palabra-clave-autocomplete` ya presente en el form

### BuscarComponent — Variantes → Buscar
**Archivo:** `src/app/variante/buscar/buscar.component.html` + `.scss`

- **Botón compartir 📤** (2026-05-22): ya estaba en el template pero `vb-btn-card--share` sin estilos y footer con grid fijo de 4 columnas. Correcciones:
  - Footer cambiado a `display: flex` para adaptarse a cualquier número de botones
  - Agregado `&--share { color: #0891b2 }` en SCSS
  - Botón visible solo para **admin** cuando la variante tiene `imagenUrl`
  - Funciona igual que `AllComponent` (productos/buscar): llama a `CompartirService` con título, precio e imagen

### ⚠️ CONTEXTO ARQUITECTURA — MUY IMPORTANTE
- **`ImagenesService.urlImg`** apunta a `environment.api_Url/imagen` = **proyecto-key** (puerto 9091)
- **`ProductoService.microImagenes`** apunta a `environment.api_imagenes/producto-imagen` = **micro de imágenes** (puerto 9096)
- Los endpoints de DELETE (/imagen/{id}, /imagen/{productoId}/imagenes, /imagen/producto) y caché (/imagen/cache/imagen/limpiar) son del **microservicio de imágenes separado**
- **El front NO toca el micro de imágenes directamente por ahora** — la migración se está haciendo primero en `proyecto-key`
- Cuando el back confirme que proyecto-key está listo para v2, ENTONCES el front migra las URLs
- **No hacer cambios en código de imagen sin esta confirmación**

### Toggle IMG v2 — ✅ YA CONECTADO
- Botón `🧪 IMG v1/v2` en sidebar, visible solo para admin
- Controlado por `ImagenVersionService` (`src/app/services/imagen-version/imagen-version.service.ts`)
- **Cuando activo (amarillo):** `DetalleProductoComponent` llama a `ProductoService.getDataImgV2()` → `GET /imagen/v2/{productoId}/detalle?page=&size=`
- **Controlador back:** `ImageneController.getDetalleV2()` — proyecto-key
- **Response:** misma estructura `PageableDto` — `{ idProducto, idImagen, name, price, inventoryStatus, extencion, image }`
- **Diferencia clave:** `image` viene del microservicio de imágenes (no del disco local); si no existe → `image: null` + log en servidor, front no crashea
- **Cuando inactivo:** usa el deprecated `GET /imagen/{id}/detalle`

---

