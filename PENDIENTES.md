# Pendientes

> Trabajo vivo rescatado de `CLAUDE.md`. Revísalo antes de empezar una tarea.

## PENDIENTE — Icono parpadeante «hay un mensaje que necesita a una persona» en todas las páginas (2026-11-28)

Pedido del dueño: cuando un cliente pide a una persona **dentro del horario** del negocio (el bot se aparta y la conversación queda marcada),
mostrar en **todas las páginas** un icono **parpadeando** que al tocarlo lleva a **Sistema → WhatsApp** (`admin/whatsapp`) y deja de parpadear al atender.
- **Debe ser DISTINTO** del icono de WhatsApp de las redes sociales que ya existe (el link al WhatsApp del negocio), para no confundirse.
- **Fuera de horario no sale el icono**: solo llega el correo.
- **Sonido configurable** (con o sin), por persona; no fijo.
- **Solo ROLE_ADMIN por ahora**, pero como permiso que se pueda abrir a otros roles (Gestión de roles), no un `if` fijo.
- Necesita un endpoint del back que cuente las conversaciones que esperan a una persona (consulta cada pocos segundos). Detalle y decisiones abiertas
  en `PLAN_WHATSAPP_BOT.md` del back (rama `feature/whatsapp-cloud-api`).

## PENDIENTE — MIGRACIÓN DE COMPONENTES A DARK/LIGHT THEME

> Revisión completa por agentes (2025-05-20). Ningún componente tiene `:host-context` excepto login y registro (parcial).
> Todos necesitan agregar `:host-context(body.theme-dark)` y `:host-context(body.theme-light)` en su SCSS.

### CRÍTICO — se ven muy mal en dark mode
| Componente | Archivo SCSS | Problema principal |
|---|---|---|
| Agregar rifa | `rifas/agregar-rifa/agregar-rifa.component.scss` | 50+ colores hardcodeados, fondo blanco |
| Diagnóstico imágenes | `admin/diagnostico-imagenes/diagnostico-imagenes.component.scss` | 40+ colores, fondo púrpura claro |

### ALTO — claramente rotos en dark mode
| Componente | Archivo SCSS | Problema principal |
|---|---|---|
| Agregar producto | `productos/producto/add/add.component.scss` | Gradiente rosa `#fff5f7`, fondo blanco |
| Detalle producto | `productos/producto/detalle-producto/detalle-producto.component.scss` | Gradiente rosa, bordes grises |
| Visor imágenes (all) | `productos/producto/all/all.component.scss` | Modal blanco, hover rosa/rojo |
| Venta directa | `variante/venta-directa/venta-directa.component.scss` | Split blanco, panels fijos |
| Visor variante | `variante/venta-variante/venta-variante.component.scss` | Modal blanco |
| Actualizar variante | `variante/update-variante/update-variante.component.scss` | Gradiente morado/teal hardcodeado |
| Detalle pedido | `pedidos/detalle-pedido/detalle-pedido.component.scss` | 23 colores, fondo blanco |
| Historial MP | `pedidos/historial-mp/historial-mp.component.scss` | 18 colores, badges fijos |
| Add venta | `ventas/venta-producto/add-venta/add-venta.component.scss` | 15 colores, cards blancas |
| Buscar rifa | `rifas/buscar-rifa/buscar-rifa.component.scss` | Fondo púrpura fijo |
| Rifa mes | `rifas/rifa-mes/rifa-mes.component.scss` | 10 colores |
| Config negocio | `admin/config-negocio/config-negocio.component.scss` | Fondo rosa gradiente |
| Presentación imágenes | `admin/presentacion-imagenes/presentacion-imagenes.component.scss` | Fondo rosa/rojo |
| Chatbot | `chatbot/chatbot.component.scss` | Header gradiente rosa/púrpura |

### MEDIO — se notan pero siguen legibles
| Componente | Archivo SCSS | Problema |
|---|---|---|
| Detalle productos | `productos/producto/detalle-productos/detalle-productos.component.scss` | Fondos rosa pálido |
| Update producto | `productos/producto/update/update.component.scss` | Cards blancas |
| Detalle variante | `variante/detalle-variante/detalle-variante.component.scss` | Cards blancas, bordes grises |
| Cache admin | `admin/cache/cache.component.scss` | Fondo oscuro fijo (roto en light) |
| Reconciliación imágenes | `admin/reconciliacion-imagenes/reconciliacion-imagenes.component.scss` | Header naranja fijo |

