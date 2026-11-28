## FLORES ETERNAS — PRECIO DEL PAPEL POR PLIEGO EN EL CATÁLOGO DE ACCESORIOS (2026-08-13)

> Conecta el contrato del back documentado en `## 🟡 BACK — el precio del papel ahora escala con
> la cantidad de flores...` del repo compartido. Migración `migration_flores_eternas_papel_pliego.sql`
> ya corrida en QA y prod (confirmado por el dueño).

**Qué cambió:** `AccesorioRamo` gana `floresPorPliego: number | null` — solo aplica al accesorio
marcado `esPapel=true`. Configurado, `precio` deja de ser un monto fijo y pasa a significar
**precio por pliego**: el costo real es `ceil(cantidadFlores / floresPorPliego) × precio` (un
pliego empezado se cobra completo). `null` = comportamiento de antes, precio fijo único sin
importar la cantidad — 100% retrocompatible.

**Front — pestaña 🎀 Accesorios de `catalogos-flores` (`/flores/catalogos`):**
- Nuevo campo "Flores por pliego" en el form de alta y en la edición inline, **visible solo
  cuando `esPapel` está marcado** (no aplica a ningún otro accesorio).
- Badge `{{ floresPorPliego }} flores/pliego` + sufijo `/pliego` en el precio de la fila, cuando
  aplica.
- `ICalcularPrecioResponse` e `IRamoArmado` (`flores.model.ts`) ganan `pliegosPapel` y
  `precioUnitarioPapel` — todavía sin consumir en ninguna pantalla porque el configurador del
  cliente y la pantalla de Ramos armados no existen aún (ver pendientes más abajo).

**⚠️ Advertencia dejada documentada en el modelo, para cuando se arme el configurador del
cliente:** al mandar la línea del papel en `POST /v1/pedidos/savePedido`, hay que usar
`cantidad = pliegosPapel ?? 1` y `precioUnitario = precioUnitarioPapel ?? precioPapel` — **nunca**
`precioUnitario = precioPapel` (el total ya multiplicado) cuando `pliegosPapel` no es `null`. El
back valida que `precioUnitario` coincida exacto con el precio de catálogo del producto interno
(que ahora es el precio *por pliego*), y rechaza el pedido si no coincide.

**Acción pendiente del dueño en QA/prod** (no es del front): editar el accesorio marcado como
papel y ponerle `floresPorPliego`; y volver a guardar (sin cambios) cualquier `RamoArmado` que ya
existiera antes de este cambio, porque quedó con `precioPapel`/`precioTotal` congelados con la
fórmula vieja.

**Archivos modificados:**
- `src/app/flores/models/flores.model.ts` → `IAccesorioRamo.floresPorPliego`,
  `ICalcularPrecioResponse`/`IRamoArmado` con `pliegosPapel`/`precioUnitarioPapel`
- `src/app/flores/catalogos/catalogos-flores.component.ts` → `nuevoAccesorio.floresPorPliego`
- `src/app/flores/catalogos/catalogos-flores.component.html` → campo condicional + badge

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

### Aclaración pendiente — modelo de configuración vs. flujo del cliente

El dueño preguntó si el flujo va a ser: él configura las flores que lleva, los accesorios y el
precio de cada flor y de las demás cosas que puede llevar el ramo — **confirmado que sí**, así
es como ya está: `Tipos de flor` (especie + precio por flor), `Colores` (stock por color, hereda
precio de la especie), `Accesorios` (cada uno con su propio precio, uno puede ser "el papel"),
`Frases de listón` (precio por frase). Eso es **Flujo A** — el cliente arma su propio ramo desde
esos catálogos, con el total calculado en vivo por `POST /v1/flores/calcular-precio`.

Aparte existe **Flujo B**: el dueño también puede preconfigurar `RamoArmado`, ramos completos ya
armados con precio fijo, para que el cliente simplemente elija uno sin armar nada — el dueño
confirmó que YA corrió las migraciones y puede dar de alta ramos armados, pero preguntó **dónde
se le muestran al cliente esos ramos ya armados** (en la tienda, o dentro del propio configurador
como una opción rápida). El dueño eligió empezar por esta pieza (Flujo B) — ver sección siguiente,
ya construida. El configurador del cliente (Flujo A, "arma tu propio ramo") sigue sin construirse.

---

