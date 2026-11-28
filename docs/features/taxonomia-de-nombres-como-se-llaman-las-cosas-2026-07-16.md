## 📖 TAXONOMÍA DE NOMBRES — CÓMO SE LLAMAN LAS COSAS (2026-07-16)

> **Regla obligatoria para cualquier texto nuevo visible al usuario.** Antes de escribir una
> etiqueta, título, botón o mensaje, revisar esta tabla.
>
> 📄 **Versión para el equipo de back: `TAXONOMIA_NOMBRES_BACK.md`** (raíz del repo) — explica
> la traducción y les pide anotar las entidades. **No les pide ningún cambio de código.**

### ⚠️ Impacto en backend: CERO (verificado)

En toda esta tanda (`c412b0e`..`69a5941`: paleta Aether, login, taxonomía, carrito, promos)
**no se tocó ningún `.service.ts`** — confirmado con
`git diff --stat c412b0e~1..HEAD -- 'src/**/*.service.ts'` → vacío.

El **único** cambio de llamada HTTP fue en `gestion-promociones.component.ts`:
`GET /variantes/v1/buscar` → `GET /variantes/v1/admin/filtrar?nombreOCodigo=…&conStock=true`.
Ese endpoint **ya existía desde F-14 (2026-07-02)** y ya lo usaban `productos/all` y
`variante/buscar` — no requiere nada del back. Todo lo demás fue CSS y texto.

### El problema que resuelve — POR QUÉ se hizo este cambio

El sistema creció por capas y los nombres se desincronizaron del negocio:

1. **"Producto" significaba dos cosas.** El menú tenía "Productos" (que iba a
   `/variantes/buscar`, el catálogo del cliente) y "Mis productos" (que iba a
   `/productos/buscar`, el alta de admin) — **dos entidades distintas con el mismo nombre**.
   Nadie podía saber cuál era cuál sin abrirlas.
2. **"Variante" se filtraba a la pantalla** ("Rifa de variantes", "Gestionar variantes",
   "Carrito de variantes"). Es un término técnico interno: al dueño del negocio y al cliente
   no les dice nada. El usuario lo reportó textualmente: *"variantes se escucha feo"*.
3. **Había dos carritos en el footer** compitiendo — uno de productos y otro de variantes — y
   el cliente **nunca ve productos** (esas pantallas son admin-only), así que el carrito de
   productos solo estorbaba en el menú.

La causa de fondo: el dueño nombró primero "productos" al agrupador, y cuando después
aparecieron las variantes (talla/color), ya no quedaba una palabra libre para lo que
realmente se vende. Este cambio libera la palabra "Producto" para el SKU vendible —que es lo
que el cliente entiende por producto— y le da un nombre propio al agrupador: **Modelo**.

### Vocabulario oficial (ACTUALIZADO 2026-10-20 — reemplaza al de 2026-07-16)

> La tabla de julio decía *Modelo = padre, Producto = SKU*. Quedó obsoleta: primero la variante pasó a
> **Artículo** (2026-10-20) y después el padre pasó a **Producto**. Ver `RENOMBRE_MODELO_A_PRODUCTO.md` (back).

| Entidad (código) | Nombre visible (admin) | Qué es | Quién lo ve |
|---|---|---|---|
| `Producto` (padre, tabla `producto`) | **Producto** | El agrupador: "Blusa Zara". Tiene nombre, precios base, stock total y categoría. | Solo admin |
| `Variante` (SKU, tabla `variantes`) | **Artículo** | Lo que de verdad se vende: "Blusa Zara / M / Negro". Tiene **talla, color, stock y precio propio**. | Admin; el cliente lo ve como "producto" en la tienda (a propósito) |
| `palabraClave` | **Categoría** | — | Ambos |

**La regla de oro:** *El Producto agrupa, el Artículo se vende.*

