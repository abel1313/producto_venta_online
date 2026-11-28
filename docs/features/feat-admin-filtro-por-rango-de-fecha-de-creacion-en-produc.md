## FEAT ADMIN — FILTRO POR RANGO DE FECHA DE CREACIÓN EN PRODUCTOS Y VARIANTES (2026-08-24)

> Conecta la feature que el back documentó el 22 de agosto (`CAMBIOS_FRONT_2.md`, sección
> "🆕 Filtro por fecha de creación") — pensada para encontrar los borradores de carga rápida de
> imágenes ("lo que se subió hoy") sin depender del nombre/código, que en un borrador todavía no
> son legibles (`BRD-XXXXXXXXXXXX`).

**Qué se agregó:**
- `ProductoService.adminFiltrar()` y `VarianteService.adminFiltrar()` ganan
  `fechaDesde?`/`fechaHasta?` (formato `yyyy-MM-dd`), independientes entre sí, se combinan con
  AND con el resto de filtros ya existentes (con/sin stock, con/sin imágenes,
  habilitado/no-habilitado, código generado/real).
- Dos nuevos `<input type="date">` en el bloque de filtros admin de `productos/buscar` y
  `tienda/buscar` (`.pl-filtro-fecha`/`.vb-filtro-fecha`), mismo lenguaje visual "pill" que los
  checkboxes existentes — se resaltan con `[class]` desde el template cuando tienen valor (no
  con `:has(:valid)`: un `<input type="date">` vacío sin `required` ya es `:valid` por spec, así
  que ese selector nunca habría distinguido "elegida" de "vacía").
- `IProductoDTO`/`IVarianteResumen` ganan `fechaCreacion?: string | null` — se muestra como fila
  extra en la card ("Creado", `dd/MM/yyyy HH:mm`) solo si viene presente, ya que el back avisó
  que productos/variantes creados antes de su migración quedan con el campo ausente (sin
  backfill retroactivo — mismo criterio que `correoVerificado` en clientes).
- `onFechaFiltroChange()` (nuevo, un método por componente) se dispara con `(change)` del input
  de fecha y llama `aplicarFiltrosAdmin(1)` — separado de `toggleFiltroAdmin()`, que es solo
  para los pares booleanos tri-estado.

**Archivos modificados:**
- `src/app/productos/service/producto.service.ts`, `src/app/variante/service/variante.service.ts`
- `src/app/productos/producto/models/producto.model.dto.ts` (`IProductoDTO.fechaCreacion`)
- `src/app/variante/models/variante.model.ts` (`IVarianteResumen.fechaCreacion`)
- `src/app/productos/producto/all/all.component.ts` + `.html` + `.scss`
- `src/app/variante/buscar/buscar.component.ts` + `.html` + `.scss`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo — depende de que el back haya corrido
`migration_fecha_creacion_producto_variante.sql` en el ambiente donde se pruebe (pregunta
mandada al back en la misma consulta de arriba).

---

