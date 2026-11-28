## FEAT RESEÑAS Y CALIFICACIONES (2026-07-13)

> Última de las 4 features nuevas de `CAMBIOS_FRONT.md` (2026-07-13). Regla de negocio clave:
> solo se puede reseñar lo que ya se compró (el back lo valida, el front no filtra nada de
> antemano); una reseña por cliente por variante (usar editar, no crear otra); publicación
> inmediata sin moderación previa; owner o ADMIN pueden borrar. Misma migración SQL que
> favoritos, ya ejecutada.

**Dónde:** integrado directo en `DetalleVarianteComponent` (`/variantes/detalle/...`), la ficha
de producto que ya usan tanto clientes como admin — no se creó una pantalla nueva.

### Archivos nuevos

| Archivo | Qué hace |
|---|---|
| `src/app/resenas/models/resena.model.ts` | `IResena`, `IResenaPaginable`, `IResenaResumen` |
| `src/app/resenas/service/resena.service.ts` | `crear()`, `editar()`, `eliminar()`, `listarPorVariante()`, `resumen()`, `misResenas()` |

### Comportamiento en `DetalleVarianteComponent`

- **Al seleccionar una variante** (`seleccionar()`): siempre se pide `resumen(varianteId)`
  (promedio + conteo por estrella) — se muestra como estrellitas clicables junto al precio en el
  header. El listado completo de comentarios **NO se pide de entrada** — solo cuando el usuario
  abre la sección "⭐ Reseñas" (`toggleSeccionResenas()`), tal como sugiere el contrato del back
  (evita traer todos los comentarios si solo se va a mostrar el promedio).
- **Sección "⭐ Reseñas"** (colapsable): distribución por estrella (5★...1★), lista paginada de
  reseñas con autor, fecha, estrellas y comentario. Cada reseña propia se resalta
  (`.dv-resena-item--propia`) y muestra botón "✏️ Editar"; owner o admin ven "🗑️ Eliminar".
- **Formulario crear/editar** (`abrirFormResena()`): selector de 1-5 estrellas clicables +
  textarea opcional (máx. 500). Si el usuario ya tiene una reseña propia en la lista cargada
  (`miResena` getter, busca `esPropia` en el array ya traído), el botón dice "Editar mi reseña" y
  precarga el form con `PUT`; si no, "Escribir una reseña" crea con `POST`. Al guardar, recarga
  la página 1 del listado y el resumen (para que el promedio se actualice al instante).
- **Errores de negocio** (no compró / ya tiene reseña / calificación inválida) se muestran tal
  cual vienen del back en un Swal — el front no intenta adivinar de antemano si el usuario puede
  reseñar o no.
- Botón "Escribir/Editar reseña" solo visible para usuarios logueados (`!isAnonymous`, mismo
  patrón `roles` que ya se usa en `BuscarComponent` para favoritos).

**Archivos modificados:**
- `src/app/variante/detalle-variante/detalle-variante.component.ts` → estado y métodos de reseñas
- `src/app/variante/detalle-variante/detalle-variante.component.html` → estrellitas junto al precio + sección "⭐ Reseñas" completa
- `src/app/variante/detalle-variante/detalle-variante.component.scss` → `.dv-resumen-resenas`, `.dv-star`, `.dv-resenas`, `.dv-resena-form`, `.dv-resena-item` (dark + light)

**No implementado en este alcance (opcional, mencionado en el doc del back pero no pedido):**
pantalla dedicada "Mis reseñas" en el perfil del cliente — `ResenaService.misResenas()` ya existe
y está lista para eso si se pide después.

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

> ### ⚠️ REVISADO 2026-07-16 — este diseño se va a cambiar (ver `PLAN_MEJORAS.md` §18)
>
> La decisión de arriba de *"el front no intenta adivinar de antemano si el usuario puede
> reseñar o no"* resultó ser **un error de UX**: el botón "Escribir una reseña" aparece en
> CUALQUIER producto para cualquier logueado, el usuario elige estrellas y escribe el
> comentario, y **solo al guardar** el back le dice "no compraste este producto".
>
> **Acordado con el dueño:** el punto de entrada se mueve al **pedido** (donde por definición
> todo es reseñable) y `/variantes/detalle/:id` queda **solo lectura** (promedio + reseñas de
> la gente, sin botón de escribir). Así el error se vuelve inalcanzable por diseño.
>
> Viable sin backend nuevo: `GET /v1/pedidos/{id}/detalle` ya trae `varianteId`.
> ⚠️ `mis-pedidos` (la lista) NO lo trae — por eso el botón iría en `detalle-pedido`.
>
> Pendiente aparte: recordatorio por correo para dejar reseña (5 preguntas abiertas en §18.5).

---