### BAJO — menor impacto
| Componente | Problema |
|---|---|
| `mis-datos.component.scss` | 2 colores hardcodeados |
| `loading.component.scss` | Spinner azul fijo |
| `buscar.component.scss` (variante) | Bordes y texto |
| `home.component.scss` | Texto blanco fijo (funciona en ambos) |

### Estrategia de fix
Para cada componente: agregar al final de su SCSS:
```scss
:host-context(body.theme-dark) {
  // fondo del wrapper → var(--app-bg) o glassmorphism
  // cards → rgba(255,255,255,0.05) + backdrop-filter
  // texto → #e2e8f0
  // bordes → rgba(255,255,255,0.08)
  // gradientes de header → versión oscura del mismo color
}
:host-context(body.theme-light) {
  // fondo → var(--app-bg) = #f1f5f9
  // cards → #ffffff con sombra
  // texto → #1e293b
}
```

---

---

## 🔴 FIX — "Error al cambiar la contraseña" sobre una operación que SÍ funcionó (2026-08-16)

**Reportado por el back:** con curl, `PUT /v1/auth/cambiar-password` responde **200** y el log del
pod confirma el éxito, sin rastro de error. Pero probando en la app real, la pantalla pinta
**"Error al cambiar la contraseña"** — y la contraseña **sí queda cambiada** (confirmado
entrando con la nueva).

### Causa — Angular revienta al parsear un 200 que no es JSON

`http.put<any>(...)` usa `responseType: 'json'` por default. Si el back contesta un **texto
suelto** (`ResponseEntity.ok("Contrasena actualizada correctamente")` en Spring → `text/plain`),
Angular **falla al parsearlo y dispara el callback de `error` aunque el status sea 200**. El
componente entra a su `catch` y muestra el mensaje de fallback.

Encaja con todo lo observado:
- El back no ve ningún error **porque no lo hubo** — la petición fue un 200 limpio.
- La contraseña **sí se cambia**: el back ya hizo su trabajo antes de que el front tropiece.
- Los **errores de verdad sí se ven bien**: los arma su `@ControllerAdvice` como JSON, y ésos
  parsean sin problema. **Solo el camino de éxito fallaba.**

El texto exacto que reportó el usuario (*"error al cambiar contraseña"*) es literal del `catch`
de `forzarCambioPassword()` en `login-form.component.ts` — el modal que sale justo después de un
reseteo de ADMIN, que es el escenario que el back estaba probando.

### Fix — parseo tolerante, indiferente a lo que devuelva el back

Nuevo `parseoTolerante()` en `AccederService`: pide la respuesta como **texto** y la convierte a
objeto **solo si de verdad es JSON**; si no, la envuelve como `{ mensaje, data }`.

**Si el back devuelve JSON, el comportamiento es idéntico** — por eso se pudo aplicar sin esperar
a confirmar el `Content-Type` real (no se pudo verificar en vivo: hace falta una sesión válida y
no hay credenciales de prueba).

Aplicado a los 3 endpoints de contraseña, que comparten la forma:
- `AccederService.cambiarPassword()`
- `AccederService.restablecerPassword()` (mismo riesgo en "olvidé mi contraseña")
- `UsuarioService.resetearPassword()` — ahí el síntoma habría sido distinto: la contraseña
  temporal saliendo como `—` en vez de reventar, porque el componente lee `res?.data`.

### ⚠️ Cómo confirmarlo en 10 segundos

DevTools → Network → cambiar la contraseña → mirar el `Content-Type` de la respuesta de
`cambiar-password`. Si dice **`text/plain`**, era esto. Si dice `application/json`, la causa es
otra y hay que seguir buscando (el fix no estorba en ningún caso).

**Archivos modificados:**
- `src/app/login/acceder.service.ts` → `parseoTolerante()`, `cambiarPassword()`, `restablecerPassword()`
- `src/app/shared/usuario.service.ts` → `resetearPassword()`

**Verificado con `ng build` sin errores.** ⚠️ **Hipótesis bien fundada, no confirmada en vivo.**

---

---

