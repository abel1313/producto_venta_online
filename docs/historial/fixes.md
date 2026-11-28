# Historial de fixes y cambios

> Movido desde `CLAUDE.md` para que no ocupe contexto. Se conserva completo.
> El historial real, con diff y fecha, está en git.

---

## FIX — ELIMINACIÓN DE SPINNERS LOCALES EN COMPONENTES (2026-06-14)

**Criterio:** solo debe existir el spinner global del `LoadingInterceptor` (overlay pantalla completa, `app-loading`). Todos los `spinner-border` locales dentro de componentes fueron eliminados.

**Qué se quitó y dónde:**

| Archivo HTML | Qué se eliminó |
|---|---|
| `productos/producto/add/add.component.html` | spinner "Guardando…" en botón guardar |
| `variante/agregar/agregar.component.html` | spinner "Guardando…" en botón guardar |
| `variante/update-variante/update-variante.component.html` | spinner "Actualizando…" + spinners por imagen (⭐ principal y ✕ eliminar) |
| `palabras-clave/gestion/gestion-palabras-clave.component.html` | spinner "Guardando…" en botón |
| `palabras-clave/autocomplete/palabra-clave-autocomplete.component.html` | spinner inline de búsqueda mientras escribe |
| `admin/cache/cache.component.html` | spinner "Limpiando…" en botón |
| `admin/config-negocio/config-negocio.component.html` | spinners "Guardando…" en botones de horario y contactos |
| `admin/presentacion-imagenes/presentacion-imagenes.component.html` | spinner por imagen al guardar |
| `admin/reconciliacion-imagenes/reconciliacion-imagenes.component.html` | spinners "Iniciando…", "Limpiando…", "Consultando…" |
| `admin/diagnostico-imagenes/diagnostico-imagenes.component.html` | spinners inline de búsqueda (producto y variante) |
| `documentos/carga-archivo/carga-archivo.component.html` | spinner "Procesando…" en botón subir |
| `pedidos/mis-pedidos/mis-pedidos.component.html` | spinner de estado terminal "procesando" |
| `productos/producto/detalle-producto/detalle-producto.component.html` | spinner "Eliminando…" en botón |
| `productos/producto/detalle-productos/detalle-productos.component.html` | spinner en botón "Ver imagen" |
| `productos/producto/update/update.component.html` | skeleton cargando blob de imagen + spinner ✕ eliminar por imagen |
| `variante/detalle-variante/detalle-variante.component.html` | spinner "Eliminando…" en botón |
| `variante/venta-directa/venta-directa.component.html` | spinners de búsqueda variante/cliente + "Procesando…" cobrar + estado terminal |

**Patrón que se usaba (ya NO existe en los archivos anteriores):**
```html
<span *ngIf="!flag">Texto botón</span>
<span *ngIf="flag"><span class="spinner-border spinner-border-sm"></span> Cargando…</span>
```
**Patrón que quedó (simplificado):**
```html
Texto botón
```
Los botones conservan `[disabled]="flag"` para evitar doble clic — el feedback visual viene del overlay global.

**EXCEPCIÓN — módulo rifas (`src/app/rifas/`):** los `spinner-border-sm` dentro de botones de acción de rifas (`guardandoVariante`, `creandoRifa`, `cambiandoModoPrueba`) se conservan intencionalmente. El flujo de rifas tiene pasos donde el overlay global ya no está visible (el usuario está en un paso posterior del wizard) y el spinner del botón es la única indicación de que algo está en curso.

**Verificado con `ng build --configuration=development` — sin errores.**

---

---

## BUG FIX — CATEGORÍA (palabraClave) NO PRECARGADA AL EDITAR VARIANTE (2026-05-23)

**Síntoma:** al abrir `variantes/update`, el campo de categoría (autocomplete) aparece vacío aunque la variante tenía categoría asignada. Ocurre cuando `editarVariante()` en `BuscarComponent` entra al bloque `error` y manda un objeto manual sin `palabraClave`, o cuando el objeto de la grilla no la incluye.

**Causa raíz:**
`UpdateVarianteComponent.ngOnInit()` leía el snapshot del BehaviorSubject con `varianteParaEditar` (getter) — solo una vez. Si el objeto venía incompleto (sin `palabraClave`), el autocomplete se quedaba vacío para siempre.

**Fix:**
`UpdateVarianteComponent.ngOnInit()`: se suscribe al observable `varianteUpdate$` en vez de leer el snapshot. Cuando detecta un ID nuevo, llama a `getOne(id)` para obtener la variante completa con `palabraClave`. Con la respuesta, actualiza `this.variante` (spread) y asigna `palabraClaveSeleccionada`. Angular propaga el cambio al `[valorInicial]` del autocomplete hijo → setter del hijo ejecuta → campo precargado.

Se agregaron `idVarianteCargado` y `destroy$` para evitar re-inicializaciones duplicadas y limpiar suscripciones al destruir.

**Archivos modificados:**
- `src/app/variante/update-variante/update-variante.component.ts` → `ngOnInit()` suscripción al observable + llamada a `getOne`, `ngOnDestroy()` completa `destroy$`

---

## BUG FIX — CATEGORÍA (palabraClave) NO PRECARGADA AL EDITAR PRODUCTO (2026-05-23)

**Síntoma:** al abrir `productos/update`, el campo de categoría (autocomplete) aparece vacío aunque el producto tenía categoría asignada.

**Causa raíz (dos partes):**
1. `AllComponent.updateProducto(item)` pasa un `IProductoDTO` de la grilla al BehaviorSubject — ese tipo NO tiene `palabraClave`.
2. `AddComponent.ngAfterViewInit()` solo se ejecuta UNA VEZ. Si `productoActualizar` cambia después (por llamada async), el form ya no se recarga.

**Fix:**
- `UpdateComponent.ngOnInit()`: después de recibir el ID del producto via BehaviorSubject, llama a `getDataGeneric(id)` para obtener el producto completo incluyendo `palabraClave`. Actualiza `productoActualizar` con un nuevo objeto (spread) para disparar el change detection del hijo.
- `AddComponent`: agrega `ngOnChanges` para reaccionar a cambios en `[productoUpdate]` cuando el formulario ya está construido (`formReady`). La carga inicial ahora se hace en `ngOnInit` (cuando form está listo) en vez de `ngAfterViewInit`.

**Archivos modificados:**
- `src/app/productos/producto/update/update.component.ts` → `ngOnInit()` agrega llamada a `getDataGeneric`
- `src/app/productos/producto/add/add.component.ts` → agrega `ngOnChanges`, `formReady`, mueve lógica de `ngAfterViewInit` a `ngOnInit`

---

## FIXES DE ESTILOS — PENDIENTES Y REALIZADOS

### ✅ Ya corregidos
- `--header-brand` en light mode → ámbar `linear-gradient(135deg, #8A6A38, #B08A4E)` en `src/styles.scss`
- Toda la paleta índigo → ámbar en TODOS los SCSS del proyecto (ver sección HOMOLOGACIÓN)
- `$primary` (#8b1a4a rojo) → `var(--app-accent)` en todos los SCSS de variantes, productos, admin, chatbot, palabras-clave
- Scroll containers con rojo → `var(--card-border)`
- Botón "quitar" → `#ef4444` (rojo semántico correcto)

> **Instrucción:** Al arreglar cada SCSS nuevo, verificar que NO use `#6366f1`, `#4f46e5`, `#818cf8`, `rgba(99,102,241,...)` — solo `var(--app-accent)` y `rgba(176,138,78,...)`.

---

## FIX ESTILOS — TEXTO BLANCO INVISIBLE EN HEADERS/BOTONES EN MODO CLARO (2026-07-07)

**Síntoma:** en modo claro, varias pantallas mostraban el botón o el header "vacío" — el
fondo se veía pero el texto no. Reportado puntualmente en `/promociones` (botón "🛒 Agregar"
sin texto visible).

**Causa raíz:** `--header-brand` cambia de valor por tema — en modo oscuro es un color oscuro
(`rgba(28,27,25,0.80)`), pero en modo claro es un **glass casi blanco**
(`rgba(255,250,242,0.82)`), pensado únicamente para el fondo del header con glassmorphism
(que SIEMPRE lleva su propio override de color de texto oscuro para modo claro, ver sección
"DISEÑO DEFINITIVO — HEADER EN DARK/LIGHT MODE"). Varios componentes usaron esa misma
variable para fondos de **botones** o headers de página, con `color:#fff`/`color:white`
hardcodeado, **sin agregar el override de texto para modo claro** — en modo claro queda texto
blanco sobre fondo casi blanco = invisible.

**Fix — dos patrones distintos:**
1. **Botón/banner puntual** (no es el header principal de la página): cambiar el fondo de
   `var(--header-brand)` a `var(--app-accent)` (color sólido ámbar, igual de visible en ambos
   temas) o al gradiente fijo `linear-gradient(135deg, #8A6A38, #B08A4E)` — nunca depende del
   tema.
2. **Header de página** (usa `var(--header-brand)` a propósito, por el efecto glass): agregar
   `:host-context(body.theme-light) { .xx-header__title { color: #1e293b; } .xx-header__subtitle { color: rgba(0,0,0,.55); } }`
   — mismo patrón ya usado en `productos/all` y `variante/buscar`.

**Archivos corregidos:**
| Archivo | Qué se corrigió |
|---|---|
| `promociones/promociones.component.scss` | `.pm-btn--agregar` → `var(--app-accent)` (patrón 1) |
| `variante/venta-directa/venta-directa.component.scss` | `.vd-modal__header` → gradiente fijo (patrón 1) |
| `reportes/reportes.component.scss` | `.rp-header__title` (patrón 2) |
| `admin/cache/cache.component.scss` | `.ac-card__title`/`__subtitle` (patrón 2, sin bloque `theme-light` previo) |
| `admin/reconciliacion-imagenes/reconciliacion-imagenes.component.scss` | `.rc-card__title`/`__subtitle` (patrón 2) |
| `admin/config-negocio/config-negocio.component.scss` | `.cn-card__title`/`__subtitle` (patrón 2) |
| `admin/presentacion-imagenes/presentacion-imagenes.component.scss` | `.pi-card__title`/`__subtitle` (patrón 2) |
| `clietes/clientes-buscar/clientes-buscar.component.scss` | `.cb-header__title` + buscador `.cb-search` (título Y buscador estaban en blanco) |
| `productos/producto/detalle-producto/detalle-producto.component.scss` | `.dp-header__name`/`__desc` (patrón 2) |
| `documentos/carga-archivo/carga-archivo.component.scss` | `.ca-card__title`/`__subtitle` (patrón 2) |
| `abonos/abonos.component.scss` | `.ab-header__title` (patrón 2, ya tenía bloque `theme-light` para el input) |

**Verificados como YA correctos (no tocados):** `productos/all`, `variante/buscar`,
`variante/agregar` y `productos/producto/add` (redefinen `--header-brand` localmente con un
gradiente fijo, a propósito — ver "DISEÑO DEFINITIVO"), `dashboard`, `gastos/all`, `gastos/add`
(ya tenían su override de modo claro completo).

**Pendiente relacionado (no tocado en este fix):** el rediseño completo dark/light de varios
de estos mismos componentes (bordes, cards, inputs) sigue abierto — ver sección "PENDIENTE —
MIGRACIÓN DE COMPONENTES A DARK/LIGHT THEME". Este fix solo resuelve la invisibilidad de
texto, no el rediseño completo de esos componentes.

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX ESTILOS — CHECKBOX CUSTOM EN FILTROS ADMIN (2026-07-07)

**Motivo:** los checkboxes de los filtros admin (Con stock / Sin stock / Con imágenes / Sin
imágenes / Habilitados / No habilitados) en `productos/buscar` y `variantes/buscar` usaban el
checkbox nativo del navegador (cuadradito diminuto con `accent-color`) — se veía "muy básico"
dentro de la pill.

**Fix:** checkbox propio (caja redondeada 16×16, borde sutil, palomita blanca dibujada con CSS
que aparece con animación de escala al marcar, fondo `var(--app-accent)` cuando está activo).
El input nativo se oculta visualmente (clip-path, sigue siendo accesible/focuseable) y un
`<span class="…__box">` hermano dibuja la caja + la palomita vía `:checked + &__box`.

**Archivos modificados:**
- `src/app/productos/producto/all/all.component.html` → 6 checkboxes de `.pl-filtros` con `<span class="pl-filtro-check__box">`
- `src/app/productos/producto/all/all.component.scss` → `.pl-filtro-check__input`, `.pl-filtro-check__box` (dark + light mode)
- `src/app/variante/buscar/buscar.component.html` → 6 checkboxes de `.vb-filtros` con `<span class="vb-filtro-check__box">`
- `src/app/variante/buscar/buscar.component.scss` → `.vb-filtro-check__input`, `.vb-filtro-check__box` (dark + light mode)

**Hallazgo colateral corregido:** `.vb-filtro-btn--active` en light mode (`buscar.component.scss`)
todavía tenía `rgba(99, 102, 241, 0.14)` (índigo viejo) en vez de `rgba(176, 138, 78, 0.14)`
(ámbar) — quedó fuera de la migración de paleta de la sección HOMOLOGACIÓN. Corregido de paso.

**Verificado con `ng build --configuration=development` sin errores.**

---

## BUG CONOCIDO — LOADING OVERLAY SE ESCONDE ANTES DE TIEMPO

**Síntoma:** al guardar un producto/variante, el overlay de carga de pantalla completa desaparece mientras el botón sigue mostrando spinner. El usuario puede volver a dar clic antes de que termine la operación.

**Causa raíz:** `LoadingService` (`src/app/loading.service.ts`) usa un `BehaviorSubject<boolean>` simple. Cuando hay múltiples requests simultáneos (ej: guardar producto + subir 3 imágenes), el interceptor (`LoadingInterceptor`) llama `show()` y `hide()` por CADA request. El primero que termina llama `hide()` → el overlay se esconde aunque los demás requests sigan en vuelo.

**Flujo roto:**
```
Request A empieza → show() → overlay visible
Request B empieza → show() → sin cambio (ya es true)
Request A termina → hide() → overlay OCULTO ← bug: B sigue corriendo
Request B termina → hide() → sin cambio (ya es false)
```

**Solución:** cambiar `LoadingService` a un **contador** en vez de boolean. El overlay solo se oculta cuando el contador llega a 0 (todos los requests terminaron).

**Fix:**
```typescript
private count = 0;
show() { this.count++; this.loadingSubject.next(true); }
hide() { if (this.count > 0) this.count--; if (this.count === 0) this.loadingSubject.next(false); }
```

**Estado:** ✅ Corregido (2026-05-21) — ver `src/app/loading.service.ts`

**Archivos involucrados:**
- `src/app/loading.service.ts` → fix del contador
- `src/app/loading.interceptor.ts` → sin cambio, ya usa `finalize()`

---

## FIXES MÓDULO RIFAS — TRAS PRUEBAS EN VIVO (2026-06-12)

> 3 bugs/gaps reportados al probar "📅 Rifa mensual" (`RifaMesComponent`, ruta `rifas/mes`)
> y "🎡 Rifa de variantes" (`AgregarRifaComponent`, ruta `rifas/agregar`).

### 1. Error silencioso al agregar concursante (ej. fecha límite ya pasó)
**Síntoma:** si `fechaHoraLimite` de la rifa ya pasó, el backend rechaza el alta de concursante
pero el front no mostraba ningún mensaje — el botón "Agregar" simplemente no hacía nada.

**Fix:** se reutilizó/extendió el patrón `errorConcursante` (ya usado en `eliminarConcursante()`)
para mostrar `err?.error?.mensaje` en una alerta `rf-alert--warn` / `rm-alert--warn` dismissable:
- `AgregarRifaComponent.agregarConcursante()` → captura error y limpia `errorConcursante` antes de llamar.
- `AgregarRifaComponent.importarClientes()` → mismo manejo de error.
- `RifaMesComponent.agregarManual()`, `eliminarConcursante()`, `crearRifaEImportar()`
  (tanto `configurarRifa` como `importarDePedidos`) → mismo manejo, nuevo campo
  `errorConcursante: string | null` + alerta `.rm-alert--warn` en "Paso 2: Participantes".

**Archivos modificados:**
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts`
- `src/app/rifas/rifa-mes/rifa-mes.component.ts`
- `src/app/rifas/rifa-mes/rifa-mes.component.html`

### 2. Solo se veía UN "premio" (variante) en la grilla, los demás desaparecían
**Causa raíz:** `IConfigurarRifaVariante.variante` estaba tipado como NO-opcional
(`variante: IVarianteRifaResumen`), pero el backend puede devolver un item sin `variante`
(p. ej. variante eliminada). El template accedía directo a `v.variante.nombreProducto` sin
chequeo — si UN item de `variantesRifa` venía con `variante` nulo, Angular lanzaba
`TypeError` durante el `*ngFor` y el change detection se interrumpía a medio renderizar
→ solo quedaba pintado el primer card y el resto nunca se renderizaba.

**Fix:**
- `IConfigurarRifaVariante.variante` ahora es opcional (`variante?: IVarianteRifaResumen`).
- Todos los accesos en el template (`rf-var-card`, hover modal, chips de progreso en la ruleta,
  pantalla de transición del ganador) ahora usan optional chaining: `v.variante?.nombreProducto`,
  `v.variante?.talla`, `v.variante?.color`, `v.variante?.stock`, `v.variante?.codigoBarras`.

**Archivos modificados:**
- `src/app/rifas/models/configurar-rifa.model.ts` → `variante?:`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → `?.` en grid (Sección B), hover modal,
  chips de progreso (paso ruleta) y pantalla de transición del ganador.

### 3. "Rifa mensual" sin indicador de modo prueba
**Síntoma:** `RifaMesComponent` no tenía ningún checkbox/banner para saber si la rifa creada
es de prueba o la real, y `crearRifaEImportar()` enviaba `esPrueba: false` fijo.

**Fix:**
- "Paso 1: Mes" → nuevo checkbox **"Crear como rifa de prueba"** (`esPrueba`, se envía en
  `configurarRifa()`).
- "Paso 2: Participantes" → header muestra badge **✅ Sorteo real** o **🧪 Prueba** según
  `rifaConfig.esPrueba`.
- Si `esPrueba === true` → banner amarillo "⚠️ Esta rifa es de prueba..." con botón
  **"Pasar a sorteo real"** → `toggleModoPrueba()` → `RifaService.setEsPrueba(id, false)` →
  recarga `concursantes` (mismo patrón que `AgregarRifaComponent`).
- `nueva()` resetea `esPrueba`, `cambiandoModoPrueba` y `errorConcursante`.

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → campos `esPrueba`, `cambiandoModoPrueba`,
  `errorConcursante`; `toggleModoPrueba()`; `crearRifaEImportar()` envía `esPrueba: this.esPrueba`.
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → checkbox (Paso 1), badges + banner (Paso 2).
- `src/app/rifas/rifa-mes/rifa-mes.component.scss` → `.rm-checkbox-label`, `.rm-badge-real`,
  `.rm-badge-prueba`.

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO RIFAS — NAVEGACIÓN PASO 4/5 SIN VOLVER A PARTICIPANTES (2026-06-12)

**Síntoma:** en `RifaMesComponent`, al llegar a "Paso 4: Sorteo" (ruleta) y "Paso 5: Ganador",
no había forma de regresar a "Paso 2: Participantes" para ver la lista de concursantes. Las
únicas acciones en la pantalla de ganador eran "🔄 Reiniciar (mismos participantes)" → vuelve
a `paso='ruleta'` (no a participantes) y "➕ Nueva rifa mensual" → `nueva()`, que **resetea todo
el estado** (rifaConfig, concursantes, etc.) para crear una rifa distinta — por eso "al
regresar" parecía que los concursantes habían desaparecido.

**Causa raíz:** faltaba un botón de navegación hacia atrás. `concursantes` y `rifaConfig`
NUNCA se borran durante `sortear()`/`reiniciar()` — solo no había manera de volver a la vista
que los muestra.

**Fix:**
- "Paso 4: Ruleta" → nuevo botón **"← Ver participantes"** arriba del layout → `paso = 'participantes'`.
- "Paso 5: Ganador" → nuevo botón **"👥 Ver participantes"** entre "Reiniciar" y "Nueva rifa mensual"
  → `paso = 'participantes'`.
- Ninguno de los dos botones limpia estado — al volver, `concursantes` sigue poblado.

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.html`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO RIFAS — ERRORES SILENCIOSOS EN GIRAR/REINICIAR + MODO PRUEBA EN SORTEO + VOLVER AL SORTEO (2026-06-12)

> 3 problemas reportados tras nueva prueba en vivo de "📅 Rifa mensual" (Paso 4/5).

### 1. Error silencioso en "🎡 Girar" y "🔄 Reiniciar (mismos participantes)"
`sortear()` y `reiniciar()` no capturaban `err?.error?.mensaje` (mismo problema de la Lección #1,
pero en otros métodos) — si el backend rechazaba el giro/reinicio, no pasaba nada visible.

**Fix:** ambos limpian `errorConcursante = null` al iniciar y, en `error`, capturan
`err?.error?.mensaje`. La alerta `.rm-alert--warn` (`errorConcursante`) ahora también se
renderiza en "Paso 4: Ruleta" y "Paso 5: Ganador" (antes solo existía en "Paso 2: Participantes").

### 2. No se podía volver al sorteo desde "Participantes" sin re-configurar el premio
Desde el botón "👥/← Ver participantes" (fix anterior), la única forma de "avanzar" era
"Siguiente: elegir premio →" (Paso 3), que llama `guardarVariante()` →
`POST /v1/configurarRifaVariante/save` de nuevo → **hubiera creado un premio duplicado**.

**Fix:** nuevo botón **"🎡 Volver al sorteo →"** en "Paso 2: Participantes" (solo si
`varianteRifa` ya existe) → `volverASorteo()` → recarga `getElegibles()` y regresa a
`paso = 'ruleta'` sin volver a guardar el premio.

### 3. Modo prueba sin control visible durante el sorteo
Durante los giros de demo (Paso 4) y en la pantalla de ganador (Paso 5) no había forma de ver
ni cambiar el modo prueba — solo existía en "Paso 2: Participantes".

**Fix:**
- Nuevo checkbox **"🧪 Es de prueba"** en Paso 4 (junto a "← Ver participantes") y Paso 5
  (antes de los botones de acción), ligado a `rifaConfig?.esPrueba` vía
  `(change)="toggleModoPrueba()"`. Al desmarcarlo llama a `setEsPrueba(id, false)` (pasa a
  sorteo real); como refleja el valor persistido en `rifaConfig`, el estado **no se resetea**
  en los siguientes giros — queda como el admin lo dejó.
- El checkbox **"Crear como rifa de prueba"** de "Paso 1: Mes" ahora viene **marcado por
  defecto** (`esPrueba = true`), para que toda rifa nueva empiece en modo prueba y el admin
  decida explícitamente cuándo pasar a real (Pasos 8-9 de `RIFA_MENSUAL_FLUJO.md`).

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `esPrueba = true` (default y en `nueva()`),
  `sortear()`/`reiniciar()` con manejo de error, nuevo `volverASorteo()`.
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → botón "Volver al sorteo" (Paso 2),
  checkbox "Es de prueba" + alerta de error (Paso 4 y Paso 5).

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO RIFAS — PALABRACLAVE DUPLICADA SIN MENSAJE + LISTA DE DESCARTADOS + RULETA TRAS REINICIAR (2026-06-12)

> 3 problemas reportados tras nueva prueba en vivo, esta vez detectando que el patrón de la
> Lección #1/#6 (errores silenciosos) seguía sin aplicarse en `AgregarRifaComponent`
> (componente hermano de `RifaMesComponent`), más 2 bugs nuevos en "Paso 4: Ruleta" de
> `RifaMesComponent`.

### 1. "Confirmar variante" (Sección B, AgregarRifaComponent) tragaba el error de palabraClave duplicada
**Síntoma:** backend responde `404 { mensaje: "La palabraClave 'RIFA' ya existe en esta rifa" }`
al intentar agregar un premio con una palabra clave ya usada en la misma rifa — el front no
mostraba nada, el botón "✅ Confirmar variante" simplemente no hacía nada visible.

**Causa raíz:** `guardarVarianteRifa()` tenía `error: () => { this.guardandoVariante = false; }`
— exactamente el patrón de la Lección #1, pero en `AgregarRifaComponent`, no en
`RifaMesComponent` (que ya se había corregido).

**Fix:** limpia `errorConcursante = null` al iniciar; en `error`, captura
`err?.error?.mensaje ?? 'No se pudo agregar el premio.'`. Se agregó una alerta
`.rf-alert--warn` dentro del propio formulario "Agregar variante" (Sección B), además de la
alerta ya existente en Sección C (que comparte el mismo campo `errorConcursante`).
`eliminarVarianteRifa()` recibió el mismo manejo (`'No se pudo eliminar el premio.'`).

### 2. `reiniciar()` no actualizaba la ruleta/elegibles visualmente
**Síntoma:** tras "🔄 Reiniciar (mismos participantes)" desde "Paso 5: Ganador", el panel
"🟢 Elegibles (N)" y la ruleta quedaban como recién inicializados (sin dibujar), aunque el
backend sí devolvía los elegibles correctos (`GET /v1/concursante/elegibles/{id}` con 200 y
la lista completa). Al dar "🎡 Girar" una vez, sí se mostraban — pero solo la primera vez.

**Causa raíz:** `reiniciar()` hacía `this.paso = 'ruleta'` y luego `this.actualizarRuleta()`
**en el mismo tick**, antes de que Angular renderizara el `<canvas #ruletaCanvas>` del nuevo
`*ngIf="paso === 'ruleta'"` (venía de `*ngIf="paso === 'ganador'"`) → `this.ruletaCanvas` aún
`undefined` → `actualizarRuleta()` salía temprano (`if (!this.ruletaCanvas) return;`) → nunca
llamaba `generarRuleta()`. Mismo problema que ya se había resuelto en `volverASorteo()` (fix
anterior, sección 11 de `RIFA_CAMBIOS_IMPLEMENTADOS.md`) con un `setTimeout(..., 200)`, pero
NO se replicó en `reiniciar()`.

**Fix:** `reiniciar()` ahora usa `setTimeout(() => this.actualizarRuleta(), 200)`, igual que
`volverASorteo()`.

### 3. No existía lista de "Descartados"
**Síntoma:** al descartar un concursante durante el sorteo, solo se veía un aviso temporal
("❌ Descartado: NOMBRE") por 2.5s y luego desaparecía de toda la pantalla — sin quedar
registro visible de quién ya fue descartado.

**Fix:** se replicó el patrón que `AgregarRifaComponent` ya tenía
(`descartados: IConcursante[]` + panel `❌ Descartados (N)`):
- Nuevo campo `descartados: IConcursante[] = []` en `RifaMesComponent`.
- En `sortear()`, al filtrar al descartado de `elegibles` también se agrega a `descartados`.
- Se resetea en `reiniciar()`, `nueva()` y al cargar elegibles por primera vez
  (`guardarVariante()`).
- Nuevo panel `.rm-panel` "❌ Descartados (N)" debajo de "🟢 Elegibles" en "Paso 4: Ruleta",
  con clase `.rm-panel__item--elim` (texto rojo + line-through) — agregada al SCSS.

### 4. (hallazgo colateral) `HttpClientModule` duplicado en `ProductoModule` + `VentaProductoModule`
Mientras se investigaba un reporte de "cada servicio hace 2 peticiones", se encontró que
`HttpClientModule` se importaba en `ProductoModule` Y `VentaProductoModule` (ambos cargados
eager en `AppModule`), en vez de una sola vez en `AppModule` — anti-patrón conocido de Angular.
Se consolidó: ahora solo `AppModule` lo importa. **Esto no necesariamente explica el "2
peticiones"** — si en el Network tab una de las dos es `OPTIONS` (preflight CORS, normal por
`Authorization` + `withCredentials` en `TokenInterceptor`), no es un bug. Si tras este fix
sigue viéndose el mismo método duplicado dos veces, reportar con el componente/acción exacto
para buscar una doble suscripción puntual.

**Archivos modificados:**
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → `guardarVarianteRifa()`,
  `eliminarVarianteRifa()`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → alerta de error en Sección B
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `descartados`, `sortear()`, `reiniciar()`,
  `nueva()`, `guardarVariante()`
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → panel "❌ Descartados"
- `src/app/rifas/rifa-mes/rifa-mes.component.scss` → `.rm-panel__item--elim`
- `src/app/app.module.ts`, `src/app/productos/producto/producto.module.ts`,
  `src/app/ventas/venta-producto/venta-producto.module.ts` → consolida `HttpClientModule`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO RIFAS — PALABRACLAVE DUPLICADA EN RIFA MENSUAL + PREMIO ÚNICO EN RESUMEN + "null" EN NOMBRES (2026-06-13)

> Continuación directa del fix anterior: el usuario reportó por SEGUNDA vez que el mensaje de
> palabraClave duplicada no aparecía — esta vez en "📅 Rifa mensual" (`RifaMesComponent`), no en
> "🎡 Rifa de variantes" (`AgregarRifaComponent`, ya corregido). Más 2 bugs nuevos.

### 1. `RifaMesComponent.guardarVariante()` tragaba el error de palabraClave duplicada
Mismo patrón roto de la Lección #1/#6/#7 (`error: () => { this.guardandoVariante = false; }`
sin leer `err?.error?.mensaje`), pero en el método hermano de
`AgregarRifaComponent.guardarVarianteRifa()` que sí se había corregido. "Paso 3:
Variante/Premio" tampoco tenía alerta de error.

**Fix:** `guardarVariante()` limpia `errorConcursante = null` al iniciar y, en `error`, captura
`err?.error?.mensaje ?? 'No se pudo guardar el premio.'`. Nueva alerta `.rm-alert--warn` al
inicio de "Paso 3".

### 2. "PASO: RESUMEN" (AgregarRifaComponent) solo mostraba 1 premio cuando había varios
Mismo mecanismo de la Lección #2, en una pantalla distinta a la ya corregida (sección 9.2 de
`RIFA_CAMBIOS_IMPLEMENTADOS.md`): `h.configurarRifaVariante.variante.nombreProducto` sin `?.`
en `*ngFor="let h of historial"` — un `variante` nulo en cualquier item rompía el render del
resto.

**Fix:** `IHistorialVariante.configurarRifaVariante.variante` ahora es opcional
(`estado-rifa.model.ts`) + `?.` en el template, con fallback a `palabraClave` si no hay
`nombreProducto`.

### 3. "null" en nombres (ruleta, tablas, paneles, ganador)
`apellidoPaterno` puede ser `null` — `{{ c.nombre }} {{ c.apellidoPaterno }}` y los template
literals de los labels de la ruleta (`${c.nombre} ${c.apellidoPaterno}`) renderizaban/generaban
literalmente la palabra **"null"**.

**Fix:** nuevo helper `nombreCompleto(c)` en AMBOS componentes
(`[c.nombre, c.apellidoPaterno].filter(p => !!p).join(' ')`), usado en TODAS las
interpolaciones de nombre + labels de la ruleta (`generarRuleta()`) — tablas de
participantes, alertas de descartado, paneles elegibles/descartados, pantalla de ganador,
historial del resumen.

### 4. "2 peticiones de la misma solicitud" — SIGUE SIN RESOLVERSE
Repetida la investigación con ángulo distinto: `rifa.service.ts` completo (15 métodos, todos
`http.xxx().pipe(map(...))` simple, sin subscribes anidados), `TokenInterceptor`,
`app.module.ts` (interceptores/HttpClientModule únicos), `WebSocketServiceService`
(deshabilitado/no-op, no puede ser la causa), todos los `.subscribe()` de navegación, y uso de
`| async` (ninguno). **No se encontró la causa a nivel de código.** Pendiente: reproducir en
vivo con DevTools → Network y reportar pantalla/acción + URL/método exactos de las 2
peticiones.

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `guardarVariante()`, `nombreCompleto()`,
  label de `generarRuleta()`
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → alerta de error "Paso 3", interpolaciones
  de nombre
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → `nombreCompleto()`, label de
  `generarRuleta()`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → historial del resumen +
  interpolaciones de nombre
- `src/app/rifas/models/estado-rifa.model.ts` → `configurarRifaVariante.variante` opcional

**Verificado con `ng build --configuration=development` sin errores ni warnings.** Detalle
completo en `RIFA_CAMBIOS_IMPLEMENTADOS.md` sección 13.

---

## FIX MÓDULO RIFAS — DROPDOWN RECORTADO + DOBLE POST AL CONFIRMAR PREMIO + ÚLTIMO PASE LECCIÓN #8 (2026-06-13)

> Reporte en `/rifas/mes`, Paso 3 "🎁 Premio a rifar": el dropdown de búsqueda de variante
> solo mostraba 1 resultado (recortado, con scroll inútil); al dar "Ir al sorteo →" se
> disparaban 2 POST a `/v1/configurarRifaVariante/save` (uno OK, el otro sin efecto visible);
> y el error `404 { "mensaje": "La palabraClave 'RIFA4' ya existe en esta rifa" }` no se
> mostraba al usuario.

### 1. Dropdown de búsqueda recortado (solo 1 resultado visible)
**Causa raíz:** `.rm-dropdown`/`.rf-dropdown` son `position: absolute` dentro de
`.rm-search-wrap`/`.rf-search-wrap`, pero el contenedor padre `.rm-card`/`.rf-card` tiene
`overflow: hidden` → el dropdown se recorta a la altura visible del card.

**Fix:** nuevo getter `dropdownStyleVariante` (y `dropdownStyleCliente` en
`AgregarRifaComponent`) que calcula `getBoundingClientRect()` del `<div #searchWrapXxx>` y
devuelve `{ position: 'fixed', 'top.px', 'left.px', 'width.px' }` vía `[ngStyle]`.
`position: fixed` escapa del `overflow: hidden` del ancestro y se recalcula en cada ciclo de
change detection mientras el dropdown está visible.

Aplicado a `RifaMesComponent` (Paso 3, búsqueda de variante) y `AgregarRifaComponent`
(Sección B búsqueda de variante, Sección C búsqueda de cliente en rifa diaria).

### 2. Doble POST a `/v1/configurarRifaVariante/save`
**Causa raíz:** sin guard de re-entrada, un doble clic disparaba `guardarVariante()` /
`guardarVarianteRifa()` dos veces antes de que `[disabled]` se reflejara en el DOM — el
segundo POST llegaba con la palabraClave ya guardada por el primero → `404` de duplicado.

**Fix:** se agregó `|| this.guardandoVariante` a la guarda de entrada de ambos métodos.

### 3. Error de palabraClave duplicada sin mostrar — pase exhaustivo Lección #8
Grep literal de `error:\s*\(` en AMBOS archivos `.ts` completos. Se corrigieron 11 métodos en
`AgregarRifaComponent` (`guardarConfiguracion`, `toggleModoPrueba`, `guardarEdicionConcursante`,
`verElegibles`, `cargarClientesMes`, `sortear`, `verResumenFinal`, `confirmarContinuar`,
`agregarParticipanteTransicion`, `guardarParticipanteRuleta`, `reiniciar`) y 2 en
`RifaMesComponent` (`cargarClientes`, `toggleModoPrueba`) — todos ahora capturan
`err?.error?.mensaje` en `errorConcursante` con mensaje de fallback específico.

Se dejó sin cambio `AgregarRifaComponent.cargarRifasActivas()` (privado, fallback silencioso
a `[]` — carga de fondo no bloqueante, UX correcta).

Se agregaron alertas `errorConcursante` nuevas donde no existían:
- `AgregarRifaComponent.html`: `paso === 'ruleta'`, `paso === 'transicion'`,
  `paso === 'resumen'`, y el modal "➕ Agregar participante".
