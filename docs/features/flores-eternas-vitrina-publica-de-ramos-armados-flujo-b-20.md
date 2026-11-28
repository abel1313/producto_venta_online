## FLORES ETERNAS — VITRINA PÚBLICA DE RAMOS ARMADOS (Flujo B) (2026-08-13)

**Ruta pública nueva:** `/flores/ramos` → `VitrinaFloresComponent`. Lista los `RamoArmado`
activos (`GET /v1/ramos-armados/activos`, paginado) en un grid de cards — imagen (o placeholder
🌹 si `imagenUrl` es `null`), nombre, especie+color+cantidad, precio total, badges de "papel
incluido" y "N accesorio(s)". Clic en "Ver detalle" abre un modal con el desglose línea por línea
(flores, papel —con el desglose de pliegos si `pliegosPapel`/`precioUnitarioPapel` vienen, ver
sección de arriba—, cada accesorio, total).

**⚠️ Sin botón de compra/carrito todavía, a propósito.** `RamoArmado` no expone ningún
`varianteId` resuelto (ni del color, ni del papel, ni de los accesorios) — esos solo se obtienen
llamando `POST /v1/flores/calcular-precio` en el momento. Conectar esto al carrito/checkout real
es una pieza aparte y más riesgosa (toca `savePedido`, dinero real) — se dejó fuera de esta
entrega para no adivinar la arquitectura de cobro sin confirmarla primero. Lo que hay hoy en su
lugar: botón **"💬 Pedir"** que abre WhatsApp del negocio (mismo dato — `whatsappUrl` — que ya
alimenta el QR de los tickets, vía `NegocioService.getContactosPublicos()`) o, si no está
configurado, un aviso genérico con el nombre y precio del ramo.

**Guards — cambio de estructura:** antes `/flores` completo (módulo `FloresModule`) tenía
`AdminGuardGuard` en `app-routing.module.ts`, porque solo existía la pantalla de catálogos. Con
la vitrina pública agregada, el guard de admin se movió **adentro** de
`flores-routing.module.ts`, solo en la ruta `catalogos` — el módulo en sí ahora solo lleva
`CarritoGuard` (mismo nivel que "Tienda": ni admin ni login son requisito, un visitante anónimo
también puede ver los ramos armados). El default `'' → redirectTo` cambió de `'catalogos'` a
`'ramos'`, porque ahora el tráfico mayoritario de esa ruta es del cliente, no del admin (el link
del sidebar admin sigue apuntando directo a `flores/catalogos`, así que esto no le afecta).

**Menú:** nuevo link directo "🌹 Ramos de flores" (`flores/ramos`), visible para
`!isAnonymous` — mismo patrón que Promociones/Favoritos, fuera del accordion admin "Flores
eternas" (que se queda con un solo ítem, "🌸 Catálogos", intacto).

**Archivos nuevos:**
- `src/app/flores/vitrina/vitrina-flores.component.ts/.html/.scss` (BEM `vr-`)

**Archivos modificados:**
- `src/app/app-routing.module.ts` → guard de `/flores` bajado a `[CarritoGuard]`
- `src/app/flores/flores-routing.module.ts` → ruta `ramos` pública, `AdminGuardGuard` movido a
  `catalogos`, default `'' → 'ramos'`
- `src/app/flores/flores.module.ts` → declara `VitrinaFloresComponent`
- `src/app/navbar/navbar.component.html` → link "🌹 Ramos de flores"

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos**, y con
capturas Playwright (mock de `GET /v1/ramos-armados/activos` + `GET /v1/negocio/contactos`) en
claro y oscuro — grid, badges, y el modal de detalle con el desglose de pliegos se ven correctos
en ambos temas, sin errores de consola atribuibles al cambio.

**Pendiente:** el configurador del cliente (Flujo A) y la integración de compra real de un
`RamoArmado` (Flujo B, "Pedir" → carrito/checkout en vez de WhatsApp) — ambas quedaron fuera de
esta entrega, son decisiones de arquitectura de cobro que hay que confirmar con el dueño antes de
construir.

---