## 🔴 FIX — "Mis pedidos" quedaba VACÍA para cualquier cliente real (2026-08-16)

**Reportado por el dueño** probando con una cuenta de cliente de verdad (`perse`, ROLE_USUARIO):
generó un pedido de ramo, y en "Mis pedidos" **no le aparecía nada**. Junto con la respuesta cruda:

```
GET /v1/clientes/buscarPorIdCliente/69   (69 = idUsuario)
→ { "mensaje": "No autorizado", "code": 404, ... }
```

### Causa — se pedía el cliente con el id equivocado, y el fallo era mudo

`mis-pedidos` resolvía el cliente así:

```ts
this.clienteService.getDataOneCliente(this.idUsuario).subscribe((data: any) => {
  if (data && data.data) { this.clienteId = data.data.id; ... }
});   // ← sin error handler
```

Dos problemas encadenados:

1. **Id equivocado.** `getDataOneCliente` pega a `/v1/clientes/buscarPorIdCliente/{id}` — espera el
   id de **cliente**, y se le mandaba el de **usuario**.
2. **Sin `error`.** Al fallar, no pasaba absolutamente nada: ni pedidos, ni aviso, ni consola. La
   pantalla se quedaba en "Sin pedidos" para siempre.

**Por qué nadie lo había notado:** el dueño siempre prueba **como admin**, y admin entra por la
otra rama (`buscarPedidoAdmin()`). La rama del cliente estaba rota y sin usar.

### Fix

- Se usa **`usuarioService.buscarClientePorIdUsuario(idUsuario)`**, que es literalmente la
  traducción usuario → cliente, y la que ya usaban `venta-variante` y el configurador de ramos
  para esto mismo.
- Nuevo `sinPerfilCliente`: si no hay cliente, la pantalla lo dice y ofrece
  **"Completar mis datos"** → `/clientes/agregar`, en vez de un "Sin pedidos" engañoso.

### ⚠️ Los otros 3 usos de `getDataOneCliente` tienen la misma duda

`mi-perfil`, `mis-datos` y `detalle-productos` **también le pasan el `idUsuario`**. Si el endpoint
de verdad espera el clienteId, esas tres pantallas están igual de rotas para clientes reales — y
por el mismo motivo nadie lo ha visto (se prueban como admin).

**No se tocaron**: no se pudo confirmar en vivo qué id espera el endpoint (hace falta una sesión de
cliente y no hay credenciales de prueba). **Preguntado al back.** Si confirman que espera
clienteId, hay que corregir las tres igual.

### Bug relacionado, introducido ayer y ya corregido

`configurar-ramo.finalizarConDetalleRamo()` llamaba `getDataOneCliente(clienteIdActual)` — el
único punto del proyecto que pasaba el **clienteId**. Se alineó al `idUsuario` como el resto.
⚠️ Ese era el peor caso: con el id equivocado podía traer **otro cliente** y adjuntarle al ramo
el correo de otra persona. Se eliminó el campo `clienteIdActual`, ya sin uso.

**Archivos modificados:**
- `src/app/pedidos/mis-pedidos/mis-pedidos.component.ts` + `.html` → `buscarClientePorIdUsuario`,
  `sinPerfilCliente`, estado explicativo
- `src/app/flores/configurar/configurar-ramo.component.ts` → usa `idUsuario`, fuera `clienteIdActual`

**Verificado con `ng build` sin errores.** ⚠️ No probado en vivo con una cuenta de cliente.

---

---

## 🔴 FIX — BUCLE INFINITO DE PETICIONES DE IMAGEN (2026-08-16)

**Reportado por el dueño** en `/pedidos/mis-pedidos` con un pedido de flores: *"se pone a cargar y
cargar imágenes infinitas"* — y el curl mostrando **50+ peticiones** al mismo archivo.

### La cadena

```
<img [src]="env + item.productoId" (error)="onImgError($event)">
  ↓ el producto no tiene imagen (los productos sombra de flores nunca la tienen) → 404
onImgError() → src = 'assets/img/no-image.png'
  ↓ ⚠️ ESE ARCHIVO NO EXISTE EN EL PROYECTO → 404
(error) se dispara otra vez → pone el mismo png → 404 → ... sin fin
```