- `RifaMesComponent.html`: Paso 1 "Mes" (cubre `crearRifaEImportar()` y `cargarClientes()`,
  que ya capturaban el error pero no tenían dónde mostrarlo).

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `@ViewChild('searchWrapVariante')`,
  `dropdownStyleVariante`, guard en `guardarVariante()`, fix en `cargarClientes()` y
  `toggleModoPrueba()`
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → `#searchWrapVariante` +
  `[ngStyle]="dropdownStyleVariante"`, alerta Paso 1
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → `@ViewChild('searchWrapVariante')`,
  `@ViewChild('searchWrapCliente')`, `dropdownStyleVariante`, `dropdownStyleCliente`,
  `dropdownStyleFor()`, guard en `guardarVarianteRifa()`, + 11 métodos del pase Lección #8
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → `#searchWrapVariante` /
  `#searchWrapCliente` + `[ngStyle]`, alertas en `paso === 'ruleta'`/`'transicion'`/`'resumen'`
  y modal de participante

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
Detalle completo en `RIFA_CAMBIOS_IMPLEMENTADOS.md` sección 14.

---

## FIX MÓDULO RIFAS — GUARD DE DOBLE-SUBMIT INSUFICIENTE EN CADENAS ASYNC (2026-06-13)

> El usuario reportó que `POST /v1/configurarRifaVariante/save` SEGUÍA llegando 2 veces
> (200 + 400 "La palabraClave 'RIFA4' ya existe en esta rifa") **después** del fix de la
> sección 14.2 (`|| this.guardandoVariante`). Los pares `configurarRifa/save`+`OPTIONS`,
> `importarDePedidos`+`OPTIONS` y `variantes/v1/buscar` (2 GET) reportados en el mismo
> Network tab son **preflight CORS normal** (ver sección 12) — NO son el bug.

### Causa raíz real
El guard `|| this.guardandoVariante` solo cubre el doble-clic SÍNCRONO (antes de que
`[disabled]` se refleje en el DOM). Pero `RifaMesComponent.guardarVariante()` reseteaba
`guardandoVariante = false` en el `next` del PRIMER POST (`configurarRifaVariante/save`),
ANTES de que el segundo POST encadenado (`getElegibles()`) terminara. Durante esa ventana,
el botón "🎡 Ir al sorteo →" vuelve a estar habilitado — un re-clic reenvía el MISMO
`palabraClave`/`varianteId` (los campos del form NO se limpian en `RifaMesComponent`, a
diferencia de `AgregarRifaComponent.guardarVarianteRifa()` que sí llama
`resetFormVariante()`) → el backend ya lo guardó con el primer POST → segundo POST = 400
"ya existe".

### Fix — mantener el flag `true` durante TODA la cadena
`RifaMesComponent.guardarVariante()`: `guardandoVariante` ahora solo se pone en `false` en
el `next`/`error` TERMINAL de `getElegibles()` (la última llamada de la cadena), no en el
`next` de `guardarVarianteRifa()`.

```typescript
this.rifaService.guardarVarianteRifa(req).subscribe({
  next: res => {
    this.varianteRifa = res;
    // guardandoVariante sigue en true hasta que termine TODO el flujo (incluye
    // getElegibles) — evita que un segundo clic reenvíe la misma palabraClave
    // (ya guardada) mientras esta llamada sigue en vuelo.
    this.rifaService.getElegibles(this.rifaConfig!.id!).subscribe({
      next: elegibles => {
        this.elegibles = elegibles;
        this.descartados = [];
        this.guardandoVariante = false;
        this.paso = 'ruleta';
        setTimeout(() => this.generarRuleta(), 200);
      },
      error: err => {
        this.guardandoVariante = false;
        this.errorConcursante = err?.error?.mensaje ?? 'No se pudieron cargar los elegibles.';
      }
    });
  },
  error: err => {
    this.errorConcursante = err?.error?.mensaje ?? 'No se pudo guardar el premio.';
    this.guardandoVariante = false;
  }
});
```

