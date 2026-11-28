## FEAT CATÁLOGO — FILTROS PÚBLICOS (TALLA/COLOR/MARCA/PRECIO) (2026-07-13)

> Segunda de las 4 features nuevas de `CAMBIOS_FRONT.md` (2026-07-13). Endpoints
> `GET /variantes/v1/buscar-filtrado` (público, combina termino+precioMin+precioMax+talla+color+marca
> con AND, nunca 404 — `t: []` si no hay resultados) y `GET /variantes/v1/filtros-disponibles`
> (público, valores reales del catálogo visible para armar los dropdowns + límites del precio).

**Dónde:** `/variantes/buscar` (`BuscarComponent`) — visible para **cualquier usuario**, no solo
admin (a diferencia de los checkboxes `mostrarConStock`/`mostrarSinStock`/etc. que siguen siendo
admin-only y usan un endpoint distinto, `/admin/filtrar`).

**Comportamiento:**
- Al entrar al catálogo (modo general, `productoId === 0`) se llama `filtrosDisponibles()` una vez
  para pintar los 3 `<select>` (talla/color/marca) y los límites del rango de precio.
- Cualquier cambio en talla/color/marca/precio (`onFiltroPublicoChange()`) dispara
  `buscarFiltrado()` con página 1. Se combina con `terminoBusqueda` si el usuario también escribió
  texto — pero el buscador de texto simple (`/buscar`, cascada código→palabra clave→nombre) **sigue
  intacto** cuando NO hay filtros públicos activos, tal como pide el contrato del back.
- Precedencia cuando hay varios tipos de filtro a la vez: filtros admin (`/admin/filtrar`) >
  filtros públicos (`/buscar-filtrado`) > buscador de texto simple (`/buscar`) — son 3 endpoints
  distintos que el back no combina entre sí, así que el front tampoco los mezcla.
- Barra de filtros públicos oculta cuando se navega "por producto" (`modoPorProducto`, viendo las
  variantes de un producto específico) — no aplica en ese contexto.

**Archivos modificados:**
- `src/app/variante/models/variante.model.ts` → `IFiltrosDisponibles`
- `src/app/variante/service/variante.service.ts` → `buscarFiltrado()`, `filtrosDisponibles()`
- `src/app/variante/buscar/buscar.component.ts` → estado de filtros públicos, `aplicarFiltrosPublicos()`,
  `limpiarFiltrosPublicos()`, `hayFiltrosPublicosActivos`, precedencia en `onBuscar()`/paginación/escáner
- `src/app/variante/buscar/buscar.component.html` → `.vb-pub-filtros` (selects + rango de precio)
- `src/app/variante/buscar/buscar.component.scss` → `.vb-pub-filtros`, `.vb-pub-select`, `.vb-pub-input`, `.vb-pub-precio` (dark + light)

**⚠️ Backend en `dev`, todavía NO subido a `qa`** — no va a responder en QA hasta que el back haga el push.

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