- **Cliente final** (tienda, carrito, favoritos, reseñas, chatbot, Términos y Privacidad): sigue leyendo "producto" para lo que compra. No se cambia.
- **Admin y pedidos:** "artículo" para lo que se vende; "producto" para el agrupador.
- **Arquitectura:** `dominio/modelo`, "modelo de datos" y similares **no se tocan**: son vocabulario técnico, no del negocio.

### ⚠️ El código NO se renombró — y es a propósito

En el código, las rutas y la API, la entidad **sigue llamándose `variante`**
(`/variantes/buscar`, `VarianteService`, `IVarianteResumen`, `GET /variantes/v1/...`).
Solo se tradujo el **texto visible**. Renombrar el código sería un refactor de ~60 archivos
que además **no eliminaría la inconsistencia**, porque el backend expone `/variantes/v1/...`
de todos modos. Decisión explícita del usuario: solo lo visible.

**Traducción mental al leer código:** `variante` → "producto"; `producto` → "modelo".

### Menú (estado actual)

| Etiqueta | Ruta | Nota |
|---|---|---|
| 🛍️ **Tienda** | `variantes/buscar` | Catálogo del cliente |
| 📦 **Inventario** | *(accordion admin)* | Antes "Mis productos" |
| ↳ 🔍 **Modelos** | `productos/buscar` | Antes "Ver todos" |
| ↳ ➕ **Agregar modelo** | `productos/agregar` | |
| ↳ 🧩 **Agregar producto** | `variantes/venta` | ⚠️ La ruta dice `venta` pero el componente es `AgregarComponent` — nombre heredado, no confiar en la ruta |
| ↳ 🏷️ **Categorías** | `palabras-clave` | Antes "Palabras clave" — el form ya decía "Categoría" |
| 🎡 **Rifa de productos** | `rifas/agregar` | |

### Footer del sidebar — carrito

Antes había **dos** carritos en el footer y confundían:

| Botón | Antes | Ahora |
|---|---|---|
| Catálogo | "Productos" (pero navegaba a `/variantes/buscar` — engañoso) | **"Catálogo"** |
| Limpiar | Limpiaba solo el carrito de **productos** | Limpia el carrito de **variantes + promos** (el que se ve) |
| Carrito | Carrito de productos (`/productos/detalle-productos`) | **Eliminado del menú** |
| Variantes | "Variantes" 🏷️ | **"Carrito"** 🛒 (`/variantes/carrito`) |

**⚠️ El carrito viejo de productos NO se borró — sigue funcionando.** Se quitó solo del
sidebar. Es seguro porque `/productos/buscar` **tiene su propio botón de carrito** con badge
que lleva a `/productos/detalle-productos`: no queda huérfano, solo deja de competir en el
menú. `limpiarSesionLocal()` (logout) sigue limpiando **ambos** carritos.

Código muerto eliminado de `navbar.component.ts`: `countCarrito`, su suscripción a
`carritoDetalle$`, y `revisarProductosCarrito()`.

### 💡 Trampa de encoding al renombrar en lote

Un script Perl que reemplace frases con acentos (`ó`, `—`, `…`) **debe llevar `use utf8;`** y
leer/escribir con `:encoding(UTF-8)`. Sin `use utf8`, el patrón del script va en bytes y el
archivo se lee decodificado → las frases con acentos **no coinciden y fallan en silencio**
(pasó en la primera pasada: se aplicaron solo las frases ASCII).

**Regla para renombrar etiquetas:** usar **frases completas**, nunca la palabra suelta —
reemplazar `variante` a secas rompe bindings (`varianteSeleccionada`), rutas
(`routerLink="variantes/..."`) y clases CSS. Verificar después con
`git diff | grep -oE 'routerLink="[^"]*"'` que ninguna ruta haya cambiado.

**Archivos modificados:** `navbar.component.html` + `.ts`, y ~20 templates con texto visible.
**Verificado con `ng build` sin errores** y confirmando que ninguna ruta cambió.

---

