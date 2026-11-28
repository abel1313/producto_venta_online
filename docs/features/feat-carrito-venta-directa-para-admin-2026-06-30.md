## FEAT CARRITO → VENTA DIRECTA PARA ADMIN (2026-06-30)

> Flujo 3 de `REQUERIMIENTO_BACK_VENTA_DIRECTA_CREDITO.md` — cambio solo de front, sin tocar back.

**Comportamiento:** cuando el admin está en `/variantes/carrito`, aparece un nuevo botón
**"💰 Cobrar ahora (Venta Directa)"** junto a "📋 Generar pedido". Al pulsarlo navega a
`/variantes/venta-directa` y los items del carrito se pre-cargan automáticamente como líneas
de venta. Al confirmar la venta, el carrito se limpia solo.

**Regla:** la pre-carga solo ocurre si `isAdminUser === true` y `lineas` está vacío — no
sobrescribe una venta directa que el admin ya esté armando manualmente.

**Archivos modificados:**
- `src/app/variante/venta-variante/venta-variante.component.ts` → `irAVentaDirecta()`
- `src/app/variante/venta-variante/venta-variante.component.html` → botón "💰 Cobrar ahora"
- `src/app/variante/venta-directa/venta-directa.component.ts` → inyecta `CarritoVarianteService`;
  `ngOnInit` pre-carga items del carrito; `limpiarTodo()` limpia el carrito si vino de ahí.

**Verificado con `ng build --configuration=development` sin errores.**

---

