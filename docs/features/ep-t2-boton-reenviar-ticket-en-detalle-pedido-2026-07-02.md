## EP-T2 — BOTÓN "REENVIAR TICKET" EN DETALLE PEDIDO (2026-07-02)

> Backend: `POST /v1/pedidos/{id}/notificar` → requiere ROLE_ADMIN. Método ya existía en `pedidos.service.ts`.

**Flujo:** botón "📧 Reenviar ticket" en el header del `DetallePedidoComponent`, visible solo para admin.
Al pulsar → Swal con input `email` (pre-relleno con `correoElectronico` del cliente si existe) → si confirma:
1. `GET /v1/pedidos/{id}/detalle` para obtener artículos y datos del pedido
2. `generarHtmlTicket()` con tipo detectado (`venta`/`abono`/`liquidado`)
3. `POST /v1/pedidos/{id}/notificar` con `{ correo, ticketHtml }` → Swal de confirmación/error

**Archivos modificados:**
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → getter `isAdmin`, método `reenviarComprobanteManual()`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → botón `dp-btn-reenviar` en el header
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.scss` → `.dp-btn-reenviar` + dark mode

**Verificado con `ng build --configuration=development` sin errores.**

---