### Mismo patrón aplicado a `crearRifaEImportar()` (Paso 1: Mes)
`configurarRifa()` → `importarDePedidos()` es la MISMA forma de cadena (crear → import
encadenado), y el botón "✅ Crear rifa e importar..." no tenía ningún flag de
re-entrada — `[disabled]` solo dependía de `clientesSeleccionados.size`/`fechaHoraLimite`/
`palabraClave`, ninguno de los cuales cambia tras el primer `next`. Nuevo campo
`creandoRifa`, puesto en `true` al entrar y en `false` solo en el `next`/`error` de
`importarDePedidos()` y en el `error` de `configurarRifa()`. Botón con
`[disabled]="... || creandoRifa"` + spinner "Creando…" (mismo patrón visual que "Ir al
sorteo →").

### Sibling check (`AgregarRifaComponent`)
- `guardarVarianteRifa()` → ya inmune (resetea el form en `next`, confirmado en la sección 14).
- `guardarConfiguracion()` (equivalente a `crearRifaEImportar()`: `configurarRifa()` +
  cascada `cargarVariantesRifa()`/`cargarConcursantes()`) → **NO necesita fix**: el botón usa
  `[disabled]="... || !!rifaConfig?.id"`, y `rifaConfig.id` se asigna de forma síncrona en el
  mismo `next` que pone `savingConfig = false` → el botón queda deshabilitado
  permanentemente apenas se guarda, sin ventana de re-clic posible.

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `guardarVariante()` (flag al final de la
  cadena), nuevo campo `creandoRifa`, `crearRifaEImportar()` (mismo patrón)
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → botón "✅ Crear rifa e importar..." con
  `creandoRifa` + spinner

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
Detalle completo en `RIFA_CAMBIOS_IMPLEMENTADOS.md` sección 15.

---

## FIX MÓDULO RIFAS — `omitidosSinNombre` EN IMPORTAR DE PEDIDOS (2026-06-14)

> Según `CAMBIOS_FRONT.md`: si `clientes[]` en `POST /v1/concursante/importarDePedidos` traía
> una entrada `sinRegistro: true` con `nombre` vacío, el backend abortaba TODO el batch. Ahora
> esas entradas se omiten y vuelven en un nuevo arreglo `omitidosSinNombre` (mismo shape que
> `omitidosYaRegistrados`, pero con `IClientePedido`).

**Fix:**
- `IImportarDePedidosResponse` (`concursante.model.ts`) → + `omitidosSinNombre: IClientePedido[]`.
- `RifaService.importarDePedidos()` → default incluye `omitidosSinNombre: []`.
- `RifaMesComponent` y `AgregarRifaComponent`: nuevo campo `omitidosSinNombre`, poblado junto a
  `omitidosImport` en el `next` de `importarDePedidos`/`importarClientes`, reseteado en
  `nueva()`/`nuevaRifa()`. Nuevo `cerrarOmitidosSinNombre()` + alerta
  `.rm-alert--warn`/`.rf-alert--warn`: "ℹ️ N participante(s) sin registro no se importaron
  porque no tienen nombre."

**Revisado (sin cambios):** `CAMBIOS_FRONT.md` también pide confirmar que el refresh de token
solo se dispare en 401 (no en 403, ahora "sin permisos"). `TokenInterceptor` ya solo intercepta
`error.status === 401` — correcto, no requiere cambios.

**Archivos modificados:**
- `src/app/rifas/models/concursante.model.ts`
- `src/app/rifas/service/rifa.service.ts`
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` + `.html`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` + `.html`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
Detalle completo en `RIFA_CAMBIOS_IMPLEMENTADOS.md` sección 16.

---

## FIX MÓDULO RIFAS — REPETIR SORTEO EN MODO PRUEBA SIN "RESETEAR" MANUAL (2026-06-14)

**Síntoma reportado:** en `RifaMesComponent`, tras terminar el sorteo (Paso 5: Ganador, rifa
`esPrueba=true`), el flujo "👥 Ver participantes" → "Siguiente: elegir premio →" → "🎡 Ir al
sorteo →" (mismo premio/palabraClave, sin pasar por "🔄 Reiniciar") mostraba en "Paso 4: Ruleta"
solo **1 concursante elegible** en vez de todos. Repetir el mismo camino seguía mostrando 1.
Si en cambio se hacía clic en "🔄 Reiniciar (mismos participantes)" antes, sí aparecían todos.

**Diagnóstico (front vs. back):** se confirmó con el usuario en vivo que "Reiniciar" SÍ
restaura la lista completa — es decir, **no es un bug del backend**. `getElegibles()` es un
pass-through directo (`this.elegibles = elegibles`, sin filtrar en el front); lo que devuelve
es exactamente lo que hay en BD. La causa real: el concursante ganador de la ronda anterior
queda con `descartado=true` en BD (así funciona el sorteo — no puede volver a salir elegible),
y ese flag **solo se limpia con `POST /v1/ganadorRifa/reiniciar/{id}?completo=false`**. El
botón "👥 Ver participantes" es pura navegación (no llama `reiniciar`), así que al volver a
"Ir al sorteo →" con el mismo premio, `getElegibles()` legítimamente devuelve solo los
concursantes que NO han ganado/sido descartados todavía.

**Fix:** dado que el propósito de `esPrueba=true` es justamente poder repetir la prueba las
veces que se quiera con los mismos participantes, `RifaMesComponent.guardarVariante()` ahora
detecta `this.rifaConfig?.esPrueba === true` y, antes de `getElegibles()`, llama
`reiniciar(rifaId, false)` (no destructivo — conserva concursantes, limpia `descartado` y
sorteos demo). Si `esPrueba === false` (rifa real), el comportamiento NO cambia — el flag
`descartado` se preserva como debe ser en producción.

```typescript
if (this.rifaConfig?.esPrueba) {
  this.ganador = null;
  this.descartadoActual = null;
  this.rifaService.reiniciar(rifaId, false).subscribe({
    next: () => cargarElegibles(),
    error: err => { this.guardandoVariante = false; this.errorConcursante = err?.error?.mensaje ?? 'No se pudo reiniciar el sorteo.'; }
  });
} else {
  cargarElegibles();
}
```

`guardandoVariante` sigue en `true` durante toda la cadena (incluyendo el `reiniciar` extra),
mismo patrón de la Lección #10.

**`AgregarRifaComponent` (sibling check, Lección #7):** revisado — NO aplica el mismo fix.
Su arquitectura de sorteo es distinta: maneja MÚLTIPLES premios/variantes por rifa en
secuencia (`getEstado()` + websocket + `irARuleta()`/`_retomar()`), donde excluir a los
ganadores de variantes previas al pasar a la siguiente variante **es el comportamiento
correcto** — auto-reiniciar ahí rompería esa exclusión. `AgregarRifaComponent.reiniciar()`
ya hace un reset completo distinto (`nuevaRifa()`). Si en el futuro se reporta un caso
análogo en `AgregarRifaComponent` (repetir sorteo de UN solo premio en modo prueba sin
participantes), revisar puntualmente — no es el mismo flujo.

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `guardarVariante()`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX MÓDULO RIFAS — CONFIRMACIÓN + RESET AL PASAR DE PRUEBA A REAL A MITAD DEL SORTEO (2026-06-14)

**Pregunta del usuario:** en `RifaMesComponent`, si ya se dio el primer giro (de un
`giroGanador` configurado en 3, por ejemplo) y luego se desmarca "🧪 Es de prueba" (pasa la
rifa a real), ¿qué pasa del lado del front con el giro/descarte ya hecho?

**Diagnóstico:** `toggleModoPrueba()` solo hacía `PUT .../esPrueba` + refrescaba
`concursantes` — NO tocaba `elegibles`/`descartados`/`ganador`/`paso`. Por el comentario ya
existente en `AgregarRifaComponent.toggleModoPrueba()` ("Al pasar a real, el back limpia giros
de demo y reactiva descartados"), el backend SÍ reactiva (des-descarta) a quien salió
descartado en el giro de prueba — pero el front seguía mostrando esa lista vieja
(`elegibles` sin esa persona, `descartados` con ella). Si el sorteo seguía (giros 2 y 3), el
back podía volver a sortear a esa persona ya reactivada, pero `this.elegibles.findIndex(...)`
no la encontraría (`idx = -1` → animación de la ruleta cae en la posición 0, incorrecta) y
podía aparecer DUPLICADA en "❌ Descartados".

**Fix acordado con el usuario:** al desmarcar "Es de prueba", mostrar un `confirm()` explicando
la consecuencia y, si confirma, reiniciar el sorteo desde cero con los mismos participantes
(arranca en "Paso 4: Ruleta" lista para el sorteo real).

`RifaMesComponent.toggleModoPrueba()`:
- Si `nuevoValor === false` → `confirm('¿Deseas pasar esta rifa al modo REAL? ... El sorteo
  comenzará desde cero con los mismos participantes.')`. Si cancela → no hace nada (el
  checkbox revierte solo porque `rifaConfig.esPrueba` no cambió).
- Si confirma → `setEsPrueba(rifaId, false)` → refresca `concursantes` (igual que antes) y,
  si ya había un `varianteRifa` configurado: limpia `ganador`, `descartadoActual`,
  `descartados`, vuelve a pedir `getElegibles(rifaId)` (ya resincronizado por el back),
  `paso = 'ruleta'` y regenera la ruleta (`setTimeout(actualizarRuleta, 200)`).
- Si `nuevoValor === true` (real → prueba) o no hay `varianteRifa` aún: comportamiento
  simple de antes (solo `setEsPrueba` + refrescar `concursantes`), sin confirm.

**`AgregarRifaComponent` (sibling check, Lección #7):** se agregó el MISMO `confirm()` antes
de `setEsPrueba(false)` por consistencia de UX. NO se replicó el resync de
`elegibles`/ruleta — su arquitectura (websocket + `getEstado()`) es distinta y ya hace
`cargarConcursantes()`; si se reporta el mismo problema visual ahí, revisar puntualmente.

**Archivos modificados:**
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `toggleModoPrueba()`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → `toggleModoPrueba()` (solo el `confirm()`)

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX MÓDULO RIFAS — EDITAR CONFIGURACIÓN AL RETOMAR (2026-06-19)

> El backend implementó `PUT /v1/configurarRifa/{id}` (campos opcionales: `fechaHoraLimite`, `tipo`, `mesReferencia`).
> El front ahora permite actualizar la fecha límite de una rifa ya creada, sin crear un duplicado.

### Problema resuelto

**`AgregarRifaComponent`:** al retomar una rifa con `_retomar()`, el form se precargaba con `fechaHoraLimite` pero el usuario no tenía forma de guardar cambios — el botón "Guardar configuración" solo existe cuando `!rifaConfig?.id`. El valor modificado en el UI se perdía al salir.

**`RifaMesComponent`:** si el usuario volvía al "Paso 1: Mes" (botón "← Volver") con `rifaConfig` ya cargada, el botón "Crear rifa e importar" seguía visible y podía crear una rifa DUPLICADA.

### Fix

**`rifa.service.ts`:** nuevo método `actualizarConfiguracion(id, patch)` → `PUT /v1/configurarRifa/{id}`.

**`agregar-rifa.component.ts`:**
- Nuevo campo `editandoConfig = false`
- Nuevo método `actualizarConfiguracion()` que llama el PUT con `fechaHoraLimite`

**`agregar-rifa.component.html`:** el `rf-saved-badge` ahora tiene botón "✏️ Editar fecha". Al abrirse, muestra campo de fecha + botón "💾 Guardar cambios" + error alert.

**`agregar-rifa.component.scss`:** nueva clase `.rf-edit-config` (panel índigo sutil).

**`rifa-mes.component.ts`:**
- Nuevos campos `editandoConfig = false`, `savingConfigEdit = false`
- Nuevo método `actualizarConfiguracion()` — actualiza `fechaHoraLimite` y `mesReferencia`
- `nueva()` resetea ambos campos

**`rifa-mes.component.html`:** Paso 1 ahora tiene dos modos:
- Sin `rifaConfig?.id`: flujo de creación normal (sin cambio)
- Con `rifaConfig?.id`: badge "Rifa #X" + botón "✏️ Editar fecha / mes" + botón "→ Continuar". El form de creación y el botón "Crear rifa e importar" están ocultos — previene crear duplicados al volver al Paso 1.

**`rifa-mes.component.scss`:** nuevas clases `.rm-saved-badge` y `.rm-edit-config` con variantes dark mode.

**Archivos modificados:**
- `src/app/rifas/service/rifa.service.ts` → `actualizarConfiguracion()`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → `editandoConfig`, `actualizarConfiguracion()`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → edit badge en Sección A
- `src/app/rifas/agregar-rifa/agregar-rifa.component.scss` → `.rf-edit-config`
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → `editandoConfig`, `savingConfigEdit`, `actualizarConfiguracion()`, `nueva()`
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → Paso 1 con modo crear/editar
- `src/app/rifas/rifa-mes/rifa-mes.component.scss` → `.rm-saved-badge`, `.rm-edit-config`, dark mode

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX MÓDULO RIFAS — CHECKBOX "ES DE PRUEBA" + SWAL EN LUGAR DE `confirm()` (2026-06-19)

**Síntoma:** al llegar al Paso 4 (Ruleta) o Paso 5 (Ganador) con una rifa `esPrueba=true`, el checkbox "🧪 Es de prueba" ya venía marcado (correcto). Pero al dar clic para desmarcarlo (pasar a sorteo real), el browser mostraba el diálogo nativo `confirm()` con la leyenda "localhost:4200 dice: ..." — visualmente feo y fuera de lugar.

**Causa secundaria:** con Swal asíncrono, el checkbox podía parpadear brevemente (el browser lo desmarca visualmente antes de que Swal responda) porque el binding era `(change)`. Usando `(click)` + `$event.preventDefault()` el browser no cambia el estado visual del checkbox; solo lo cambia Angular cuando `rifaConfig.esPrueba` efectivamente cambia.

**Fix:**
- `agregar-rifa.component.ts` y `rifa-mes.component.ts`: `import Swal from 'sweetalert2'`; en `toggleModoPrueba()`, se reemplazó el `confirm()` sincrónico por `Swal.fire({ icon: 'warning', title: '¿Pasar a sorteo real?', ... }).then(result => { if (result.isConfirmed) ejecutar(); })`. La lógica del API call se extrajo a una función `ejecutar()` interna.
- `agregar-rifa.component.html`: 3 checkboxes `(change)` → `(click)="$event.preventDefault(); toggleModoPrueba()"`.
- `rifa-mes.component.html`: 2 checkboxes `(change)` → `(click)="$event.preventDefault(); toggleModoPrueba()"`.

**UX resultante:** checkbox siempre refleja `rifaConfig.esPrueba` (checked = prueba, unchecked = real). Al intentar desmarcarlo, aparece Swal de confirmación sin que el checkbox cambie. Si confirma → API → `rifaConfig.esPrueba = false` → Angular re-renderiza el checkbox como unchecked.

**Archivos modificados:**
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → import Swal, `toggleModoPrueba()` con Swal
- `src/app/rifas/rifa-mes/rifa-mes.component.ts` → import Swal, `toggleModoPrueba()` con Swal
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → 3 checkboxes `(click)` + preventDefault
- `src/app/rifas/rifa-mes/rifa-mes.component.html` → 2 checkboxes `(click)` + preventDefault

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO RIFAS — SELECT `palabraClave` VACÍO EN SECCIÓN C (2026-06-19)

**Síntoma:** en `/rifas/agregar`, Sección C "Participantes", al hacer clic en "+ Agregar" el select de "Palabra clave" aparecía vacío (solo el placeholder deshabilitado "Selecciona palabra…").

**Causa:** `palabrasClave: string[]` se puebla desde `variantesRifa.map(v => v.palabraClave)`. Si el usuario no ha configurado ningún premio en Sección B (rifa nueva o retomada sin premios), el array es `[]` y el select no tiene opciones. El usuario no tenía forma de saber POR QUÉ estaba vacío.

**Fix:** en `agregar-rifa.component.html`, cuando `mostrarFormParticipante && palabrasClave.length === 0` se muestra un aviso `⚠️ Primero configura al menos un premio en la Sección B...` en vez del formulario. El formulario solo se muestra cuando `palabrasClave.length > 0`.

**Archivos modificados:**
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → guard `palabrasClave.length > 0` en el `<form>` de participantes

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX GLOBAL — MANEJADORES DE ERROR SIN MENSAJE DEL BACKEND (2026-06-19)

**Problema:** múltiples componentes tenían manejadores `error` que:
- (a) Solo llamaban `console.error` — el usuario no veía ningún feedback
- (b) Llamaban `Swal.fire` pero sin leer `err?.error?.mensaje` del backend — el mensaje de regla de negocio se perdía

**Patrón aplicado en todos los casos:**
```typescript
error: (err) => {
  Swal.fire({ icon: 'error', title: 'Título', text: (err?.error?.mensaje ?? err?.error?.message) ?? 'Fallback.' });
}
```
- `err?.error?.mensaje` → Proyecto-Key (9091) usa `mensaje` en español
- `err?.error?.message` → Spring Boot `BasicErrorController` (404s) y Micro Imágenes (9096) usan `message` en inglés

**Archivos modificados:**

| Archivo | Cambio |
|---|---|
| `src/app/gastos/all/all.component.ts` | + import Swal; `console.error` → Swal en `getData()` y `buscarProductoSinKey()` |
| `src/app/productos/producto/busca/busca.component.ts` | + import Swal; `console.error` → Swal en `buscarPorNombreCodigoPostal()` |
| `src/app/usuarios/usuarios/buscar-usuarios/buscar-usuarios.component.ts` | + import Swal; `console.error` → Swal en `buscarProductoSinKey()` |
| `src/app/usuarios/usuarios/all-usuarios/all-usuarios.component.ts` | `console.error` → Swal (ya tenía import) |
| `src/app/productos/producto/all/all.component.ts` | `console.error` → Swal en reload después de eliminar + infinite scroll |
| `src/app/productos/producto/detalle-producto/detalle-producto.component.ts` | `console.error` → Swal en `eliminarImagen()` |
| `src/app/ventas/venta-producto/add-venta/add-venta.component.ts` | `console.error` → Swal en `getDataBuscador()` y `buscarProductos()` |
| `src/app/pedidos/historial-mp/historial-mp.component.ts` | + import Swal; `error: () => { this.cargando = false; }` → + Swal en los 4 casos del switch |
| `src/app/admin/cache/cache.component.ts` | Swal sin `text` → + `text: err?.error?.mensaje` |
| `src/app/admin/config-negocio/config-negocio.component.ts` | `error: () => {}` → Swal en carga inicial; + `text: err?.error?.mensaje` en toggle/horario/contactos |
| `src/app/documentos/carga-archivo/carga-archivo.component.ts` | Swal sin `text` → + `text: err?.error?.mensaje` en `subir()` |
| `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` | `error: ()` → `error: (err)` + backend msg en `eliminarDetalle()` |
| `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` | `error: ()` → `error: (err)` + backend msg en `cancelarConMotivo()` |
| `src/app/variante/venta-directa/venta-directa.component.ts` | `error: ()` → `error: (err)` + backend msg en `cobrar()` |
| `src/app/clietes/clientes-add/clientes-add.component.ts` | `error: ()` → `error: (err)` + backend msg en `saveCliente()` |
| `src/app/productos/producto/add/add.component.ts` | `error: ()` → `error: (err)` + backend msg en `guardar()` |
| `src/app/palabras-clave/gestion/gestion-palabras-clave.component.ts` | `error: () => { this.cargando = false; }` → + Swal en `cargar()` |

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX GLOBAL — `throwError` EN RXJS 6 + NORMALIZACIÓN DE BODY EN `TokenInterceptor` (2026-06-19)

**Causa raíz 1 — RxJS 6 no acepta factory functions en `throwError`:**
El proyecto usa RxJS **6.6.7**. En RxJS 6, `throwError(() => valor)` tira LA FUNCIÓN misma como error — no llama la factory. En RxJS 7+ sí la llama. El `TokenInterceptor` usaba `throwError(() => error)` (sintaxis de RxJS 7), así que TODOS los componentes del proyecto recibían una función vacía como `err` en vez del `HttpErrorResponse`. Resultado: `err.status`, `err.error`, `err.error.mensaje` — todos `undefined` — siempre se mostraba el mensaje de fallback.

**Fix 1:** cambiar todos los `throwError(() => x)` → `throwError(x)` (valor directo, RxJS 6 API).

**Causa raíz 2 — body de error como string si backend omite Content-Type:**
Si el backend no envía `Content-Type: application/json` en respuestas de error, Angular no parsea el body — `err.error` llega como string `'{"mensaje":"..."}'` y `err.error.mensaje` es `undefined`.

**Fix 2:** `TokenInterceptor.intercept()` — si `err.error` es string y parsea como JSON válido, se crea un nuevo `HttpErrorResponse` con el body ya como objeto:
```typescript
if (error.error && typeof error.error === 'string') {
  try {
    const parsed = JSON.parse(error.error);
    normalizedError = new HttpErrorResponse({ error: parsed, headers, status, statusText, url });
  } catch { /* no es JSON válido — dejar como estaba */ }
}
```

**Nota sobre `requests.js:1 POST ... 400 (Bad Request)` en consola:** es comportamiento automático del navegador para cualquier respuesta 4xx/5xx — no es código nuestro, no se puede suprimir, es normal.

**Archivo modificado:** `src/app/token/TokenInterceptor .ts` → todos los `throwError(() => x)` → `throwError(x)` + normalización de body antes del check 401.

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO RIFAS — RIFA DIARIA: WIZARD MULTI-RIFA + SWAL PRUEBA + BUSCAR REDISEÑADO (2026-06-19)

> Solo para rifa DIARIA (`AgregarRifaComponent`). `RifaMesComponent` sin tocar.

### 1. Quitar "Rifas activas — retomar" de `AgregarRifaComponent`
Lista de retomar eliminada del componente — ese flujo queda centralizado en `buscar-rifa`. El campo `rifasActivas` y el método `cargarRifasActivas()` fueron removidos. `retomarRifa()` también eliminado (ya no era necesario).

### 2. Wizard multi-rifa (+ Agregar otra rifa)
Cuando el admin termina de configurar premios y participantes de una rifa (Secciones B y C completas), aparece el botón **"➕ Agregar otra rifa"** encima del botón "🎡 Iniciar rifa". Al pulsarlo:
- La rifa actual queda guardada en `rifasAnteriores[]` (colapsada como un resumen al tope de la página)
- Los formularios se limpian para la siguiente rifa
- Cada entrada colapsada tiene un botón **"✏️ Editar"** → `editarRifaAnterior(idx)` → recarga esa rifa con `_retomar()`, swapeando si había una activa
- Botón **"📋 Copiar de otra rifa"** en el header de Sección C → `copiarDeRifaAnterior()` → `POST /v1/concursante/copiarDeRifa` (nuevo método en `RifaService`)

### 3. Swal antes de `sortear()` cuando `esPrueba=true`
`sortear()` ahora extrae la lógica HTTP a `ejecutar()`. Si `rifaConfig.esPrueba === true`, primero muestra un Swal de advertencia ("⚠️ Esta rifa es de PRUEBA — Los resultados no son definitivos"). Solo llama `ejecutar()` si el usuario confirma.

### 4. Ocultar reiniciar en DIARIA vencida
Getter `puedeReiniciar`: devuelve `false` si `tipo === 'DIARIA' && !activa`. Los dos botones de reiniciar en el paso resumen llevan `*ngIf="puedeReiniciar"`.

### 5. `buscar-rifa` — rediseño completo
- Reemplaza sistema de 3 tabs (hoy/todas/buscar) por selector **☀️ Diaria / 📅 Mensual**
- DIARIA: filtro por día (default: hoy) → `buscar?tipo=DIARIA&desde=X&hasta=X`
- MENSUAL: filtro por mes (default: mes actual) → `buscar?tipo=MENSUAL&mesReferencia=X`
- Badges dinámicos: `badgeEstado()` → 🟢 Activa / ⚫ Completada / 🔴 Vencida + colores de header de card
- Botones condicionales: **"🎡 Ir a ejecución"** solo si `activa=true`; **"📋 Ver detalle"** siempre; **"🔄 Recuperar"** solo si `tipo=MENSUAL && !activa`
- Panel de detalle (overlay modal) con historial de ganadores → `getEstado(id)`

**Archivos modificados:**
- `src/app/rifas/service/rifa.service.ts` → `copiarDeRifa()`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → remove `rifasActivas`/`cargarRifasActivas`/`retomarRifa`; add multi-rifa wizard; Swal en `sortear()`; `puedeReiniciar` + `puedeAgregarOtraRifa`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → multi-rifa UI; `*ngIf="puedeReiniciar"` en botones resumen
- `src/app/rifas/buscar-rifa/buscar-rifa.component.ts` → reescritura completa
- `src/app/rifas/buscar-rifa/buscar-rifa.component.html` → reescritura completa
- `src/app/rifas/buscar-rifa/buscar-rifa.component.scss` → nuevas clases de badges, botones, detalle overlay, historial

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CARRITO — FLUJOS SEPARADOS CLIENTE vs ADMIN (2026-06-30)

> Complemento al "FEAT CARRITO → VENTA DIRECTA" de sesiones anteriores.
> Detalle completo de decisiones en `BUGS_FRONT_CARRITO_VENTA.md`.

**Reglas de negocio definitivas:**

- **Cliente (rol user):** solo puede generar el pedido desde el carrito. No ve selector de tipo de
  pedido ni campo de cliente. Cuando va al local a recoger, el admin retoma el pedido desde `/pedidos`
  y procesa la venta directa desde ahí.
- **Admin (rol admin):** el carrito tiene solo "💰 Cobrar ahora (Venta Directa)" como CTA principal.
  "📋 Generar pedido" queda oculto para admin. Selector de tipo y campo de cliente van exclusivamente
  en `/variantes/venta-directa`.

**Cambios en `venta-variante.component.html`:**
- "📋 Generar pedido" → `*ngIf="!isAdminUser"` (solo usuario)
- Card "Tipo de pedido" → `*ngIf="false"` (oculto para todos — va en venta directa)
- Card "Asignar cliente" → `*ngIf="false"` (oculto para todos — va en venta directa)
- Fix previo: `clienteSeleccionado?.campo` con optional chaining en la card oculta

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX VENTA DIRECTA — FORMA DE PAGO EN MODO CRÉDITO + ENGANCHE INICIAL (2026-06-30)

> BUG 4 de `BUGS_FRONT_CARRITO_VENTA.md`. Respuestas R-D1..R-D5 del usuario.

**Problema:** al seleccionar "Apartado" o "Ir pagando" en `/variantes/venta-directa`, el dropdown de
forma de pago desaparecía porque estaba dentro de `*ngIf="!esCredito"`. El admin no podía indicar
si el cliente dejaba un enganche (pago inicial parcial).

**Decisión de diseño:** en modo crédito se usan 2 botones simples (EFECTIVO / TRANSFERENCIA) en vez
del `p-dropdown` estructurado con cuotas/meses. TARJETA se excluye porque cada cobro con tarjeta
genera comisión al negocio — no aplica a crédito. El dropdown contado se conserva solo para `!esCredito`.

**Métodos aceptados en crédito:** EFECTIVO y TRANSFERENCIA únicamente. TARJETA excluida en ambas pantallas
(venta-directa al crear el crédito y `/abonos` al registrar abonos posteriores).

**Pendiente back:** `AbonoServiceImpl.registrarAbono()` debe validar que `metodoPago != TARJETA` cuando
el pedido sea APARTADO o FIADO (el front ya lo filtra, pero el back aún no rechaza TARJETA si llegara).

**Flujo de enganche (dos pasos):**
1. `POST /v1/ventas/save` con `tipoPedido: APARTADO|FIADO` → devuelve `pedidoId`
2. Si `montoInicial > 0` → `POST /v1/abonos/{pedidoId}` con `{ monto, metodoPago, usuarioId, fechaPago }`
3. Swal con texto del monto y botón "💳 Ir a Créditos / Abonos" → navega a `/abonos`

**Si `montoInicial === 0`:** solo el paso 1, Swal sin monto, mismo link a `/abonos`.

**Campo de motivo al cancelar:** ya implementado en back (BD `motivo_cancelacion VARCHAR(30)`,
`CancelarAbonoRequest.motivo?: string`). Pendiente: agregar `input[maxlength=30]` al modal de
cancelación en `/abonos` para que el admin escriba el motivo. Ver DN-2 en `BUGS_FRONT_CARRITO_VENTA.md`.

**Archivos modificados:**
- `src/app/variante/venta-directa/venta-directa.component.html` → sección crédito con 2 botones de método + input `montoInicial`
- `src/app/variante/venta-directa/venta-directa.component.ts` → `metodosCredito: ['EFECTIVO','TRANSFERENCIA']`; inyecta `AbonoService`; `ejecutarVenta()` registra abono si `monto > 0`; `limpiarTodo()` resetea campos de crédito
- `src/app/variante/venta-directa/venta-directa.component.scss` → `.vd-metodo-btns`, `.vd-metodo-btn`, `.vd-monto-input`
- `src/app/abonos/abonos.component.ts` → `metodos: ['EFECTIVO','TRANSFERENCIA']` (TARJETA eliminada)

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX BUSCADOR PRODUCTOS — MÍNIMO 3 CARACTERES (2026-06-30)

**Síntoma:** en `/productos/buscar`, escribir exactamente 3 caracteres no disparaba la búsqueda. Requería 4+.

**Causa:** `all.component.ts` line 75 usaba `filter(texto => texto.length > 3)` (estrictamente mayor).

**Fix:** cambiado a `filter(texto => texto.length >= 3)` — consistente con todos los demás buscadores del proyecto (`/variantes/buscar` usa `termino.length < 3` como guard).

**Archivo modificado:** `src/app/productos/producto/all/all.component.ts` → pipe del `keyUpSubject`

---

## FIX VENTA DIRECTA — MONTO RECIBIDO + CAMBIO EN VENTA AL CONTADO Y ENGANCHE (2026-07-01)

**Síntoma:** en `/variantes/venta-directa`, al cobrar en efectivo no había campo para indicar
el billete que da el cliente ni se calculaba el cambio a devolver.

**Cambios en `venta-directa.component.ts`:**
- Campos nuevos: `montoDadoContado = 0` (venta normal efectivo), `montoDadoEnganche = 0` (crédito)
- Getter `esEfectivoContado` → detecta `tipoPagoActivo.formaPago.toUpperCase() === 'EFECTIVO'`
- Getter `cambioContado` → `montoDadoContado - totalVenta` (cuando mayor)
- Getter `cambioEnganche` → `montoDadoEnganche - montoInicial` (cuando mayor y monto > 0)
- Ambos campos se resetean en `limpiarTodo()` y `seleccionarTipoPago()`

**Cambios en `venta-directa.component.html`:**
- **Venta al contado:** debajo del dropdown de forma de pago, cuando `esEfectivoContado && !esCredito && lineas.length > 0` → campo "💵 Monto recibido" + cuadro verde "Cambio a devolver: $X" o rojo "monto insuficiente"
- **Enganche de crédito:** debajo del input de monto del enganche, cuando `metodoPagoCredito === 'EFECTIVO' && montoInicial > 0` → mismo patrón

**Cambios en `venta-directa.component.scss`:**
- `.vd-cambio` (verde) y `.vd-cambio--warn` (rojo) + variantes dark mode

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO ABONOS — NF-1, NF-2, BUG 5 (2026-07-01)

### NF-1 — Bug en `cobrar()` cuando hay cliente sin registro

**Síntoma:** al agregar un cliente sin registro con el modal y luego cobrar, el front ignoraba
el `clienteSinRegistroModal` y llamaba a `buscarClientePorIdUsuario()` — enviaba el `clienteId`
del admin junto a `clienteSinRegistroDto`, cuando el back los trata como mutuamente excluyentes.

**Fix en `venta-directa.component.ts`:**
- `cobrar()`: ahora verifica `clienteSinRegistroModal` PRIMERO — si existe, llama
  `ejecutarVenta(0)` directamente sin buscar el cliente del admin. `clienteId=0` +
  `clienteSinRegistroDto` → back usa el DTO.
- `limpiarTodo()`: ahora resetea `clienteSinRegistroModal = null` y `clienteForm.reset()`.

### NF-2 — Badges APARTADO/FIADO en mis-pedidos

**Cambios:**
- `IPedidoQuery.model.ts` → campo `tipoPedido?: string` agregado al modelo
- `mis-pedidos.component.html` → `card-head-right` con badges condicionales:
  - `tipo-badge--apartado` (naranja) cuando `tipoPedido === 'APARTADO'`
  - `tipo-badge--fiado` (índigo) cuando `tipoPedido === 'FIADO'`
- `mis-pedidos.component.scss` → `.card-head-right`, `.tipo-badge`, `&--apartado`, `&--fiado`

### NF-2 — Botón "Registrar abono" + formulario en detalle-pedido

**Contexto:** el admin puede ver el detalle de un pedido APARTADO/FIADO y registrar un abono
directamente sin tener que navegar a `/abonos`.

**Cambios en `detalle-pedido.component.ts`:**
- Inyecta `AbonoService` y `AuthService`
- Getter `esCredito` → `tipoPedido === 'APARTADO' || 'FIADO'`
- Campos: `mostrarFormAbono`, `registrandoAbono`, `abonoForm`, `montoDado`, getter `cambio`
- Métodos: `abrirFormAbono()`, `cancelarFormAbono()`, `registrarAbono()` (mismo patrón que
  `/abonos` — incluye `montoDado` para cambio, muestra saldo restante en Swal)
- Implementa `OnDestroy` con `destroy$` para `takeUntil` en `authService.userId$`

**Cambios en `detalle-pedido.component.html`:**
- Badge `dp-tipo-badge--apartado` / `dp-tipo-badge--fiado` en el header
- Bloque `dp-abono-wrap` visible cuando `esCredito`:
  - Botón "💳 Registrar abono" → despliega form inline
  - Form: Monto, Método (EFECTIVO/TRANSFERENCIA), Monto recibido + cambio (solo EFECTIVO), Fecha, Nota
  - Botones Cancelar / Guardar abono

**Cambios en `detalle-pedido.component.scss`:**
- `.dp-tipo-badge`, `.dp-abono-wrap`, `.dp-btn-abono`, `.dp-abono-form`, `.dp-metodo-btns`,
  `.dp-cambio`, `.dp-btn-cancelar`, `.dp-btn-guardar`, `:host-context(body.theme-dark)`

### BUG 5 — Stock devuelto al cancelar APARTADO

`abonos.component.ts → cancelarPedido()`: el `next` handler lee `res?.data?.stockDevuelto` y
agrega al mensaje de éxito " El stock fue devuelto — el buscador de variantes mostrará el
dato actualizado." cuando es `true`.

**Archivos modificados (esta sección):**
- `src/app/variante/venta-directa/venta-directa.component.ts` → `cobrar()`, `limpiarTodo()`
- `src/app/pedidos/mis-pedidos/models/IPedidoQuery.model.ts` → `tipoPedido?: string`
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.html` → badges tipo pedido
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.scss` → `.card-head-right`, `.tipo-badge`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → form abono inline
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → badge + form abono
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.scss` → estilos form abono
- `src/app/abonos/abonos.component.ts` → `cancelarPedido()` con `stockDevuelto`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX MÓDULO ABONOS — RENOMBRAR FIADO + SOLO EFECTIVO/TRANSFERENCIA + SWAL CON LINK + MOTIVO CANCELACIÓN + MONTO DADO (2026-06-28 / 2026-07-01)

**Cambios tras prueba en vivo:**

1. **"Fiado" → "Ir pagando"** en `venta-variante.component.html` — label más claro para el cliente
2. **"Normal" → "Venta total"** — idem
3. **EFECTIVO + TRANSFERENCIA para crédito (sin TARJETA — cobra comisión):**
   - `venta-directa.component.ts`: `metodosCredito: MetodoPago[] = ['EFECTIVO', 'TRANSFERENCIA']`
   - `abonos.component.ts`: `metodos: MetodoPago[] = ['EFECTIVO', 'TRANSFERENCIA']`
   - Botones toggle en ambas pantallas para seleccionar método
4. **Swal post-pedido con link a `/abonos`:**
   - Cuando se guarda un pedido APARTADO o IR PAGANDO, se muestra Swal con botón "💳 Ir a Créditos / Abonos"
5. **DN-2 — Motivo de cancelación en Swal (maxlength 30):**
   - `abonos.component.ts → cancelarPedido()`: Swal usa `html:` con `<input id="swal-motivo">` para capturar el motivo; se lee con `document.getElementById` y se envía como `{ motivo }` al endpoint
6. **NF-3 — Monto dado por cliente + cambio en tiempo real (solo EFECTIVO):**
   - `abono.model.ts`: `AbonoRequest.montoDado?: number`
   - `abonos.component.ts`: campo `montoDado = 0`, getter `cambio` (diferencia), se resetea en `abrirModal()`, se envía en el body si `metodoPago === 'EFECTIVO'`; Swal de éxito muestra "Cambio al cliente: $X.XX" cuando aplica
   - `abonos.component.html`: campo "💵 Monto recibido (opcional)" visible solo cuando EFECTIVO, con alerta verde (cambio) o roja (monto insuficiente)
   - `abonos.component.scss`: `.ab-optional`, `.ab-cambio`, `.ab-cambio--warn` con variantes dark mode

**Pendiente de back (para NF-3):**
- `ALTER TABLE abono_pedido ADD COLUMN monto_dado DECIMAL(10,2) NULL` — hasta que se haga, el campo se envía pero no se persiste en BD

**Archivos modificados:**
- `src/app/variante/venta-variante/venta-variante.component.html` → labels, aviso efectivo
- `src/app/variante/venta-variante/venta-variante.component.ts` → Swal diferenciado para crédito
- `src/app/variante/venta-directa/venta-directa.component.ts` → `metodosCredito = ['EFECTIVO', 'TRANSFERENCIA']`
- `src/app/abonos/models/abono.model.ts` → `AbonoRequest.montoDado`
- `src/app/abonos/abonos.component.ts` → `metodos`, `montoDado`, `cambio`, `cancelarPedido()` con Swal html input, `registrarAbono()` con montoDado + txt cambio en Swal
- `src/app/abonos/abonos.component.html` → botones EFECTIVO/TRANSFERENCIA; campo monto recibido + alerta cambio (NF-3)
- `src/app/abonos/abonos.component.scss` → `.ab-hint`, `.ab-optional`, `.ab-cambio`, `.ab-cambio--warn`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT ADMIN — HISTORIAL Y SESIONES NO CARGABAN (2026-06-17)

**Síntoma:** al entrar al panel `/admin/chat`, el listado de sesiones activas aparecía vacío aunque
hubiera sesiones abiertas. Al seleccionar una sesión, el historial no se cargaba.

**Causa raíz:** `ChatAdminService.cargarSesiones()` y `cargarHistorial()` tipaban la respuesta como
`ApiResponse<T>` y hacían `map(r => r.data)`. Pero `GET /v1/chat/admin/sesiones` y
`GET /v1/chat/admin/historial/{sesionId}` devuelven un **array plano**, no envuelto. Por eso
`r.data` era `undefined` → `sesiones$.next([])` → panel vacío.

**Fix en `src/app/chat/service/chat-admin.service.ts`:**
- `cargarSesiones()`: tipo cambiado a `SesionActiva[]`, eliminado `map(r => r.data)`.
- `cargarHistorial()`: tipo cambiado a `MensajeHistorial[]`, usa `observe: 'response'` para
  manejar 204 (sesión sin mensajes → array vacío en vez de error).
- Eliminados imports de `ApiResponse` y `map` que quedaron sin uso.

**Archivos modificados:** `src/app/chat/service/chat-admin.service.ts`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT ADMIN — HISTORIAL NO CARGA + SOCKJS IFRAME + MERGE RT (2026-06-17)

> Segunda ronda de fixes tras comprobar en vivo que el historial seguía sin mostrarse.

### 1. Historial bloqueado por guard incorrecto
`ChatAdminComponent.seleccionarSesion()` tenía `if (!sesion.mensajes.length) cargarHistorial()`.
Si el usuario envió mensajes antes de que el admin hiciera clic, `mensajes.length > 0` y el
historial nunca se cargaba. Fix: quitar el guard — siempre llamar `cargarHistorial()` al seleccionar.

### 2. SockJS intentaba transport iframe — bloqueado por servidor
El servidor devuelve `X-Frame-Options: deny` y `404` en `/ws/iframe.html`. SockJS intentaba ese
fallback causando errores en consola y posibles fallos de conexión.
Fix: configurar SockJS con `{ transports: ['websocket', 'xhr-streaming', 'xhr-polling'] }` en
ambos servicios para omitir los transportes basados en iframe.

### 3. Historial sobrescribía mensajes en tiempo real
`cargarHistorial()` reemplazaba el array `mensajes` con solo el snapshot histórico, perdiendo
mensajes WebSocket que ya habían llegado mientras se hacía el GET.
Fix: merge inteligente — historial forma la base; se conservan mensajes RT (`m.timestamp > ultimoTs`).

### 4. Fallback para `contenido` nulo
`cargarHistorial()` ahora mapea `h.contenido ?? (h as any).mensaje ?? ''` por si el back envía
el campo con nombre distinto (`mensaje` en vez de `contenido`).

**Archivos modificados:**
- `src/app/admin/chat-admin/chat-admin.component.ts` → quita guard en `seleccionarSesion()`
- `src/app/chat/service/chat-admin.service.ts` → `cargarHistorial()` merge + fallback + error handler; SockJS transports
- `src/app/chat/service/chat-live.service.ts` → SockJS transports

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT ADMIN — NOTIFICACIONES + REFINAMIENTO `contenido` (2026-06-17)

> Segunda y tercera ronda de fixes en el módulo chat, tras comprobar en vivo que historial no
> cargaba y que el panel admin no daba feedback de mensajes nuevos.

### 1. Sonido de notificación al recibir mensaje nuevo
`ChatAdminComponent.ngOnInit()` ahora trackea el array `sesiones` anterior. Cuando detecta que
alguna sesión aumentó su `noLeidos`, llama `playNotificationSound()` — Web Audio API (oscilador
880 Hz, 300ms, decaimiento exponencial). Sin archivo externo, wrapped en `try/catch` para no
crashear si el navegador bloquea autoplay.

```typescript
private playNotificationSound(): void {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime); osc.stop(ctx.currentTime + 0.3);
  } catch { /* autoplay bloqueado — sin sonido, sin crash */ }
}
```

### 2. Highlight de sesiones con mensajes no leídos
`chat-admin.component.html`: clase `.ca-session-item--unread` cuando `s.noLeidos > 0` y la
sesión no está activa. `chat-admin.component.scss`: borde rojo + nombre en bold/rojo, en dark
y light mode.

### 3. Refactoring del campo `contenido` — eliminar fallback especulativo
En la sesión anterior se agregó `h.contenido ?? (h as any).mensaje ?? ''` asumiendo que el
back podría mandar el campo con el nombre `mensaje`. **El back confirmó que el campo siempre
es `contenido`** (`ChatEventoAdmin.builder().tipo("MENSAJE").contenido(request.getContenido())`).
Los eventos `NUEVA_SESION` tienen `contenido: null` por diseño — no tienen mensaje aún.

Fix: `cargarHistorial()` filtra con `!!h.contenido` antes de mapear; el STOMP handler de
mensajes RT usa `evento.contenido` directo (sin fallback). El template usa `msg.contenido || '…'`
solo como guard visual para el caso `NUEVA_SESION` que llega al front sin mensaje.

**Archivos modificados:**
- `src/app/admin/chat-admin/chat-admin.component.ts` → `playNotificationSound()`, tracking de `anterior` en `sesiones$`
- `src/app/admin/chat-admin/chat-admin.component.html` → `[class.ca-session-item--unread]`, `|| '…'`
- `src/app/admin/chat-admin/chat-admin.component.scss` → `.ca-session-item--unread` light/dark
- `src/app/chat/service/chat-admin.service.ts` → `cargarHistorial()` filter `!!h.contenido`, STOMP handler `evento.contenido` directo

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT ADMIN — MIGRACIÓN v2→v1 EN SERVICIOS DE IMÁGENES (2026-06-17)

**Contexto:** el backend renombró todas las rutas `/v2/` a `/v1/` (nueva versión estable).
Las rutas viejas pasaron a `/v3/` (deprecated). El front tenía dos servicios con URLs
hardcodeadas con `/v2/` que devolvían 404.

**Fix:**
- `src/app/imagene/imagenes.service.ts` → `getImagenV2()`: `${urlImg}/v2/${productoId}` → `${urlImg}/v1/${productoId}`
- `src/app/productos/service/producto.service.ts` → `getDataImgV2()`: `${urlImg}/v2/${id}/detalle` → `${urlImg}/v1/${id}/detalle`

**Nota:** otros servicios (`VarianteService`, `PresentacionService`) ya usaban `/v1/` correctamente
desde sesiones anteriores — no requirieron cambios.

**Dead code eliminado:**
- `src/app/productos/producto/all/all.component.ts` → `public env: string = environment.api_imagenes + "/imagenes/buscarImagenProducto/"` (propiedad legacy de AG Grid renderer, never used) + import `environment` que quedó sin uso. El template ya usaba `item.imagen?.urlImagen | imagenSrc`.

**Archivos modificados:**
- `src/app/imagene/imagenes.service.ts`
- `src/app/productos/service/producto.service.ts`
- `src/app/productos/producto/all/all.component.ts`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT — SESIONES VACÍAS + HISTORIAL CLIENTE + PERSISTENCIA sesionId (2026-06-17)

> Dos bugs confirmados tras revisar `CAMBIOS_FRONT.md` actualizado por el backend.

### 1. Panel admin mostraba 0 sesiones aunque hubiera chats activos
`ChatAdminService.cargarSesiones()` tipaba el response de `GET /v1/chat/admin/sesiones` como
`SesionActiva[]` (array plano). El backend devuelve `ResponseGeneric<List<SesionActiva>>`
envuelto: `{ code, mensaje, data: [...] }`. Como `SesionActiva[]` no tiene campo `data`,
`sesiones.map(...)` operaba sobre `undefined` y el `BehaviorSubject` quedaba en `[]`.

**Fix:** cambiar a `ApiResponse<SesionActiva[]>` y leer `res?.data ?? []`.

### 2. Historial del cliente no persistía al recargar la página
`ChatLiveService` guardaba `sesionId` solo en memoria — al recargar se perdía y el usuario
iniciaba una sesión nueva sin ver la conversación anterior.

**Fix:**
- Guardar `sesionId` en `sessionStorage` cuando se recibe por primera vez en `onConnect()`
- En `conectar()`, recuperar `sesionId` de `sessionStorage` si existe
- En `onConnect()`, si hay `sesionId`, llamar `cargarHistorial(sesionId)` antes de re-suscribir
  al canal WebSocket → `GET /v1/chat/historial/{sesionId}` (nuevo endpoint público sin token)
- Al desconectar (`desconectar()`), limpiar `sessionStorage.removeItem(SESION_KEY)`
- `cargarHistorial()` hace merge por timestamp igual que el admin — conserva mensajes RT
  que llegaron antes de que el REST respondiera

**Archivos modificados:**
- `src/app/chat/service/chat-admin.service.ts` → `cargarSesiones()` usa `ApiResponse<SesionActiva[]>`
- `src/app/chat/service/chat-live.service.ts` → `sessionStorage`, `cargarHistorial()`, inyecta `HttpClient`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT — REESCRITURA `chat-live.service.ts` + REFACTOR `ChatUsuarioComponent` (2026-06-18)

> El backend publicó su spec definitivo en `CHAT_EN_VIVO.md`. La lógica de `clienteId`/localStorage
> que se había agregado en sesiones anteriores no tenía soporte en el back (no hay endpoint
> `/historial/clienteId/{id}`). Se reescribió el servicio del cliente alineado al spec.

**⚠️ NOTA:** La sección anterior "FIX CHAT — `clienteId` COMO FUENTE PRIMARIA DE HISTORIAL" quedó
**obsoleta y reemplazada** por esta reescritura. El `clienteId` ya no existe en ningún archivo.

### `chat-live.service.ts` — reescritura completa

- `clienteId` eliminado por completo. Sin `localStorage`. El chat es **exclusivo para usuarios autenticados** — si `usuarioId` es null/undefined, `conectar()` no hace nada.
- Flujo en `conectar()`: **primero** `cargarHistorial(0)` → REST devuelve mensajes previos → **después** `activarStomp()` → WebSocket listo. Así el historial aparece antes de que el WS esté conectado.
- `historialBase = ${environment.api_Url}/v1/chat/historial/usuario` → `GET /{usuarioId}?pagina=N&size=20`
- Response: `ApiResponse<HistorialPaginado>` — siempre leer `res?.data`.
- `iniciarNuevaSesion()` publica `{ tempId, nombreUsuario, usuarioId }` incondicionalmente — `usuarioId` siempre está porque `conectar()` ya validó que existe.
- `sesionId` persiste en `sessionStorage` (se pierde al cerrar pestaña — correcto por diseño, la sesión WS expira de todos modos en 5 min de inactividad).
- `cargarMasAntiguos()` llama al mismo endpoint con `pagina + 1` y hace prepend.
- `desconectar()` limpia `sessionStorage` (no hay `localStorage` que limpiar).

### `chat-usuario.component.ts` — simplificado

- `sesionCerrada` renombrado a `sesionExpirada` — aviso informativo, **NO bloquea el input**.
- `reiniciar()` eliminado — cuando la sesión expira, el siguiente `enviarMensaje()` detecta `!sesionId` y reconecta solo (`cargarHistorial(0)` + `iniciarNuevaSesion()`).
- `enviar()` solo bloquea en `estadoConexion === 'sin-internet' | 'reconectando'`.
- Al enviar: `sesionExpirada = false` se limpia automáticamente.

### `chat-usuario.component.html`

- Eliminado botón "Iniciar nuevo chat".
- Banner de sesión cerrada → aviso no bloqueante: "⏱ La sesión expiró por inactividad. Escribe un mensaje para continuar."
- Input y botón solo `[disabled]` en `sin-internet` o `reconectando`.
- Título cambiado a **"Chat con soporte"** como indicador visual de deploy (saber si el bundle nuevo está activo en QA).

### `environment.qa.ts`

- Agregado `version: '2026-06-18'` como smoke change para forzar rebuild del bundle en el servidor QA.

**Archivos modificados:**
- `src/app/chat/service/chat-live.service.ts` → reescritura completa
- `src/app/chat/chat-usuario/chat-usuario.component.ts` → `sesionExpirada`, sin `reiniciar()`
- `src/app/chat/chat-usuario/chat-usuario.component.html` → sin botón reiniciar, aviso no bloqueante, título "v2"
- `src/environments/environment.qa.ts` → `version: '2026-06-18'`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX CHAT — `sesionId` DE SESSIONSTORAGE BLOQUEABA `chat.conectar` (2026-06-18)

**Síntoma confirmado en logs de QA:**
```
[WS] /chat.mensaje recibido — sesionId=2e46efe3-..., contenido=...
[WS] Sesión inactiva o inexistente: 2e46efe3-... — mensaje descartado
```
`/chat.conectar` nunca aparecía en los logs. El front enviaba mensajes con un `sesionId` de una sesión CERRADA — llegaban al back pero se descartaban silenciosamente.

**Causa raíz:** `conectar()` leía `sesionId` de `sessionStorage` y lo asignaba a `this.sesionId`. En `onConnect()`, al ver `this.sesionId !== null`, brincaba directo a `suscribirseAlCanal()` sin llamar nunca `iniciarNuevaSesion()`. La sesión en sessionStorage estaba CERRADA en el back (expiró por inactividad mientras el tab estaba cerrado), pero el front no lo sabía y nunca publicaba `/app/chat.conectar`.

**Fix en `conectar()`:**
```typescript
// Siempre arrancar con sesión limpia
sessionStorage.removeItem(SESION_KEY);
this.sesionId = null;
```
Para reconexiones mid-session (caída de red), `this.sesionId` ya está en memoria → `onConnect()` lo reutiliza correctamente sin necesitar sessionStorage.

**Archivos modificados:**
- `src/app/chat/service/chat-live.service.ts` → `conectar()` limpia sessionStorage al inicio

**Verificado en QA:** tras redespliegue + hard refresh, el back mostró:
```
[WS] /chat.conectar recibido — tempId=..., nombreUsuario=..., usuarioId=66
```

---

## FIX VENTA DIRECTA — SWAL "¿AGREGAR CLIENTE?" ANTES DE COBRAR SIN CLIENTE (2026-07-01)

**Requerimiento:** cuando el admin pulsa "Cobrar" sin haber seleccionado ningún cliente, en vez de
registrar la venta directamente con el admin como cliente, mostrar un Swal preguntando si quiere
agregar un cliente para la rifa.

**Flujo implementado:**
- Sin cliente seleccionado → Swal `question` "¿Agregar cliente para la rifa?" con dos botones:
  - **"Sí, agregar cliente"** → `cobrarPendiente = true` + `openModalSinRegistro()` — abre el modal de cliente sin registro. Al confirmar el formulario, `obtenerDatosClienteSinRegistro()` detecta `cobrarPendiente = true`, cierra el modal, resetea el flag y llama `ejecutarVenta(0)` directamente (sin Swal de "cliente agregado").
  - **"No, cobrar sin cliente"** → `ejecutarVentaConAdmin()` — extrae la lógica de buscar el cliente del admin (antes estaba inline en `cobrar()`). Si el admin no tiene perfil de cliente, muestra Swal de advertencia.
- Si ya hay `clienteSinRegistroModal` o `clienteSeleccionado` → flujo normal sin Swal (sin cambios).

**Campo `cobrarPendiente`:** `private cobrarPendiente = false`. Se resetea en `closeModalModalSinRegistro()` y `limpiarTodo()`.

**Archivos modificados:**
- `src/app/variante/venta-directa/venta-directa.component.ts` → `cobrar()` con Swal; nuevo `ejecutarVentaConAdmin()`; `obtenerDatosClienteSinRegistro()` con rama `cobrarPendiente`; `closeModalModalSinRegistro()` y `limpiarTodo()` resetean el flag

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX TICKETS — CORREO MANUAL + QR DINÁMICOS + WHATSAPP EN PAUSA (2026-07-01)

> Refinamiento del FEAT TICKETS de la sesión anterior, según spec de usuario y `PLAN_MEJORAS.md`.

### Decisiones implementadas

**WhatsApp EN PAUSA:** `enviarWhatsapp`, `ticketTexto`, eliminados de todos los flujos de envío. La función `generarTextoWhatsapp()` sigue en `ticket.util.ts` como utilidad futura, pero nada la llama.

**`enviarCorreo` nunca auto-marcado:** `actualizarCheckboxesTicket()` siempre pone `this.enviarCorreo = false`. El admin activa manualmente si quiere enviar.

**Correo manual (cliente sin correo):** en Venta Directa, Swal `input: 'email'` antes del POST cuando el cliente no tiene correo registrado. En `/abonos`, campo `<input type="email">` inline en el modal. El correo va en `notificacion.correo` del request.

**QR dinámicos desde negocio:** `GET /v1/negocio/contactos` → `{ whatsappUrl, facebookUrl }` en `ngOnInit()`. `qrWhatsapp` y `qrFacebook` solo si la URL existe. `qrTienda` siempre (`window.location.origin`).

**`notificacion.correo` en el request:** campo opcional que el back usa como destino en lugar del correo registrado del cliente (D-02 de `PLAN_MEJORAS.md` confirmado ✅).

### Archivos modificados

| Archivo | Qué cambió |
|---|---|
| `src/app/negocio/negocio.service.ts` | +`IContactosPublicos`; +`getContactosPublicos()` → `GET /v1/negocio/contactos` |
| `src/app/abonos/models/abono.model.ts` | `INotificacionRequest.correo?: string`; eliminado `enviarWhatsapp`/`ticketTexto` |
| `src/app/variante/service/variante.service.ts` | `IVentaDirectaRequest.notificacion` solo tiene `enviarCorreo`, `correo?`, `ticketHtml`; quitados `enviarWhatsapp`/`ticketTexto` |
| `src/app/shared/ticket.util.ts` | `ITicketData` + campos `qrTienda?`, `qrWhatsapp?`, `qrFacebook?`; `generarHtmlTicket()` con sección QR via `api.qrserver.com`; CSS en `imprimirTicket()` |
| `src/app/variante/venta-directa/venta-directa.component.ts` | `correoManual`, `qrX` fields, `NegocioService`; nuevo `pedirCorreoManualYCobrar()`; QR en ticket; `limpiarTodo()` resetea `correoManual` |
| `src/app/abonos/abonos.component.ts` | `correoManual`, `qrX` fields, `NegocioService`; QR en tickets; `abrirModal()` resetea `correoManual`; eliminados `enviarWhatsapp`/`whatsappDisponible` |
| `src/app/abonos/abonos.component.html` | Si cliente tiene correo → checkbox `enviarCorreo`; si no → `<input email>` manual `.ab-input-correo` |
| `src/app/abonos/abonos.component.scss` | +`.ab-correo-manual`, `.ab-input-correo` |

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX VENTA DIRECTA — "COBRAR" NO SE HABILITA: DROPDOWN DE PAGO VACÍO SIN AVISO (2026-07-16)

**Síntoma reportado (QA):** admin agrega una promoción + un cliente, y el botón "💰 Cobrar"
nunca se habilita. El usuario lo atribuyó al correo sin verificar del cliente.

**Diagnóstico — no era el correo.** `puedeCobrar` **nunca** revisa el correo:
```ts
tieneItems (lineas o promos) && tieneFormaPago (esCredito || pagosYMesesId !== null) && !procesando
```
Con promo, `esCredito` es false (las promos son solo contado), así que el botón exige
`pagosYMesesId` → hay que **seleccionar una forma de pago**. Pero el usuario dijo *"no aparece
ninguna opción"*: el dropdown estaba **vacío**.

**Causa raíz:** el dropdown se llena de `GET /v1/pagos/opciones-estructuradas` en `cargarPagos()`
(corre siempre en `ngOnInit`, NO depende de la promo — el dropdown vacío afecta a TODA venta
directa, solo se notó con la promo). El handler de error era **silencioso**
(`error: () => { this.cargandoPagos = false; }`) — mismo antipatrón de la Lección #1 de rifas:
si el endpoint devuelve `data: []` o falla, el usuario ve un dropdown vacío y un botón gris
permanente **sin ninguna explicación**.

**Causa raíz de fondo (BACK/DATOS, no front):** en QA el endpoint devuelve vacío — **no hay
formas de pago dadas de alta**. ⚠️ **No existe pantalla en el front para configurarlas**: no hay
endpoints de escritura de `pagos` ni componente admin. Se dan de alta directo en la BD del
backend. Hay que pedirle al back/DBA que seed-ee las formas de pago en QA.

**Fix del front (surface del error, esto sí es nuestro):**
- `cargarPagos()`: nuevo campo `errorPagos`. Si el back responde OK pero con `[]` → mensaje "No
  hay formas de pago configuradas… pídele al administrador que las dé de alta". Si el request
  falla → captura `err?.error?.mensaje`. Nuevo `reintentarPagos()`.
- Template: aviso `.vd-pay-error` (rojo, con botón "Reintentar") + `.vd-pay-loading`, debajo del
  título de forma de pago. El `p-dropdown` de contado ahora solo se muestra si
  `opcionesEstructuradas.length > 0`.
- SCSS: `.vd-pay-error`, `.vd-pay-retry`, `.vd-pay-loading` + variante dark.

**⚠️ El flujo de verificación de correo al cobrar (commit `0f026a7`) NO tiene relación con este
bug** y ya estaba bien: solo corre al hacer clic en Cobrar (dentro de `cobrar()`), y el botón
tiene que habilitarse primero — cosa que no pasaba por el dropdown vacío. Una vez configuradas
las formas de pago en QA, el flujo esperado (botón habilitado → clic → modal de correo si no
está verificado → "No, solo cobrar" cobra igual) funcionará como se acordó.

**Archivos modificados:**
- `src/app/variante/venta-directa/venta-directa.component.ts` → `errorPagos`, `cargarPagos()`, `reintentarPagos()`
- `src/app/variante/venta-directa/venta-directa.component.html` → aviso `.vd-pay-error` + guard del dropdown
- `src/app/variante/venta-directa/venta-directa.component.scss` → estilos del aviso

**Verificado con `ng build` sin errores.** ⚠️ La causa de fondo (formas de pago vacías en QA)
es de backend/datos — el front ahora solo lo hace visible en vez de fallar en silencio.

---

## FIX BUSCADORES — `.toLowerCase()` PISABA EL `appUppercase` (2026-07-13)

**Síntoma reportado:** en "Buscar producto" (`/productos/buscar`), el texto escrito en el
buscador se veía en minúsculas aunque el proyecto usa mayúsculas en todos los inputs
(`appUppercase`).

**Causa raíz:** `UppercaseInputDirective` mutaba el DOM a mayúsculas correctamente, pero
`AllComponent.buscarProductos()` hacía `(event.target as HTMLInputElement).value.toLowerCase()`
y guardaba ese texto en minúsculas en `this.buscarProd`, que está bindeado con `[(ngModel)]` al
mismo input — en el siguiente ciclo de detección de cambios, Angular reescribe el DOM con el
valor del modelo (minúsculas), revirtiendo visualmente lo que el directive acababa de poner en
mayúsculas. No era un bug del directive.

**Grep de `.toLowerCase()` en manejadores de buscador — se encontró el mismo patrón en 5
archivos** (mismo criterio que las lecciones del módulo rifas: cuando se corrige un patrón así,
revisar TODOS los archivos con el mismo método antes de cerrar la tarea):

| Archivo | Buscador |
|---|---|
| `productos/producto/all/all.component.ts` | Productos → Ver todos (el reportado) |
| `productos/producto/busca/busca.component.ts` | Buscador secundario de productos |
| `pedidos/mis-pedidos/mis-pedidos.component.ts` | Buscador de pedidos |
| `usuarios/usuarios/buscar-usuarios/buscar-usuarios.component.ts` | Buscador de usuarios |
| `ventas/venta-producto/add-venta/add-venta.component.ts` | Buscador de venta de producto |

**Fix:** se quitó `.toLowerCase()` en los 5 — ahora se guarda el valor tal cual llega del DOM
(ya en mayúsculas gracias al directive).

**Revisado y confirmado limpio (no tenían el bug):** `variante/buscar/buscar.component.ts`
(`onBuscar`), `variante/agregar/agregar.component.ts` y `variante/update-variante/*.ts`
(`onBuscarProducto`), `admin/promociones/gestion-promociones.component.ts` (`buscarVariante`).

**Efecto colateral positivo:** como el backend en algunos casos comparaba el término tal cual
contra `codigoBarras` (ver siguiente sección — bug de coincidencia exacta), mandar el término en
minúsculas también contribuía a que búsquedas como "glpd" no encontraran `GLPD-066`. Este fix
por sí solo ya ayuda en el buscador de Productos; el bug de fondo (coincidencia exacta vs.
parcial) lo corrigió el back — ver siguiente sección.

**Archivos modificados:**
- `src/app/productos/producto/all/all.component.ts`
- `src/app/productos/producto/busca/busca.component.ts`
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts`
- `src/app/usuarios/usuarios/buscar-usuarios/buscar-usuarios.component.ts`
- `src/app/ventas/venta-producto/add-venta/add-venta.component.ts`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX BACK — BÚSQUEDA POR CÓDIGO DE BARRAS ERA EXACTA, NO PARCIAL (2026-07-13)

> Sin cambios de contrato para el front — documentado aquí porque explica por completo el
> síntoma "busco `glpd` y no aparece nada" reportado por el usuario, investigado en esta misma
> sesión (se había descartado ya el bug de mayúsculas/minúsculas de la sección anterior, y se
> había planteado como hipótesis alterna que las variantes sin imagen no aparecían en el
> buscador — **esa hipótesis era incorrecta**, la causa real es esta).

**Causa raíz (back, ya corregida):** el "paso 1" (código de barras) tanto de
`ProductosServiceImpl.findNombreOrCodigoBarra` como de
`VarianteServiceImpl.buscarPorCodigoBarrasPaginado` usaba coincidencia **exacta**
(`= :codigoBarras`) en vez de `LIKE %texto%`. Escribir "glpd" nunca iba a encontrar "GLPD-066"
porque no son iguales, solo uno contiene al otro. El filtro admin "con stock" nunca tuvo este
bug (usa una query distinta, siempre fue `LIKE`) — por eso una variante con stock real aparecía
ahí pero no en el buscador normal ni en el buscador de variantes de "Gestión Promociones" (que
reutiliza `/variantes/v1/buscar`).

**Fix del back:** paso 1 (código) ahora usa `LIKE %texto%`, igual que el paso 3 (nombre) y que
los filtros admin. No cambia el contrato (mismos endpoints, mismo shape) — cambia el
comportamiento: estos 2 endpoints ahora pueden regresar **más de un resultado** por código de
barras cuando antes solo podían regresar 0 o exactamente 1.

**Revisado en el front (sin cambios necesarios):** ningún componente que llama
`getDataNombreCodigoBarra()` o `/variantes/v1/buscar` asume "si encontró por código, es un solo
resultado" — todos pintan una lista/grid paginada normal (`all.component.ts`, `busca.component.ts`,
`buscar.component.ts`, `agregar.component.ts`, `update-variante.component.ts`,
`gestion-promociones.component.ts`, `add-venta.component.ts`), así que el cambio de "0 o 1" a
"0 o N" no rompe nada existente.

**⚠️ Antes de volver a probar:** estos buscadores están cacheados en el back (`@Cacheable`). Si
se buscó "glpd" antes del fix del back, puede seguir devolviendo "sin resultados" hasta limpiar
la caché — usar el botón "🗑️ Limpiar caché" en `/admin/cache`, o `DELETE /v1/admin/cache`.

**Verificado con `ng build --configuration=development` sin errores** (no hubo cambios de código
front en esta sección, solo el hallazgo documentado).

---

## FIX LOGIN — NO REDIRIGÍA COMO USUARIO NORMAL + MODAL DE CAMBIO DE CONTRASEÑA MEZCLADO ENTRE SESIONES (2026-07-08)

**Síntoma 1:** al iniciar sesión con un usuario normal (no admin), no pasaba nada — se quedaba
en `/login`. Al recargar la página manualmente, ahí sí redirigía a `/variantes/buscar`.

**Causa raíz:** `AdminGuardGuard` y `AuthGuard` redirigían con el patrón
`this.router.navigate([...]); return false;` **desde dentro del propio guard**. Cuando este
guard se dispara como consecuencia de OTRA navegación ya en curso (la que lanza
`login-form.component.ts` con `this.router.navigate(['/productos/buscar'])` justo después del
login), llamar a `.navigate()` de nuevo desde el guard entra en conflicto con esa navegación
que ya está en vuelo y la redirección se pierde — patrón conocido de Angular, poco confiable.
Al recargar la página no hay navegación "en curso" compitiendo (el token ya se hidrata antes
vía `APP_INITIALIZER`/`bootstrapAuth` en `app.module.ts`), por eso ahí sí funcionaba.

**Fix:** ambos guards ahora devuelven un `UrlTree` (`this.router.parseUrl(...)`) en vez de
llamar `.navigate()` + `return false`. Es el patrón recomendado por Angular para redirecciones
desde guards — le dice al Router "redirige ESTA navegación" en lugar de disparar una segunda
navegación en paralelo.

**Síntoma 2 (relacionado, mismo hallazgo en vivo):** con un usuario cuya contraseña había sido
reseteada por un admin (`debeCambiarPassword: true`), el login "no reaccionaba" (síntoma 1).
El usuario, sin recargar, sobrescribió los campos del formulario con credenciales de admin y
volvió a dar "Entrar" — el segundo intento sí entró, pero mostrando el modal de cambio de
contraseña **del usuario normal** encima de la sesión de admin ya cargada.

**Causa raíz:** el botón "Entrar" solo se deshabilita si el formulario es inválido
(`[disabled]="loginForm.invalid"`) — nada bloqueaba un segundo envío mientras el primer
`POST /v1/auth/login` (o el flujo de `forzarCambioPassword()` que dispara) seguía sin resolver.
Se pudieron disparar dos `onLogin()` superpuestos con credenciales distintas, y el Swal del
primer intento (usuario normal, closure con SU contraseña) quedó abierto en el DOM por encima
de la sesión de admin que sí navegó.

**Fix:** nuevo campo `cargando` en `LoginFormComponent`. Se pone en `true` al entrar a
`onLogin()` (con guard de re-entrada `if (this.cargando) return;`) y solo se libera en el
`next`/`error` terminal — si `debeCambiarPassword` es `true`, sigue en `true` hasta que el
Swal de `forzarCambioPassword()` se resuelve (`.then()`). El botón usa
`[disabled]="loginForm.invalid || cargando"` — mismo patrón de guard de doble-submit ya usado
en el resto del proyecto (sin spinner local, solo `[disabled]`, según la regla de
"ELIMINACIÓN DE SPINNERS LOCALES").

**Archivos modificados:**
- `src/app/guard/admin-guard.guard.ts` → `canActivate(): boolean | UrlTree`, todas las
  redirecciones devuelven `this.router.parseUrl(...)`
- `src/app/auth.guard.ts` → mismo cambio
- `src/app/login/login-form/login-form.component.ts` → campo `cargando`, guard de re-entrada
  en `onLogin()`, se libera en los 3 puntos de salida (`next` sin `debeCambiar`, `next` sin
  token, `error`, y `.then()` de `forzarCambioPassword`)
- `src/app/login/login-form/login-form.component.html` → botón "Entrar"
  `[disabled]="loginForm.invalid || cargando"`

**Verificado con `ng build --configuration=development` sin errores.**

**⚠️ ACTUALIZACIÓN — el fix de arriba era necesario pero NO era la causa completa (mismo día,
después de probar en vivo):** con Pedro (usuario cuya cuenta seguía con `debeCambiarPassword:
true` de una prueba anterior), el login seguía sin mostrar ningún cambio en pantalla — ni el
modal de cambio de contraseña, ni redirección, ni error. Se comprobó con
`document.querySelectorAll('.swal2-container').length` (→ `1`) que el modal **sí se estaba
creando** correctamente, pero era invisible: `.split-page` (el wrapper de toda la pantalla de
login) tiene `z-index: 1100`, más alto que el `z-index: 1060` por defecto de SweetAlert2 — el
login tapaba su propio modal. Causa raíz completa y fix (global, no solo login) documentados en
**[[L-G2]]** ("LECCIONES APRENDIDAS — GLOBALES"). Este bug es el que en realidad explicaba el
síntoma 2 de arriba (el modal del usuario normal "reapareciendo" mezclado con la sesión admin
no era una condición de carrera activa — era el mismo Swal invisible que había quedado abierto
todo el tiempo, tapado, hasta que algo con menor z-index dejaba de estar encima).

**⚠️ SEGUNDA ACTUALIZACIÓN — el modal ya se veía, pero le faltaba el checklist de requisitos
(mismo día):** una vez visible, el modal de `forzarCambioPassword()` solo tenía 2 inputs planos
con un placeholder de texto — a diferencia del formulario de registro/edición de usuario
(`add-usuarios.component.html`), que muestra un checklist en vivo (✓/○ por cada regla: mínimo 8
caracteres, mayúscula, minúscula, número, carácter especial) + una barra de fortaleza. Además,
`preConfirm` solo validaba longitud ≥ 8 y que coincidieran — **no** las mismas reglas que exige
`passwordFuerte` (`src/app/validador/validador.ts`), dejando pasar al backend contraseñas que
igual iban a ser rechazadas ahí, sin que el usuario supiera por qué hasta el rechazo.

**Fix:** el `html` del Swal ahora incluye el mismo checklist (con un `<style>` embebido en el
propio string del modal, ya que los estilos de un componente Angular NO llegan al DOM que
SweetAlert2 inyecta directo en `document.body` — mismo motivo por el que otros Swal del proyecto
como `mostrarSwalCambioCorreo` ya usan estilos inline). Un listener `input` agregado en
`didOpen` recalcula los 5 requisitos en cada tecleo y actualiza clases/ícono/barra — mismas
reglas exactas que `passwordFuerte`, extraídas a un método privado `cumpleRequisitos()` para no
duplicar los 4 regex sueltos. `preConfirm` ahora llama `cumpleRequisitos()` en vez de solo
chequear longitud, así el front rechaza una contraseña débil ANTES de mandarla al backend.

**Archivos modificados (ambas actualizaciones de esta sesión):**
- `src/styles.scss` → regla global `.swal2-container { z-index: 20000 !important; }`
- `src/app/login/login-form/login-form.component.ts` → `forzarCambioPassword()` reescrito con
  checklist + barra de fortaleza + `didOpen` + `cumpleRequisitos()`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX PROMOCIONES — BOTÓN "AGREGAR" ILEGIBLE EN DISABLED + BUG DE DISPONIBILIDAD REPORTADO AL BACK (2026-07-13)

**Síntoma 1 (front, corregido):** en `/promociones`, el botón "🛒 Agregar" deshabilitado no se
veía en modo claro — parecía "sin letras". Causa: `.pm-btn:disabled` usaba `opacity: .45`, que
desvanece fondo Y texto blanco casi hasta el blanco puro sobre la card blanca del modo claro.

**Fix:** `.pm-btn:disabled` ahora usa colores explícitos en vez de `opacity` —
`background: var(--card-border)`, `color: var(--app-text-muted)` — legible en ambos modos.

**Síntoma 2 (no era bug — confirmado con curl a QA):** la promoción "ropa" (id 1) aparecía como
"❌ Sin disponibilidad" aunque el producto "Mochila Prada" mostraba stock 5. Diagnóstico con
`GET /variantes/v1/porProducto/326`: el producto tiene 7 variantes (mismo `codigoBarras`, talla y
color — confirmado con el usuario que esto es diseño esperado, un producto puede tener varias
variantes), con el stock repartido entre ellas (0,1,1,0,1,1,1 = 5). La promo apuntaba a
`varianteId 277` y `117` — justo las dos que tienen `stock: 0` de las 7. `instanciasDisponibles = 0`
es matemáticamente correcto para esa combinación; no hay nada que corregir en el back. El problema
fue de UX al armar la promo: variantes hermanas indistinguibles en el buscador (mismo
nombre/talla/color) hacían fácil elegir por accidente una sin stock. Detalle completo en
`PROMOCIONES.md`, sección 6.

**Mitigación de front aplicada (2026-07-13):** en "Gestión Promociones", el buscador de variantes
del formulario ahora muestra **stock** e **ID** por resultado (antes solo nombre/talla/color/precio
— indistinguibles entre duplicados) + aviso cuando hay resultados que se ven idénticos, para que el
admin no vuelva a elegir por accidente una variante-fantasma con 0 stock al armar un combo.

**Extra (2026-07-13):** en el modal "Ver detalle" de `/promociones` (catálogo cliente), cada pieza
ahora muestra `ID #{varianteId}` cuando el usuario logueado es ADMIN, para poder ir a revisar el
stock real de esa variante exacta. Se dejó preparado también `codigoBarras` en el modelo, pero
**el back todavía no lo manda** en `GET /v1/promociones/activas` — por ahora cae en el fallback
"código de barras no disponible aún" (ver `PROMOCIONES.md` para el detalle de qué falta agregar).

**Archivos modificados:**
- `src/app/promociones/promociones.component.scss` → `.pm-btn:disabled`, `.pm-modal__pieza-admin`
- `src/app/promociones/promociones.component.ts` → `isAdminUser` vía `AuthService.userRoles$`
- `src/app/promociones/promociones.component.html` → línea admin-only con ID/código de barras en el modal
- `src/app/promociones/models/promocion.model.ts` → `IPromocionDetalle.codigoBarras?` (pendiente del back)
- `src/app/admin/promociones/gestion-promociones.component.html` → dropdown con stock/ID + aviso
- `src/app/admin/promociones/gestion-promociones.component.scss` → `.gp-dropdown__stock`, `.gp-dropdown__id`, `.gp-dropdown__item--sinstock`, `.gp-hint-duplicados`
- `PROMOCIONES.md` → sección 6 (causa raíz confirmada — no era bug de back) y 7 (fix de contraste)

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX USUARIOS/MI-PERFIL — CORREO PENDIENTE VIA GET ENDPOINT + BOTÓN REENVIAR (2026-07-08)

> Eliminación total de `sessionStorage`/`localStorage` para persistir el estado de cambio de correo
> pendiente. Reemplazado por consulta directa al backend, que ya guardaba ese estado en BD.

### Problema resuelto

**Bug de user-bleeding con sessionStorage:** la clave `cambio_correo_self` no distinguía usuario.
Si el usuario A pedía un cambio de correo y cerraba sesión sin confirmar, el usuario B que iniciaba
sesión en la misma pestaña veía el banner con el correo pendiente de A. Mismo riesgo en la pantalla
admin de edición de usuario (clave `cambio_correo_admin_{id}` era más segura pero seguía usando
sessionStorage sin necesidad).

**Refresh de página perdía el estado:** si el usuario cerraba el modal de verificación de código y
refrescaba la página antes de que los 15 min expiraran, el front olvidaba que había un código vigente.

### Nuevos endpoints conectados

| Método | URL | Quién lo llama |
|---|---|---|
| `GET` | `/v1/auth/cambio-correo-pendiente` | `mi-perfil` al cargar (`ngOnInit`) |
| `GET` | `/v1/usuarios/{id}/cambio-correo-pendiente` | `add-usuarios` al cargar en modo edición |

**Response:** `{ data: { pendiente: boolean, correoPendiente: string\|null, expiraEn: string\|null } }`
Si `pendiente: true` → mostrar banner con `correoPendiente`; si `false` → no mostrar nada.

### Botón "Reenviar código"

Cuando el correo no llega, el usuario puede reenviar sin tener que cancelar y volver a editar el
campo. Cooldown de 60s para evitar spam.

- Campos nuevos: `cooldownReenvio = 0`, `private cooldownTimer`
- Método `reenviarCodigo()` / `reenviarCodigoCambioCorreo()`: llama `solicitarCambioCorreo()` /
  `solicitarCambioCorreoAdmin()` y arranca el countdown
- `iniciarCooldown()`: setInterval de 1s decrementa hasta 0
- `ngOnDestroy()`: limpia el timer en ambos componentes

**Nota back:** si ya hay un código vigente para ese mismo correo nuevo, el back **no reenvía uno
nuevo** — reutiliza el existente y responde `data: "Ya tienes un codigo vigente enviado a ese
correo, revisa tu bandeja"`. El front lo trata igual que el envío normal (muestra el modal del
código de todas formas). Esto evita que múltiples clics en "Reenviar" generen códigos que
invalidan al anterior.

### Archivos modificados

| Archivo | Qué cambió |
|---|---|
| `src/app/login/acceder.service.ts` | + `cambioCorreoPendiente()` → `GET /v1/auth/cambio-correo-pendiente` |
| `src/app/shared/usuario.service.ts` | + `cambioCorreoPendienteAdmin(id)` → `GET /v1/usuarios/{id}/cambio-correo-pendiente` |
| `src/app/clietes/mi-perfil/mi-perfil.component.ts` | Elimina `SK_SELF` y todo `sessionStorage.*`; `ngOnInit` llama `verificarCambioCorreoPendiente()`; + `reenviarCodigo()` con cooldown; + `ngOnDestroy` |
| `src/app/clietes/mi-perfil/mi-perfil.component.html` | + botón `mp-btn--reenviar` con contador en `mp-codigo-pendiente` |
| `src/app/clietes/mi-perfil/mi-perfil.component.scss` | + `.mp-btn--reenviar` light + dark mode |
| `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.ts` | Elimina `skAdmin()` y todo `sessionStorage.*`; `ngOnInit` llama `cambioCorreoPendienteAdmin(id)`; + `reenviarCodigoCambioCorreo()` con cooldown; + `ngOnDestroy` |
| `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.html` | + botón `au-btn-reenviar` con contador en `au-codigo-pendiente` |
| `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.scss` | + `.au-btn-reenviar` light + dark mode |

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX USUARIOS/ADD-USUARIOS — CAMPO DE CORREO NO DEBE MOSTRAR EL PENDIENTE SIN VERIFICAR (2026-07-08)

> Reporte en vivo (QA): admin entra a `/usuarios/buscar` → selecciona a Pedro (que ya tenía un
> código de cambio de correo pendiente, enviado antes de recargar la página) → el botón
> "Ingresar código" **no aparecía** — solo aparecía si el admin volvía a editar el campo de
> correo (disparando `onEmailBlur()` de nuevo).

### Diagnóstico — esto NO era un bug de código

El chequeo de "¿hay un cambio de correo pendiente?" al abrir la pantalla de edición
(`ngOnInit()` → `usuario.cambioCorreoPendienteAdmin(id)` → si `pendiente:true` pone
`codigoPendiente = true` y el botón "Ingresar código" aparece) **ya existía y funcionaba
correctamente** — se implementó en el mismo commit de la sección anterior
(`b7b5881`, 2026-07-08), y ese commit ya estaba empujado a `origin/qa` en el momento del reporte
(confirmado con `git branch -r --contains b7b5881` → `origin/dev`, `origin/qa`).

**Conclusión:** lo que el admin vio en `qa.shop.novedades-jade.com.mx` era casi seguro un
**bundle desactualizado** — el código ya estaba en la rama `qa` pero el pipeline de CI/CD hacia
el servidor QA es conocido por no dispararse solo (ver sección "CI/CD — ESTADO Y CONFIGURACIÓN
DEL PIPELINE QA", pendiente sin resolver desde 2026-06-18). Mismo patrón que la Lección #9 del
módulo chat: *"cuando el servidor QA no refleja los cambios del front, el problema casi siempre
es que el bundle no se ha reconstruido — no que el código esté mal."* Antes de asumir que hay
que tocar código, verificar con el admin: ¿el server QA ya corrió el `kubectl rollout restart`
manual después del último push a `qa`? Si no, ese es el primer paso, no una nueva corrección.

### Hallazgo real (sí era un bug) — el campo de correo mostraba el valor SIN VERIFICAR

Al revisar el código para confirmar el diagnóstico de arriba, sí apareció un problema de diseño
real: cuando había un cambio de correo pendiente, el campo del formulario **mostraba el correo
NUEVO (sin verificar)** como si ya fuera el correo real guardado — tanto al detectar un pendiente
existente en `ngOnInit()` (`this.formRegistro.get('email')?.setValue(data.correoPendiente)`)
como justo después de solicitar un cambio nuevo en `onEmailBlur()`. Esto es engañoso (el campo
aparenta tener ya guardado un correo que en realidad nadie confirmó) y frágil a futuro: si algún
día se agrega un botón de "Guardar cambios" que envíe el valor del campo `email` del formulario,
se guardaría el correo sin verificar saltándose todo el flujo de confirmación por código. Hoy no
pasa (el único guardado disponible para admin, "💾 Guardar permisos", usa `this.updateUser.email`
— el valor original — no el del form), pero es una trampa fácil de pisar después.

**Fix:** el campo de correo ahora **siempre** muestra el correo actual/real (`emailOriginal`) —
nunca el pendiente sin verificar. El banner "Se envió un código a **X**..." (ya existente) es la
única fuente visual de "a qué correo va a cambiar". Además, el campo se vuelve `readonly`
mientras `codigoPendiente` es `true` (mismo patrón visual que el campo `userName` en modo
edición admin) — evita que el admin escriba un tercer correo encima de una solicitud sin
resolver sin antes darle "Cancelar cambio" explícitamente.

**Archivos modificados:**
- `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.ts` → `ngOnInit()` ya no
  hace `setValue(data.correoPendiente)`; `onEmailBlur()` revierte el campo a `emailOriginal`
  justo después de solicitar el cambio
- `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.html` → campo de correo
  `[attr.readonly]`/`[class.field-input--readonly]` cuando `codigoPendiente` es `true`

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX PROMOCIONES — EL BUSCADOR DE VARIANTES SOLO MUESTRA LAS QUE TIENEN STOCK (2026-07-16)

**Cierra definitivamente el bug de la promo "ropa"** documentado en "FIX PROMOCIONES — BOTÓN
'AGREGAR' ILEGIBLE EN DISABLED…" (2026-07-13) y en `PROMOCIONES.md` sección 6.

**Contexto:** al armar un combo, el buscador usaba `VarianteService.buscar()` — el buscador
general, sin filtro de stock. Mostraba TODAS las variantes, incluidas las de 0 piezas. El fix
de julio solo agregó señalización visual (stock, `#ID`, atenuado, aviso de duplicados) pero
**seguía permitiendo seleccionar una variante sin stock** → el combo nacía con
`instanciasDisponibles = 0` y se veía "❌ Sin disponibilidad" en el catálogo, sin que el admin
entendiera por qué. Fue exactamente lo que pasó con "ropa" (id 1): de 7 variantes hermanas
indistinguibles del mismo producto, se eligieron las 2 que tenían `stock: 0`.

**Criterio de negocio (definido por el usuario):** al **armar** la promoción solo deben
aparecer variantes con stock — eliges sobre lo que existe hoy. Que el stock se agote después
NO es problema de esta pantalla: el back recalcula `instanciasDisponibles` con el stock vivo
(la promo se muestra sola como "Sin disponibilidad" en el catálogo) y **la validación real de
stock ocurre al agregar a la venta / cobrar**. Por eso no hace falta ningún filtro extra ni
revalidación aquí.

**Fix:** `buscarVariante()` cambia de `buscar({ termino })` a
`adminFiltrar({ nombreOCodigo: termino, conStock: true }, 1, 8)`. **No requiere backend nuevo** —
`adminFiltrar` ya existía (ver "FEAT F-14") y combina `nombreOCodigo` + `conStock` con AND,
devolviendo el mismo `IVarianteResumenPaginable`.

Cambios de UI derivados:
- Se eliminó el estado "❌ sin stock" del dropdown y sus estilos (`--sinstock`, `--cero`) —
  código muerto: ya nunca llega una variante con 0.
- Nuevo aviso `.gp-hint-sinresultados` cuando la búsqueda no arroja nada: aclara que **solo se
  listan variantes con stock**, para que no parezca que el producto no existe.
- Se conservan el stock por resultado, el `#ID` y el aviso de duplicados — siguen siendo útiles
  para distinguir variantes hermanas con el stock repartido.
- `buscarVariante()` ahora captura `err?.error?.mensaje` en un Swal (antes tragaba el error en
  silencio — mismo patrón de la Lección #1 del módulo rifas).

**Archivos modificados:**
- `src/app/admin/promociones/gestion-promociones.component.ts` → `buscarVariante()`
- `src/app/admin/promociones/gestion-promociones.component.html` → dropdown sin estado
  "sin stock" + `.gp-hint-sinresultados`
- `src/app/admin/promociones/gestion-promociones.component.scss` → limpia estilos muertos

**Verificado con `ng build --configuration=development` sin errores.** ⚠️ No se probó en vivo:
`/admin/promociones` requiere sesión de admin y backend corriendo.

---

## FIX VENTA DIRECTA — LAS PROMOS DEL CARRITO NO SE MOSTRABAN (2026-07-16)

**Síntoma reportado:** admin crea una promoción → la agrega al carrito → `/variantes/carrito` →
"💰 Cobrar ahora" → `/variantes/venta-directa` → **la promoción no aparece por ningún lado.**

**Causa raíz — el template nunca renderizó las promos.** El `.ts` estaba completo desde el
FEAT original (`promosCarrito` se pre-carga en `ngOnInit`, cuenta en `totalVenta`/`totalUnidades`,
`puedeCobrar` acepta solo-promos, `ejecutarVenta()` las envía), pero
`venta-directa.component.html` **solo usaba `tienePromos` para OCULTAR la sección de crédito** —
nunca hubo un `*ngFor` que las listara. Confirmado con
`git log -S "promosCarrito" -- venta-directa.component.html` → **cero commits**.

⚠️ **No fue una regresión: nunca se implementó.** El commit `287f9dd` ("ocultar apartado/
ir-pagando cuando hay promos en carrito") es el que introdujo `tienePromos` en ese HTML, pero
solo para el `*ngIf` del crédito. Es fácil confundirlo con "ya se había arreglado".

**Agravante — carrito con SOLO promos:** la condición del panel era
`*ngIf="lineas.length > 0; else ventaVacia"`. Si el carrito traía únicamente combos (sin
variantes sueltas), `lineas.length === 0` → se mostraba el estado vacío ("Agrega variantes desde
el buscador") **y ni siquiera se pintaban los totales**, mientras el botón Cobrar sí estaba
habilitado (porque `puedeCobrar` usa `lineas.length > 0 || tienePromos`). Pantalla vacía que sí
cobra.

**Fix:**
- Condición del panel → `*ngIf="lineas.length > 0 || tienePromos; else ventaVacia"`.
- Nueva sección `.vd-promo` que lista cada combo (descripción, `× N combo(s)`, el desglose de
  piezas y el subtotal), destacada con `--app-accent` para distinguirla de una variante suelta.
- Nuevo `quitarPromo(i)` en el `.ts` — hace `splice` solo del array local, **igual que
  `quitarLinea()`**: el carrito real se limpia hasta el final en `limpiarTodo()` si
  `cargadoDesdeCarrito`.

**Revisado y descartado (no era bug):** `ngOnInit` lee `this.isAdminUser` de forma síncrona justo
después de suscribirse a `authService.userRoles$`, lo que parecía una condición de carrera —
pero `userRoles` es un `BehaviorSubject`, así que emite síncronamente al suscribir y el flag ya
está listo. No tocar.

**Archivos modificados:**
- `src/app/variante/venta-directa/venta-directa.component.html` → condición del panel + sección de promos
- `src/app/variante/venta-directa/venta-directa.component.ts` → `quitarPromo()`
- `src/app/variante/venta-directa/venta-directa.component.scss` → `.vd-promo`

**Verificado con `ng build` sin errores.** ⚠️ No probado en vivo (requiere backend, sesión admin
y una promo con stock).

---

## FIX FILTROS ADMIN — 4 COLUMNAS EN PC, 1 COLUMNA EN MÓVIL (2026-07-21)

**Síntoma:** tras el fix anterior (min-width:0 + wrap en móvil), los 8 filtros admin
(`productos/buscar` y `variantes/buscar`) quedaban en **2 columnas siempre** — en PC se veían
4 filas muy estiradas y separadas en vez de agruparse.

**Fix:**
- **PC (por defecto, `.pl-filtros`/`.vb-filtros`):** `grid-template-columns: repeat(2, 1fr)` →
  `repeat(4, 1fr)`. Con los 8 filtros (con/sin stock, con/sin imágenes, habilitados/no
  habilitados, código generado/real) quedan exactas **2 filas de 4**.
- **Móvil (`@media max-width: 576px`):** `repeat(2, 1fr)` → `1fr` (una sola columna) — cada
  filtro ocupa toda la fila, texto alineado a la izquierda (`text-align: left`,
  `justify-content: flex-start`) en vez de centrado, como una lista. Ya no hace falta apretar
  el texto a 2 líneas dentro de una pill angosta — con el ancho completo el label cabe en una
  línea sin problema.

**Archivos modificados:**
- `src/app/productos/producto/all/all.component.scss` → `.pl-filtros` (base + media 576px)
- `src/app/variante/buscar/buscar.component.scss` → `.vb-filtros` (base + media 576px)

**Verificado con `ng build --configuration=development` sin errores.**

---

## FIX DOC — CAMBIOS_FRONT.md: SECCIONES 2026-07-21 FUERA DE ORDEN CRONOLÓGICO (2026-07-21)

**Síntoma:** dos secciones nuevas (`Fix habilitado` + `Nuevo codigoGenerado`, ambas 2026-07-21)
habían quedado insertadas **en medio** del documento, intercaladas entre contenido de 2026-07-07,
en vez de al final donde ya vivía el resto de "Carga rápida de imágenes" (2026-07-20) y sus 3
bugs corregidos (también 2026-07-21). No era duplicación literal (0 encabezados repetidos,
verificado con grep) — era desorden: alguien pegó el bloque nuevo a mitad del archivo en vez de
al final.

**Fix:** se movieron esas 2 secciones (antes en la línea ~5036) al final del documento, justo
después de los 3 "Bug corregido" de carga rápida de imágenes — mismo día, mismo tema (el filtro
`codigoGenerado` es directamente para encontrar los borradores de carga rápida). Sin pérdida de
contenido: mismo total de 6428 líneas, solo reordenado.

**Verificado:** `grep -c "^## "` antes y después da el mismo número de encabezados, ninguno
duplicado ni faltante.

---

## FIX PRODUCTOS/EDITAR — DUPLICABA EL PRODUCTO EN VEZ DE ACTUALIZARLO (2026-07-21)

**Síntoma reportado:** al editar un producto normal (no un borrador de carga rápida) y guardar,
en vez de actualizarlo se creaba un producto NUEVO con los datos editados — el producto original
se quedaba intacto, sin los cambios.

**Causa raíz (confirmada por el back en `CAMBIOS_FRONT.md`):** `AddComponent.guardar()` se usa
tanto para crear como para editar (`esActualizar` solo cambia el mensaje/navegación) y **siempre**
llama a `POST /v1/productos/save` — nunca a `PUT /v1/productos/update`. Pero además el back
confirmó que **ambos endpoints comparten la misma lógica interna** (`saveProductoLote()`): buscan
el producto a tocar **por código de barras exacto, nunca por `id`**. Si el código que se envía no
coincide con el guardado en BD, el backend concluye "esto es nuevo" y crea un producto duplicado.

**Bug concreto encontrado en el front que podía disparar esto:** `cargarProductoUpdate()` hace
un solo `patchValue()` con todos los campos, incluido `sinCodigoBarra`. Angular emite
`valueChanges` en **cada** `patchValue`, incluso si el valor no cambia. El listener de
`sinCodigoBarra` (`initCodigoBarra()`) generaba un código de barras **aleatorio nuevo** cada vez
que `sinCodigoBarra` quedaba en `true` — y eso pasaba automáticamente si el producto cargado no
traía código, sin que el admin tocara nada. Al guardar, ese código recién inventado nunca existe
en BD → producto duplicado garantizado para cualquier producto sin código de barras que se
edite.

**Fix aplicado — dos capas, `add.component.ts`:**
1. **Cerrar el mecanismo de auto-generación en carga:** nuevo flag `cargandoDesdeUpdate`, en
   `true` solo durante el `patchValue()` de `cargarProductoUpdate()`. El listener de
   `sinCodigoBarra` ya NO genera un código nuevo mientras ese flag está activo — sigue
   gestionando los validadores igual que antes (para que el form no quede en estado inválido),
   solo deja de inventar un código. La auto-generación real (toggle "Generar código automático")
   sigue funcionando igual cuando el admin lo activa a propósito.
2. **Guarda genérica antes de guardar (cubre cualquier otra causa, no solo la de arriba):** se
   captura `codigoBarrasOriginal` al cargar el producto para editar. En `guardar()`, si el código
   que se va a enviar es distinto al original, se muestra un Swal explicando el riesgo ("esto crea
   un producto duplicado, el original se queda igual") y pide confirmación explícita antes de
   llamar al backend. La lógica de armar el request y llamar `saveProducto()` se extrajo a
   `ejecutarGuardar()`, invocada directo si el código no cambió, o tras confirmar el Swal si sí
   cambió.
3. Se agregó `extraerCodigo()` — helper defensivo que lee el código de barras sea que llegue como
   string plano (lo que realmente manda la grilla, `IProductoDTO.codigoBarras: string`) o como
   objeto anidado (lo que declara el tipo `IProductoDTORec.codigoBarras: ICodigoBarra` — hay un
   mismatch de tipos entre ambos DTOs que el cast `as IProductoDTORec` en `UpdateComponent` no
   corrige en tiempo de ejecución). Evita quedar con `[object Object]` en el campo si algún día
   cambia la forma del DTO.

**Revisado — variantes NO tienen este riesgo:** `update-variante.component.ts` no usa
`save`/`update` por código de barras para nada — actualiza por `id` con un endpoint distinto.
Confirmado con grep, sin cambios necesarios ahí.

**Pendiente de fondo, es del backend:** mientras `/productos/save` y `/productos/update` sigan
matcheando por código de barras y no por `id`, el riesgo no desaparece del todo — la guarda del
front avisa y bloquea el caso obvio, pero no puede saber si el código en BD cambió por otra vía
mientras el admin tenía el formulario abierto. Ver nota completa en `CAMBIOS_FRONT.md`.

**Verificado con `ng build --configuration=development` sin errores.** ⚠️ No probado en vivo
contra el backend real — no se pudo reproducir el escenario exacto sin sesión de admin y datos
de prueba; la corrección se basa en el análisis del código y en lo que el back confirmó por
escrito.

---

## FIX CARGA RÁPIDA DE IMÁGENES — DELETE REAL + RECUPERACIÓN DE `EXITOSO` SIN COMPLETAR (2026-07-22)

> Respuesta del back a la "CONSULTA AL BACK" del 2026-07-21 (repo compartido
> `documentos_front_back_nodevedaades_jade/CAMBIOS_FRONT.md`, sección
> "✅ RESPUESTA DEL BACK a la consulta de arriba"). Cierra los 2 problemas reportados en vivo:
> el "✕" no borraba nada de verdad, y las tarjetas `EXITOSO` (listas para completar) se perdían
> de la vista al recargar o navegar fuera de `/carga-imagenes`.

### 1. `quitarTarjeta()` ahora borra de verdad, con confirmación

**Antes:** solo hacía `this.tarjetas = this.tarjetas.filter(...)` — sacaba la tarjeta de la
vista pero el producto+variante+imagen seguían vivos en la base con `estadoImagen: FALLIDO`. La
siguiente vez que se recargaba la pantalla, `GET /fallidas` la volvía a traer — "resucitaba".

**Ahora:** llama al nuevo `DELETE /v1/carga-imagenes/{productoId}`
(`CargaImagenesService.descartar()`), que sí borra producto + variante + imagen (local + intenta
borrar también en el micro 9096, best-effort). Como pasó de ser una acción cosmética a una
permanente, se agregó un `Swal` de confirmación antes de llamar al endpoint. Si el back responde
`400` (el producto ya tiene código de barras real — protección para no borrar algo ya
completado), se muestra el mensaje del back en un Swal de error y la tarjeta se queda tal cual.

### 2. `ngOnInit()` ya no pierde los `EXITOSO` sin completar

**Antes:** solo llamaba `GET /fallidas` — únicamente traía los borradores con imagen `FALLIDO`.
Un borrador `EXITOSO` (imagen subida, esperando "Completar datos") solo vivía en el estado del
componente Angular; al salir de la pantalla o recargar, desaparecía de la vista aunque el
producto siguiera en la base, deshabilitado, con su imagen ya lista — exactamente el caso real
confirmado en QA que motivó la consulta al back.

**Ahora:** `ngOnInit()` llama a `cargarPendientes()`, que combina las dos llamadas que el back
confirmó que ya alcanzan (no hizo falta ningún endpoint nuevo para esto):
1. `ProductoService.adminFiltrar({ codigoGenerado: true, habilitado: false }, 1, 100)` — trae
   TODOS los productos que siguen siendo borrador de carga rápida, sin importar el estado de su
   imagen.
2. Con los `idProducto` de esa respuesta, `CargaImagenesService.estado(ids)` — clasifica cada uno
   por `estadoImagen` (`PENDIENTE`/`EXITOSO`/`FALLIDO`) y arranca el polling si alguno sigue
   `PENDIENTE`.

`CargaImagenesService.fallidas()` se eliminó del servicio — quedó sin ningún componente que lo
llamara (confirmado con grep) y el back recomendó explícitamente dejar de usarlo a favor del
combo de arriba.

**Archivos modificados:**
- `src/app/carga-imagenes/service/carga-imagenes.service.ts` → quita `fallidas()`, agrega
  `descartar(productoId)` (`DELETE`)
- `src/app/carga-imagenes/carga-imagenes.component.ts` → inyecta `ProductoService`;
  `ngOnInit()` → `cargarPendientes()` (combo `adminFiltrar` + `estado`); `quitarTarjeta()` con
  `Swal` de confirmación + llamada real al backend

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo — requiere sesión de admin y borradores reales en el ambiente donde se
pruebe. Pendiente: sincronizar esta respuesta del back hacia el `CAMBIOS_FRONT.md` de este
proyecto cuando el usuario confirme que ya se terminó la ronda de revisión (ver regla de
sincronización más arriba).

---

## FIX MIS-PEDIDOS — COBRAR CRÉDITO REDIRIGE A ABONO + HISTORIAL DE PAGOS EN DETALLE (2026-07-22)

> De la ronda de revisión de `/pedidos` y `/pedidos/mis-pedidos` documentada en el repo compartido
> (`documentos_front_back_nodevedaades_jade/CAMBIOS_FRONT.md`, sección "❓ CONSULTA AL BACK —
> mis-pedidos..."). Estos 2 puntos no dependían del back — se implementaron directo; los otros 3
> (cancelar sin afectar rifa, cliente sin registro duplicado, detalle vacío sin imagen) siguen
> pendientes de respuesta del back.

### 1. "Cobrar" en un pedido APARTADO/FIADO ya no manda el 404 de "se liquida por abonos"

**Síntoma reportado:** el botón "Cobrar" de la card en `mis-pedidos` abría el diálogo de
"Confirmar cobro" para CUALQUIER pedido, sin importar su tipo. Al confirmar un pedido FIADO, el
back rechazaba con `PUT /v1/pedidos/confirmar/{id}` → 404
`"Los pedidos de tipo FIADO se liquidan mediante abonos, no por esta vía"`.

**Causa:** `cobrarAdmin()` nunca revisaba `item.pedido.tipoPedido` antes de abrir el diálogo — ese
diálogo (dropdown de forma de pago + terminal MP) es exclusivamente para ventas `NORMAL`.

**Fix:** `cobrarAdmin()` ahora revisa el tipo primero. Si es `APARTADO`/`FIADO`, en vez de abrir el
diálogo muestra un Swal informativo ("Este pedido se cobra registrando un abono, no desde este
botón") con un botón "Ir al detalle para registrar abono" → llama `irDetalle(item)`, que ya
muestra `detalle-pedido` con su formulario de abono (`registrarAbono()`, mismo endpoint
`POST /v1/abonos/{pedidoId}` que usa `/abonos`). Ningún endpoint nuevo — es el mismo flujo que ya
existía, solo se dejó de esconder detrás de un botón que no aplicaba.

### 2. Historial de pagos visible en el Detalle del pedido (crédito)

**Antes:** `detalle-pedido` solo tenía el formulario para registrar un abono NUEVO — no había
forma de ver los pagos que ya se habían hecho sin ir a `/abonos` a buscar el pedido.

**Fix:** se agregó una sección "📋 Pagos registrados" arriba del formulario, dentro de
`.dp-abono-wrap` (visible solo si `esCredito` y hay al menos un abono). **No hizo falta ninguna
llamada nueva** — `PedidoDetalleResponse.abonos?: AbonoDetalleItem[]`
(`GET /v1/pedidos/{id}/detalle`, ya usado por esta pantalla) ya traía el arreglo completo de
abonos, solo no se estaba pintando.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `cobrarAdmin()`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → sección
  `.dp-abono-historial` dentro de `.dp-abono-wrap`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.scss` → `.dp-abono-historial` +
  variantes

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo.

---

## FIX — "COBRAR" CRÉDITO MANDA A `/ABONOS` (NO AL DETALLE) + "FIADO" → "IR PAGANDO" EN /ABONOS + TICKET SOLO CON PAGO (2026-07-22)

> Reportado en vivo tras probar el fix anterior de "Cobrar crédito redirige a abono": el redirect
> a `detalle-pedido` no era lo que se pedía — se esperaba ir directo a **Créditos / Abonos**
> (`/abonos`), a la card exacta. Además `/abonos` seguía diciendo "Fiado" en 3 lugares (la
> renombrada a "Ir pagando" de julio solo tocó `venta-variante`, no `abonos.component.html`), y
> se pidió que imprimir/enviar ticket no esté disponible hasta que el pedido tenga algún pago.

### 1. "Cobrar" en `mis-pedidos` ahora manda a `/abonos?pedidoId=N`, no al detalle

`cobrarAdmin()` en `mis-pedidos.component.ts`: el botón "Ir a Créditos / Abonos" del Swal ahora
navega con `router.navigate(['/abonos'], { queryParams: { pedidoId } })` en vez de
`irDetalle(item)`.

**`AbonosComponent`** lee ese query param una sola vez al iniciar (`route.queryParams.pipe(take(1))`)
y se lo pasa a `cargarCuenta(pedidoIdAbrir)`: en cuanto llega la lista de `estadoCuenta`, busca el
pedido por `pedidoId` y llama `abrirModal()` automáticamente — el admin llega y ya tiene el
formulario de abono abierto, sin tener que buscar la card a mano. Si el pedido no aparece ahí
(ya liquidado o cancelado), muestra un aviso en vez de fallar en silencio.

### 2. "Fiado" → "Ir pagando" en `/abonos` (se había quedado fuera del rename de julio)

3 badges (`ec.tipoPedido`/`p.tipoPedido`/`c.tipoPedido` === 'FIADO') decían "🤝 Fiado" — ahora
dicen "💳 Ir pagando" (mismo ícono que ya se usa en `mis-pedidos`/`detalle-pedido`). El subtítulo
del header ("Gestión de apartados y fiados") y el título del Swal de cancelar
("¿Cancelar el fiado de X?") también se corrigieron. Las clases CSS (`ab-badge--fiado`,
variable `esFiado`) se dejaron igual — son identificadores internos, no texto visible.

### 3. Imprimir/enviar ticket ya no se puede antes de que haya algún pago

**Antes:** en `mis-pedidos` y `detalle-pedido`, los botones 🖨️/📧 estaban siempre habilitados,
sin importar si el pedido normal seguía "Pendiente" (nadie ha cobrado/recogido) o si un crédito
todavía no tenía ni un abono.

**`detalle-pedido`** (tiene el detalle completo cargado, `this.detalle.abonos` incluido): nuevo
getter `puedeGenerarTicket` — para NORMAL exige `estado_pedido === 'Entregado'`; para crédito
exige `estadoPedido === 'PAGADO'` **o** al menos un abono en `detalle.abonos`. Los 2 botones usan
`[disabled]="!puedeGenerarTicket"` + `title` explicando por qué.

**`mis-pedidos`** (la card de la lista NO trae info de abonos — solo `tipoPedido`/`estado_pedido`):
- Para NORMAL sí se puede pre-deshabilitar con lo que ya hay en la lista → `puedeGenerarTicket(item)`
  usa `estado_pedido === 'Entregado'`.
- Para crédito **no hay forma de saber si ya tiene abonos sin pedir el detalle** — se deja el botón
  habilitado, pero `imprimirTicketPedido()`/`enviarCorreoPedido()` ahora piden el detalle primero
  (ya lo hacían) y, antes de continuar, llaman `puedeImprimir(d)` — si el crédito no tiene ni un
  abono, corta con un aviso ("Todavía no hay ningún pago") en vez de generar el ticket.

**Limitación conocida (anotada en el repo compartido):** el botón de un crédito sin abonos se ve
igual de habilitado que uno con abonos en `mis-pedidos` — la protección real ocurre al hacer clic,
no antes. Para que se vea deshabilitado de entrada (como en `detalle-pedido`) haría falta que el
endpoint de lista incluya algo como `tienePagos`/`totalPagado` — se dejó como pregunta al back, no
bloqueante.

### 🔎 Investigado y no reproducido: "se agregó 2 veces Apartado"

Se revisó `mis-pedidos.component.html`, `.ts`, y `abonos.component.html`/`.ts` completos — un solo
badge `📦 Apartado` por card en cada pantalla, sin ningún `content:`/duplicado en el SCSS que lo
repita. No se encontró la causa en el código. Si se sigue viendo, hace falta una captura o decir
en qué pantalla exacta aparece duplicado — podría ser un problema de datos (el mismo pedido
llegando 2 veces en la respuesta del back, o un doble `push` por scroll) más que de plantilla.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `cobrarAdmin()` navega a `/abonos`;
  `puedeGenerarTicket()`, `puedeImprimir()`, guard en `imprimirTicketPedido()`/`enviarCorreoPedido()`
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.html` → `[disabled]`/`[title]` en los 2 botones
- `src/app/abonos/abonos.component.ts` → `ActivatedRoute`, `cargarCuenta(pedidoIdAbrir?)`, texto
  del Swal de cancelar
- `src/app/abonos/abonos.component.html` → "Ir pagando" en vez de "Fiado" (3 badges + subtítulo)
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → getter `puedeGenerarTicket`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → `[disabled]`/`[title]` en los
  2 botones

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo.

---

## FIX INFRA — NGINX SIN `Cache-Control` → EXPLICA TODOS LOS "NO SE VE EL CAMBIO EN QA" (2026-07-22)

> Causa raíz real, encontrada al investigar por qué "Cobrar" en un pedido APARTADO seguía
> mostrando el diálogo viejo en `qa.shop.novedades-jade.com.mx` aunque se verificó con evidencia
> que: (a) el código estaba bien y committeado en `dev`/`qa`, (b) el pipeline CI/CD había
> desplegado con éxito, y (c) el bundle real servido por el dominio (`647.fe48259a21561074.js`,
> descargado directo con `curl` y grepeado) SÍ contenía el texto nuevo ("registrando un abono",
> "Ir pagando", "Todavía no hay ningún pago"). Con el código, el deploy y el bundle en el
> servidor confirmados correctos, lo único que quedaba era el navegador — y ahí apareció el bug
> real, no en nuestro código.

**Causa raíz:** `default.conf` (nginx dentro del contenedor, copiado por el `Dockerfile` tanto
para `qa` como para `master`/producción — mismo archivo, un solo `server{}` sin distinción de
rutas) no mandaba **ningún** header `Cache-Control` — ni en `index.html` ni en los bundles
hasheados (`main.*.js`, `647.*.js`, etc.). Confirmado con `curl -D -` contra el dominio real: cero
líneas `Cache-Control` en la respuesta.

Sin ese header, el navegador aplica **cacheo heurístico** (RFC 7234) basado en `Last-Modified` —
Chrome/Firefox pueden decidir que `index.html` sigue "fresco" por horas **sin hacer ninguna
petición de red**, ni siquiera una condicional. Un F5 normal puede servir 100% desde el disco
local sin tocar el servidor — solo un hard-refresh (Ctrl+Shift+R) o "Disable cache" en DevTools
fuerza la revalidación. Esto explica, retroactivamente, **todas** las veces en el historial de
este proyecto que se reportó "ya subiste el cambio pero en QA no se ve" y la causa terminaba
siendo "hard refresh" — no era casualidad ni un capricho del navegador del usuario, era que el
servidor nunca le decía al navegador que dejara de confiar en su copia vieja.

**Fix — separar la política de caché por tipo de archivo:**
```nginx
location ~* \.(?:js|css|woff2?|ttf|otf|eot|svg|png|jpg|jpeg|gif|ico|webp)$ {
  try_files $uri =404;
  add_header Cache-Control "public, max-age=31536000, immutable";
}

location / {
  try_files $uri /index.html;
  add_header Cache-Control "no-cache, no-store, must-revalidate";
  add_header Pragma "no-cache";
}
```
- **Assets hasheados** (`main.<hash>.js`, `647.<hash>.js`, `styles.<hash>.css`, etc.) → caché
  agresivo de 1 año + `immutable`. Es seguro: Angular cambia el hash del nombre de archivo cada
  vez que el contenido cambia, así que un archivo con un nombre dado NUNCA cambia de contenido —
  cachearlo para siempre no tiene downside y acelera cargas repetidas.
- **`index.html`** (y cualquier ruta que caiga al fallback SPA, ej. `/pedidos/mis-pedidos`) →
  `no-cache, no-store, must-revalidate`. Es el único archivo que DEBE revisarse en cada carga,
  porque es el que apunta a los nombres de archivo hasheados — si se cachea, el navegador puede
  quedarse pidiendo bundles viejos indefinidamente aunque esos bundles viejos ya ni siquiera
  sigan en el servidor.

**Aplica a QA y a producción por igual** — un solo `default.conf`, un solo `Dockerfile` para
ambos workflows (`producto-actions-qa.yml` y `proyecto-front-actions.yml`).

**Regla a futuro:** si se vuelve a reportar "ya subí el cambio pero no se ve", el primer paso ya
NO es asumir hard-refresh del usuario — con este fix, index.html ya fuerza revalidación en cada
carga. Si el síntoma reaparece, sospechar primero de: CDN/proxy externo que sí cachee (Cloudflare
u otro, si se agrega en el futuro) antes que del navegador.

**Archivos modificados:**
- `default.conf` → 2 bloques `location` con `Cache-Control` diferenciado

**Verificación pendiente:** este cambio no pasa por `ng build` (es config de nginx, no de
Angular) — se valida en el próximo deploy revisando con `curl -D -` que las respuestas ya
incluyan `Cache-Control`. No requiere nada del backend.

**⚠️ PENDIENTE DE CONFIRMAR — desplegado pero el usuario sigue sin ver el cambio en su navegador
(2026-07-22, mismo día).** Confirmado con `curl -D -` en vivo que el servidor YA manda los
headers nuevos (`index.html` → `no-cache, no-store, must-revalidate`; `main.<hash>.js` →
`public, max-age=31536000, immutable`) — el deploy en sí está bien. Pero el usuario probó pedido
#89 después de esto y "sigue igual" (el diálogo viejo de cobro, sin el Swal de redirección a
`/abonos`).

**Explicación más probable:** el fix de `Cache-Control` evita que el problema se repita **hacia
adelante**, pero NO invalida retroactivamente lo que el navegador ya tenía guardado en caché
**antes** de que el header existiera — esa copia vieja de `index.html` fue guardada sin ninguna
instrucción de `Cache-Control` (el estado de antes del fix), así que el navegador la sigue
tratando como "fresca" por su propia cuenta (heurística) durante un rato más, sin saber que el
servidor ya cambió de política. Un solo hard-refresh (Ctrl+Shift+R) o probar en incógnito debería
saltarse esa copia vieja una vez — de ahí en adelante, con el header ya puesto, no debería volver
a pasar.

**No confirmado todavía si el usuario ya probó con hard-refresh/incógnito DESPUÉS de este deploy
específico** (sí lo había probado antes, contra el deploy anterior sin el fix de nginx). El
usuario decidió dejarlo reposar un tiempo antes de volver a probar, en vez de seguir
diagnosticando en el momento — retomar cuando lo pida.

**Si al reintentar con hard-refresh sigue sin verse:** ahí sí buscar otra causa (CDN externo,
Service Worker instalado en su navegador que Angular no debería tener pero conviene descartar
con `chrome://serviceworker-internals` o Application → Service Workers en DevTools, o que esté
probando contra una URL/pestaña distinta a la que cree).

**Más síntomas reportados el mismo día, misma sospecha (2026-07-22):** el usuario también
reporta que en el **detalle** del pedido sigue apareciendo "Apartado" dos veces, y que al pasar
el mouse sobre los íconos de imprimir ticket / enviar correo no aparece el tooltip de aviso
("Primero hay que cobrar/recoger el pedido..."). Revisado el código de nuevo
(`detalle-pedido.component.ts` líneas 52-79) — **la lógica ya está bien**: `estadoPedidoLabel`
devuelve "Por cobrar"/"Pagado" en vez del `estadoPedido` crudo cuando `esCredito`, y los botones
de imprimir/reenviar en `detalle-pedido.component.html` (líneas 25-34) ya tienen `[title]`
condicional con ese texto. No hay nada que arreglar en el código — es el mismo síntoma que
"Cobrar" no redirige: consistente con que sigue viendo la copia vieja cacheada por el navegador
de antes del fix de nginx. No se toca código de nuevo hasta que el usuario confirme si persiste
después de un hard-refresh real.

---

## FIX — ENCONTRADO EL "2 VECES APARTADO" (badge de tipo + badge de estado repetidos) (2026-07-22)

> Resuelve la sección de arriba "🔎 Investigado y no reproducido" — el usuario mandó el texto
> exacto que veía en `detalle-pedido`: `📦 Apartado` seguido, en la misma cabecera, de `APARTADO`
> en mayúsculas. Ahí estaba: no era un pedido duplicado, era el badge de tipo Y el badge de
> **estado** mostrando prácticamente lo mismo.

**Causa:** para pedidos a crédito, el back guarda `estado_pedido`/`estadoPedido` = `'APARTADO'` o
`'FIADO'` (el mismo valor que `tipoPedido`) hasta que se liquidan — recién ahí cambia a
`'PAGADO'`. El badge de **estado** (`detalle-header__estado` en detalle, `estado-badge` en la
card de `mis-pedidos`) simplemente interpolaba ese valor crudo — para un Apartado sin pagar,
mostraba literal "APARTADO" justo debajo/al lado del badge de **tipo** que ya dice "📦 Apartado".
Mismo bug en las dos pantallas.

**Fix:** para crédito, el badge de estado ya NO muestra el valor crudo — muestra el estado de
pago real: **"Por cobrar"** (aún no hay nada pagado) o **"Pagado"** (`estadoPedido === 'PAGADO'`).
NORMAL/Cancelado no cambian, siguen mostrando `estado_pedido` tal cual.

- `detalle-pedido.component.ts` → nuevo getter `estadoPedidoLabel`
- `mis-pedidos.component.ts` → nuevo método `estadoBadge(item)` (devuelve ícono + texto juntos,
  reemplaza el `[ngClass]` inline que tenía el HTML)

**Archivos modificados:**
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → `estadoPedidoLabel`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → usa `estadoPedidoLabel`
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `estadoBadge()`
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.html` → usa `estadoBadge(item)`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo.

---

## FIX — MOTIVO DE CANCELACIÓN: BOTONES EN VEZ DE RADIO/TEXTO LIBRE (2026-07-22)

> El usuario reportó que el motivo de cancelación en `/abonos` era un `<input>` de texto libre
> (opcional), mientras que en `mis-pedidos` era un `input:'radio'` nativo de SweetAlert2 (se ve
> como checklist feo) — pidió unificar ambas pantallas con la misma lista de motivos, pero sin
> que sea un radio/checkbox ni un `<select>` nativo — "algo más elegante".

**Fix:** nuevo util compartido `src/app/shared/motivo-cancelacion.util.ts` —
`motivoCancelacionSwalFragment()` genera un grupo de botones tipo "pill" (mismo lenguaje visual
que ya usa el proyecto para método de pago EFECTIVO/TRANSFERENCIA) para inyectar dentro de un
`Swal.fire({ html, didOpen, preConfirm })`. Usa variables CSS globales (`--app-accent`,
`--card-bg`, `--card-border`, `--app-accent-soft`) en vez de colores fijos — sí cascadean hasta
el DOM que SweetAlert2 inyecta en `document.body` (a diferencia de los estilos scoped de un
componente Angular), así que respeta dark/light automáticamente sin código extra.

**3 motivos, iguales en ambas pantallas:** "No se presentó" / "El cliente avisó" / "Error al
capturar (fue el admin, no el cliente)" — mismos valores literales `NO_SE_PRESENTO` /
`CLIENTE_AVISO` / `ERROR_ADMIN` que ya usaba `mis-pedidos`.

- `mis-pedidos.component.ts` → `cancelarPedido()` reemplaza `input:'radio'` + `inputOptions` por
  `motivoCancelacionSwalFragment()`. Mismo endpoint de siempre (`DELETE /v1/pedidos/delete/{id}
  ?motivo=...`), mismo comportamiento — solo cambió la UI.
- `abonos.component.ts` → `cancelarPedido()` reemplaza el `<input maxlength="30">` de texto libre
  por el mismo grupo de botones. **Cambio de comportamiento:** antes el motivo era opcional
  (podía dejarse vacío), ahora es una selección obligatoria de las 3 opciones — se perdió la
  posibilidad de escribir un motivo custom. Si se necesita, se puede agregar una 4ª opción "Otro"
  con texto libre condicional, pero no se hizo sin que el usuario lo pida.

**⚠️ Pendiente de confirmar con el back:** la nota de la Lección global sobre `motivo` (texto
libre, solo `TIMEOUT`/`NO_SE_PRESENTO` penalizan el score de rifa) se confirmó específicamente
para `DELETE /v1/pedidos/delete/{id}` (usado por `mis-pedidos`). El endpoint que usa `abonos`
(`PUT /v1/abonos/{pedidoId}/cancelar`) es **distinto** — no está confirmado si tiene la misma
semántica de scoring para `motivo`, o si siquiera usa ese campo para algo más que guardarlo como
texto. Anotado como pregunta en el repo compartido para que el back confirme.

**Archivos modificados:**
- `src/app/shared/motivo-cancelacion.util.ts` (nuevo)
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `cancelarPedido()`
- `src/app/abonos/abonos.component.ts` → `cancelarPedido()`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo — pendiente además del hard-refresh por el bug de caché de nginx.

---

## FIX — "COBRAR" EN CRÉDITO SEGUÍA ABRIENDO EL DIÁLOGO NORMAL Y ERROREABA (2026-07-22)

> Confirmado en vivo en QA (con hard-refresh, así que no era el bug de caché de nginx): al dar
> "Cobrar" en un pedido APARTADO/FIADO desde `/pedidos`, seguía abriendo el diálogo normal de
> forma de pago — al confirmar, el back lo rechazaba (`PUT /v1/pedidos/confirmar/{id}` no acepta
> crédito) y el Swal de "Ir a Créditos / Abonos" nunca aparecía. Verifiqué antes que el bundle
> desplegado en QA sí traía el código de la sección anterior ("Cobrar" crédito redirige a
> abonos) — el código estaba bien, el problema era de **datos**, no de deploy.

**Causa raíz:** `cobrarAdmin()` decide el redirect según `item.pedido.tipoPedido`, que viene de
la **lista** (`GET /v1/pedidos/buscarClientePedido`). Revisando `CAMBIOS_FRONT.md`, el spec
original del módulo de crédito (2026-06-27) solo confirma `tipoPedido` en la respuesta de
`POST /savePedido`, `POST /ventas/save` y los reportes de `/abonos/reporte/*` — **nunca** en
`buscarClientePedido`/`findPedido` (la lista que arma `mis-pedidos`). Lo más probable es que ese
endpoint nunca lo haya mandado, así que `item.pedido.tipoPedido` llega `undefined` para pedidos
de crédito y la condición `=== 'APARTADO' || === 'FIADO'` nunca se cumple.

**Fix — dos capas, sin esperar confirmación del back:**

1. **Chequeo real contra el detalle, no la lista.** `cobrarAdmin()` ya no confía ciegamente en
   `item.pedido.tipoPedido` — solo lo usa como atajo optimista (si YA viene con el valor
   correcto, evita una llamada extra). Si no, pide `GET /v1/pedidos/{id}/detalle` primero
   (mismo endpoint que ya usan de forma confiable `imprimirTicketPedido()`/
   `enviarCorreoPedido()` para lo mismo) y decide con `PedidoDetalleResponse.tipoPedido`, que sí
   está confirmado en el spec. Solo si ese detalle falla (error de red) cae al diálogo normal
   como antes — para no bloquear el cobro de un pedido NORMAL por un problema de conectividad.
   Se extrajeron `irACobrarCredito()` y `abrirDialogoCobroNormal()` como métodos separados,
   reutilizados por las dos rutas (atajo optimista y confirmación por detalle).

2. **Red de seguridad en `confirmarCobro()`.** Si aun así el back rechaza el cobro (`error`
   callback de `updateService()`), y el mensaje de error contiene "abono"/"apartado"/"fiado"
   (case-insensitive), en vez del error genérico se ofrece el mismo Swal de "Ir a Créditos /
   Abonos" — cubre cualquier caso donde ni el atajo ni el detalle lo hayan detectado a tiempo.
   El error genérico ahora también muestra el mensaje real del back (antes era texto fijo sin
   `err?.error?.mensaje`).

**Pendiente de verificar con el back:** confirmar si `GET /v1/pedidos/buscarClientePedido` (y
`findPedido`) realmente no manda `tipoPedido`, o si el campo llega con otro nombre/formato — el
fix de arriba hace que el front funcione correctamente de cualquier forma, pero si el back lo
agrega ahí también se ahorra la llamada extra a `/detalle` en el caso más común.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `cobrarAdmin()` reescrito,
  `irACobrarCredito()`, `abrirDialogoCobroNormal()`, `confirmarCobro()` con fallback

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX + FEAT — TOTAL DESACTUALIZADO EN DETALLE + DATOS DE ENTREGA (nombreReceptor/dirección/fecha) (2026-07-24)

> Cierra los 3 puntos pendientes de la respuesta grande del back del 2026-07-23 (ver sección
> "FEAT — CANCELAR PEDIDOS YA ENTREGADOS/PAGADOS" arriba, apartado "Pendiente").

### 1. Fix — total desactualizado en `detalle-pedido` tras quitar una línea

`reducirCantidad()` solo actualizaba el `item` individual (`item.subTotal`) pero nunca
`this.detalle.totalPedido` — el total mostrado en el header (`totalGeneral`) se quedaba con el
valor de la carga inicial. El back ya corrigió su cálculo server-side, pero no sirve de nada si
el front no lo vuelve a pedir. En vez de recargar todo el detalle (perdería el estado de
`eliminando`, scroll, etc.), se recalcula localmente sumando los subtotales que quedan:

```typescript
if (this.detalle) {
  this.detalle.totalPedido = this.detalle.detalles.reduce((sum, d) => sum + d.subTotal, 0);
}
```

### 2. Feat — botón "📍 Entrega" en la card de `mis-pedidos` (no en el detalle)

> **2026-10-13: ahora dice "📍 Dirección"** (pedido del dueño: junto está "📦 Entregar" y se
> confundían). Mismo botón, mismo permiso `editar-entrega`; su texto en Gestión de roles lo cambia
> `migration_accion_editar_entrega_direccion.sql` (back).

Decisión del usuario: el punto de entrada para capturar/editar `nombreReceptor`,
`direccionEntrega`, `fechaEntrega` y `observaciones` va en la **card de la lista** (`mis-pedidos`),
no dentro de `detalle-pedido`. Nuevo botón "📍 Entrega" en el footer de cada card → abre un Swal
(mismo patrón ya usado en el proyecto para formularios cortos — motivo de cancelación, código de
verificación, etc.) con 4 campos, precargados desde `GET /{id}/detalle` si ya había algo
capturado. Al guardar, llama al endpoint nuevo del back:

```typescript
actualizarEntrega(pedidoId, body): Observable<ResponseGeneric<PedidoDetalleResponse>> {
  return this.http.put(`${this.url}/v1/pedidos/${pedidoId}/entrega`, body);
}
```

Deshabilitado (con `[title]` explicando por qué) cuando `estado_pedido === 'Cancelado'` — mismo
límite que impone el back. No requiere admin (cualquiera puede editar su propio pedido, según
confirmó el back).

### 3. Feat — campos de entrega en `venta-directa` al crear la venta

`nombreReceptor`, `direccionEntrega`, `fechaEntrega` — 3 campos nuevos opcionales, visibles
siempre que haya algo que cobrar (`lineas.length > 0 || tienePromos`), **no solo en crédito**.
Se mandan siempre en `POST /v1/ventas/save` junto con `observaciones`.

**Bonus del bug que el back arregló:** `observaciones` antes solo se mostraba/enviaba en la
sección de crédito del formulario — el back confirmó que antes ignoraba ese campo en venta al
**contado** sin importar lo que mandara el front, y ya lo arregló. Se movió el textarea de
"Observaciones" fuera del bloque `*ngIf="esCredito"` a la nueva sección de datos de entrega,
visible siempre, para aprovechar el fix.

### 4. Mostrar los datos de entrega en `detalle-pedido` (solo lectura)

El back ya los devuelve en `GET /v1/pedidos/{id}/detalle` — se agregó un panel "📍 Datos de
entrega" (solo si hay al menos un dato capturado) arriba del bloque de abonos. Sin botón de
editar ahí — la edición vive únicamente en la card de `mis-pedidos` (punto 2), por decisión
explícita del usuario.

**Nota técnica Angular:** dentro de un `*ngIf` con condición OR de accesos opcionales
(`detalle?.a || detalle?.b`), el compilador de Ivy NO narrowea `detalle` a non-null para los
`*ngIf` hijos — sigue pidiendo `?.`/chequeo explícito y tira `TS2531: Object is possibly 'null'`
si se usa `.` a secas. Hubo que escribir la condición como `detalle && (detalle.a || detalle.b)`
(con `&&` en vez de solo el OR de opcionales) para que el narrowing sí se propague a los `*ngIf`
internos sin necesitar `?.` en cada uno.

**Archivos modificados:**
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → `reducirCantidad()` recalcula
  `totalPedido`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` / `.scss` → panel `.dp-entrega`
  de solo lectura
- `src/app/pedidos/pedidos.service.ts` → `actualizarEntrega()`
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `abrirInfoEntrega()`,
  `mostrarModalEntrega()` (privado)
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.html` / `.scss` → botón `.btn-entrega`
- `src/app/abonos/models/abono.model.ts` → `PedidoDetalleResponse` + `observaciones`,
  `nombreReceptor`, `direccionEntrega`, `fechaRecogida`
- `src/app/variante/service/variante.service.ts` → `IVentaDirectaRequest` + 3 campos
- `src/app/variante/venta-directa/venta-directa.component.ts` → campos `nombreReceptor`,
  `direccionEntrega`, `fechaEntrega`; `ejecutarVenta()` los manda siempre (no solo crédito)
- `src/app/variante/venta-directa/venta-directa.component.html` / `.scss` → sección
  `.vd-entrega`, observaciones movido fuera de `esCredito`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo — depende de que el back haya corrido
`migration_pedido_datos_entrega.sql` en el ambiente donde se pruebe (según su propio doc,
pendiente al momento de escribir esto).

---

## FIX — STOCK VISIBLE NO BAJABA AL AGREGAR AL CARRITO (2026-07-24)

**Síntoma:** en `productos/buscar` y `variantes/buscar`, si un producto tiene 10 de stock y se
agrega 1 al carrito, el badge grande sigue diciendo "10 unidades" — solo un chip aparte
("🛒 1 en carrito") indica lo agregado, y el botón "Agregar" se deshabilita correctamente al
llegar al máximo, pero sin que el usuario entienda por qué (el número visible nunca bajó).

**No era una diferencia entre las 2 pantallas** — ambas ya tenían exactamente la misma lógica
(`cantidadEnCarrito(item) >= item.stock` para deshabilitar el botón), solo que el badge de
"unidades" siempre mostraba el stock crudo de la BD sin restar lo ya agregado.

**Fix:** nuevo método `stockDisponible(item)` en ambos componentes —
`Math.max(0, stock - cantidadEnCarrito(item))` — y el badge grande ahora usa ese valor en vez
del stock crudo. El chip "🛒 N en carrito (máx. X)" se deja igual (sigue mostrando el stock
total real como referencia, es información complementaria, no contradictoria).

**Archivos modificados:**
- `src/app/variante/buscar/buscar.component.ts` → `stockDisponible(v)`
- `src/app/variante/buscar/buscar.component.html` → badge usa `stockDisponible(v)`
- `src/app/productos/producto/all/all.component.ts` → `stockDisponible(producto)`
- `src/app/productos/producto/all/all.component.html` → badge usa `stockDisponible(item)`

---

## FIX ESTILOS — MODAL "ENTREGA" EN MIS-PEDIDOS SIN DISEÑO (2026-07-24)

**Síntoma reportado:** el modal de "📍 Entrega" (agregado en la sección anterior) sí mostraba
los 6 campos (receptor, dirección, fecha, lugar, Facebook, observaciones), pero visualmente era
puro SweetAlert2 sin estilo — labels con `style` inline sueltos, inputs con la clase por defecto
`swal2-input`/`swal2-select`/`swal2-textarea` apiladas una debajo de otra sin agrupación.

**Fix:** se armó un `<style>` embebido dentro del propio `html` del Swal (necesario — los
estilos scoped de un componente Angular no llegan al DOM que SweetAlert2 inyecta en
`document.body`, mismo patrón ya usado en `motivo-cancelacion.util.ts` y
`forzarCambioPassword()` del login) con clases propias `.mp-entrega-*`:
- Cada campo con su label (con emoji identificador) arriba y el input/select/textarea abajo,
  bordes redondeados y foco con el acento del tema (`var(--app-accent)`, `var(--card-bg)`,
  `var(--card-border)` — dark/light automático, mismas variables globales de siempre).
- Fecha y Lugar de entrega van en una fila de 2 columnas (`.mp-entrega-row`) para que el modal
  no quede tan largo — el resto sigue en una sola columna.
- `width: 480` explícito en el `Swal.fire()` para que el modal no se vea angosto con 2 columnas
  adentro.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `mostrarModalEntrega()`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX — BODY DE DELETE LUGARES-ENTREGA + puedeGenerarTicket() CON totalPagado REAL (2026-07-24)

> Correcciones del back tras revisar la respuesta de "lugares de entrega" del mismo día.

### 1. `DELETE /v1/lugares-entrega/delete` — body incorrecto

El back documentó primero `Body: { "id": 1 }`, y así lo implementé — pero corrigieron: el CRUD
genérico espera el id **crudo** como valor JSON (`1`), no envuelto en objeto. Con `{ id }`
truena con `JSON parse error: Cannot deserialize value of type 'java.lang.Integer' from Object
value`. Mismo patrón que usan los demás catálogos genéricos del proyecto
(`palabras-clave/delete`, que ya mandaba el id crudo). De paso el back corrigió un bug propio:
el `delete()` genérico no borraba nada de verdad aunque respondiera 200 — ya arreglado de su
lado, sin cambios adicionales necesarios acá.

```typescript
// ❌ antes
delete(id: number): Observable<void> {
  return this.http.delete<void>(`${this.url}/delete`, { body: { id } });
}
// ✅ ahora
delete(id: number): Observable<void> {
  return this.http.delete<void>(`${this.url}/delete`, { body: id });
}
```

### 2. `nombreReceptor` confirmado en la lista de pedidos + `puedeGenerarTicket()` ya no asume `true`

El back confirmó que `GET /v1/pedidos/buscarClientePedido` (y `buscarTodosLosPedidos`) ya
incluye `nombreReceptor`, `tipoPedido`, `totalPagado`, `lugarEntregaId`, `lugarEntregaNombre` y
`urlFacebook` en el objeto `pedido` de cada resultado — cierra dos preguntas que llevaban abiertas
varias sesiones (`tipoPedido`/`totalPagado` en la lista).

`nombreReceptor` en la card ya funcionaba sin cambios (el binding ya usaba `*ngIf`, simplemente
antes no había dato — ahora sí lo hay). Lo que sí se aprovechó: `puedeGenerarTicket(item)` para
crédito ya no asume `true` siempre (el compromiso que se había dejado porque antes no se sabía
de antemano si el pedido tenía abonos) — ahora usa `(item.pedido.totalPagado ?? 0) > 0`, mismo
criterio que ya usaba `puedeImprimir()` con el detalle completo (que se deja igual, como red de
seguridad al hacer clic).

**Archivos modificados:**
- `src/app/lugares-entrega/service/lugar-entrega.service.ts` → `delete()` body corregido
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `puedeGenerarTicket()` usa `totalPagado`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX — SHAPE REAL DE `getAll` LUGARES-ENTREGA + CATÁLOGO CON PAGINACIÓN REAL EN TABLA (2026-07-24)

> Cierra la consulta de la sección anterior. El back confirmó que documentaron mal el shape la
> primera vez (confundieron el patrón `PginaDto` con el del CRUD genérico) — la migración sí
> corrió en QA y el endpoint sí respondía bien desde el principio; el bug era 100% de lectura
> en el front.

### 1. Shape real — `{ "data": [...] }`, no `{ "data": { "t": [...] } }`

`GET /v1/lugares-entrega/getAll` (CRUD genérico) pagina de verdad con `page`/`size`, pero
devuelve el arreglo **plano** de esa página — sin envolver en `PginaDto` (`t`/`pagina`/
`totalPaginas`), a diferencia de otros endpoints como `palabras-clave/buscar`. Como el código
original leía `res.data?.t ?? []` y `data` nunca tuvo esa forma, siempre caía al fallback
`[]` — **sin ningún error HTTP ni de consola**, por eso el select se veía vacío sin ninguna
pista visible. `LugarEntregaService.getAll()` ahora lee `res.data` directo.

### 2. Dos usos distintos del mismo endpoint, con paginación distinta (aclarado por el back y
### pedido explícito del usuario)

- **Selects/autocomplete** (venta-directa, editar-entrega en mis-pedidos, checkout del
  cliente, filtro de búsqueda de pedidos): necesitan **todas** las opciones de un jalón, sin
  paginar — `getAll()` ahora tiene `size = 200` por default (antes 50), suficiente para un
  catálogo de zonas/pueblos que no va a crecer a cientos de registros pronto.
- **Catálogo admin** (`/lugares-entrega`, `GestionLugaresComponent`): rediseñado con
  **paginación real** — tabla (`<table>`, columnas Nombre/Acciones) + controles "← Anterior" /
  "Siguiente →", pidiendo su propio `page`/`size=10` en cada carga. Como el CRUD genérico no
  devuelve total de registros, "hay página siguiente" se infiere con `length === size` (si la
  página vino completa, probablemente hay más — mismo criterio que otros catálogos sin total
  en este proyecto).
- Antes de este cambio, `guardar()`/`eliminar()` parcheaban el arreglo local (`push`/`filter`)
  en vez de recargar — con paginación real eso ya no tiene sentido (un alta puede caer en otra
  página, una edición no cambia el orden) → ahora ambos llaman `cargar()` para refrescar la
  página actual desde el servidor.

**Archivos modificados:**
- `src/app/lugares-entrega/models/lugar-entrega.model.ts` → elimina `ILugaresEntregaPaginable` (sin uso)
- `src/app/lugares-entrega/service/lugar-entrega.service.ts` → `getAll()` lee `res.data` directo, default `size=200`
- `src/app/lugares-entrega/gestion/gestion-lugares.component.ts` → paginación real (`page`, `size=10`, `haySiguiente`)
- `src/app/lugares-entrega/gestion/gestion-lugares.component.html` → tabla + controles de página
- `src/app/lugares-entrega/gestion/gestion-lugares.component.scss` → `.pk-table`, `.pk-pagination`, `.pk-btn--page` (reemplaza `.pk-list`/`.pk-item`)

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX — 3ER CHECKBOX "NORMAL" EN FILTRO DE TIPO + BÚSQUEDA POR ID CONFIRMADA (2026-07-24)

> Respuesta del back a la consulta de la sección anterior: `tipoPedido` en
> `buscarClientePedido` ya está implementado tal cual lo mandaba el front (sin cambios acá).
> Encontraron 2 cosas al probar en vivo:

### 1. Faltaba el checkbox "NORMAL"

El back soporta los 3 valores (`NORMAL`/`APARTADO`/`FIADO`) pero el front solo tenía 2
checkboxes ("Apartados"/"Ir pagando"). Se agregó "🛒 Normal" como tercera opción —
`toggleFiltroTipo()` ahora acepta los 3 valores, `tiposPedidoFiltro` y `descripcionBusqueda`
los incluyen. Ninguno marcado sigue significando "sin filtro de tipo" (no hay que mandar los 3
explícitos para ese caso).

### 2. `buscar` ahora también encuentra por id de pedido — sin cambios en el front

El back confirmó que el "número de pedido" que ve el admin **es** `pedido.id` (no hay folio
aparte) y agregó: si `buscar` es puramente numérico, además de la búsqueda de texto ya
existente (nombre/correo/teléfono del cliente) también compara contra `pedido.id` exacto. Como
el admin ya mandaba `buscarProd` tal cual al parámetro `buscar` (sin lógica especial para
números), esto "ya funciona" sin tocar nada del front — antes `buscar=1` solo encontraba
resultados por coincidencia casual (ej. un teléfono que contenía "1"), ahora además compara
contra el id real.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `filtroNormal`, `toggleFiltroTipo()`
  acepta `'NORMAL'`, `tiposPedidoFiltro`/`descripcionBusqueda` actualizados
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.html` → 3er botón "🛒 Normal"

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX MÓVIL — FILTROS TRASLAPADOS EN TABLET/CELULAR GRANDE + CARDS DE 2 EN 2 (2026-07-24)

> Reportado con 2 capturas: en PC (`productos/buscar`) se veía bien, pero en móvil los 8
> checkboxes de filtro aparecían con el texto encimado/ilegible ("Con sto ck Sin stock Con
> im ágesnimágenes...") y las cards de producto se veían de 1 en 1 en vez de 2 en 2.

### Causa raíz — hueco entre breakpoints, no un bug del código nuevo

Ya existían 2 fixes previos para `.pl-filtros`/`.vb-filtros` (sección "FIX FILTROS ADMIN — 4
COLUMNAS EN PC, 1 COLUMNA EN MÓVIL", 2026-07-21): `≤576px` → 1 columna con texto que envuelve
(`white-space: normal`), `>576px` (cualquier ancho, incluido tablet/celular grande en
horizontal) → `repeat(4, 1fr)` con `white-space: nowrap`. **El bug real**: no había ningún
nivel intermedio. Un viewport de, digamos, 650px (tablet chica, celular grande, o el propio
DevTools en modo responsive con un ancho no exactamente "móvil") caía en la rama de 4 columnas
— 4 columnas de ~150px cada una son demasiado angostas para un label como "Código generado" con
`nowrap`, y el texto se desborda visualmente encima de la pill vecina. Mismo mecanismo ya
documentado como "grid blowout" en la sesión de julio, pero esta vez por falta de un breakpoint
intermedio, no por `min-width` faltante (eso ya estaba corregido).

**Fix — 3 niveles en vez de 2**, en ambos archivos (`all.component.scss` para "Productos"
admin, `buscar.component.scss` para "Tienda" pública — mismo patrón clonado en las dos):
```scss
@media (max-width: 576px)                      { .pl-filtros { grid-template-columns: 1fr; } }
@media (min-width: 577px) and (max-width: 899px) { .pl-filtros { grid-template-columns: repeat(2, 1fr); } }
// (sin media query = desktop, ya existía) .pl-filtros { grid-template-columns: repeat(4, 1fr); }
```
El nivel de 2 columnas (577–899px) usa el mismo tamaño de fuente que desktop — con 2 columnas
en vez de 4, cada pill tiene el doble de ancho disponible, suficiente para casi cualquier label
sin necesitar `white-space: normal` ahí. Nunca hay un punto intermedio sin cubrir.

### Cards de producto — 2 por fila en vez de 1

`.pl-grid`/`.vb-grid` usaban `grid-template-columns: repeat(auto-fill, minmax(270px, 1fr))` —
por diseño, con `minmax(270px,...)`, cualquier viewport bajo ~560px (270×2 + gap) colapsa a 1
sola columna automáticamente. Pedido explícito del usuario: en móvil deben verse de 2 en 2.
Fix — dentro del `@media (max-width: 576px)` ya existente:
```scss
.pl-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; }
```
**Por qué esto no rompe el contenido de la card:** el footer de botones (`.pl-btn-card`, 6
acciones: Agregar/Quitar/Carrito/Detalle/Actualizar/Productos) ya usa
`flex-wrap: wrap` + `flex: 1 0 50px` — con la card a la mitad de ancho, los botones simplemente
envuelven a 2-3 filas en vez de una, en lugar de desbordar o cortarse. `&__detail-val` (los
valores de nombre/código/marca) ya tiene `text-overflow: ellipsis` — un valor largo se trunca
con "…" en vez de desbordar. No hizo falta ningún ajuste adicional de tipografía.

### 📖 Lección para no repetir este patrón

**Regla a futuro para cualquier grid de filtros/cards con columnas fijas (`repeat(N, 1fr)`) que
cambie de N a 1 en un solo breakpoint:** si el contenido de cada celda tiene `white-space:
nowrap` (pills, badges, botones con texto fijo), **nunca** saltar directo de "1 columna" a "N
columnas" en un solo punto de quiebre — casi siempre hay un rango de anchos intermedios
(tablet, celular grande en horizontal, ventana de navegador redimensionada a mano) donde N
columnas ya no caben cómodas pero el CSS no sabe que debe bajar a menos. Agregar SIEMPRE un
nivel intermedio (2 columnas) entre "móvil" y "desktop" para grids de 3+ columnas, o usar
`repeat(auto-fit, minmax(...))` en vez de un número fijo cuando el contenido lo permita (mejor
aún, porque se adapta solo sin necesitar breakpoints manuales — no se usó acá porque los
labels de los filtros no tienen un ancho mínimo natural cómodo con `minmax()`, pero si se
rediseña este componente de nuevo, considerarlo primero).

**Archivos modificados:**
- `src/app/productos/producto/all/all.component.scss` → breakpoint intermedio en `.pl-filtros`, `.pl-grid` a 2 columnas en móvil
- `src/app/variante/buscar/buscar.component.scss` → mismo fix en `.vb-filtros`/`.vb-grid`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en dispositivo real — verificar con DevTools en varios anchos (375px, 650px,
768px, 900px+) antes de dar por cerrado.

---

## FIX — CONFIRMACIÓN DE CANCELAR PEDIDO: 400+MENSAJE + DESHABILITAR SI YA CANCELADO (2026-07-27)

> Respuesta del back en el repo compartido (preguntas hechas por otra sesión/agente, no en esta
> conversación) sobre `DELETE /v1/pedidos/delete/{id}`: antes devolvía 500 vacío al rechazar la
> cancelación, ahora devuelve 400 con `{ mensaje }`. También corrigieron que cancelar un FIADO
> activo desde `mis-pedidos` devolvía stock indebido (esa regla ya existía en `/abonos`, no en
> este endpoint) — 100% backend, sin acción del front.

**Revisado — ya funcionaba sin cambios:** `cancelarPedido()` en `mis-pedidos.component.ts` ya
leía `err?.error?.mensaje ?? err?.error?.message` en el `error` callback (patrón establecido
desde las lecciones del módulo rifas) — el mensaje nuevo del 400 ya se muestra automático, sin
tocar código. `cancelarConMotivo()` está tipado `Observable<any>`, así que el nuevo body de
éxito (`{ response: "..." }`, antes vacío) tampoco rompe nada.

**Mejora aplicada** (recomendación opcional del back, no bloqueante): el botón "Cancelar" en la
card de `mis-pedidos` solo se deshabilitaba para `estado_pedido === 'Entregado'` + no-admin —
un pedido **ya cancelado** seguía mostrando el botón activo (antes de este fix, el back
devolvía 500 vacío al intentarlo; ahora al menos muestra el mensaje claro). Se agregó
`estado_pedido === 'Cancelado'` a la condición de `[disabled]`, con su propio `[title]`.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.html` → `[disabled]`/`[title]` del botón
  Cancelar incluye `estado_pedido === 'Cancelado'`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX — `clientes/buscar`: HEADER SE VEÍA COMO UN CUADRO BLANCO DISTINTO AL FONDO (2026-08-01)

> Cierra el punto 7 pendiente de "RONDA DE FIXES DE UI REPORTADOS EN QA" — el usuario mandó una
> captura real de QA que sí confirmó el bug (mi vitrina anterior con datos de prueba no lo
> reprodujo porque usaba `--header-brand`, la misma variable, pero sin comparar visualmente
> contra el cuerpo real de la página con tarjetas).

**Causa raíz:** `.cb-header` usaba `background: var(--header-brand)` — el glass semi-transparente
(blanco al 78% de opacidad en modo claro) que ya se documentó como patrón de diseño intencional
("DISEÑO DEFINITIVO — HEADER EN DARK/LIGHT MODE"), usado también en `productos/all` y
`variante/buscar`. El efecto es sutil pero real: blanco translúcido sobre el fondo sólido mint
de la página (`--page-bg`) se ve perceptiblemente más claro/blanco que el mint puro del cuerpo
— exactamente el "cuadro blanco" que describió el usuario.

**Decisión de alcance (confirmada con el usuario):** arreglar **solo `clientes/buscar`**, no
tocar `productos/all`/`variante/buscar` ni la variable global `--header-brand` — son pantallas
que nadie ha reportado con este problema y usan el mismo patrón a propósito en otro contexto
(headers con banners laterales reservados para promociones).

**Fix:** `.cb-header` cambia de `background: var(--header-brand)` (glass) a
`background: var(--page-bg)` (sólido, mismo tono exacto que el cuerpo de la página) — el header
deja de tener ningún contraste con el resto, se ve como un solo color continuo.

**Verificado con capturas reales** (Playwright, claro y oscuro) — confirmado que el header y el
cuerpo ya blanquean/oscurecen exactamente igual, sin ningún cuadro perceptible.

**Archivo modificado:** `src/app/clietes/clientes-buscar/clientes-buscar.component.scss`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX — `detalle-pedido`: "REGISTRAR ABONO" SEGUÍA CLICKEABLE EN UN CRÉDITO YA LIQUIDADO (2026-08-01)

> El usuario confirmó que en `mis-pedidos` (lista) y en el detalle, imprimir/enviar ticket ya
> funcionan bien (gatilla correctamente contra "no cancelado + ya tiene pagos"). El único bug
> real reportado en esta ronda: en el detalle de un pedido a crédito **ya pagado por completo**,
> el botón "💳 Registrar abono" seguía apareciendo y era clickeable.

**Causa raíz:** `.dp-abono-wrap` (todo el bloque de abonos) se muestra con `*ngIf="esCredito"`,
y `esCredito` solo mira `tipoPedido` (`APARTADO`/`FIADO`) — ese valor NO cambia cuando el
crédito se liquida, así que el bloque completo (incluido el botón de registrar) seguía
visible para siempre, sin importar el estado real de pago.

**Fix:** nuevo getter `yaLiquidado` (`esCredito && estadoPedido === 'PAGADO'`). El botón
"Registrar abono" ahora lleva `*ngIf="!mostrarFormAbono && !yaLiquidado"`, y en su lugar se
muestra un aviso "✅ Este pedido ya está pagado por completo — no se pueden registrar más
abonos." El **historial de pagos sigue mostrándose igual** (útil de consultar) — solo se oculta
la acción de registrar uno nuevo, no todo el bloque.

**Archivos modificados:**
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → getter `yaLiquidado`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → `*ngIf` del botón + aviso
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.scss` → `.dp-abono-liquidado`
  (claro + oscuro)

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

## FIX SEGURIDAD AUTH — LOS 6 PUNTOS DEL CHECKLIST DEL BACK (2026-08-05)

> Cierra la sección "🔐 CORRECCIONES DE SEGURIDAD EN AUTENTICACIÓN — 2026-07-31 (acción
> requerida en el front)" del repo compartido, que llevaba una semana sin atender. **Nada de
> esto se rompe hoy** — el back todavía tiene esos cambios sin desplegar — pero el día que
> desplieguen, 4 de los 6 puntos rompen la app de golpe.

### 1. `passwordTemporal` vs `debeCambiarPassword` — se leen LOS DOS

El back documentó `debeCambiarPassword` el 2026-07-04 y `passwordTemporal` el 2026-07-31, sin
aclarar si es un rename o dos campos distintos. Con el campo equivocado el front nunca detecta
la contraseña temporal y el usuario recibe **403 en TODOS los endpoints** salvo cuatro de auth
— la app se ve completamente rota sin ninguna pista de por qué.

Se lee `res?.passwordTemporal ?? res?.debeCambiarPassword ?? false` en `login-form` y en
`verificar-correo`. Funciona con cualquiera de los dos nombres. **Pregunta abierta al back**
para poder quitar el que sobre.

### 2. Cambiar la contraseña ahora MATA la sesión — hay que volver al login

El back invalida el refresh token en el instante (los 3 caminos: cambiar, restablecer y el
reseteo de un admin). Quedarse dentro de la app deja al usuario con una sesión muerta que
revienta en el siguiente refresh.

Estaban mal **3 de los 4 lugares**:

| Dónde | Antes | Ahora |
|---|---|---|
| Modal forzado del login (`forzarCambioPassword`) | entraba a `/productos/buscar` ❌ | cierra sesión → `/login` |
| Mismo modal en `verificar-correo` | igual ❌ | cierra sesión → `/login` |
| `/clientes/cambiar-password` | se quedaba en la pantalla ❌ | cierra sesión → `/login` |
| `/clientes/mi-perfil` | se quedaba en la pantalla ❌ | cierra sesión → `/login` |
| `/olvide-password` | ya iba a `/login` ✅ | sin cambio |

**Nuevo `SesionService`** (`src/app/shared/sesion.service.ts`) con `cerrarSesionLocal(destino)`:
limpia el access token, los roles y **ambos** carritos, y navega. Existe para tener un solo
lugar donde se define "cerrar sesión localmente" — `NavbarComponent.limpiarSesionLocal()` se
refactorizó para usarlo también (antes tenía su propia copia, y con 5 copias iban a divergir).
**No** llama a `POST /v1/auth/logout`: en un cambio de contraseña el back ya mató la sesión.

### 3. El 401 del primer refresh tras el despliegue → login sin error feo

Al desplegar, **todos** los refresh tokens viejos dejan de servir de golpe (les faltan `jti` y
`sessionId`), así que el primer refresh de cada usuario responde 401. El interceptor ya
redirigía al login, pero **además propagaba el error** → cada componente mostraba su
`Swal.fire({icon:'error'})` encima de la redirección.

Ahora devuelve **`EMPTY`** en vez de propagar. Trade-off consciente: un `.subscribe({ next })`
en vuelo no se entera de nada — aceptable, porque el componente se destruye al navegar. El
overlay global sí se apaga bien: `LoadingInterceptor` usa `finalize()`, que corre también al
completar, no solo al fallar.

### 4. No reintentar el refresh con un token ya rotado

El back rota el refresh token de verdad; si le llega uno ya usado lo interpreta como **token
robado y cierra la sesión completa**. El guard `isRefreshing` solo cubría refreshes
*simultáneos* — pero después de un refresh fallido, `isRefreshing` volvía a `false` y el
siguiente 401 disparaba otro intento.

Nuevo flag **`sesionMuerta`**: se enciende cuando un refresh falla y corta cualquier intento
posterior (navega al login y devuelve `EMPTY`). Se apaga solo cuando vuelve a haber access
token, o sea cuando el usuario se logueó de nuevo — se detecta en `intercept()`, sin acoplar
el interceptor al flujo de login.

### 5. Header `X-Requested-With: XMLHttpRequest` en refresh y logout

Nueva constante `CSRF_ENDPOINTS = ['/auth/refresh', '/auth/logout']` en el interceptor. Se
manda siempre; hoy el back lo tiene **apagado** (`seguridad.exigir-header-refresh: false`), así
que mandarlo de más no molesta.

⚠️ **El orden importa y no se puede invertir:** primero se despliega esto, después se le avisa
al back, y **recién ahí** ellos lo encienden. Si lo encienden antes, todos los usuarios pierden
la sesión a los 15 minutos (cuando expira su access token).

### 6. Contraseña mínima de 8 caracteres — ya estaba

Verificado en los 5 formularios: `cambiar-password`, `olvide-password`, `add-usuarios` (registro
y edición), `mi-perfil` (`reqLongitud`) y el modal forzado del login (`cumpleRequisitos`, que
sí valida `length >= 8`). **Ojo:** el validador `passwordFuerte` de `src/app/validador/validador.ts`
**no** valida longitud — solo mayúscula/minúscula/número/especial. La longitud siempre viene de
un `Validators.minLength(8)` aparte. Si se agrega un formulario de contraseña nuevo, hay que
poner los dos.

**Archivos nuevos:** `src/app/shared/sesion.service.ts`

**Archivos modificados:** `src/app/token/TokenInterceptor .ts`,
`src/app/login/login-form/login-form.component.ts`,
`src/app/login/verificar-correo/verificar-correo.component.ts`,
`src/app/clietes/cambiar-password/cambiar-password.component.ts`,
`src/app/clietes/mi-perfil/mi-perfil.component.ts`,
`src/app/navbar/navbar.component.ts` (usa `SesionService` + `admin/facebook` en `GROUP_ROUTES`)

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo — el back todavía no despliega su lado, así que hoy no hay forma de
reproducir ninguno de los escenarios (403 por contraseña temporal, 401 masivo del refresh).

---

## FIX — LA FICHA DE PRODUCTO LLAMABA A `getOne`, QUE PASÓ A SER ADMIN-ONLY (2026-08-12)

**Reportado por el back** (repo compartido, 2026-08-11): cerraron `/tienda/getAll`,
`/tienda/v1/getAll`, `/tienda/getOne/{id}` y `/tienda/v1/getOne/{id}` — antes eran públicos y
devolvían la entidad `Variantes` cruda, que arrastra el `Producto` completo **incluidos
`precioCosto` y `precioRebaja`**. Con `getAll?size=1000` y sin login se podía sacar el margen
completo de la tienda. Pidieron avisar si alguna pantalla los usaba sin login.

### Sí los usaba — y era la ficha de producto, que es pública

`DetalleVarianteComponent` (`/tienda/detalle/:id`, **sin guard**) llamaba
`GET /tienda/v1/getOne/{varianteId}` con un solo fin: averiguar a qué producto pertenece la
variante, para después pedir `getPorProducto(productoId)` (que sigue público y es de donde sale
todo lo que se pinta). Ni un precio, ni ningún otro campo de esa respuesta.

Con el endpoint cerrado, a un cliente le devuelve 401/403 → sin `productoId` → **ficha vacía**.
Y como el `subscribe` tenía `error: () => {}`, no se veía ni un mensaje: pantalla en blanco.

**Verificado en vivo:** `QA → 401`, `PROD → 200` (el cierre todavía no estaba desplegado en
producción). El back confirmó por escrito que **no promueve `qa → main` hasta que este fix esté
arriba**.

### Fix

1. **El `productoId` viaja en la URL.** `BuscarComponent.irDetalle()` y
   `FavoritosComponent.irDetalle()` navegan con `queryParams: { productoId }` — ya lo tienen en
   `IVarianteResumen.productoId`, no cuesta nada. `DetalleVarianteComponent` lo lee
   (`paramMap` primero, luego `queryParamMap`) y **solo llama a `getOne` si no lo tiene**.
2. **El error se ve.** Nuevo campo `errorCarga` + bloque `.dv-error` en el template. Iba
   obligado: **todo el contenido de esa pantalla cuelga de `*ngIf="varianteSeleccionada"`**, así
   que cualquier fallo la dejaba literalmente en blanco. Con 401/403 el mensaje es específico
   ("no pudimos abrir este producto desde un enlace directo, búscalo en la tienda").

### ⏳ Lo que este fix NO cubre

**El link directo o marcador** — entrar a `/tienda/detalle/{varianteId}` sin pasar por el
catálogo, que es justo el caso de un link compartido por WhatsApp o Facebook. Ahí no hay de dónde
sacar el `productoId` y sigue cayendo en `getOne` (funciona para admin, falla para cliente — ahora
con mensaje en vez de pantalla blanca).

El back ya está construyendo un endpoint público para eso; quedaron en pasar el request/response
antes de que lo usemos. **Cuando exista, cambiar el fallback de `getOne` por ese endpoint** en
`DetalleVarianteComponent.ngOnInit()` y este caso queda cerrado.

### Sin riesgo en el resto

`VarianteService.getAll()` no lo llama ningún componente (método muerto) y `/actuator` no se toca
desde el front — confirmado con grep.

**Archivos modificados:**
- `src/app/variante/detalle-variante/detalle-variante.component.ts` → lee `productoId` de query
  param, `getOne` solo como fallback, `errorCarga`
- `src/app/variante/detalle-variante/detalle-variante.component.html` → bloque `.dv-error`
- `src/app/variante/detalle-variante/detalle-variante.component.scss` → `.dv-error`
- `src/app/variante/buscar/buscar.component.ts` → `irDetalle()` manda `productoId`
- `src/app/favoritos/favoritos.component.ts` → `irDetalle()` manda `productoId`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo contra QA.

---

## FIX — COMPARTIR POR WHATSAPP/FACEBOOK: LA VISTA PREVIA NO MOSTRABA NINGUNA IMAGEN (2026-08-12)

**Hay que separar dos cosas que se confunden**, porque solo una estaba rota:

| | Qué es | Estado |
|---|---|---|
| **Botón 📤 de la app** (`CompartirService`) | Manda **el archivo de la foto** por el menú del sistema | ✅ Ya funcionaba |
| **Pegar el link** de un producto en WhatsApp | WhatsApp arma su tarjetita leyendo los meta tags de `index.html` | ❌ Sin imagen |

### La vista previa del link nunca mostró foto — ni la genérica

`og:image` apuntaba a `/assets/og-image.jpg`, y **ese archivo no existía**. Verificado contra
producción: `GET https://shop.novedades-jade.com.mx/assets/og-image.jpg` → **404**.

Dos problemas más en el mismo bloque:
1. **La URL era relativa.** WhatsApp y Facebook piden la página desde SUS servidores, así que una
   ruta como `/assets/...` no la resuelven — `og:image` tiene que ser absoluta (`https://...`).
   Aunque el archivo hubiera existido, la tarjeta habría salido igual sin foto.
2. **Faltaba `og:url`** (y `og:site_name`), que es lo que usan para canonicalizar la tarjeta.

**Fix:** se creó `src/assets/og-image.jpg` (copia de `venta-bolsas.jpg`, 360 KB — por debajo del
límite de ~600 KB que WhatsApp tolera para la vista previa) y se pasaron `og:image`/`twitter:image`
a URL absoluta, más `og:url`, `og:site_name`, `og:image:type` y `og:image:alt`.

⚠️ **Es una imagen FIJA, la misma para toda la tienda.** Compartir el link de una blusa muestra
esa foto genérica, no la blusa. Que salga la foto del producto compartido **requiere render en
servidor (SSR) o un servicio que sirva meta tags por producto**: los bots de WhatsApp/Facebook
**no ejecutan JavaScript**, y este build es 100% cliente
(`@angular-devkit/build-angular:browser`, sin `@angular/ssr` ni `@nguniversal`) — solo leen el
`index.html` tal cual. El back lo confirmó por su lado y ofreció planearlo si se pide.

### Bug del botón compartir en computadora

`puedeCompartirArchivo()` preguntaba solo `navigator.share && navigator.canShare`, sin verificar
**este archivo en concreto**. En Windows, Chrome y Edge sí exponen esas APIs pero varios no
aceptan archivos → se entraba por la rama de móvil, `navigator.share({ files })` fallaba, y el
`catch` terminaba **descargando la imagen sin avisar**: el admin daba clic en compartir y le
aparecía un archivo en Descargas en vez del cuadro con la imagen para copiarla.

**Fix:** `navigator.canShare({ files: [archivo] })`, que es la pregunta correcta.

### Conectado el resolver público `varianteId → productoId`

El back entregó `GET /tienda/v1/variante/{varianteId}/producto-id` → `{ data: { productoId } }`,
público. `DetalleVarianteComponent` ya lo usa cuando el `productoId` no viene en la URL (link
directo), con **`catchError` que cae a `getOne` como respaldo** mientras el endpoint termina de
desplegarse en todos los ambientes — así funciona antes y después del deploy del back. Cuando
esté en QA y prod, ese `catchError` se puede quitar.

**Archivos modificados:**
- `src/index.html` → bloque Open Graph corregido
- `src/assets/og-image.jpg` → **archivo nuevo** (antes se referenciaba sin existir)
- `src/app/shared/compartir.service.ts` → `puedeCompartirArchivo(archivo)`
- `src/app/variante/service/variante.service.ts` → `resolverProductoId()`
- `src/app/variante/detalle-variante/detalle-variante.component.ts` → usa el resolver

**Verificado:** `ng build --configuration=production` sin errores, y confirmado que el build de
salida trae `dist/assets/og-image.jpg` y la URL absoluta en `dist/index.html`.

### Compartir en computadora: botón "📋 Copiar imagen" (2026-08-12)

**Por qué no puede ser automático:** una página web **no puede** meterle la imagen a WhatsApp Web
— son sitios distintos y el navegador lo prohíbe. No hay forma de saltarse eso. Lo más cerca es
dejar la imagen en el portapapeles de un clic, para que el admin solo pegue con `Ctrl + V`.

Antes el diálogo de escritorio solo decía "clic derecho → copiar imagen". Ahora, si el navegador
lo soporta (`navigator.clipboard.write` + `ClipboardItem`), aparece un botón que la copia directo;
si no, cae al texto de siempre.

**Dos detalles que hacen que funcione, y sin los cuales falla en silencio:**

1. **La copia va dentro del listener del clic del botón.** El navegador exige un gesto *reciente*
   del usuario para escribir en el portapapeles, y el clic original del botón de compartir ya
   expiró después de esperar la descarga de la imagen. Copiar fuera de ese listener tira
   `NotAllowedError`.
2. **Hay que convertir el JPEG a PNG** (`aPng()`, vía canvas). El portapapeles solo acepta
   `image/png` para imágenes: pasarle el JPEG tal cual también tira `NotAllowedError`. Por eso el
   helper existe aunque parezca un rodeo innecesario.

**Archivo modificado:** `src/app/shared/compartir.service.ts` → `didOpen` con el botón, `aPng()`.

**Verificado con `ng build --configuration=development` sin errores.**
⚠️ No probado en un navegador real — el comportamiento del portapapeles varía por navegador y el
botón está protegido con `try/catch` que cae al mensaje de clic derecho si falla.

---

## FIX FLORES — EL CONFIGURADOR NO VEÍA LOS COLORES: `lista` vs `data` (2026-08-14)

> Dos bugs distintos que se reportaron juntos como "colores y cantidades no aparecen bien aunque
> están registrados". Solo uno era un bug de verdad; el otro era un mensaje mal mostrado que hizo
> parecer bug algo que no lo era.

### 1. 🔴 `colores-flor/por-tipo-flor` devuelve el arreglo en `lista`, no en `data`

El configurador decía **"esta especie todavía no tiene colores disponibles"** aunque el catálogo
sí tuviera colores dados de alta. `FloresService.coloresPorTipoFlor()` leía `r?.data`, y ese
endpoint deja `data` en `null`.

**Verificado contra QA antes de tocar nada:**
```
GET /v1/colores-flor/por-tipo-flor/1  → { "data": null,  "lista": [ {...}, {...} ] }
GET /v1/colores-flor/getAll           → { "data": [...], "lista": null }
```

⚠️ **Es el único endpoint del módulo que lo hace así.** Se auditaron los demás uno por uno
(`tipos-flor/getAll`, `cantidades-flor/getAll`, `accesorios-ramo/getAll`, `frases-liston/getAll`,
`ramos-armados/activos`, `validar-cantidad`): **todos devuelven en `data`, con `lista: null`**.
No hace falta cambiar ningún otro.

Lo insidioso del bug: la petición respondía **200 correctamente**, así que no había ningún error
en consola ni en la red — solo una lista vacía. Por eso se investigó primero del lado del back.

**Fix:** leer `r?.lista ?? r?.data ?? []` — los dos campos, por si algún día lo normalizan; así
funciona antes y después del cambio.

### 2. 🟠 El front pisaba el mensaje del back y borraba una distinción importante

El dueño reportó que `validar-cantidad` daba por buena una cantidad (10) que no estaba
registrada. **No era un bug del back:** la regla es que las cantidades **por debajo de la más
chica registrada** se aceptan como "venta por unidad" (para vender 1 o 2 flores sueltas sin tener
que registrar cada número). Todo lo demás sí valida estricto.

El back ya distingue los tres casos en el campo `mensaje`:
- `"Cantidad aceptada tal cual, se cobra por unidad."`
- `"Esta cantidad forma bien el circulo."`
- `"Con 55 flores el circulo puede no quedar bien formado."`

Pero el template mostraba un genérico **"— cantidad válida"** hardcodeado, ignorando ese campo.
Con eso, un "se cobra por unidad" se veía idéntico a un "forma bien el círculo" — de ahí la
confusión y toda la ronda de consultas.

**Fix:** nuevo getter `mensajeCantidad` que muestra el `mensaje` del back tal cual. Solo aplica
cuando la cantidad confirmada es la que se validó: si el cliente eligió una de las alternativas
sugeridas, ese mensaje hablaba de la cantidad rechazada y ya no corresponde.

**Regla general que deja esto:** cuando el back manda un `mensaje` pensado para el usuario final,
mostrarlo tal cual en vez de escribir uno propio — si no, se pierden distinciones que el back sí
está haciendo, y se investiga como bug algo que solo estaba mal presentado.

### ⚠️ Decisión de negocio pendiente (el back la dejó abierta)

¿La venta "por unidad" para cantidades chicas se mantiene, o **cualquier** cantidad no registrada
debe rechazarse y sugerir la alternativa más cercana? El back dice que quitarlo es un cambio de
una línea de su lado. Falta que lo decida el dueño.

**Archivos modificados:**
- `src/app/flores/service/flores.service.ts` → `coloresPorTipoFlor()` lee `lista`
- `src/app/flores/configurar/configurar-ramo.component.ts` → getter `mensajeCantidad`
- `src/app/flores/configurar/configurar-ramo.component.html` → usa el mensaje del back

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos**, y con
la forma real de la respuesta comprobada en QA con `curl` (no asumida del documento).

### Pliegos de papel por ramo — configurable desde Cantidades (2026-08-14)

**El dueño lo pidió así:** *"cuántos pliegos necesito para cada ramo, es decir para el de 48
flores, eso se debe configurar"*, y remarcó que **no lo sabe todavía** — *"cuando lo sepa lo puedo
configurar"*.

**Por qué NO es una fórmula:** ya existía `AccesorioRamo.floresPorPliego`, que calcula
`ceil(cantidad / floresPorPliego)`. No le sirve: el papel que lleva un ramo no es proporcional al
número de flores — depende de cómo se arma y del tamaño del pliego que compran. Él sabe que el de
48 lleva 4 y el de 62 lleva 5, y eso no sigue una proporción.

**Lo que entregó el back:** campo `pliegos: number | null` en `CantidadFlorValida`, por el mismo
CRUD de siempre (`/v1/cantidades-flor`). Migración ya corrida en **QA y producción**.

**Prioridad (implementada por el back):** `pliegos` explícito **gana** sobre la fórmula. Si es
`null` → cae a `floresPorPliego`; si tampoco hay → precio fijo de siempre. Ninguna combinación
rompe ni cobra distinto a lo de antes. `RamoArmado` lo hereda solo (ya referencia
`cantidadFlorValidaId`), y el configurador libre lo usa cuando la cantidad final coincide exacto
con una `CantidadFlorValida` que lo tenga configurado.

**⚠️ `AccesorioRamo.precio` del papel es el precio de UN pliego** — confirmado por el back en su
código. Hoy está en `$5.00` funcionando como precio fijo único porque no hay pliegos configurados
en ningún lado. **Pendiente del dueño:** confirmar si ese $5 es lo que cuesta un pliego o si lo
puso pensando en un total.

**Front — lo agregado:**
- `ICantidadFlor`/`ICantidadFlorRequest` → campo `pliegos`
- Pestaña **Cantidades**: input "Pliegos de papel" (placeholder *"Aún no lo sé"*) al agregar y al
  editar, más un badge por renglón que distingue **"N pliego(s)"** de **"pliegos sin configurar"**
  — el dueño va a llenar esto poco a poco, así que necesita ver de un vistazo cuáles le faltan.
  El badge de pendiente es gris neutro, NO rojo: estar vacío es el estado esperado, no un error.
- Configurador y ramos armados: **sin cambios**, ya leían `pliegosPapel`/`precioPapel` del back.

### El papel desaparece de las opciones cuando ya va incluido

Antes se mostraba en la lista de accesorios como casilla marcada y bloqueada, con un badge
"incluido por la cantidad". Generaba la duda de *"¿por qué no la puedo quitar?"*. Ahora, cuando
`papelForzado` es true, se saca de la lista (getter `accesoriosSeleccionables`) y se muestra un
aviso — el cobro sigue visible en el resumen con su desglose de pliegos.

**Verificado contra QA que NO se cobra doble** cuando el front igual lo manda en `accesorios`: el
back deduplica (48 flores con y sin mandarlo → mismo total, $1,205). Por eso no se tocó la lógica
del request.

### FIX — el umbral del papel es ESTRICTAMENTE MAYOR, y la etiqueta decía lo contrario (2026-08-14)

**Reportado:** *"eligió el de 20, ya lleva configurado el papel, no debería aparecer"* — pero el
papel seguía saliendo en «¿Quieres algún accesorio?».

**No era el filtro** (`accesoriosSeleccionables` funciona). Era la semántica del umbral.
Comprobado contra QA con el umbral en 20:

```
ramo de 19 → papel automático: NO
ramo de 20 → papel automático: NO   ← el caso reportado
ramo de 21 → papel automático: SÍ
```

El back compara `cantidadFinal > umbralActivacion` (**estrictamente mayor**), pero la etiqueta
del catálogo decía **«Se cobra solo desde»**, que se lee inclusivo. El dueño puso 20 esperando
"de 20 en adelante" y obtuvo "a partir de 21".

**Fix (solo texto, sin tocar la lógica):** la etiqueta pasa a **«Obligatorio con más de»**, el
badge del listado a "automático con más de N", y el hint explica el caso borde: *"si pones 20, el
papel entra a partir de 21; para que un ramo de 20 ya lo incluya, pon 19"*.

⚠️ **Pendiente de decidir:** si conviene pedirle al back que sea `>=` en vez de `>`. Es más
natural de leer ("desde 20" = 20 incluido) pero cambia el comportamiento de lo ya configurado.
No se pidió todavía.

### FIX — el papel mostraba $5 cuando el cobro real eran $15

**Reportado:** *"cuando no sea un ramo seleccionado sí aparece que si quiere papel, pero no
aparece el precio"*.

La casilla mostraba `accesorio.precio` = **$5.00**, pero ese precio es **por pliego**. Con el
dueño ya configurando `pliegos` por cantidad (20→3, 48→5, 62→7), un ramo de 20 cobra **$15**.
Verificado en QA: marcar el papel con 20 flores devuelve `accesoriosCalculados: ["Papel $15"]`.
O sea el cliente veía $5, marcaba, y el total le subía $15.

**Fix:** el configurador ahora carga también `cantidades-flor` (público) y calcula lo que se va a
cobrar **antes** de que el cliente marque la casilla:

```
Papel — 3 pliego(s) × $5.00 = $15.00     ← cuando la cantidad tiene pliegos configurados
Papel — $5.00 por pliego                 ← cuando no (venta por unidad o sin configurar)
```

Getters nuevos: `pliegosDelRamo` (busca la cantidad confirmada en el catálogo) y
`precioPapelEstimado`. Los demás accesorios siguen mostrando su precio plano — solo el papel se
cobra por pliego.

### ⚠️ Select-on-focus en inputs numéricos — arreglo aplicado pero SIN verificar

El listener global de `app.component.ts` usaba solo `focusin` + `select()`. Con **clic** eso no
alcanza: la secuencia es `mousedown → focusin (seleccionamos) → mouseup`, y ese mouseup coloca el
cursor y **borra la selección**. Funcionaba con Tab, no con clic — que es como se usa siempre.

Se agregó cancelar ese primer `mouseup` (con detección de arrastre, para no romper la selección
manual de un pedazo del texto).

⚠️ **La verificación automática no fue concluyente:** el test con Playwright dio el mismo
resultado con y sin el arreglo (el clic sintético no reproduce el borrado de selección del clic
real). **Falta comprobarlo a mano en un navegador**: dar clic en un campo con "0", escribir, y
confirmar que reemplaza en vez de quedar "025".

### FIX — el aviso de "no cierra el círculo" bloqueaba en vez de avisar (2026-08-14)

**Reportado:** *"puse 22 y me dijo que 20 se armaba, pero yo había elegido 22"*.

**El back solo ADVIERTE, no prohíbe.** Su mensaje literal es *"Con 22 flores el circulo **puede**
no quedar bien formado"*, y `calcular-precio` acepta y cobra esa cantidad sin chistar —
verificado en QA: 22 flores → 200, total $555.

Pero la pantalla solo ofrecía las dos alternativas ("Usar 20" / "Usar 48"): **no había forma de
seguir con lo pedido**. Quien quería 22 terminaba llevándose 20 sin haberlo decidido.

**Fix:** tercer botón **"Seguir con N"** con su precio, visualmente distinto de las alternativas
(borde, no relleno) para que no parezca la opción recomendada ni quede escondida. Nuevo método
`continuarDeTodosModos()`.

Y como al continuar la cantidad NO es una de las válidas, el recuadro de confirmación deja de ser
un ✅ verde: pasa a ⚠️ ámbar (`cantidadConAviso`) mostrando el mensaje real del back, para que el
cliente no crea que su ramo va a quedar como los de tamaño estándar. `mensajeCantidad` ya no
exige `valida` para mostrar el mensaje del back — así el aviso viaja tal cual en los dos casos.

**Lección (segunda vez en este módulo):** cuando el back manda un mensaje con "puede", es una
advertencia, no un bloqueo. Antes se había perdido la distinción entre sus tres mensajes por
mostrar un texto genérico; ahora se perdía la distinción entre "avisar" y "prohibir". El criterio
es el mismo: **la decisión es del usuario, el sistema informa.**

### FIX — el papel se oculta POR COMPLETO al cliente (2026-08-14)

**Corrección del dueño**, tras el fix anterior: *"el papel no se muestra en el armado del ramo
para el cliente, ese va por default si está en el rango pero **se cobra internamente**, y lo
sigues mostrando como 3 × 15"*.

El fix previo solo lo sacaba de la lista **cuando era automático**, y además le había puesto el
desglose "3 pliego(s) × $5.00 = $15.00". Seguía visible en dos lados:
1. La lista de accesorios, cuando NO era automático (el caso del ramo de 20 con umbral 20).
2. El resumen, como renglón propio `📄 Papel (3 pliego(s) × $5.00) — $15.00`.

**Ahora:** el papel **nunca** aparece — ni como opción, ni como línea, ni como aviso. No es una
decisión del cliente en ningún caso: si el ramo está en rango, el back lo agrega y se cobra por
dentro; si no lo está, no se cobra.

⚠️ **El costo NO se esconde del total, se funde en la línea de flores** (`subtotalFlores` =
`precioBase + precioPapel`). Quitar el renglón sin sumarlo ahí habría dejado un descuadre visible:
las líneas no darían el total y el cliente lo notaría. **Verificado contra QA** (48 flores +
Corona): línea de flores $1,225 + accesorios $50 = **$1,275**, igual al `total` del back.

También se dejó de mandar el papel en `accesorios` (antes se auto-marcaba). El back lo agrega
solo; mandarlo era inofensivo porque deduplica —probado: 48 flores con y sin mandarlo dan el
mismo total— pero es más limpio no depender de eso.

**Conflicto con una instrucción anterior, pendiente de aclarar:** al describir el flujo, el dueño
había dicho que con 1 o 2 flores *"se le pregunta si quiere papel"*. Con este cambio ya no se
pregunta nunca. Si quiere recuperar esa pregunta para ramos chicos, es volver a listarlo solo
cuando `!papelForzado` — pero entonces vuelve a ser visible, que es justo lo que pidió quitar.

### Campos de configuración de urgencia + costo del material (2026-08-14)

Tres cosas que el back confirmó y ya se pueden llenar desde las pantallas. **No conectan ningún
cobro por sí solas** — por eso se agregaron sin esperar al redespliegue de QA.

| Pantalla | Campo | Para qué |
|---|---|---|
| Tipos de flor | **Costo del material ($)** (`precioCosto`) | Lo que a él le cuesta la flor. No se le muestra al cliente: el back lo sincroniza al producto sombra y de ahí sale el margen en los reportes de ganancia, igual que cualquier producto |
| Cantidades | **Mínimo de horas** (`horasMinimasAnticipacion`) | Por debajo de eso el pedido **se rechaza** (un ramo de 100 para mañana no se puede) |
| Cantidades | **Extra de un día para otro ($)** (`precioUrgencia`) | Lo que se cobra de más cuando sí se puede pero es con prisa |
| Lugares de entrega | **Envío ($)** y **Horas extra** | Solo los usa flores eternas — marcados con 🌹 en la pantalla para que no se lean como algo que afecte a todos los pedidos |

⚠️ **`horasMinimasAnticipacion` y `precioUrgencia` NO son lo mismo, y confundirlos cuesta dinero:**
la primera decide si **se puede**; la segunda, si **se cobra extra**. Un ramo que no da tiempo se
rechaza, no se cobra más caro.

**El campo de mano de obra en Cantidades se dejó pero en desuso** (placeholder "Va en el precio
por flor"). La mano de obra terminó yendo dentro de `TipoFlor.precioPorFlor` — decisión del dueño,
y además escala sola con el tamaño del ramo. No se quitó de la pantalla por si cambia de opinión;
el back lo ignora mientras esté en `null`.

### El contrato de urgencia — lo que falta conectar y por qué está en pausa

El back entregó el flujo completo, **pero QA todavía corre un build anterior al fix** (lo
confirmaron probando en vivo: llega `precioUrgencia` pero no `entregaValida` ni `requiereAnticipo`).
Hasta que redesplieguen, ese build **todavía tiene el bug del 150%**.

Contrato ya acordado, para cuando se conecte:

```
calcular-precio  → entregaValida:false + mensajeEntrega   → NO se puede pedir, corregir fecha
                 → requiereAnticipo:true                   → savePedido con tipoPedido:'APARTADO'
                 → montoAnticipoSugerido (50% del total)   → POST /v1/abonos/{pedidoId}
```

**El 50% es enganche del total, no dinero extra** — ramo de $960 → $480 ahora, $480 al entregar.
Lo confirmó el dueño con números después de que la primera redacción del back sugería cobrar 150%.

`precioUrgencia`, igual que `precioManoDeObra`: **sumado en `total`, sin línea aparte** para el
cliente.

**Archivos modificados:** `flores.model.ts` (`precioCosto`, `horasMinimasAnticipacion`,
`precioUrgencia`, `fechaHoraEntrega`, y los 4 campos nuevos del response),
`lugar-entrega.model.ts` (`costoEnvio`, `horasExtraAnticipacion`),
`catalogos-flores.component.ts/.html`, `gestion-lugares.component.ts/.html/.scss`.

**Verificado con `ng build` sin errores.** ⚠️ No probado contra QA: estaba en 502 (redesplegando)
durante todo el cambio.

## FIX FLORES — EL PAPEL SALÍA COMO CASILLA OPCIONAL EN UN RAMO QUE YA TENÍA PLIEGOS (2026-08-14)

**Reportado con captura:** en «Arma tu ramo», con 20 flores, el paso 4 mostraba
`☐ Papel (tiene costo)` como opción. El dueño: *"ya habíamos quedado que entre 1 y 5 flores
entonces sí se ponía el papel, porque cuando configuro los ramos ya puse cuántos pliegos usaría"*.

**No era un bug de código — eran dos configuraciones sin coordinar.** Verificado en QA:

| Dónde se configura | Valor |
|---|---|
| Accesorios → Papel → «Obligatorio con más de» | **20** |
| Cantidades → 20 flores → pliegos | 3 |
| Cantidades → 48 flores → pliegos | 5 |
| Cantidades → 62 flores → pliegos | 7 |

El corte estaba en 20 y la comparación del back es **estrictamente mayor**, así que un ramo de
exactamente 20 cae del lado "opcional" — aunque tenga sus 3 pliegos ya registrados. Los de 48 y
62 sí entraban solos. El dueño configuró los pliegos por tamaño esperando que eso bastara; el
umbral es un segundo número, en otra pestaña, que nadie cruzaba con el primero.

### Lo que se hizo

1. **Alerta en Catálogos → Accesorios** que detecta la incoherencia: lista los tamaños que tienen
   pliegos configurados pero quedan **por debajo o igual** al umbral (`<=`, porque el back usa
   `>`), y dice qué número poner. Getters `papel`, `tamanosSinPapelAutomatico`,
   `menorTamanoConPliegos`.
2. **`papelForzado` en el configurador ahora obedece al back.** Antes calculaba el umbral por su
   cuenta; ahora, en cuanto hay cálculo, usa `calculo.papelObligatorioAplicado`. La cuenta local
   queda solo como anticipo mientras el request viaja (evita que la casilla parpadee).

   ⚠️ **Esto importa más de lo que parece:** quien agrega y cobra el papel es el back. Si el front
   lo escondiera por su cuenta creyendo que va incluido y el back no lo agregara, **el ramo saldría
   sin papel y sin cobro** — el cliente nunca lo eligió y nadie lo facturó. Esconder ≠ incluir.

### Acción del dueño (es dato, no código)

Poner «Obligatorio con más de» en **5** para que el papel se pregunte solo en ramos de 1 a 5
flores y vaya incluido de 6 en adelante. Con el umbral en 20 el ramo de 20 seguirá saliendo como
opcional por más que tenga pliegos.

### Propuesta anotada al back

Que el papel se derive de **`CantidadFlorValida.pliegos`**: si el tamaño tiene pliegos
configurados, lleva papel; si no, se pregunta. Un solo lugar donde configurarlo, imposible de
desalinear — hoy son dos números en dos pestañas distintas que tienen que concordar a mano.
Es sugerencia, la decisión es suya.

**Archivos modificados:**
- `src/app/flores/catalogos/catalogos-flores.component.ts` → 3 getters nuevos
- `src/app/flores/catalogos/catalogos-flores.component.html` → alerta de incoherencia
- `src/app/flores/configurar/configurar-ramo.component.ts` → `papelForzado`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos**, y el
estado real de QA comprobado con curl antes de tocar nada (no se asumió del documento).

---

## FIX MENÚ — «Zonas y envío» de Flores saltaba el acordeón a Inventario (2026-08-14)

**Reportado:** al entrar a *Flores eternas → 📍 Zonas y envío*, el menú se quedaba abierto en
**Inventario**, no en Flores.

**Causa:** las dos entradas apuntaban a la misma URL (`/lugares-entrega`) y el sidebar resuelve el
grupo activo **por la ruta** (`GROUP_ROUTES` en `navbar.component.ts`). Con una ruta compartida no
hay forma de saber desde qué menú entró el usuario — `computeActiveGroup()` devolvía siempre
`misproductos`, que es donde esa ruta estaba registrada.

**Fix:** la entrada de Flores tiene ahora su **propia dirección**, `/flores/zonas`, declarada en
`flores-routing.module.ts` como alias que carga el mismo `LugaresEntregaModule`. Cada menú
conserva su contexto y `routerLinkActive` resalta solo el subitem correcto.

**No duplica la pantalla ni el código:** webpack detectó que el módulo ahora cuelga de dos puntos
de entrada y lo movió a un chunk compartido (`default-src_app_lugares-entrega_...`). Es un punto
de entrada más, no una copia.

**Alternativa descartada:** distinguir por query param (`/lugares-entrega?desde=flores`). Obligaba
a meter el query param en `computeActiveGroup()` y a configurar `routerLinkActiveOptions` con
`queryParams: 'exact'` en **ambos** links para que no se resaltaran los dos a la vez. Más piezas
acopladas para el mismo resultado.

### ⚠️ Trampa del método de prueba — navegar fuera de la zona de Angular ensucia el diagnóstico

Verificando con Playwright vía `router.navigateByUrl()` desde `page.evaluate()`, los componentes
**se acumulaban en el DOM** (4 navegaciones = 4 componentes vivos), lo que parecía una fuga grave
introducida por la ruta nueva. **Era artefacto del método:** la navegación ocurre fuera de la zona
de Angular, no corre el ciclo de detección de cambios y el `router-outlet` nunca destruye la vista
anterior. Con **clics reales sobre el menú** hay exactamente un componente por vez.

Es la contraparte de la lección ya anotada para pantallas públicas (ahí `ngOnInit` ni siquiera
disparaba las peticiones). **Regla:** el truco de inyectar sesión + `navigateByUrl` sirve para
*llegar* a una pantalla guardada, pero **nunca** para concluir nada sobre montaje/destrucción de
componentes — para eso, clic real.

Segundo detalle del mismo método: el JWT de prueba necesita el claim **`roles`** (no `role`) y
`idUsuario`, que es lo que lee `AuthService.setRolesFromToken()`; con la clave equivocada el guard
de admin redirige a `/tienda/buscar` y la prueba mide otra pantalla sin avisar.

**Archivos modificados:**
- `src/app/flores/flores-routing.module.ts` → ruta alias `zonas`
- `src/app/navbar/navbar.component.html` → el link de Flores apunta a `flores/zonas`
- `src/app/navbar/navbar.component.ts` → `flores/zonas` en `GROUP_ROUTES`
- `src/app/flores/entregas/config-entregas.component.html` → el enlace del texto también

**Verificado con `ng build` y con clics reales en el menú:** `/flores/zonas` → grupo `flores`;
`/lugares-entrega` → grupo `misproductos`; un solo componente montado en cada caso.

---

## FIX FLORES — BLOQUEO DEFENSIVO CUANDO EL CARGO URGENTE NO SE APLICA (2026-08-14)

**Situación:** el dueño probando en vivo reporta que el cargo urgente no sube el total. Tercera
verificación contra QA, con todo descartado:

| Qué se descartó | Cómo |
|---|---|
| El nombre del campo | 4 variantes (`urgente`, `esUrgente`, `entregaUrgente`, `"true"`) → idéntico |
| La configuración del dueño | `fechas-disponibles` devuelve `cargoUrgencia: 50` para ese mismo tamaño |
| El front | Payload capturado del navegador: manda `urgente:true` + `fechaHoraEntrega` |

Queda solo el despliegue del back. **Su arreglo existe pero no está en QA.**

### El riesgo no era cosmético — por eso se bloquea la venta

Con `requiereAnticipo: false`, un ramo urgente **no solo se cobra sin el extra: nace `NORMAL` en
vez de `APARTADO`**. El taller lo arma con prisa, gratis, y sin haber recibido el 50% de enganche.

Nuevo getter `cargoUrgenteNoAplicado`: pidió urgente **+** el tamaño tiene cargo **+** el cálculo
volvió sin él → aviso visible y botón de confirmar deshabilitado.

**⚠️ Por qué NO se suma el cargo en el front**, que era lo tentador: la urgencia **no tiene
`varianteId`** (a diferencia del papel, los accesorios o el envío), así que el front no puede
crear su línea en `savePedido`. Sumarlo solo al total mostrado enseñaría un número distinto al que
se cobra — peor que no vender.

**Se apaga solo** en cuanto el back devuelva `precioUrgencia`. No hay que acordarse de quitarlo.

### 🟠 Hallazgo aparte — en PRODUCCIÓN los GET de flores piden token

```
PROD  GET  /v1/cinta/activos              → 200 (público, ok)
PROD  GET  /v1/tipos-flor/getAll          → 404 "Token invalido o expirado"
PROD  POST /v1/flores/fechas-disponibles  → 404 "Token invalido o expirado"
```

En QA responden 200 sin token. Como `/flores/ramos` y `/flores/configurar` son **rutas públicas**
del front, tal como está prod un visitante sin cuenta vería la pantalla rota. Probablemente el
mismo `qa → main` pendiente. Reportado; no bloquea porque las pruebas van en QA.

**Archivos modificados:**
- `src/app/flores/configurar/configurar-ramo.component.ts` → `cargoUrgenteNoAplicado`
- `src/app/flores/configurar/configurar-ramo.component.html` → aviso + `[disabled]`

**Verificado con `ng build` sin errores.**

---

## FIX FLORES — LA ZONA DE ENTREGA AHORA ES OBLIGATORIA (2026-08-14)

**Reportado:** *"no se seleccionó una zona de entrega y deja pasar… la zona es requerida"*. El
paso 6 nació como opcional (`<option>Sin especificar</option>`) y se podía confirmar sin decir a
dónde iba el ramo.

**Fix:** hay que elegir **una zona** o marcar **«Voy a recoger en la tienda»** — una de las dos.
Getter `entregaSinDefinir`; el botón de confirmar se deshabilita y sale un aviso diciendo qué
falta (mismo criterio que la pantalla de configuración de entregas: un botón gris sin explicación
deja al usuario atorado). El placeholder del selector pasó de "Sin especificar" a
"Elige la zona de entrega…", deshabilitado, igual que el paso 1.

**Verificado contra QA real:** sin zona → botón apagado + aviso; con "recoger en la tienda" →
habilitado; con zona elegida → habilitado.

### ⚠️ Riesgo abierto que esto destapa — puede dejar sin envío a los clientes

`GET /v1/lugares-entrega/getAll` responde **401 sin sesión** (por eso el fix anterior de no
pedirlo cuando no hay sesión). **No se pudo confirmar qué responde a un cliente logueado que NO es
admin.** Si también lo rechaza:

- El cliente no vería ninguna zona en el selector.
- Y como la zona ahora es obligatoria, **su única salida sería "recoger en la tienda"** — o sea,
  nadie podría pedir entrega a domicilio.

Preguntado al back, junto con la petición de hacer público ese GET. **Si resulta que sí lo
rechaza, hay que resolverlo antes de publicar flores** — con la zona obligatoria deja de ser un
detalle y se vuelve un bloqueo de venta.

**Archivos modificados:**
- `src/app/flores/configurar/configurar-ramo.component.ts` → `entregaSinDefinir`, `sinSesion`
- `src/app/flores/configurar/configurar-ramo.component.html` → placeholder, aviso, `[disabled]`

### 💡 Nota de prueba — un JWT inventado no sirve contra el backend real

Para probar con sesión hay que **simular solo el endpoint protegido** (aquí `lugares-entrega`) y
dejar el resto apuntando a QA. Con el token de prueba, la llamada real devuelve 401 → el
interceptor manda a `/login` y la prueba mide otra pantalla sin avisar.

---

## FIX FLORES — LA FRASE SE PODÍA PERDER EN SILENCIO (2026-08-14)

Encontrado al verificar en el código la pregunta del dueño (*"¿el ramo no quedaría guardado en
caso de que ponga una frase nueva?"*). **La respuesta a su pregunta es que sí se guarda** — pero
revisando el camino apareció otra cosa.

### El agujero

El pedido se crea en dos llamadas:

1. `POST /v1/pedidos/savePedido` → crea el pedido con las líneas que **sí** tienen precio.
2. `POST /v1/flores/pedidos/{id}/detalle` → guarda la frase, la zona y la fecha.

La segunda tenía `error: () => this.completarExito(pedidoId)` — **fallaba en silencio** y el
cliente veía igual *"¡Tu ramo quedó registrado!"*.

Para la zona o la fecha eso está bien: el pedido ya quedó cobrado y el admin las completa a mano
desde el detalle. **Para la frase no**, y es un caso distinto de verdad:

- Su texto **vive únicamente en esa llamada** — si falla, se pierde para siempre (la pantalla se
  resetea al salir).
- El ramo se arma **sin listón**, y el cliente ya lo daba por hecho.
- **Nadie se entera**: no llega a la bandeja de frases, así que el dueño tampoco la ve.

O sea: el cliente paga, se va contento, y el ramo sale mal sin que nadie lo note hasta la entrega.

### El fix

Si falla **y había frase**, se avisa mostrando **su propio texto** (para que pueda copiarlo aunque
cierre) y se ofrece **reintentar** sin volver a armar el ramo. Si no había frase, se conserva el
comportamiento silencioso de antes, que ahí sí es correcto.

Nuevo `avisarFraseNoGuardada()` — se llama a sí mismo si el reintento vuelve a fallar, así que el
cliente puede insistir sin quedarse atorado.

**Archivos modificados:**
- `src/app/flores/configurar/configurar-ramo.component.ts` → `finalizarConDetalleRamo()`,
  nuevo `avisarFraseNoGuardada()`

**Verificado con `ng build` sin errores.** ⚠️ No se pudo forzar el fallo contra QA (sigue caído);
el camino de error no está probado en vivo.

---

## FIX FLORES — EL AVISO AL CLIENTE NUNCA SE HABRÍA MANDADO (2026-08-14)

El back implementó las dos notificaciones por correo que se les pidieron:

1. **Al admin** cuando entra una frase personalizada — dispara dentro de
   `POST /v1/flores/pedidos/{id}/detalle`, **no requiere nada del front**.
2. **Al cliente** cuando se le asigna precio (`validar-frase` con `aprobar: true`) — se manda a
   **`detalle.correoContacto`**.

### El problema

`correoContacto` existe en `IRamoPedidoDetalleRequest` desde siempre, pero **ningún componente lo
mandaba** (verificado con grep en todo `src/app`). Llegaba `null`, y el back —correctamente— no
manda nada cuando no hay a quién avisarle. O sea: **el correo al cliente nunca habría salido**, y
nadie se hubiera enterado, porque no es un error, es un `null` silencioso.

Se habría visto como "el back dice que implementó el aviso pero no llega" y se habría investigado
del lado equivocado.

### El fix

`finalizarConDetalleRamo()`: **solo cuando hay frase**, pide el cliente con
`getDataOneCliente(clienteId)` y adjunta `correoContacto` + `telefonoContacto` antes de guardar el
detalle. Se agregó el campo `clienteIdActual` (se guarda en `guardarPedido`) y se extrajo
`enviarDetalleRamo()` para no duplicar la llamada.

Si esa consulta falla, **se manda igual sin contacto**: perder el aviso es malo, perder la frase
es peor.

⚠️ Solo se pide cuando hay frase — no se le agrega una llamada extra a todos los pedidos por un
dato que en los demás casos no se usa.

### `anticipoPagado` — la suposición era incorrecta

Se había supuesto que servía para "ya me lo pagó en efectivo, no generes el pedido del anticipo".
**No es eso:** hoy es solo una bandera informativa, y `validar-frase` **siempre** crea el pedido
`APARTADO` del anticipo sin importar su valor. Mandar `true` generaría un cobro duplicado contra
un pago hecho en efectivo.

**El front NO lo manda** (correcto). Si se quiere ese checkbox funcionando de verdad, el back
necesita cambiarlo y es decisión del dueño, no técnica.

**Archivos modificados:**
- `src/app/flores/configurar/configurar-ramo.component.ts` → `clienteIdActual`,
  `finalizarConDetalleRamo()` adjunta contacto, nuevo `enviarDetalleRamo()`

**Verificado con `ng build` sin errores.** ⚠️ No probado en vivo — QA sigue caído.

---

## FIX — EL ADMIN QUE SE RESETEA A SÍ MISMO SE QUEDABA SIN SESIÓN SIN AVISO (2026-08-16)

Encontrado al revisar el refuerzo del back (access token rechazado al instante tras cambiar
contraseña). Los 4 caminos normales ya cerraban sesión bien; **este quinto no se había mirado**.

**El caso:** un admin abre su **propio** usuario en `/usuarios/buscar` → Editar y pulsa
"🔑 Resetear contraseña". El back invalida su token **en ese momento**. Antes del refuerzo le
quedaban 15 minutos de gracia y no se notaba; ahora su siguiente clic cae en un 401 y lo saca al
login **sin que entienda por qué** — con el agravante de que quizá ni alcanzó a anotar la
contraseña temporal.

**Fix en `resetearPasswordAdmin()`:** detecta `updateUser.id === authService.userIdValue` y
entonces:
- El diálogo de confirmación avisa: *"Es tu propia cuenta: se cerrará tu sesión y tendrás que
  entrar de nuevo con la contraseña temporal."*
- El texto de la contraseña temporal cambia a *"Anótala: la vas a necesitar para volver a
  entrar"* (en vez de "dásela al usuario", que no aplica).
- Al cerrar ese diálogo, **`sesion.cerrarSesionLocal()`** — salida controlada en vez de un 401
  sorpresa.

Para cualquier otro usuario, nada cambia.

**Nuevo en `AuthService`:** getter `userIdValue` (lee el `BehaviorSubject` sin suscribirse, mismo
estilo que `isAdminService`) — hacía falta para poder comparar.

**Archivos modificados:**
- `src/app/auth/auth.service.ts` → getter `userIdValue`
- `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.ts` → `resetearPasswordAdmin()`
  con caso propio, inyecta `SesionService`

**Verificado con `ng build` sin errores.** ⚠️ No probado en vivo — requiere sesión de admin real y
depende de que el back corra `migration_password_actualizado_en.sql` para que el corte inmediato
aplique.

---

## FIX FAVORITOS — DEJABA ENTRAR Y RECIBÍA CON UN ERROR ROJO (2026-08-16)

**Reportado por el dueño** con la respuesta cruda del back:

```
GET /v1/favoritos?pagina=1&size=12
→ { "mensaje": "Tu cuenta todavia no tiene un perfil de cliente completo", "code": 404, ... }
```

*"pero deja entrar"* — y eso era el problema. La ruta solo tiene `AuthGuard`, así que cualquier
logueado entra; y ya adentro le salía un `Swal` rojo de **"Error"** con ese texto. **No está
roto: le falta un paso.** Presentarlo como error hace pensar que el sistema falló.

Mismo callejón en el catálogo: el corazón aparecía para cualquier logueado, y al tocarlo solo
podía darle ese error, sin salida.

### Fix — que el error sea inalcanzable, no más bonito

1. **`/favoritos`** — nuevo `faltaPerfilCliente`. Si el back responde con ese mensaje, la pantalla
   muestra un estado explicativo (*"Para guardar favoritos necesitas completar tus datos… es
   rápido, y con eso también podrás hacer pedidos"*) con botón a `/clientes/agregar`. **Sin popup
   de error.** Cualquier otro fallo sí sigue mostrando el Swal de siempre.
2. **Catálogo** — nuevo `favoritosDisponibles`. `listarIds()` ya fallaba en silencio; ahora,
   **solo si el mensaje menciona "perfil de cliente"**, además esconde el corazón. Un fallo de red
   NO lo esconde (puede ser pasajero y el corazón debe seguir ahí).
3. **`toggleFavorito()`** — red de seguridad por si el corazón alcanzó a mostrarse: ese error deja
   de ser un `Swal` rojo muerto y pasa a ofrecer *"Completar mis datos"* → `/clientes/agregar`.

Mismo criterio que ya se usó al mover el punto de entrada de las reseñas: **el error se vuelve
inalcanzable por diseño** en vez de solo redactarse mejor.

### ⚠️ Se detecta por el TEXTO del mensaje, no por el status

`err.error.mensaje.includes('perfil de cliente')`. No es lo ideal, pero el `code` interno del back
no sirve para distinguir: en esa misma respuesta dice **404**, y en un 401 de otro endpoint
también dice 404. Si algún día el back le da un código propio a este caso, cambiar la condición.

**Archivos modificados:**
- `src/app/favoritos/favoritos.component.ts` + `.html` → `faltaPerfilCliente`, `irACompletarPerfil()`
- `src/app/variante/buscar/buscar.component.ts` + `.html` → `favoritosDisponibles`, `toggleFavorito()`

**Verificado con `ng build` sin errores.** ⚠️ No probado en vivo — hace falta la sesión de un
usuario sin perfil de cliente.

---

## FIX — EL CLIENTE PODÍA MODIFICAR SU PROPIO PEDIDO YA CONFIRMADO (2026-08-16)

**Reportado por el dueño** viendo el detalle de un pedido de flores: *"para el cliente le da la
opción de removerlo, tampoco lo puede hacer en el pedido ¿no?"*.

Tenía razón: el botón **"−"** de cada artículo se le mostraba **también al cliente**. Podía
reducir su propio pedido después de confirmarlo, descuadrando lo que el taller va a preparar
contra lo que ya se cobró.

### Fix

Nuevo `puedeEditarLineas` = **admin** y **que no sea un ramo**.

⚠️ **En un ramo está bloqueado incluso para el admin**, y no es exceso de celo: `eliminarDetalle`
borra una línea suelta **sin recalcular nada**. Quitar flores de un ramo dejaría:
- el **papel** con los pliegos del tamaño viejo,
- la **fecha** con el plazo del tamaño viejo,
- el **cargo de urgencia** sin revisar.

El pedido queda internamente inconsistente y nadie se entera. **Editar un ramo de verdad exige
rehacer la cotización**, que hoy no existe — ver el pendiente de abajo.

### También — se limpia el prefijo interno del nombre

`[Flores eternas] Flor eternal0 - Roja` → `Flor eternal0 - Roja`. Ese prefijo marca los productos
sombra para excluirlos de los buscadores; no tiene por qué salirle al cliente en su pedido.

### ⚠️ Detección de "es un ramo" — frágil y provisional

`esPedidoDeFlores` mira si algún producto trae `[Flores eternas]` en el nombre. **Se le pidió al
back una marca de verdad** en el detalle del pedido. Si alguien renombra esos productos, esto deja
de detectar — pero **falla hacia el lado seguro**: vuelve a permitir editar (el comportamiento
anterior), no bloquea de más.

### ⏳ Pendientes que esto destapa (preguntados al back / al dueño)

1. **El papel se sigue viendo en el detalle.** El dueño quiere que el cliente no lo vea (va
   incluido). Esconder la línea a secas **rompería la suma**: las líneas visibles ya no darían el
   total. La salida limpia es agrupar las líneas internas del ramo en una sola ("Ramo de N
   flores"), pero **no se puede hacer por nombre sin adivinar** — hace falta que el back marque
   qué líneas son internas.
2. **No existe forma de editar un ramo.** El dueño lo pidió explícitamente: *"debe haber una parte
   que sí deje editar las rosas o el armado"*. Hoy solo existe el borrado de líneas sueltas, que
   para un ramo es peor que no tener nada.

**Archivos modificados:**
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.ts` → `puedeEditarLineas`,
  `esPedidoDeFlores`, `nombreVisible()`
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.html` → `*ngIf` en el botón, nombre limpio

**Verificado con `ng build` sin errores.**

---

## FIX FLORES — UN COLOR DESACTIVADO SE PERDÍA SIN DECIR CUÁL (2026-08-18)

**Lo encontró el back**, revisando nuestra pregunta: no hacía falta ningún cambio de su lado, el
dato ya venía y **el bug era del front**.

`GET /v1/flores/pedidos/{id}/detalle` trae `colores[].colorNombre`, leído de **la relación
guardada en el pedido** — no del catálogo. Nosotros lo ignorábamos y cruzábamos `colorFlorId`
contra `colores-flor/por-tipo-flor/{id}`, que **filtra por `activo:true`**: justo el color caído
es el que no aparece ahí.

**Síntoma:** al editar un ramo con un color desactivado después de la venta, esas flores
desaparecían y el admin solo veía *"faltan 10 flores por repartir"* — sin saber de qué color eran,
así que no podía ofrecerle un cambio al cliente.

**Fix:** los colores del ramo que no están en el catálogo activo se separan en
`coloresNoDisponibles` (nombre + cantidad, del propio detalle) y se muestran arriba del reparto:

> ⚠️ Ya no hay **10 Blanca**. Esas flores hay que repartirlas entre los colores de abajo.

**Regla:** para mostrar algo que ya quedó guardado en un pedido, usar lo que trae **el pedido**, no
buscarlo en el catálogo. El catálogo dice qué se puede vender **hoy**; el pedido dice qué se
vendió. Aplica igual a accesorios y frases.

**Verificado en pantalla** simulando un color desactivado (el catálogo devuelve solo "Roja", el
ramo trae "Roja" y "Blanca"): el aviso sale con nombre y cantidad correctos.

---

## FIX REDES — LA PANTALLA SE VEÍA VACÍA: TODO ESTABA ESCONDIDO TRAS ELEGIR PRODUCTO (2026-08-18)

**Reportado como "no veo los cambios en dev y qa".** No era eso: los cambios estaban desplegados
(el título ya decía "📣 Publicar en redes"). El problema era que **4 de las 5 secciones tenían
`*ngIf="seleccionado"`**, así que hasta elegir un producto la pantalla mostraba solo el buscador
y nada más — parecía que no había cargado.

Es la misma molestia que el dueño ya había señalado al preguntar *"elegir producto, ¿a qué se
refiere?"*: ese paso le estaba tapando la pantalla, y no aparece en el flujo que él describió
(video → texto → hashtags → publicar).

### El fix

Se quitó `*ngIf="seleccionado"` de los pasos 2 (contenido), 3 (redes/hashtags), del bloque de
programar y del de publicar. **El producto se sigue exigiendo** — pero al publicar, no para poder
ver la pantalla. `puedePublicar` ya lo validaba; solo faltaba **decirlo**: nuevo aviso
*"⬆️ Falta elegir el producto arriba (paso 1) para poder publicar"*, porque un botón gris sin
explicación deja al admin atorado (mismo criterio que el resto del proyecto).

### ⚠️ Efecto secundario que había que cubrir

Con el formulario visible desde el inicio, **el admin puede escribir el texto ANTES de elegir el
producto**. `seleccionar()` sobrescribía `descripcion` con la sugerencia — le habría borrado lo
que ya redactó, sin avisar. Ahora solo sugiere **si el texto está vacío**.

### 💡 Lección — un `*ngIf` de "requisito previo" puede leerse como "está roto"

Esconder el 80% de una pantalla hasta que se cumpla un paso previo **no se lee como "falta algo",
se lee como "no cargó"**. Y encima llegó como reporte de deploy fallido, que hizo perder tiempo
verificando GitHub y el bundle del servidor.

**Regla:** si un paso es requisito, mostrar el resto **igual** y bloquear solo la acción final,
diciendo qué falta. Nunca dejar la pantalla en blanco esperando.

**Verificado en pantalla** tal cual la abre el usuario (sin producto elegido): se ven los 3 pasos,
el área de arrastrar el video, las pestañas de hashtags y el botón de publicar con su aviso.

---

## FIX REDES — "TIKTOK NO ME DEJA SELECCIONARLO" + LOS HASHTAGS ESCONDIDOS (2026-08-18)

Dos reportes del dueño probando la pantalla en vivo.

### 1. Los hashtags solo aparecían si la red ya estaba marcada

Su flujo es llenar los 3 de corrido: *"pongo el texto, selecciono el radio de Facebook pongo los
hashtags, después Instagram pongo los hashtags, después TikTok"*. Pero el campo estaba detrás de
`*ngIf="redesSel[r] && puedeUsar(r)"`, así que en una red sin marcar no había dónde escribir.

Ahora el campo se ve **siempre**. Si una red se queda sin hashtags no pasa nada — `textoFinal()`
manda solo el texto, sin concatenar. No hay que marcar la red para poder prepararla.

### 2. 🔴 "El de TikTok no me deja seleccionarlo"

**No era un bug: era el tipo.** La pantalla arranca en **Foto**, y TikTok no publica fotos (su API
no tiene ese concepto), así que la casilla salía deshabilitada — con razón, pero **sin que se
entendiera**.

El motivo sí estaba escrito, pero iba dentro del `<label>` de la casilla como un `<small>` gris,
pegado al texto. Se perdía por completo.

**Fix:** el motivo salió del label y pasó a ser un aviso propio en rojo (`.fb-bloqueo`) —
🚫 *"TikTok solo acepta video, no fotos"* — **con la salida al lado**: un botón **"Cambiar a
video"** que lo arregla en un clic, en vez de dejar al admin deducir qué tiene que hacer.

Rojo y no ámbar a propósito: esto **sí impide** publicar en esa red, a diferencia de
`.fb-hint--warn` (el video privado de TikTok en Sandbox), que solo avisa.

### 💡 Un `<small>` dentro de un `<label>` clicable no se lee

Es el mismo patrón que ya falló antes en este proyecto: la explicación de por qué algo está
bloqueado **compite visualmente con la etiqueta** y el ojo la salta. Si un control está
deshabilitado, el motivo va **fuera**, con su propio contraste, y si hay una acción que lo
desbloquea, va junto al motivo.

**Verificado reproduciendo el caso exacto del dueño** (tipo Foto → radio de TikTok): la casilla
sale deshabilitada, el aviso rojo se ve, el botón "Cambiar a video" lo desbloquea, y después de
pulsarlo TikTok se puede marcar y publicar.

---

## FIX `/admin/negocio` — EL FORMULARIO NUNCA CARGABA LO GUARDADO (2026-08-21)

**Reportado con captura:** el horario volvía a los valores por defecto en vez del último
guardado, las 4 URLs salían vacías aunque existieran, y los iconos de Facebook/Instagram/TikTok
no aparecían en el login.

### Una sola causa para las tres cosas

`cargarConfig()` leía **dos niveles distintos de la misma respuesta**:

```ts
this.estado = data.data;                      // ← el nivel correcto
this.horarioForm.patchValue({
  horaApertura: data.horaApertura ?? '09:00', // ← la raíz: siempre undefined
```

`GET /v1/negocio/config` responde envuelto en `ResponseGeneric` (`{ mensaje, code, data, lista }`)
— **comprobado con curl contra QA**, no supuesto:

```json
{"mensaje":"La peticion fue exitosa","code":200,
 "data":{"abierto":false,"whatsappUrl":"","facebookUrl":"https://...","horaApertura":"09:00","horaCierre":"21:00"}}
```

Así que `data.horaApertura` era `undefined` y el `?? '09:00'` metía el valor por defecto. Lo mismo
con las 4 URLs → campos vacíos. Y los iconos del login no salían **porque nunca se llegaron a
guardar**: no era un bug del login (su markup y el servicio ya desenvuelven bien; verificado en
pantalla, con datos salen los 4).

⚠️ Es exactamente la trampa que ya estaba anotada para el módulo chat: *"TODOS los endpoints usan
`ResponseGeneric` — leer siempre `res?.data`"*. Vuelve a costar caro porque **no falla**: devuelve
`undefined` y el `??` lo tapa con un valor plausible.

### Fix — desenvolver en el servicio, no en cada componente

`getEstado()` y `getConfig()` ahora hacen `map(r => r?.data ?? r)`, igual que
`getContactosPublicos()` ya hacía. Así ningún componente puede volver a leer el nivel equivocado.
El login sigue funcionando sin tocarlo (su `res?.data ?? res` recibe el objeto ya plano).

En el componente, un solo objeto para todo, y `||` en vez de `??` para el horario — una cadena
vacía tampoco es un horario válido.

### 🔴 El bug además BORRABA datos

`PUT /v1/negocio/contactos` interpreta `""` como «límpialo». Con el formulario cargando vacío,
darle a **Guardar contactos** mandaba 4 cadenas vacías y **borraba las URLs que ya estaban**.
Es lo más probable detrás del `whatsappUrl: ""` que hoy tiene QA.

Por eso se agregó `configCargada`: los dos botones de guardar quedan deshabilitados (con `title`
explicando por qué) **hasta que se sepa qué hay guardado**, y si el GET falla se quedan
deshabilitados a propósito.

**Regla general:** un formulario que guarda con semántica de «vacío = borrar» no debe poder
guardarse antes de haber cargado. Si la carga falla, guardar destruye.

**Archivos:** `src/app/negocio/negocio.service.ts` (`getEstado`/`getConfig` desenvuelven),
`config-negocio.component.ts` (`cargarConfig`, `configCargada`), `.html` (`[disabled]` + `title`).

**Verificado en pantalla** con el shape real de QA: el horario carga 11:00–18:00 (lo guardado, no
el default), las 4 URLs aparecen llenas, y en el login salen los 4 iconos con el texto
«Local cerrado — abrimos a las 11:00».

---

## FIX `/admin/negocio` + LOGIN — LA HORA NO DECÍA a.m. NI p.m. (2026-08-21)

**Reportado:** *"la hora solo dice 11 y dice a 6 pero no dice si son am o pm"*.

**Causa:** los dos lugares mostraban la hora **cruda** (`"18:00"`), y en el formulario es un
`<input type="time">`, que **se pinta según la configuración del navegador y del sistema**: en
unas máquinas sale en 24 horas y en otras en 12 sin el a.m./p.m. a la vista. O sea, el mismo
horario se leía distinto según quién abriera la pantalla — y "6:00" no se distingue de las 6 de
la mañana.

**Fix:** nuevo `src/app/shared/hora.util.ts` → `horaLegible("18:00")` = `"6:00 p.m."`. El texto va
**al lado del campo**, no dentro: así no depende de cómo el navegador decida pintar el input.

- **`/admin/negocio`**: debajo de cada campo sale la hora en palabras, más un resumen
  `🕐 Abre 11:00 a.m. · Cierra 6:00 p.m.`. El hint dejó de decir "09:00 – 21:00" y ahora dice
  "9:00 a.m. – 9:00 p.m.".
- **Login**: `estadoNegocioTexto` usa la misma función → *"Local cerrado — abrimos a las
  11:00 a.m."*.

⚠️ **Los dos casos borde que rompen un `% 12` ingenuo** (y que sí están cubiertos):
`12:00` es **mediodía → p.m.**, y `00:30` es **12:30 a.m.** — un `% 12` a secas daría "0:30",
que no existe en 12 horas.

**Probado con la función directamente**, que es donde viven los bordes: `09:00`→`9:00 a.m.`,
`18:00`→`6:00 p.m.`, `12:00`→`12:00 p.m.`, `00:30`→`12:30 a.m.`, `23:59`→`11:59 p.m.`; `null`/`""`
devuelven vacío y un texto que no sea `HH:mm` se devuelve tal cual. Y en pantalla: el formulario
muestra `11:00 a.m.` / `6:00 p.m.` con su resumen, y el login el texto completo.

---

## FIX MODO OSCURO — BOTONES BLANCOS CON TEXTO BLANCO: FALTABA UN PATRÓN (2026-08-22)

**Reportado por el dueño en 4 pantallas** (`admin/negocio`, `admin/presentacion`, `rifas/*`):
*"los botones no se ve lo que dice"*. Es una **regresión del acento monocromático**: con el acento
en blanco, todo `color: #fff` que esté encima de un relleno de marca queda invisible.

El barrido de esa migración corrigió 86 declaraciones, pero se le escapó un patrón entero:
**los SCSS que aliasean la marca en una variable propia**.

```scss
$p:  var(--brand-2);
$pd: var(--brand-1);

.cn-btn--save {
  background: linear-gradient(135deg, $p, $pd);   // ← no dice "var(--brand-…)"
  color: #fff;                                     // ← quedó blanco sobre blanco
}
```

El barrido buscaba `background[^;{}]*var\(--(brand-[123]|app-accent)\)`, y con el alias el
`background` no contiene ese texto. **18 archivos** usan alias (`$p`, `$pd`, `$primary`,
`$primary-d`, `$accent`, `$indigo`…). La pasada nueva los detecta por archivo y corrige 8
declaraciones en 7 archivos.

⚠️ **Regla al cambiar la paleta:** el color de marca no solo aparece como hex y como `rgba()` —
también como **variable SCSS que apunta a la variable CSS**. Son tres formas, no dos.

### 💡 `\b` dentro de un template literal NO es el `\b` de una expresión regular

El script no encontraba nada y parecía que no había casos:

```js
new RegExp(`background[^;{}]*\$(${alias.join('|')})\b`)   // ❌ \b = retroceso (U+0008)
new RegExp(`background[^;{}]*\$(${alias.join('|')})\b`) // ✅
```

Con `\b` el patrón termina en `$` (fin de cadena en regex) + un carácter de control, así que nunca
casa. Se ve como "no hay nada que corregir", que es el peor tipo de fallo silencioso.

**Sin confirmar todavía:** en `rifas/agregar` y `rifas/buscar` los botones primarios ya usaban
`var(--app-accent-ink)`, así que **ahí es otra cosa** — hace falta ver la pantalla con datos
reales (el reporte menciona los modales y los checks, no los botones de la pantalla base).

### La causa REAL del "no se ve lo que dice": una regla global pintaba los `<span>`

Los dos arreglos de arriba (los alias `$p`/`$pd` y los botones deshabilitados) eran ciertos pero
**no eran el problema que el dueño estaba viendo**. Al medir el botón en el navegador en vez de
deducirlo:

```
.rf-btn--primary  →  color: rgb(0,0,0)        ← el botón sí tenía tinta negra
                     span interno: rgb(233,233,236)   ← el texto real, casi blanco
```

El culpable es una regla **global** de `styles.scss`, de mucho antes:

```scss
body.theme-dark {
  h1,h2,h3,h4,h5,h6, p, span, label, td, th, li { color: #E9E9EC; }
}
```

Pinta de blanco **cualquier `<span>`**, incluidos los que van dentro de un botón. Con los botones
verdes nunca se notó; con el acento blanco, todo botón cuyo texto vaya envuelto en un `<span>`
quedó invisible. Por eso salía en pantallas sin nada en común.

**Fix:** el texto dentro de un botón hereda el color del botón —

```scss
button span, button label, button p,
.btn span, [class*="-btn"] span, [class*="-btn"] label { color: inherit; }
```

(0,1,2) le gana a (0,1,1), sin `!important`. **Se aplicó también al tema claro**, donde el riesgo
es el espejo: un `<span>` con texto oscuro dentro de un botón de marca verde también desaparece.

### 💡 Tres intentos, y solo el tercero era el bueno

Los dos primeros arreglos se hicieron **leyendo el CSS**; el tercero salió de **medir el elemento
renderizado** (`getComputedStyle` del botón y de su `<span>`). Los dos primeros son correctos y se
quedan, pero ninguno resolvía el síntoma reportado.

**Regla:** ante un "no se ve", medir el elemento real antes de tocar CSS. Leer hojas de estilo no
muestra qué regla ganó la cascada, y aquí la que ganaba estaba en otro archivo y no mencionaba
botones por ningún lado.

**Otros dos hallazgos de la misma medición:**
- **`.sb-hamburger`** (el botón del menú en celular) tenía `background: var(--sb-accent)` con
  `color: #fff` → blanco sobre blanco. Corregido a `var(--app-accent-ink)`.
- **`.rf-btn` no tenía NINGÚN estilo `:disabled`**, así que un botón deshabilitado conservaba el
  relleno blanco entero. Ahora hay una regla global de deshabilitado para modo oscuro (superficie
  oscura + texto apagado), con `[class]` de más para ganar la especificidad a los componentes que
  usan `!important`.

---

## FIX URGENTE PROD — BOTÓN "ABRIR/CERRAR NEGOCIO" DE UN CLIC EN EL MENÚ (2026-08-22)

> Pedido explícito del dueño, marcado como urgente: un acceso directo desde el menú principal
> para abrir/cerrar el negocio sin tener que entrar a Admin → Negocio & Contactos. La hora de
> apertura/cierre **no se toca aquí** — ya estaba configurada de antes en esa pantalla; este
> botón solo activa/desactiva el flag `abierto`, reusando los mismos endpoints que ya existían.

**Ubicación:** entre "Home" y "Tienda" en el menú principal (pedido explícito), visible solo
para admin. Muestra 🟢/🔴 según el estado real (`GET /v1/negocio/estado`, cargado una vez al
detectar sesión de admin) y al hacer clic llama `POST /v1/negocio/abrir` o `/cerrar` según
corresponda — mismos métodos que ya usaba `ConfigNegocioComponent.toggleNegocio()`, sin
duplicar lógica de negocio, solo un segundo punto de entrada más rápido.

**Estado "cargando":** mientras `GET /v1/negocio/estado` no responde, se muestra ⏳ "Negocio…"
(botón deshabilitado) en vez de asumir 🔴 cerrado — mostrar "cerrado" en ese hueco sería un dato
falso, no un "todavía no sé".

**Archivos modificados:**
- `src/app/navbar/navbar.component.ts` → `negocioAbierto`, `activandoNegocio`,
  `cargarEstadoNegocio()`, `toggleNegocioRapido()`; se dispara al detectar `isAdminUser` en
  `userRoles$`
- `src/app/navbar/navbar.component.html` → botón entre Home y Tienda

**Verificado con `ng build --configuration=development` sin errores**, y funcionalmente con
Playwright (clic real → dispara `POST /v1/negocio/abrir` cuando estaba cerrado, la etiqueta
cambia a "🟢 Negocio abierto" tras la respuesta) — confirmado en la posición exacta del menú
pedida.

⚠️ **Nada más se tocó** — cambio puramente aditivo, sin modificar ningún botón, ruta ni
comportamiento existente (instrucción explícita del dueño).

---

## FIX FLORES — MAPA: SIN NÚMEROS DE LAT/LONG AL CLIENTE + "CÓMO LLEGAR" NO USABA EL PUNTO EXACTO (2026-08-22)

> Reportado por el dueño probando en vivo "Arma tu ramo": *"el cliente no tiene por qué saber la
> latitud y longitud, quítalo"* + *"cuando voy a ver 'cómo llegar' no me lleva al lugar que
> seleccioné, solo muestra Tejupilco completo — ¿cuál es el chiste de seleccionar una zona si no
> me va a llevar a donde apunté?"*

### 1. Ya no se muestran los números crudos de lat/long

`SelectorUbicacionComponent.textoCoords` mostraba `📍 18.916234, -100.143567` — datos sin
sentido para un cliente. Ahora dice **"✅ Ubicación marcada"** / "Sin marcar todavía". El dato
real (`lat`/`lng`) se sigue capturando y enviando exactamente igual — solo se dejó de imprimir
en pantalla.

### 2. "Cómo llegar" caía siempre al buscador de texto (nunca al punto exacto)

**Causa encontrada:** en "Arma tu ramo", el pedido se guarda en **dos** llamadas —
`POST /v1/pedidos/savePedido` (que sí llevaba `latitud`/`longitud`) y, justo después,
`POST /v1/flores/pedidos/{id}/detalle` (`finalizarConDetalleRamo()`, para frase/zona/fecha) —
**que no incluía esos 2 campos**. Esa segunda llamada ya reenvía `lugarEntregaId` a propósito
(el comentario del propio código explica que ahí el back guarda `fechaLimitePago`/
`cargoUrgenteMonto`, señal de que sí toca campos de entrega del pedido) — todo apunta a que
`latitud`/`longitud` quedaban en `null` después de esa segunda llamada, aunque la primera sí
las hubiera guardado bien. Por eso `detalle.latitud` volvía vacío al leer el pedido, y
`linkComoLlegar` (en `detalle-pedido`) caía a su fallback de buscar por texto — que para
"Tejupilco" sin más contexto muestra el polígono de todo el pueblo, exactamente lo que describió
el dueño.

**Fix:** `IRamoPedidoDetalleRequest` gana `latitud?`/`longitud?`/`referencias?`, y
`finalizarConDetalleRamo()` los reenvía con los mismos valores ya usados en el `savePedido`
inicial — mismo criterio ya usado en otros lados del proyecto (reenviar los campos que ya se
tienen para que un endpoint de guardado parcial no los borre sin querer).

⚠️ **No confirmado con el back que esto sea 100% la causa** (no hay acceso directo a su código
desde aquí) — es la explicación más consistente con la evidencia (solo el flujo de ramos, que
tiene esta segunda llamada, presentó el problema; el checkout normal, que no la tiene, no fue
reportado). Si el síntoma persiste después de este fix, hay que pedirle al back que confirme si
`POST /v1/flores/pedidos/{id}/detalle` también acepta/persiste estos 2 campos.

**Archivos modificados:**
- `src/app/shared/selector-ubicacion/selector-ubicacion.component.ts` → texto sin coordenadas
- `src/app/flores/models/flores.model.ts` → `IRamoPedidoDetalleRequest` + 3 campos
- `src/app/flores/configurar/configurar-ramo.component.ts` → `finalizarConDetalleRamo()` los reenvía

**Verificado con `ng build --configuration=development` sin errores.** ⚠️ No probado en vivo
contra el back — pendiente que el dueño confirme en QA si el link ya lleva al punto exacto.

---

## FIX FLORES — SE CONFIRMÓ LA CAUSA REAL DEL "CÓMO LLEGAR" + BUSCADOR DE LUGAR EN EL PICKER (2026-08-22)

> El dueño probó con un ramo genuinamente **nuevo** (creado después del fix de arriba) y el
> síntoma seguía igual — el fix de `finalizarConDetalleRamo()` era correcto pero no era la causa
> real. Explicación completa del propio dueño: al elegir "Zacazonapan" en el `<select>` de zona,
> el picker de mapa **no se recentra** — sigue mostrando el centro genérico de Tejupilco. Como el
> mapa no mostraba nada relacionado con la zona elegida, lo más probable es que nunca haya tocado
> el mapa para marcar el punto (¿para qué, si ni siquiera mostraba su zona?) — por eso
> `latitud`/`longitud` seguían en `null` en la práctica, aunque toda la cadena de guardado/lectura
> (`guardarPedido()` → `savePedido` → `GET /detalle` → `linkComoLlegar`) ya estaba correcta de
> punta a punta (confirmado leyendo el código completo otra vez, sin encontrar ningún bug nuevo).

### Causa raíz real — el picker no tiene forma de saber dónde está cada zona

`SelectorUbicacionComponent` siempre arranca en un `centroDefault` fijo (Tejupilco) porque
`LugarEntrega` (el catálogo de zonas) **no tiene lat/lng propio** — no hay ningún dato de dónde
está "Zacazonapan" para que el mapa se recentre solo al elegirla. El componente ya tenía el
gancho listo para esto (`ngOnChanges` reacciona a cambios de `@Input() centroDefault`), pero
nunca se conectó a nada real porque el dato no existe en el back.

**Se le pidió al back agregar `latitud`/`longitud` a `LugarEntrega`** (consulta en el repo
compartido, `CAMBIOS_FRONT.md`, 2026-08-22) — con eso, elegir una zona del select recentraría el
mapa ahí automáticamente. De paso se dejó anotada la idea del dueño para más adelante: cobrar
distinto (o restringir) según qué tan lejos del centroide de la zona caiga el punto marcado —
por si les sirve considerarlo al diseñar el campo nuevo, aunque no se pide implementarlo todavía.

### Mientras tanto — buscador de lugar por texto dentro del picker (sin backend)

Nuevo campo de búsqueda arriba del mapa en `SelectorUbicacionComponent`, usando
**Nominatim/OpenStreetMap** (`nominatim.openstreetmap.org/search`) — gratis, sin API key, mismo
criterio ya usado para elegir Leaflet en vez de Google Maps. Escribir "Zacazonapan centro" y
pulsar 🔍 (o Enter) recentra el mapa ahí; **no coloca el pin solo** — buscar es solo para llegar
rápido a la zona correcta, marcar el punto exacto sigue siendo un toque/clic sobre el mapa, a
propósito (la misma distinción que ya existía entre "el mapa está centrado aquí" y "ya elegiste
este punto", documentada en el propio componente).

Sin resultados o sin red, se muestra un aviso corto sin bloquear — el admin/cliente siempre puede
seguir ubicando el punto a mano si la búsqueda no ayuda.

**Archivos modificados:**
- `src/app/shared/selector-ubicacion/selector-ubicacion.component.ts` → buscador (`terminoBusqueda`,
  `buscando`, `errorBusqueda`, `buscarLugar()`), inyecta `HttpClient`

**Verificado con `ng build --configuration=development` sin errores.** ⚠️ No probado en vivo con
Nominatim real (solo compilación) — pendiente confirmar con el dueño que el buscador sí ubica
zonas reales de la región. El problema de fondo (recentrar solo al elegir zona) sigue sin resolver
hasta que el back agregue lat/lng a `LugarEntrega`.

---

## FIX RONDA DE PENDIENTES — LINK ABONOS→PEDIDO + TEXTO DIAGNÓSTICO + MENÚ (2026-08-25)

> Cierra 3 de los 5 puntos que quedaron documentados en `PENDIENTES_REVISION_QA.md` tras la
> ronda de revisión de esa fecha.

### 1. `/abonos` — el número de pedido ahora es un link al detalle real

Antes era texto plano `#{{ pedidoId }}` en las 3 pestañas (Cuentas por cobrar, Liquidados,
Cancelados) — sin forma de llegar al detalle completo del pedido (historial, datos de entrega,
etc.) sin ir a buscarlo a mano.

**El obstáculo:** `DetallePedidoComponent` no tiene ruta propia — vive embebido dentro de
`MisPedidosComponent` (`*ngIf="mostrarDetalle"`, recibe el pedido completo por `@Input()`, no
por id de URL). La solución no fue darle ruta propia (cambio más grande, arriesgado) sino
enseñarle a `MisPedidosComponent` a leer `?pedidoId=N` de la URL y auto-abrir el detalle — mismo
patrón que ya usaba `AbonosComponent` al revés (`/abonos?pedidoId=N` desde "Cobrar" en
mis-pedidos, ver sección "FIX — 'COBRAR' CRÉDITO SEGUÍA ABRIENDO..." más arriba).

**Implementación:**
- `MisPedidosComponent`: nuevo `pedidoIdDesdeUrl` (leído de `route.snapshot.queryParamMap` en
  `ngOnInit`). Si hay valor, precarga `buscarProd` con ese número y dispara la búsqueda
  correspondiente (`buscarPedidoAdmin()` para admin — el back ya soporta buscar por id exacto;
  `buscarClientePorId()`, nuevo método extraído de `buscarProductos()`, para cliente).
- Nuevo `abrirSiVieneDeUrl()`: se llama en el `next` de ambas búsquedas — si encuentra el pedido
  en los resultados, llama `irDetalle()` automáticamente y limpia el flag (para que una búsqueda
  posterior del usuario no se reabra sola); si no lo encuentra, `Swal` avisando en vez de dejar
  la pantalla en silencio.
- `AbonosComponent`: nuevo `verPedido(pedidoId)` → `router.navigate(['/pedidos/mis-pedidos'], { queryParams: { pedidoId } })`.
  El `<span class="ab-card__id">` pasó a `<button class="ab-card__id ab-card__id--link">` en
  las 3 pestañas — reset de estilos nativos de botón + subrayado punteado en hover (color
  `var(--app-accent)`).

### 2. `/admin/diagnostico-imagenes` — texto explicativo

Solo tenía título + subtítulo genérico ("Solo administradores · Verifica BD ↔ Microservicio") —
mostraba nombres de campos crudos (`imagenPresenteEnMicroservicio`,
`idsSinDatosEnMicroservicio`...) sin contexto de qué hace la herramienta ni cuándo usarla.

**Fix:** párrafo nuevo (`.di-card__help`) explicando en una frase qué compara (BD local vs.
archivo real en el microservicio) y para qué sirve (cuando una foto no aparece en el catálogo y
no se sabe si nunca se guardó o si el archivo se perdió) — con los 2 casos (⚠️/❌) mencionados en
negritas para que se reconozcan al ver el resultado.

### 3. Menú — `/ventas/buscar` (legacy) quitado; "Lugares de entrega" se queda duplicado a propósito

**`/ventas/buscar`:** pantalla del módulo viejo de venta por producto (`BuscarVentaComponent`,
anterior al sistema de variantes), sin ningún diseño (ni modo oscuro). Confirmado que ningún
otro lugar de la app la referencia — se quitó el link del menú (`navbar.component.html:99` +
`GROUP_ROUTES` en `.ts`). El módulo y la ruta siguen existiendo en el código, solo dejaron de
ser accesibles desde el menú — no se borró nada, por si hace falta recuperarlo.

**"Lugares de entrega" duplicado (📦 Inventario + 🌹 Flores eternas):** investigado dónde se usa
el catálogo de zonas — en el checkout del cliente, Venta directa, "Arma tu ramo" y Mis pedidos
(filtrar/editar zona de un pedido). El catálogo en sí es de **toda la tienda**, no solo de
flores — no se puede quitar de ningún lado. Los 2 accesos de menú llevan a la MISMA pantalla de
administrarlo, y esa pantalla tiene 2 campos (costo de envío, horas extra) exclusivos de
flores — de ahí que tenga su propio acceso también desde ahí. Se dejó como estaba (ninguno de
los 2 links se quitó) — es la sección "2.1" que queda pendiente de decisión en
`PENDIENTES_REVISION_QA.md`, sin urgencia.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` → `pedidoIdDesdeUrl`,
  `abrirSiVieneDeUrl()`, `buscarClientePorId()`, hooks en `buscarPedidoAdmin()`
- `src/app/abonos/abonos.component.ts` → `verPedido()`
- `src/app/abonos/abonos.component.html` → 3 `<span>` → `<button>` clickeables
- `src/app/abonos/abonos.component.scss` → `.ab-card__id--link`
- `src/app/admin/diagnostico-imagenes/diagnostico-imagenes.component.html` + `.scss` →
  `.di-card__help`
- `src/app/navbar/navbar.component.html` + `.ts` → quita el link de `/ventas/buscar`

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo — sin sesión de admin/cliente disponible en esta sesión de trabajo.

---

## FIX MODELOS — SCROLL INFINITO IGNORABA LOS FILTROS DE ADMIN (Y LA BÚSQUEDA) (2026-09-05)

**Síntoma reportado:** en `productos/buscar` (Modelos), con el filtro "solo con imagen"
activado, la página 1 salía bien filtrada — pero al bajar el scroll para pedir más productos,
empezaban a aparecer productos SIN imagen, como si el filtro se hubiera dejado de aplicar.

**Diagnóstico (largo, con el dueño probando directo contra prod vía curl):** se descartó
primero caché de Redis en el back (ya se limpió y el problema seguía) y luego cualquier bug en
`buscarProductosAdmin`/`admin/filtrar` del backend (se probó ese endpoint con `size=1`, `10` y
`40` y siempre partió el catálogo correctamente — 33 productos con imagen real de 110 totales,
sin excepciones). El dueño terminó de confirmarlo él mismo comparando el número de página real
(14) contra el total esperado: 110÷8 ≈ 14 páginas (catálogo completo sin filtrar) vs. 33÷8 ≈ 5
páginas (si el filtro sí aplicara) — coincidía con lo primero. Con eso, y viendo en el Network
tab del navegador que al hacer scroll la petición cambiaba de
`admin/filtrar?...&conImagenes=true` a `buscarNombreOrCodigoBarra?nombre=`, quedó claro que el
bug era 100% de este repo, no del backend.

**Causa real:** `AllComponent.buscarProductoScroll()` (el handler de `(scroll)` del contenedor
del grid, ver `onScroll()`/`loadMore()`) SIEMPRE pedía la página siguiente con
`getDataNombreCodigoBarra(pagina, 10, "")` — sin mirar si había filtros de admin activos
(`hayFiltrosAdminActivos`, los mismos checkboxes `mostrarConStock`/`mostrarConImagenes`/etc.) ni
el texto de búsqueda (`buscarProd`, que además mandaba fijo como `""`). La página 1 sí salía
bien filtrada porque `aplicarFiltrosAdmin()`/`buscarProductoSinKey()` sí revisan esos dos casos
— pero el scroll infinito tenía su propio código, sin ese mismo chequeo, y `conOSinBuscar()` (el
método que SÍ decide correctamente a qué endpoint ir en otros casos) nunca se llamaba desde ahí.

**Fix:** `buscarProductoScroll()` ahora usa el mismo criterio que ya usa `conOSinBuscar()`:
- Si `hayFiltrosAdminActivos` → pide la página siguiente vía `adminFiltrar()` con los MISMOS
  filtros (`conStock`, `conImagenes`, `habilitado`, `codigoGenerado`, `fechaDesde`/`fechaHasta`,
  `nombreOCodigo`) que produjeron la página 1, y agrega los resultados a `rows` (sin borrar lo
  ya cargado, igual que antes).
- Si no hay filtros de admin pero sí hay texto de búsqueda → usa `getDataNombreCodigoBarra()`
  pero mandando `this.buscarProd` real (antes mandaba `""` fijo, así que tampoco respetaba una
  búsqueda por nombre en curso al hacer scroll).
- Si no hay ni filtros ni búsqueda → sigue igual que antes (catálogo completo paginado).

**Archivo:** `src/app/productos/producto/all/all.component.ts` (`buscarProductoScroll()`).

**Cambio de humo aparte, mismo día:** se agregó un `console.log('[SMOKE-2026-09-05-A] ...')` en
`AppComponent.ngOnInit()` (se dispara en cualquier pantalla) para poder confirmar en la consola
del navegador, sin ambigüedad, si un build en particular ya estaba corriendo en producción —
útil porque en un punto de esta sesión el dueño reportó que el fix "seguía sin funcionar" y
hacía falta descartar caché de navegador/CDN o un pod que no jaló la imagen Docker nueva antes
de seguir tocando código. Puede quedarse o quitarse más adelante, no afecta nada funcional.

**Commits:** `dev` `a944366`/`e4a9088`, `qa` `8c45ed7`/`ebf264b`, `master` `cc5f896`/`9c12721`
(cherry-pick puntual a `master`, no merge completo de `qa` — `qa` sigue trayendo por delante el
módulo de redes sociales excluido de `master`, ver regla más arriba).

**Verificado:** `tsc --noEmit` + `ng build --configuration=production/qa` sin errores en los 3
ambientes, y confirmado por el dueño en prod (`shop.novedades-jade.com.mx`) tras el deploy.

## BUG RECURRENTE — `<select>` NATIVO ILEGIBLE EN MODO OSCURO (2026-09-08)

> **⚠️ REEMPLAZADO el 2026-10-13 — no volver a aplicar el parche de abajo.** El parche (select blanco con
> letra oscura y `color-scheme: light !important`) volvió a fallar: la regla global de `<option>` les
> ponía la letra del tema (clara de noche) y el fondo del campo (casi transparente en los 4 diseños de
> estilo Clásico) → **menú blanco con letra blanca** (reporte del dueño: *"cuando salían todas las
> opciones aparecía en blanco y no se veían"*; contraste medido 1.1–1.2).
> **Arreglo vigente:** el menú usa el trío `--menu-bg` / `--menu-text` / `--menu-scheme` (fondo sólido,
> letra que contrasta, `color-scheme` del mismo lado), calculado por `TemaService.derivarColoresMenu()`
> con los colores de Personalización; reglas en `styles.scss` ("Menú de opciones"); se quitaron los
> parches de `venta-directa`, `venta-variante`, `gestion-lugares` y `entregas-zona`. Login y Registro
> (`body.sin-diseno`) conservan el parche a propósito. Cómo medirlo: skill `revision-colores` (back,
> `.claude/skills/revision-colores`). Detalle: `CAMBIOS_FRONT.md`, BUG-KEY-38.

> Reporte del dueño: "esto ha estado pasando" — el select de "Lugar de entrega" en
> `venta-directa` se veía con fondo blanco y letras invisibles en modo oscuro, y no era la
> primera vez que se arreglaba este mismo bug en una pantalla distinta.

### Causa raíz

El popup nativo de `<option>` de un `<select>` **no respeta `background-color`/`color` de autor**
(ni variables CSS) en todos los navegadores — el único lever real es la propiedad `color-scheme`,
y ni siquiera `color-scheme: dark` deja el popup consistentemente legible entre navegadores/SO.
El bloque global `body.theme-dark { color-scheme: dark; ... }` (styles.scss línea ~220) hereda
ese `color-scheme: dark` a TODO el árbol, incluidos los `<select>` — eso es lo que dispara el bug.

**El único patrón que garantiza legibilidad cross-browser** (encontrado primero en
`venta-variante`, repetido después en `gestion-lugares`, `entregas-zona`, `mis-pedidos`,
`venta-directa`, `buscar`, `mis-datos`, `clientes-mostrar`): forzar el `<select>` de vuelta a
tema **claro** con colores fijos, sacrificando "verse oscuro como el resto del form" a cambio de
"legible siempre":

```scss
:host-context(body.theme-dark) {
  select.mi-clase {
    color-scheme: light !important;
    background-color: #ffffff !important;
    color: #1f2937 !important;
    border-color: var(--card-border) !important;
  }
}
```

**"Forma de pago" (venta-directa) se ve bien en modo oscuro por un motivo distinto**, no porque
tenga este parche: es un `<p-dropdown>` de PrimeNG, no un `<select>` nativo — renderiza su propio
panel `<div>` (`appendTo="body"`, ver `.p-dropdown-panel` en `styles.scss`), así que nunca choca
con la limitación del popup nativo. Migrar los `<select>` problemáticos a `<p-dropdown>` sería el
arreglo "de raíz", pero es un cambio de componente (no solo CSS) — de momento se optó por seguir
con el parche de `color-scheme` porque ya es un patrón probado y no cambia el markup/comportamiento.

### Por qué seguía pasando pantalla por pantalla

Cada vez que aparecía un `<select>` nuevo (o uno viejo entraba a modo oscuro por primera vez), el
parche se aplicaba SOLO a esa clase/componente puntual — no había ninguna regla que cubriera
`<select>` en general, así que el bug volvía a aparecer con cada select nuevo.

**Arreglo permanente (2026-09-08):** se agregó una regla GLOBAL en `src/styles.scss`, al final del
bloque `body.theme-dark { ... }` (después de `.form-control, .form-select`):

```scss
select, select.form-select {
  color-scheme: light !important;
  background-color: #ffffff !important;
  color: #1f2937 !important;
  border-color: var(--card-border, #2A2A2E) !important;
}
```

Esto cubre CUALQUIER `<select>` de la app en modo oscuro, exista o no un parche puntual para su
clase — es la red de seguridad. Los parches por componente que ya existían (más específicos, ej.
`select.pk-input`, `select.vd-entrega__input`) se dejaron tal cual y siguen ganando donde ya
estaban (no hacen falta, pero no estorban). Se puso al final del bloque a propósito: ante un
empate de especificidad con `.form-select` (mismas 2 clases), gana la regla declarada después en
el archivo — por eso se repite `select.form-select` explícitamente ahí mismo.

### Modo claro — revisado, sin bug

En modo claro no hay ningún `color-scheme: dark` heredado (el bloque `body.theme-light` fija
`color-scheme: light` desde el inicio del archivo), así que el `<select>` nativo usa el
comportamiento por default del navegador (popup claro, texto oscuro) — legible sin necesidad de
ningún parche. Confirmado que no existe ninguna regla en `body.theme-light` que reintroduzca
`color-scheme: dark` para selects.

### "El día" (día de entrega semanal en `gestion-lugares`)

El `<select>` de día de entrega semanal en `gestion-lugares.component.scss` (clase
`select.pk-input`) ya tenía el mismo parche puntual aplicado (commit de esta sesión, ver abajo) —
confirmado legible en ambos modos.

### Archivos con el parche puntual ya aplicado (más el global de arriba como respaldo)

- `src/styles.scss` — regla global nueva (`select, select.form-select`)
- `src/app/variante/venta-variante/venta-variante.component.scss` — original, `select.form-select`
- `src/app/lugares-entrega/gestion/gestion-lugares.component.scss` — `select.pk-input` (día de
  entrega semanal)
- `src/app/entregas-zona/entregas-zona.component.scss`
- `src/app/variante/venta-directa/venta-directa.component.scss` — `select.vd-entrega__input`
  (Lugar de entrega)
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` — `.mp-entrega-select`, dentro del
  `<style>` inyectado por SweetAlert2 (usa `body.theme-dark` real, no `:host-context`, porque el
  modal vive fuera del `<app-root>`)
- `src/app/variante/buscar/buscar.component.scss`
- `src/app/clietes/mis-datos/mis-datos.component.scss`
- `src/app/clietes/clientes-mostrar/clientes-mostrar.component.scss`

**Regla a futuro:** cualquier `<select>` nuevo ya queda cubierto por la regla global de
`styles.scss` — no hace falta acordarse de repetir el parche por componente salvo que se quiera
un color de fondo/borde distinto al default (`#ffffff`/`#1f2937`).

---

