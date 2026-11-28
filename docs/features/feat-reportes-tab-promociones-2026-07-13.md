## FEAT REPORTES — TAB "🎁 PROMOCIONES" (2026-07-13)

> Primera de las 4 features nuevas documentadas en `CAMBIOS_FRONT.md` (2026-07-13). Endpoint
> `GET /v1/reportes/ventas/promociones?desde=&hasta=` — combos vendidos, transacciones, venta y
> ganancia total por promoción, ordenado ya por el back (más vendidas primero). Incluye promos
> sin ninguna venta (todo en 0, `ultimaVenta: null`).

**Nuevo 5º tab en `/reportes`**, mismo patrón que los otros 4 (tabla, sin chart — el doc del back
solo pidió tabla + filtro de fechas opcional):
- Fechas `desde`/`hasta` **opcionales** — sin ellas trae el histórico completo. Se auto-carga la
  primera vez que se abre el tab (`promocionesCargadas` guard en `setTab()`, mismo patrón que evita
  refetch innecesario del resto de tabs).
- Tabla: Promoción, Combos vendidos, Transacciones, Total ($), Ganancia ($), Última venta —
  filas con `combosVendidos === 0` se muestran atenuadas (`.rp-tr--sin-ventas`) para diferenciarlas
  de las promos que sí se han vendido, sin ocultarlas (el back las manda a propósito).

**⚠️ Backend en `dev`, todavía NO subido a `qa`** — el endpoint no va a responder en QA hasta que
el back haga el push. Verificar con el back antes de probar en vivo.

**Archivos modificados:**
- `src/app/reportes/service/reportes.service.ts` → `PromocionReporte`, `getPromociones()`
- `src/app/reportes/reportes.component.ts` → tab `'promociones'`, `buscarPromociones()`
- `src/app/reportes/reportes.component.html` → tab button + panel con tabla
- `src/app/reportes/reportes.component.scss` → `.rp-hint`, `.rp-tr--sin-ventas`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

