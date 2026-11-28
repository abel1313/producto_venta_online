## ⚠️ REABIERTO — LAS COORDENADAS SIGUEN SIN VOLVER TRAS "CERRAR" LA INVESTIGACIÓN (2026-08-24)

> El cierre de la sección de arriba fue prematuro: el dueño volvió a probar en vivo (marcar un
> punto → confirmar pedido/ramo → "Cómo llegar") y las coordenadas SIGUEN sin aparecer, cayendo
> siempre al fallback de buscar por texto.

**Se volvió a auditar el código completo, letra por letra**, contra el ejemplo de
request/response que el back documentó el 22 de agosto (punto 5 de la respuesta consolidada en
`CAMBIOS_FRONT_2.md`) — los 7 puntos donde el front manda o lee `latitud`/`longitud`/`referencias`
coinciden exacto con su spec, sin ninguna variación de nombre:

| Archivo:línea | Qué hace |
|---|---|
| `pedido-variante.model.ts:20-22` | Declara los 3 campos en el DTO de `savePedido` |
| `venta-variante.component.ts:254-256` | Los arma en el checkout normal |
| `configurar-ramo.component.ts:997-999` | Los arma en el `savePedido` de "Arma tu ramo" |
| `configurar-ramo.component.ts:1059-1061` | Los reenvía en `POST /flores/pedidos/{id}/detalle` |
| `pedidos.service.ts:67-70` | Los declara en `actualizarEntrega()` (PUT /entrega) |
| `mis-pedidos.component.ts:528-533` | Los arma en el picker del modal "Info de entrega" |
| `abono.model.ts:79-81` | Los lee de `GET /detalle` |

**Sin nada que corregir de nuevo del lado del front.** Se documentó el flujo completo (pantalla
por pantalla, con el request/response exacto de cada punto) en una consulta nueva al back —
`CAMBIOS_FRONT_2.md`, sección "❓ CONSULTA AL BACK — las coordenadas SIGUEN sin volver..."
(2026-08-24) — pidiendo 3 cosas concretas: (1) confirmar que la migración corrió de verdad
contra la tabla de QA, no solo que el código está desplegado; (2) probar el ciclo completo con
curl y compartir la respuesta cruda; (3) confirmar si `POST /flores/pedidos/{id}/detalle`
(el segundo POST del flujo de ramos) realmente persiste estos 3 campos o los ignora en
silencio — es el único de los 3 endpoints de escritura que no tenía esto documentado
explícitamente.

**No se pudo probar en vivo contra QA** — los 3 endpoints requieren sesión (admin o cliente) y
no hay credenciales de prueba disponibles en esta sesión de trabajo.

### ✅ Causa real encontrada por el back — nunca se había fusionado a `dev`/`qa` (2026-08-25)

El back revisó las 3 ramas directamente en GitHub y confirmó: **el código de
`latitud`/`longitud`/`referencias` (y también el filtro de fecha de creación) vivía solo en
ramas de feature — nunca se había fusionado a `dev` ni a `qa`.** No era la migración pendiente
ni ningún bug del front — el `.jar` desplegado en QA simplemente nunca tuvo el código que
lee/escribe esos campos. Su confirmación del 22 de agosto de "ya funciona en dev/qa" fue un
error de ellos, sin haberlo verificado contra las ramas reales.

**Ya está corregido y desplegado en QA** — ambas features (`flores-eternas-fotos-ramo` y el
filtro de fecha) se fusionaron a `dev` y de ahí a `qa`.

**De paso confirmaron la pregunta 3:** `POST /v1/flores/pedidos/{id}/detalle` **no toca para
nada** `latitud`/`longitud`/`referencias` del `Pedido` — ni los lee del request
(`RamoPedidoDetalleRequestDto` no tiene esos campos) ni vuelve a guardar el `Pedido`. Solo lee
el `Pedido` para enganchar la relación con `RamoPedidoDetalle`. El reenvío que hace
`configurar-ramo.component.ts:1059-1061` es inofensivo pero innecesario — el único que persiste
esos 3 campos es el primer `savePedido`.

**⏳ Pendiente — probar en vivo con el código ya desplegado:** el back pide confirmar que las 2
migraciones (`migration_pedido_ubicacion_entrega.sql` y
`migration_fecha_creacion_producto_variante.sql`) también corrieron en la base de QA, y volver a
probar el ciclo completo (marcar pin → confirmar pedido/ramo → "Cómo llegar"). **Esto requiere
una sesión real en QA — no se puede verificar desde esta sesión de trabajo sin credenciales.**

