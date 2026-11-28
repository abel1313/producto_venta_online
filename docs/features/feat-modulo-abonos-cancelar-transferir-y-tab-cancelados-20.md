## FEAT MÓDULO ABONOS — CANCELAR, TRANSFERIR Y TAB CANCELADOS (2026-06-30)

> Flujos G, H e I documentados en `DOCUMENTO_BACK_VENTAS_CREDITO.md` secciones 12-17.
> Backend implementó 3 endpoints nuevos. El front los conecta aquí.

### Flujo completo de crédito (APARTADO / IR PAGANDO)

**Hay 3 formas de registrar un pedido en crédito:**
1. **Venta Directa** (`/variantes/venta-directa`) — admin busca variantes, elige "📦 Apartado" o "💳 Ir pagando" → `POST /v1/ventas/save` con `tipoPedido` → devuelve `pedidoId` → Swal con link a `/abonos`
2. **Carrito → Venta Directa** (`/variantes/carrito` → "💰 Cobrar ahora") — mismo endpoint, el carrito se pre-carga automáticamente
3. **Carrito normal** (`/variantes/venta`) — admin elige APARTADO/FIADO → `POST /v1/pedidos/savePedido` con `tipoPedido` → devuelve pedido

**A partir de aquí todos convergen en `/abonos`:**

| Tab | Endpoint | Qué muestra |
|---|---|---|
| 📋 Cuentas por cobrar | `GET /v1/abonos/reporte/estado-cuenta` | Pedidos con saldo pendiente |
| ✅ Liquidados | `GET /v1/abonos/reporte/pagados` | Pedidos ya pagados |
| ✖ Cancelados | `GET /v1/abonos/reporte/cancelados` | Pedidos cancelados |

**Flujo G — Cancelar APARTADO** (cliente no terminó de pagar):
- Botón "✖ Cancelar" en cada card de "Cuentas por cobrar"
- Swal diferenciado: APARTADO → "Se devolverá el stock" / FIADO → "La deuda quedará registrada"
- `PUT /v1/abonos/{pedidoId}/cancelar` con `{ motivo?: string }` (texto libre, máx. 30 chars)
- APARTADO: stock se devuelve + saldo a favor visible en tab "Cancelados"
- FIADO: stock NO se devuelve + deuda pendiente visible en tab "Cancelados"

**Flujo I — Transferir saldo** (solo APARTADO cancelado con `saldoAFavor > 0`):
- Botón "↪ Aplicar a otro producto" en tab Cancelados (solo si `puedeTransferir === true`)
- Modal con buscador de variantes (debounce 400ms, mismo `GET /v1/variantes/buscar`)
- Precio precargado del buscador pero editable; muestra "⚠ precio editado manualmente" si cambia
- Calcula `totalNuevo` y `saldoPendiente` en tiempo real
- `POST /v1/abonos/{pedidoIdOrigen}/transferir` → crea nuevo pedido APARTADO con el saldo ya aplicado
- Si `estadoNuevoPedido === 'PAGADO'` → el pedido queda liquidado en el mismo call

### Interfaces nuevas (`abono.model.ts`)
`CancelarAbonoRequest`, `CancelarAbonoResponse`, `TransferirAbonoRequest`, `TransferirAbonoResponse`, `ReporteCancelado`

### Métodos nuevos (`abono.service.ts`)
`cancelar(pedidoId, body)`, `transferir(pedidoIdOrigen, body)`, `reporteCancelados()`

### Archivos modificados

| Archivo | Qué cambió |
|---|---|
| `src/app/abonos/models/abono.model.ts` | +5 interfaces; `AbonoResponse` ahora tiene `estadoPedido?` y `saldoRestante?` opcionales |
| `src/app/abonos/service/abono.service.ts` | +3 métodos: `cancelar`, `transferir`, `reporteCancelados` |
| `src/app/abonos/abonos.component.ts` | Tab `cancelados`; `cancelarPedido()`; modal transferencia con `abrirModalTransferencia()`, `seleccionarVarianteTransferencia()`, `aplicarTransferencia()`; inyecta `VarianteService` para búsqueda debounce |
| `src/app/abonos/abonos.component.html` | Tab "✖ Cancelados" con cards de cancelados; botón "✖ Cancelar" en cuentas por cobrar; modal de transferencia completo |
| `src/app/abonos/abonos.component.scss` | `.ab-badge--cancelado`, `.ab-card--cancelado`, `.ab-btn--cancelar`, `.ab-btn--transferir`, `.ab-monto__val--favor`, `.ab-transfer-search`, `.ab-transfer-dropdown`, `.ab-transfer-resumen`, `.ab-hint--warn` |

### Fix en registrarAbono (D-4)
Al liquidar un pedido (`estadoPedido === 'PAGADO'`) ahora se hace `cargarCuenta()` (reload del server) en vez de filtrar el array local — evita desfase si otro abono llegó en paralelo.

**Verificado con `ng build --configuration=development` sin errores.**

---

