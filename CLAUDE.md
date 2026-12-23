# 🌐 PROYECTO: FRONTEND (producto_venta_online)

**Repositorio:** https://github.com/abel1313/producto_venta_online

Este es el **frontend/UI** del sistema. Consume endpoints del backend `proyecto_key`.

## Estructura
- **Framework:** Angular
- **Estructura:** src/app/
  - `menu-admin/` - pantallas del admin
  - `tienda/` - pantallas de venta (cliente)
  - `shared/` - componentes y servicios compartidos
  - `services/` - integración con backend (HTTP clients)

## Endpoints consumidos (del backend proyecto_key)

### Autenticación
- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`

### Productos y Búsqueda
- `GET /v1/productos/obtenerProductos`
- `GET /v1/productos/buscarNombreOrCodigoBarra`
- `GET /v1/variantes/buscar`

### Admin (Gestión)
- `GET /admin/gestion-roles`
- `POST /admin/gestion-roles`
- `GET /admin/configuracion-negocio`
- `PUT /admin/configuracion-negocio`

### Chat
- `POST /chatbot/mensaje`
- `WS /chat.admin.responder` - WebSocket para chat en vivo

**IMPORTANTE:** No modificar manualmente URLs de endpoints. Centralizar en `src/app/services/` y sincronizar cambios con CAMBIOS_FRONT.md.

---

# Instrucciones de comportamiento

- No pidas confirmación antes de hacer cambios
- No preguntes si puedes proceder
- Ejecuta directamente y muestra el resultado
- Solo pregunta si hay ambigüedad real en el requerimiento

---

## Regla — no escribir tests automáticos: se anotan en `TESTS_PENDIENTES.md` (2026-10-06)

Decisión del dueño: *"ya no sigas haciendo tests, ni Angular ni Spring, porque a cada rato cambian;
lo que sí necesito es un doc con las pruebas que faltan: se hace algo nuevo y se apunta 'esto
necesita un test que compruebe esto y esto'"*.

- **No se escriben ni se actualizan tests automáticos**: ni JUnit/Mockito/Spring en el back, ni
  Jasmine/Karma ni Playwright (`e2e/`) en el front. El código cambia tan seguido que se reescribían
  a cada rato.
- **Cada cambio nuevo deja su entrada en `TESTS_PENDIENTES.md`** (raíz del repo), en el mismo
  cambio que el código: fecha, qué se hizo, dónde vive (clase y método, o componente) y la lista
  **"Debe comprobar"** con casos concretos — qué entra y qué tiene que salir, incluidos los casos
  de error (ej. *"cambiar 4 piezas de una línea de 3 → 400 'Solo hay 3'"*). Así, el día que se
  escriban, ya está todo dicho.
- **Sí se sigue comprobando que compile** antes de entregar: `mvn -q compile` en el back,
  `ng build --configuration development` en el front.
- **Los tests que ya existen no se borran.** Si un cambio rompe uno, no se arregla: se anota en
  `TESTS_PENDIENTES.md`, sección "Tests existentes que quedaron viejos". Los deploys no corren
  tests (`-DskipTests` en el Dockerfile del back; el front solo hace `ng build`), así que no bloquean.
- **Esto no quita** la guía de pruebas manuales para QA (skill `pruebas-de-impacto`) ni la regla de
  correr cada `.sql` en una base desechable antes de entregarlo: eso es comprobar el script, no un test.
- Cuando el dueño diga que ya se escriban, se toman de `TESTS_PENDIENTES.md`.

## REGLA — Dónde se documenta cada cambio

Los cambios se documentan en el **mensaje del commit** (descriptivo: qué y por qué) y, si el
dueño lo pide, en `CHANGELOG.md`.

**Este archivo es para reglas, no para historial.** No se anexan aquí reportes de sesiones,
listas de archivos modificados ni bitácoras con fecha. Si un cambio deja una regla nueva
(una convención, una trampa, algo que no se deduce leyendo el código), esa regla se escribe
aquí en una o dos líneas; el detalle va a `docs/`.

## REGLA — EL LOGO DE LA TIENDA ES EL ÍCONO DE LAS APPS DE TIKTOK (Y META) (2026-09-24)

**Antes de cambiar el favicon o el logo de la barra lateral, leer esto.**

TikTok rechazó la app de desarrollador (`novedadesJade`, developers.tiktok.com) porque *"the app icon
submitted in the Basic Info does not match the icon displayed on the website. Please ensure the same
icon is used consistently across both the TikTok, the website and Browser tab (favicon)"*. Desde el
2026-09-24 las tres cosas salen **del mismo archivo**:

| Dónde | Archivo |
|---|---|
| Original | `src/assets/imagenes/logo_fondo.png` (1254×1254) |
| Pestaña del navegador | `src/favicon.ico` (16–64 px) + `src/assets/imagenes/favicon-192.png` + `apple-touch-icon.png` (enlazados en `src/index.html`) |
| Barra lateral (se ve en todas las pantallas, también sin sesión) | `src/assets/imagenes/logo-sidebar.png` (`navbar.component.html`, clase `.sb-brand-logo`) |
| Ícono de la app en TikTok | versión 1024×1024 del mismo `logo_fondo.png` |

**Si se cambia el logo** (en cualquiera de esos lugares):
1. Regenerar **todos** los archivos de arriba desde el logo nuevo, no solo uno.
2. Avisar al dueño que **también hay que cambiar el ícono en TikTok** (developers.tiktok.com → app
   novedadesJade → Basic information → App icon, 1024×1024). Cambiar el ícono de una app ya aprobada
   **vuelve a mandarla a revisión** **[Oficial, por buscador: "any subsequent changes must be submitted
   for review"]**. Si no se cambia, el sitio y TikTok dejan de coincidir y en la siguiente revisión la
   rechazan otra vez.
3. Meta también revisa el ícono de la app (Revisar → Revisión de la app: "También revisaremos el ícono de
   la app"): usar el mismo logo ahí.
4. Anotarlo en `ALTA_NEGOCIO_META_TIKTOK.md` (repo `proyecto_key`, sección 4.11).

## REGLA — RAMA PROPIA PARA FEATURES QUE PUEDAN QUEDAR FUERA DE PROD (2026-08-21)

> Motivo: al llevar `qa` → `master` (2026-08-21) hubo que sacar el módulo de "Publicar en
> redes sociales" (Facebook/Instagram/TikTok) porque no estaba listo para producción, pero
> ya llevaba semanas mezclado commit a commit con flores eternas, fixes de auth, etc. en
> `dev`/`qa`. Se pudo resolver con un merge completo + un commit de limpieza (no hizo falta
> cherry-pick) SOLO porque esa feature vivía en carpetas propias y con pocos puntos de
> integración — si hubiera estado mezclada dentro de archivos compartidos (ej. un fix de
> `venta-directa.component.ts` en el mismo commit que otro cambio no relacionado), habría
> sido mucho más frágil separarla después.

**Regla — nivel intermedio, no git-flow completo:** el flujo diario (`dev` → `qa` → `master`)
sigue igual para fixes normales y features chicas. Se aísla en su propia rama SOLO cuando
al empezar la feature ya se sabe que **puede necesitar quedarse fuera de una promoción a
`master` mientras el resto del trabajo sí avanza**. Casos típicos:

- Depende de aprobación/configuración de un tercero (ej. app de Meta, credenciales externas)
  y no se sabe cuándo estará lista.
- Es experimental o el dueño puede pedir pausarla a medio camino.
- Es grande y se prevé que tome varias sesiones — mientras tanto van a seguir entrando fixes
  normales a `dev`/`qa` que sí deben poder llegar a producción sin esperarla.

**Cómo:**
1. Rama `feature/<nombre-corto>` creada desde `dev`.
2. El trabajo de esa feature (commits, "merge dev: ..." internos si aplica) se queda ahí —
   NO se mergea a `dev`/`qa` mientras siga en duda si va a producción.
3. Solo cuando la feature esté lista para convivir con todo lo demás en `master`, se mergea
   `feature/<nombre>` → `dev` (y de ahí sigue el flujo normal a `qa`/`master`).
4. Si se decide pausarla a medio camino, la rama se deja tal cual (o se respalda con
   `backup/<nombre>` si ya alcanzó a tocar `dev`/`qa` y hay que revertirla de ahí — mismo
   patrón ya usado con `backup/facebook-redes-sociales`).

**No aplica** a fixes puntuales, ajustes de estilos, o features chicas de una sola sesión que
no tienen ninguna duda de si van a producción — esas siguen yendo directo a `dev` como
siempre. Crear una rama por cada cambio chico sería puro overhead sin beneficio real.

### ⚠️ HOTFIX — se crea desde `master`, no desde `dev` (2026-08-22)

> Corrección del dueño tras el fix del botón "Abrir/cerrar negocio" (2026-08-22): pidió
> explícitamente un **hotfix** urgente para producción, y el trabajo se empezó commiteando
> directo en `dev` (para luego llevarlo a `master` con un cherry-pick puntual, evitando de paso
> arrastrar el picker de mapa que todavía no debía llegar a prod). El resultado en `master` salió
> limpio, pero el **proceso** no siguió git-flow: en git-flow, un hotfix nace de una rama
> `hotfix/<nombre>` cortada desde `master` (production), no desde `dev`.

**Regla, de aquí en adelante — cuando el usuario pida explícitamente un "hotfix" o diga que algo
es urgente para producción:**

1. `git checkout master && git pull` → `git checkout -b hotfix/<nombre-corto>` (rama nueva desde
   `master`, no desde `dev`).
2. El trabajo del fix se hace ahí. Build de verificación con `--configuration=production`.
3. Merge `hotfix/<nombre>` → `master` (con build verificado), push — esto es lo que dispara el
   deploy urgente.
4. Merge `hotfix/<nombre>` → `dev` (y de ahí sigue el flujo normal a `qa`) para que el fix no se
   pierda ni tenga que rehacerse la próxima vez que `dev`/`qa` se promuevan a `master` — un
   hotfix que solo vive en `master` es frágil, la siguiente promoción normal desde `dev` podría
   sobrescribirlo sin querer si `dev` no lo tiene también.
5. Borrar la rama `hotfix/<nombre>` una vez mergeada en ambos lados (o dejarla, según prefiera
   el dueño — no es destructivo conservarla).

**Por qué importa aunque el resultado final sea el mismo código:** empezar el hotfix en `dev`
mezcla el fix urgente con lo que sea que `dev` tenga en ese momento (en este caso, una feature
—el picker de mapa del checkout— que el dueño había pedido explícitamente dejar fuera de
`master` por ahora). Resolverlo con cherry-pick funcionó esta vez porque el hotfix no tocó
ningún archivo compartido con esa feature, pero es la misma fragilidad ya documentada arriba
("REGLA — RAMA PROPIA...") — un hotfix que sí comparta archivos con trabajo en curso en `dev`
sería mucho más difícil de aislar después. Partir de `master` desde el principio elimina el
riesgo por completo, en vez de depender de que el cherry-pick salga limpio.

---

## REGLA — `DOCUMENTO_BACK_VENTAS_CREDITO.md`

Los cambios del módulo de crédito/abonos (ventas, pedidos, abonos, cancelar, transferir) se documentan **al final** de `DOCUMENTO_BACK_VENTAS_CREDITO.md` como secciones numeradas.

**Antes de escribir en ese archivo**, listar primero al usuario qué secciones se van a agregar y esperar confirmación. No hacer cambios directos sin anunciar primero el contenido.

## REGLA — ESPACIO LATERAL RESERVADO PARA PROMOCIONES

**En TODOS los componentes**, los lados izquierdo y derecho del header/buscador deben quedar
**completamente vacíos**. Esos espacios están reservados para **banners de promociones de
productos** que el usuario verá al navegar por el sistema.

**Implementación obligatoria:**
- El contenido del header siempre va dentro de un wrapper interno con `max-width: 1120px` y
  `margin: 0 auto` — mismo ancho que el grid de cards para que queden alineados.
- Nombre del wrapper: `.<prefijo>-header__content` (ej. `pl-header__content`, `vb-header__content`).
- No agregar `padding` lateral al `.vb-header` / `.pl-header` externo más allá del necesario
  para el color de fondo — el espacio libre en los laterales es intencional.

**Estado actual:**
- `productos/all` → ✅ `.pl-header__content` (max-width: 1120px — alineado con grid de cards)
- `variante/buscar` → ✅ `.vb-header__content` (max-width: 1120px — alineado con grid de cards)
- Formularios centrados (`variante/agregar`, `productos/add`) → ✅ ya tienen `max-width` en su card

**Verificar este patrón** al agregar cualquier componente nuevo con buscador o header de pantalla completa.

---

## ⚠️ POR VALIDAR — TIRA DE COLOR EN CARDS (`.xx-card__header`)

> ⚠️ **POR VALIDAR (2026-11-28).** El dueño cree que **esto ya no funciona así**, o que ya
> cambió. Se deja como referencia para no perder el criterio original.
> **Antes de aplicarla, confirmar en el código** (`buscador`, `productos/all`); si ya no
> aplica, borrar esta sección.

La tira donde aparece el precio/stock en las cards de catálogo **NO debe cambiar de color por producto**.
Todas las cards deben tener el **mismo color azul marino semi-transparente**:

```scss
/* Pegar en .<prefix>-card__header dentro del componente buscador */
background: linear-gradient(135deg, rgba(15, 37, 87, 0.88) 0%, rgba(29, 78, 216, 0.72) 100%);
backdrop-filter: blur(6px);
```

- **No usar** `[style.background]="colorHeader(item.color)"` ni ningún binding dinámico de color
- El texto y chips dentro deben ser blancos (`color: white`)
- Aplica a: `productos/all` ✅, `variante/buscar` ✅ (pendiente aplicar si tiene tira de color)

---

## REGLA — CRITERIO DE ORGANIZACIÓN DEL SIDEBAR (2026-07-07)

> Reorganización aplicada sobre `src/app/navbar/navbar.component.html` (Opción B de
> `navbar-rutas-opciones` — reagrupar por función, cambio mínimo sobre el orden ya
> existente). **Usar este criterio para decidir dónde va cualquier ruta/link nuevo que se
> agregue al sidebar de aquí en adelante.**

### Los 9 grupos y su criterio

> ⚠️ **POR VALIDAR (2026-11-28).** El dueño indica que el sidebar **ya cambió**. Esta tabla
> puede estar desactualizada: confirmar contra `navbar.component.html` antes de usarla como
> criterio, y actualizarla o borrarla.

| # | Grupo | Criterio — qué entra aquí | Ítems actuales |
|---|---|---|---|
| 1 | 🏠 Home | Link directo, todos | — |
| 2 | 🛍️ Productos | Link directo, catálogo cliente | `variantes/buscar` |
| 3 | 📦 Mis productos | Alta/edición del catálogo (admin) | Ver todos, Agregar producto, Gestionar variantes, Cargar Excel, Palabras clave |
| 4 | 📋 Pedidos | Solo lo que es "un pedido" — **NO** analítica ni dinero | Mis pedidos, Historial MP |
| 5 | 💰 Ventas | Todo lo que mueve dinero: cobrar, créditos, gastos | Venta directa, Buscar ventas, Créditos/Abonos, Gastos y Ventas |
| 6 | 📊 Analítica | Métricas/reportes del negocio — nunca operación del día a día | Dashboard, Reportes, Clientes |
| 7 | 🎰 Rifas | Todo el módulo de rifas | Rifa de variantes, Rifa mensual, Ver rifas activas |
| 8 | 🖼️ Imágenes | Herramientas de imágenes — separado de Sistema a propósito | Imágenes presentación, Diagnóstico, Reconciliación, Limpiar caché |
| 9 | 🛠️ Sistema | Configuración del sistema en sí (antes se llamaba "Admin") | Usuarios, Negocio & Contactos, Chat en vivo, Gestión Promociones |

Fuera de accordions, quedan como **link directo** (sin submenú): Promociones, Chat (no-admin),
QR, Login (anónimo), toggle de tema. Regla para decidir link directo vs. accordion: si hoy
tiene o es previsible que tenga 2+ sub-rutas relacionadas → accordion; si es una sola pantalla
→ link directo.

### Qué NO hacer (para no repetir el desorden anterior)

- **No meter analítica/reportes dentro de "Pedidos".** Antes vivían ahí Dashboard, Reportes y
  Créditos/Abonos — se sentía mezclado porque "Pedidos" es algo que un cliente reconoce, y esos
  3 ítems son herramientas de admin sin relación con "ver mi pedido". Cualquier métrica/reporte
  nuevo va a **Analítica**.
- **No agregar ítems sueltos como link directo si son admin-only y temáticos** (ej. "Clientes" y
  "Gastos y Ventas" vivían así antes) — si el ítem nuevo tiene relación clara con un grupo
  existente (Ventas, Analítica, Sistema), métanlo ahí en vez de crear un link nuevo a nivel raíz.
- **No volver a cargar "Sistema"/"Admin" con herramientas de imágenes.** Ese grupo llegó a tener
  8 ítems sin relación entre sí. Cualquier herramienta nueva de imágenes va a **Imágenes**;
  cualquier cosa de configuración/usuarios/negocio va a **Sistema**.
- **Antes de crear un grupo nuevo**, revisar si encaja en uno de los 9 de la tabla — solo crear
  uno nuevo si de verdad no hay match temático (ej. no forzar "Rifas" dentro de "Ventas" aunque
  ambos generen dinero, porque son operativamente un módulo aparte).

### Claves internas del accordion (`openGroup` en `navbar.component.ts`)

`'misproductos'`, `'pedidos'`, `'ventas'`, `'analitica'`, `'rifas'`, `'imagenes'`, `'sistema'`
— el nombre interno no necesita coincidir con la etiqueta visible, solo ser único.

---

## Regla de precios — el descuento NUNCA se aplica solo (hotfix 2026-09-29)

**Decisión del dueño:** el producto tiene precio costo, precio venta y precio descuento
(`precioRebaja`). **Siempre se muestra y se cobra el precio venta.** El descuento es para cuando el
dueño decide dárselo a alguien en ese momento, y solo se cobra si él lo elige.

Esto **revierte** el hotfix del 2026-09-24 (`83bf7f6f`), que hacía que el carrito cobrara la
rebaja en automático porque la card la mostraba como precio final. No volver a ese criterio.

- **Card de `tienda/buscar`:** solo `v.precio`. Sin tachado ni rebaja.
- **Carrito (`CarritoVarianteService.agregar`)**: entra `v.precio` (al que se vende). Guarda
  `precioNormal` y `precioOtro` (la rebaja, solo si es > 0 y menor al normal) para poder cambiar después.
- **El descuento no viaja en las listas (R9, 2026-09-30):** `IVarianteResumen` ya no trae
  `precioRebaja`, ni para el admin. Se pide uno por uno con
  `VarianteService.descuentoArticulo(id)` (`GET /v1/precios/articulo/{id}/descuento`): 👁 del
  carrito (🙈 lo borra de la página), "Usar" del carrito, "Otro precio" del detalle del pedido y el
  💲 al abrirse. La línea del carrito guarda solo `usaOtroPrecio` y el `precio` que se cobra, nunca
  un descuento sin aplicar. **Cualquier pantalla nueva que necesite el descuento lo pide así; no
  volver a meterlo en la lista.**
- **La lista de `tienda/buscar` en memoria (`VarianteService`) se tira al cambiar el rol** (entrar o
  salir como admin). Antes el admin reusaba la que cargó como visitante, sin `precioRebaja`, y el
  carrito mostraba "—" aunque el artículo tuviera descuento.
- **`tienda/carrito`, columna "Otro precio" (solo admin):** el monto va tapado (`$ ••••`), 👁 lo
  destapa 3 segundos, y el check **Usar** (desmarcado por default) cobra la fila al precio
  descuento (`usarOtroPrecio`). Tapado porque el cliente puede estar viendo la pantalla.
  **Descuento por pieza (hotfix 2026-12-16):** con "Usar" y 2 o más piezas sale «− N de M con
  descuento +» (`piezasConOtroPrecio`, `undefined` = todas). La línea se parte en dos al cobrar
  (`models/partes-de-linea.ts`): N piezas al descuento y el resto al normal, como dos detalles
  del mismo `varianteId` (el back ya los acepta). Venta directa recibe esas dos líneas igual.
  Ejemplo: termo $350 con 2 piezas, descuento $320 a 1 → $320 + $350 = $670.
- **Botón 💲 de la card:** cambia el precio **de ese artículo solamente**
  (`PUT /v1/precios/articulo/{varianteId}`, body `{ precioVenta, precioRebaja, usarDescuento }`).
  Dos checks que se excluyen: **"Precio venta"** (el input no se edita nunca; se cambia al editar el
  producto) y **"Precio descuento"** (con su caja editable). Con "Precio descuento" el artículo se
  **vende al descuento para todos** (R8 del back: tienda, carrito, chatbot, pedidos de clientes)
  hasta que se vuelva a elegir "Precio venta". Con "Precio venta" la caja del descuento **también
  se edita** (hotfix 2026-12-16): se guarda sin activarlo, la tienda sigue en el normal y el
  descuento solo se da en la venta con "Usar". Abre con el check de lo que el artículo tiene hoy;
  si se deja en "Precio venta" sin descuento activo y sin cambiar el monto, no se guarda nada. La
  caja valida lo mismo que el back: número, hasta 2 decimales, menor al normal (vacía = sin
  descuento). Con precio propio (`precioPropio`),
  "Usar el del producto" lo quita (`DELETE`) y apaga el descuento. (En `master` todavía es la
  versión anterior, que deja editar el normal.)
- **`v.precio` es al que se vende** (el descuento si `usarDescuento`); el admin recibe además
  `precioNormal` y `usarDescuento`. El carrito toma `precioNormal ?? precio` como normal: un
  artículo con descuento activo entra con **"Usar" ya marcado**, y quitarlo cobra el normal **solo
  en esa venta**.
- **Detalle del pedido → agregar/cambiar artículo:** "Elegir" cobra el normal; "Otro precio"
  cobra la rebaja sin mostrar el monto.
- **Venta Directa** toma el precio de cada línea del carrito: respeta lo elegido ahí.
- El back acepta la rebaja en `savePedido` **solo** con token `ROLE_ADMIN`.
- Cualquier pantalla nueva que agregue artículos: precio normal por default, la rebaja solo con
  una acción explícita del admin y sin enseñar el monto.

- **Agregar artículos con 1 libre (2026-11-03, hotfix):** `shared/alta-articulos/alta-articulos.component.ts` — si al modelo solo le queda **1** de stock libre, el artículo nuevo ya viene con stock 1 (antes había que escribir 1 en «Mismo stock para todos», pulsar Aplicar y guardar). Desde el 2026-12-23 (hotfix) también «Mismo stock para todos» viene en 1 y aplicado. Con más libres ese campo sigue vacío.

- **Filtro de Tienda tapado por las cards (2026-11-03, hotfix):** la lista del filtro Talla/Color/Marca (`app-filtro-buscable`, `.fb__lista`) se abría debajo de las cards. `.vb-header` de `variante/buscar` ahora es `position: relative; z-index: 40`, así todo el encabezado (y sus listas desplegables) queda por encima de las cards. Verificado con navegador: sin el z-index la card quedaba sobre la lista.

- **Solo admin por ahora (2026-11-04):** en `variante/buscar` el escáner (📷 y 📱), «Agregar foto» y el chip «MSI» salen solo si `soloAdminPorAhora` (rol ADMIN); antes el escáner lo veía hasta un visitante. El pago con tarjeta / MSI del cliente se apagó: en `venta-variante` la constante `PAGO_EN_LINEA_PARA_CLIENTES = false` evita la pregunta «¿pagar ahora con tarjeta?» al generar el pedido y `MisPedidosComponent.puedePagarEnLinea` solo da true para el admin. Para abrirlo a otros roles después se cambia esa condición por un permiso de Gestión de roles.

## Dónde está el resto

Este archivo guarda solo reglas. La documentación vive en `docs/` y **no se carga
automáticamente**: se lee cuando la tarea la necesita.

| Qué | Dónde |
|---|---|
| Documentación de features (cómo funciona cada una) | `docs/features/` |
| Sincronización de `CAMBIOS_FRONT.md` con el repo compartido front/back | `docs/sincronizacion-front-back.md` |
| Errores que ya costaron caro (por módulo) | `docs/lecciones/` |
| Historial de fixes y cambios | `docs/historial/fixes.md` |
| Qué falta por hacer | `PENDIENTES.md` |
| Pruebas pendientes de escribir | `TESTS_PENDIENTES.md` |

Cuando la tarea toque un módulo, lee su archivo de `docs/lecciones/` antes de empezar.