El `(error)` se re-disparaba con su propio reemplazo. Un producto sin imagen bastaba para dejar al
navegador pidiendo el mismo 404 indefinidamente.

**Estaba en 3 pantallas**, no solo en la reportada: `detalle-pedido`, `venta-variante` y
`add-venta` — las tres apuntaban al mismo png inexistente. En las otras dos no se había notado
porque sus productos casi siempre tienen imagen; **flores lo destapó porque sus productos sombra
nunca la tienen**.

### Fix — que el bucle sea imposible por construcción

Nuevo `src/app/shared/imagen-placeholder.ts`:

- **`IMAGEN_PLACEHOLDER`** es un **data URI** (SVG inline), no una ruta. **Un data URI no puede dar
  404**, así que el bucle no puede existir — y no depende de que alguien se acuerde de subir un
  archivo.
- **`onImagenError()`** además hace `img.onerror = null` **antes** de reemplazar la fuente: doble
  seguro para que ni un reemplazo roto en el futuro pueda encadenar otro error.

Las 3 pantallas usan ahora ese helper. Grep de `no-image` en `src/`: **cero referencias** fuera del
comentario que documenta el bug.

### 💡 Lección

**Un `(error)` de `<img>` que asigna otra imagen es un bucle esperando a pasar.** Si el reemplazo
falla, se re-dispara solo. Dos reglas para cualquier `<img>` nuevo con fallback:
1. El reemplazo debe ser **data URI**, nunca una ruta que pueda faltar.
2. Desconectar el handler (`onerror = null`) antes de reasignar.

**Archivos:** `src/app/shared/imagen-placeholder.ts` (nuevo);
`detalle-pedido`, `venta-variante`, `add-venta` (`.ts` + `.html`).

**Verificado con `ng build` sin errores.**

---

---

## Menciones de pendientes dentro de otras secciones

