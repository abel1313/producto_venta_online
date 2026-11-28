## ✅ CERRADO POR EL BACK — el agujero de `PUT /v1/pedidos/{id}/entrega` (2026-08-18)

El back lo reforzó de su lado: ahora ese endpoint **rechaza con 400** si el pedido es un ramo y el
request manda `fechaEntrega` o `lugarEntregaId` — así no se cuela ni llamándolo directo por
Postman. El resto de los campos siguen editables, y en pedidos que no son de flores no cambia nada.

Nuestro bloqueo de UI se queda igual (es la primera barrera y evita el viaje inútil), pero ya no
es lo único que protege.

⚠️ **Confirmado de paso:** `lugarEntregaId` de un ramo **no se puede cambiar por ningún endpoint
todavía** — ni `editar-ramo` lo cubre. Por eso la zona se muestra bloqueada al editar. Si hace
falta, hay que pedirlo.

---