- **CONECTADO — `revalidar-antes-de-pagar` + zonas públicas (2026-08-14)** — (botón "💳 Registrar abono" dentro del detalle). Pendiente aplicarle el mismo patrón.
- **Casilla «Acepta meses sin intereses» (2026-10-28, rama `feature/msi-ca** — Pendiente:** chip «MSI» en Catálogo → Modelos (`productos/producto/all`): falta un endpoint por lotes de productos en el back.
- **Cobro con tarjeta con el módulo nuevo (2026-10-28, rama `feature/cobro** — Pago en línea (cliente):** botón «Pagar con tarjeta» en la card (`puedePagarEnLinea`: contado «Pendiente», sin grupo ni cancelado, no admin) → `pedidos/cobro/cobro-tarjeta`. Con Mercado Pago real habrá que sumar el paso por Checkout Pro (redirección) cuando el back devuelva la URL.
- **Cobro con tarjeta con el módulo nuevo (2026-10-28, rama `feature/cobro** — Pendiente:** `variante/venta-directa` sigue por `/v1/mp` (crea la venta y el pedido a la vez; el módulo nuevo necesita un pedido ya creado); botón de «Devolver» para el admin; lista de cobros `COBRADO_SIN_APLICAR`.
- **FEAT CARGA RÁPIDA DE IMÁGENES — PRODUCTO BORRADOR POR FOTO (2026-07-21** — Bandeja vacía ⇒ todas subieron. No hace falta un flag aparte que pueda desincronizarse.
- **FEAT ESTILO "AETHER" — TOKENS GLASS GLOBALES + REDISEÑO LOGIN (2026-07** — Pendiente/no aplicado en esta sesión:** el resto de pantallas del proyecto (buscadores,
- **FEAT FLORES — BANDEJA DE FRASES DE LISTÓN POR APROBAR (2026-08-14)** — ### ⏳ Pendiente del back (3 preguntas, ninguna bloquea)
- **FEAT FLORES — CALENDARIO DE ENTREGA + ENTREGA URGENTE EN EL CONFIGURAD** — ### ⏳ Pendiente — `revalidar-antes-de-pagar` sin conectar
- **FEAT FLORES — CALENDARIO DE ENTREGA + ENTREGA URGENTE EN EL CONFIGURAD** — No es falta de configuración:** `fechas-disponibles`, contra el mismo tamaño y en el mismo
- **FEAT FLORES — CALENDARIO DE ENTREGA + ENTREGA URGENTE EN EL CONFIGURAD** — `'Pendiente'`) — el back espera que para crédito ambos campos traigan el mismo valor, igual que
- **FEAT FLORES — FOTO POR ARTÍCULO + `FLORES_ETERNAS_ENDPOINTS.md` (2026-** — Relación con `ESTADO_FLORES_ETERNAS.md`:** ese dice *en qué punto está* el módulo (pendientes,
- **FEAT MÓDULO ABONOS — CANCELAR, TRANSFERIR Y TAB CANCELADOS (2026-06-30** — FIADO: stock NO se devuelve + deuda pendiente visible en tab "Cancelados"
- **FEAT MÓDULO FLORES ETERNAS — CATÁLOGOS DE ADMINISTRACIÓN (2026-08-13)** — Conclusión: o el módulo no está en QA todavía, o le falta el `permitAll`.** Reportado al back.
- **FEAT RESEÑAS Y CALIFICACIONES (2026-07-13)** — > Pendiente aparte: recordatorio por correo para dejar reseña (5 preguntas abiertas en §18.5).
- **FEAT — CANCELAR PEDIDOS YA ENTREGADOS/PAGADOS = DEVOLUCIÓN (2026-07-24** — Pendiente (fuera de este cambio, anotado para después):** revisando esto se encontró que
- **FEAT — CINTA DE PROMOCIONES — FASE DUMMY (2026-08-05)** — ### Pendiente de decidir con el usuario (fase 2)
- **FEAT — CINTA DE PROMOCIONES — FASE DUMMY (2026-08-05)** — > Cierra el pendiente que arrastraba la sección "Pendiente — ticker de promociones". El usuario
- **FIX + FEAT — TOTAL DESACTUALIZADO EN DETALLE + DATOS DE ENTREGA (nombr** — > "FEAT — CANCELAR PEDIDOS YA ENTREGADOS/PAGADOS" arriba, apartado "Pendiente").
- **FIX CARGA RÁPIDA DE IMÁGENES — DELETE REAL + RECUPERACIÓN DE `EXITOSO`** — pruebe. Pendiente: sincronizar esta respuesta del back hacia el `CAMBIOS_FRONT.md` de este
- **FIX ESTILOS — TEXTO BLANCO INVISIBLE EN HEADERS/BOTONES EN MODO CLARO ** — Pendiente relacionado (no tocado en este fix):** el rediseño completo dark/light de varios
- **FIX FAVORITOS — DEJABA ENTRAR Y RECIBÍA CON UN ERROR ROJO (2026-08-16)** — Verificado con `ng build` sin errores.** ⚠️ No probado en vivo — hace falta la sesión de un
- **FIX FLORES — EL CONFIGURADOR NO VEÍA LOS COLORES: `lista` vs `data` (2** — Conflicto con una instrucción anterior, pendiente de aclarar:** al describir el flujo, el dueño
- **FIX FLORES — EL CONFIGURADOR NO VEÍA LOS COLORES: `lista` vs `data` (2** — en ningún lado. **Pendiente del dueño:** confirmar si ese $5 es lo que cuesta un pliego o si lo
- **FIX FLORES — EL CONFIGURADOR NO VEÍA LOS COLORES: `lista` vs `data` (2** — ⚠️ **Pendiente de decidir:** si conviene pedirle al back que sea `>=` en vez de `>`. Es más
- **FIX FLORES — UN COLOR DESACTIVADO SE PERDÍA SIN DECIR CUÁL (2026-08-18** — Lo encontró el back**, revisando nuestra pregunta: no hacía falta ningún cambio de su lado, el
- **FIX INFRA — NGINX SIN `Cache-Control` → EXPLICA TODOS LOS "NO SE VE EL** — Verificación pendiente:** este cambio no pasa por `ng build` (es config de nginx, no de
- **FIX INFRA — NGINX SIN `Cache-Control` → EXPLICA TODOS LOS "NO SE VE EL** — ⚠️ PENDIENTE DE CONFIRMAR — desplegado pero el usuario sigue sin ver el cambio en su navegador
- **FIX MÓDULO ABONOS — RENOMBRAR FIADO + SOLO EFECTIVO/TRANSFERENCIA + SW** — Pendiente de back (para NF-3):**
- **FIX MÓDULO RIFAS — PALABRACLAVE DUPLICADA EN RIFA MENSUAL + PREMIO ÚNI** — `| async` (ninguno). **No se encontró la causa a nivel de código.** Pendiente: reproducir en
- **FIX PRODUCTOS/EDITAR — DUPLICABA EL PRODUCTO EN VEZ DE ACTUALIZARLO (2** — Pendiente de fondo, es del backend:** mientras `/productos/save` y `/productos/update` sigan
- **FIX PROMOCIONES — BOTÓN "AGREGAR" ILEGIBLE EN DISABLED + BUG DE DISPON** — `src/app/promociones/models/promocion.model.ts` → `IPromocionDetalle.codigoBarras?` (pendiente del back)
- **FIX REDES — LA PANTALLA SE VEÍA VACÍA: TODO ESTABA ESCONDIDO TRAS ELEG** — "⬆️ Falta elegir el producto arriba (paso 1) para poder publicar"*, porque un botón gris sin
- **FIX USUARIOS/ADD-USUARIOS — CAMPO DE CORREO NO DEBE MOSTRAR EL PENDIEN** — (`ngOnInit()` → `usuario.cambioCorreoPendienteAdmin(id)` → si `pendiente:true` pone
- **FIX USUARIOS/MI-PERFIL — CORREO PENDIENTE VIA GET ENDPOINT + BOTÓN REE** — Response:** `{ data: { pendiente: boolean, correoPendiente: string\|null, expiraEn: string\|null } }`
- **FIX USUARIOS/MI-PERFIL — CORREO PENDIENTE VIA GET ENDPOINT + BOTÓN REE** — Si `pendiente: true` → mostrar banner con `correoPendiente`; si `false` → no mostrar nada.
- **FIX USUARIOS/MI-PERFIL — CORREO PENDIENTE VIA GET ENDPOINT + BOTÓN REE** — | `src/app/login/acceder.service.ts` | + `cambioCorreoPendiente()` → `GET /v1/auth/cambio-correo-pendiente` |
- **FIX USUARIOS/MI-PERFIL — CORREO PENDIENTE VIA GET ENDPOINT + BOTÓN REE** — | `src/app/shared/usuario.service.ts` | + `cambioCorreoPendienteAdmin(id)` → `GET /v1/usuarios/{id}/cambio-correo-pendiente` |
- **FIX VENTA DIRECTA — FORMA DE PAGO EN MODO CRÉDITO + ENGANCHE INICIAL (** — Pendiente back:** `AbonoServiceImpl.registrarAbono()` debe validar que `metodoPago != TARJETA` cuando
- **FIX VENTA DIRECTA — FORMA DE PAGO EN MODO CRÉDITO + ENGANCHE INICIAL (** — `CancelarAbonoRequest.motivo?: string`). Pendiente: agregar `input[maxlength=30]` al modal de
- **FIX — "COBRAR" CRÉDITO MANDA A `/ABONOS` (NO AL DETALLE) + "FIADO" → "** — sin importar si el pedido normal seguía "Pendiente" (nadie ha cobrado/recogido) o si un crédito
- **FIX — "COBRAR" EN CRÉDITO SEGUÍA ABRIENDO EL DIÁLOGO NORMAL Y ERROREAB** — Pendiente de verificar con el back:** confirmar si `GET /v1/pedidos/buscarClientePedido` (y
- **FIX — EL CLIENTE PODÍA MODIFICAR SU PROPIO PEDIDO YA CONFIRMADO (2026-** — ### ⏳ Pendientes que esto destapa (preguntados al back / al dueño)
- **FIX — MOTIVO DE CANCELACIÓN: BOTONES EN VEZ DE RADIO/TEXTO LIBRE (2026** — ⚠️ Pendiente de confirmar con el back:** la nota de la Lección global sobre `motivo` (texto
- **FLORES ETERNAS — "SE COBRA SOLO DESDE" SOLO TENÍA EFECTO EN EL PAPEL, ** — Consulta aparte al back, ya escrita en el repo compartido pero sin subir (pendiente de que el
- **FLORES ETERNAS — "SE COBRA SOLO DESDE" SOLO TENÍA EFECTO EN EL PAPEL, ** — Pendiente — el dueño no confirmó todavía si corrige el dato de "corona"/"pasta" ya cargado en
- **FLORES ETERNAS — "SE COBRA SOLO DESDE" SOLO TENÍA EFECTO EN EL PAPEL, ** — lugar. Pendiente confirmar visualmente la próxima vez que se toque esta pantalla.
- **FLORES ETERNAS — PRECIO DEL PAPEL POR PLIEGO EN EL CATÁLOGO DE ACCESOR** — Acción pendiente del dueño en QA/prod** (no es del front): editar el accesorio marcado como
- **FLORES ETERNAS — VITRINA PÚBLICA DE RAMOS ARMADOS (Flujo B) (2026-08-1** — Pendiente:** el configurador del cliente (Flujo A) y la integración de compra real de un
- **HOMOLOGACIÓN DE PALETA — JADE (SOLO MODO OSCURO) — EN PROGRESO (2026-0** — ### Pendiente — modo claro (`body.theme-light`)
- **HOMOLOGACIÓN DE PALETA — JADE (SOLO MODO OSCURO) — EN PROGRESO (2026-0** — ### Pendiente — ticker de promociones (el elemento "marquee" del artifact)
- **HOMOLOGACIÓN DE PALETA — JADE (SOLO MODO OSCURO) — EN PROGRESO (2026-0** — Estado:** dejado pendiente a petición explícita del usuario (2026-08-01) — no implementar
- **MANUAL DE ENDPOINTS — IMÁGENES** — Acción pendiente front:** agregar método en `ImagenesService` o `AdminService`, agregar botón en `/admin/cache`
- **MANUAL DE ENDPOINTS — IMÁGENES** — Acción pendiente front:** agregar método en `ImagenesService` y conectar al componente que lo necesite
- **MANUAL DE ENDPOINTS — IMÁGENES** — Acción pendiente front:** cambiar URL a `/imagen/v2/{productoId}/imagenes` y conectar al toggle v2
- **MANUAL DE ENDPOINTS — IMÁGENES** — Acción pendiente front:** cambiar URL de `/imagen/{id}/detalle` → `/imagen/v2/{id}/detalle`
- **MANUAL DE ENDPOINTS — IMÁGENES** — Acción pendiente front:** cuando se migre, cambiar URL a `/imagen/v2/{id}` y conectar al toggle v2
- **MANUAL DE ENDPOINTS — IMÁGENES** — Acción pendiente:** reemplazar por v2 cuando el back lo confirme — el toggle ya hace el switch.
- **MANUAL DE ENDPOINTS — IMÁGENES** — El endpoint paginado (`/variantes/imagenes/{id}/paginado`) → es un endpoint DISTINTO, usado por `detalle-variante` y `update-variante` via `getImagenesPaginado()`. Ese tiene su propia migración pendiente.
- **MANUAL DE ENDPOINTS — IMÁGENES** — Estado front:** ⚠️ MÉTODOS CREADOS PERO SIN USAR — ningún componente llama a este endpoint aún. Es una operación masiva admin (borrar TODAS las imágenes de varias variantes a la vez). Pendiente de UI y confirmación del back.
- **MANUAL DE ENDPOINTS — IMÁGENES** — Pendiente:** cuando el back confirme quién debe usar este no-paginado, conectar con toggle en el componente correspondiente.
- **MODO OSCURO — MONOCROMÁTICO SOBRE NEGRO PURO (2026-08-21)** — ### Pendiente de decidir
- **MÓDULO ABONOS — CRÉDITOS (APARTADO / FIADO) (2026-06-27)** — `tipoPedido` en `estadoPedido`**: para APARTADO/FIADO el backend espera que `estadoPedido` tenga el MISMO valor que `tipoPedido` (no `'Pendiente'`). El código en `armarYConfirmar()` usa `esCreditoPedido ? this.tipoPedido : 'Pendiente'`.
- **MÓDULO RIFAS — RIFA MENSUAL/DIARIA + MODO PRUEBA + EDICIÓN DE CONCURSA** — Pendiente (fuera de alcance de esta integración, preguntas abiertas al equipo de back en `RIFA_MENSUAL_FLUJO.md`): reportes, notificación al ganador, validación de `palabraClave`.
- **PROBLEMA CONOCIDO — TOKEN JWT EXPIRA EN FORMULARIOS** — Solución pendiente:** crear un `HttpInterceptor` que:
- **REDES — EL PRODUCTO VUELVE, PERO OPCIONAL + EL CÓDIGO DE BARRAS ENCABE** — No hace falta priorizar el código de barras en la búsqueda: `GET /tienda/v1/buscar` **ya busca
- **REDES — REDISEÑO PEDIDO POR EL DUEÑO: ARRASTRAR VIDEO + PESTAÑAS DE HA** — que elegir uno cualquiera. Pendiente de decidir si se le pide al back que sea opcional para video
- **REDES — TIKTOK + PROGRAMAR EN LAS 3, Y LA PANTALLA EN EL ORDEN QUE PID** — "Falta elegir el producto arriba (paso 1)"* — el producto pasó a ser el paso 4.
- **REGLA — DOCUMENTAR CADA CAMBIO** — Si es un fix de color/estilo → anotarlo en "FIXES PENDIENTES / REALIZADOS"
- **REGLA — ESPACIO LATERAL RESERVADO PARA PROMOCIONES** — Aplica a: `productos/all` ✅, `variante/buscar` ✅ (pendiente aplicar si tiene tira de color)
- **REGLA — SINCRONIZACIÓN `CAMBIOS_FRONT.md` CON REPO COMPARTIDO FRONT/BA** — Pendiente solo sincronizar esta respuesta del back hacia el `CAMBIOS_FRONT.md` de este proyecto
- **RENOMBRAR — "TICKER" → "CINTA" (antes de que existiera el backend) (20** — ⏳ Pendiente del lado del front, para cuando exista el endpoint:** el catálogo
- **RESPUESTAS DEL BACK — 2026-08-05 (cierran 3 preguntas abiertas)** — 500 feo**, no un 400 claro. Ellos lo anotaron como mejora pendiente de su lado; mientras
- **SEGUNDA RONDA — 4 FIXES TRAS PROBAR EN VIVO LO DE HOY (2026-08-01)** — código y ya está pusheado — no se revirtió ni se perdió. Pendiente aclarar con el usuario si lo
- **VERIFICACIÓN — 3 CAMBIOS DEL BACK DE CORREO/CONTRASEÑA, SIN TRABAJO PA** — no deja guardado el código pendiente**.
- **⏳ PEDIDO PENDIENTE POR CORREO SIN VERIFICAR — pedido al back, sin impl** — `mis-pedidos` (cliente): distintivo "pendiente de confirmar" + botones verificar / cancelar.
- **⏳ PENDIENTES ABIERTOS — FLORES ETERNAS (anotados 2026-08-14)** — `frasesPendientes()` y `validarFrase()` ya existen en `FloresService`; **falta la pantalla**. Sin
- **⏸️ PAUSADO — PUBLICAR EN FACEBOOK: SACADO DE `dev` Y `qa` (2026-08-05)** — Qué NO se tocó:** la página pública `/privacidad` — sigue haciendo falta para la app de Meta al
- **⚠️ REABIERTO — LAS COORDENADAS SIGUEN SIN VOLVER TRAS "CERRAR" LA INVE** — ⏳ Pendiente — probar en vivo con el código ya desplegado:** el back pide confirmar que las 2
- **✅ CERRADO — el "Cómo llegar" nunca fue bug del front: faltaba la migra** — Pendiente:** confirmar con el back cuándo corren la migración + despliegan en QA, y repetir la
- **✅ CERRADO — el back confirmó las 2 hipótesis; corregidas las 3 pantall** — ### Pendiente del back (no bloquea)
- **❓ SIN RESOLVER — "Tomar foto" (carga-imágenes) sigue sin verse bien tr** — Sigue bloqueado por falta de una captura de pantalla del usuario** — sin eso no se puede
- **📋 ESTADO DE PENDIENTES — FLORES ETERNAS (revisado 2026-08-14, fin de s** — 1. **Bandeja de frases pendientes (admin).** `frasesPendientes()` y `validarFrase()` ya existen en
- **🛑 CANCELADO — el "pedido pendiente sin verificar" NO se implementa (20** — Anula la sección "⏳ PEDIDO PENDIENTE POR CORREO SIN VERIFICAR" de más arriba.** Se conserva
