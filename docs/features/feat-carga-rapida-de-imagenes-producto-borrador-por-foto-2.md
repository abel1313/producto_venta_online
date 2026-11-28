## FEAT CARGA RÁPIDA DE IMÁGENES — PRODUCTO BORRADOR POR FOTO (2026-07-21)

> Spec del back en `CAMBIOS_FRONT.md` § "🆕 Carga rápida de imágenes". Módulo lazy
> `/carga-imagenes`, **solo admin**.

**Qué resuelve:** antes había que llenar TODO el formulario de producto y subir la imagen en el
mismo guardado — si el token expiraba a media captura, se perdía todo, incluida la foto. Ahora
la foto va primero: cada imagen crea al instante un producto+variante borrador (stock 1,
deshabilitado, código de barras temporal `BRD-XXXXXXXXXXXX`), y los datos se llenan después,
campo por campo, sin volver a tocar la imagen.

### Flujo

1. **Capturar:** botón "📷 Tomar foto" (`capture="environment"` → cámara trasera en móvil) o
   "🖼️ Elegir de galería o PC" (`multiple`). Cada archivo dispara su propio
   `POST /v1/carga-imagenes/subir-imagen` — **una imagen por request**, sin esperar entre una y
   otra (el back encola las subidas, máx. 6 en paralelo).
2. **Polling:** los `productoId` que vuelven en `PENDIENTE` entran a un `Set`; `setInterval` de
   2.5s consulta `GET /estado?productoIds=...` **solo con los pendientes** y saca cada uno que
   deje de estar `PENDIENTE`. Cuando el Set queda vacío, `clearInterval` — no hay polling de
   fondo indefinido.
3. **Reintentar:** botón visible **solo** en tarjetas `FALLIDO` →
   `POST /{productoId}/reintentar-imagen` (reutiliza el mismo producto, no crea un borrador
   duplicado).
4. **Completar:** clic en una tarjeta `EXITOSO` → modal con los campos →
   `PUT /{productoId}/completar`. Dos botones: "💾 Guardar avance" (persiste lo que haya) y
   "🚀 Guardar y publicar" (agrega `habilitar: true`).

### Seleccionar → revisar → subir (la selección NO sube nada)

Elegir archivos **no dispara ninguna petición**. Van a una *bandeja* (`seleccionadas`) donde se
ven **miniatura, nombre y peso** de cada uno, más el peso total. El usuario puede quitar los que
no quiera (`✕` por fila, o "Quitar todas") y recién entonces pulsa **"⬆️ Subir N imagen(es)"**.

Esto se cambió a propósito después de una primera versión que subía al instante al seleccionar:
sin paso intermedio no había forma de ver qué se eligió ni de arrepentirse, y cada equivocación
dejaba un producto borrador basura en la base.

**La bandeja se vacía sola, y solo si TODAS subieron.** Cada archivo que entra bien se saca de
`seleccionadas` y pasa a la grilla de borradores; el que falla **se queda en la bandeja** con su
error en rojo, conservando miniatura/nombre/peso. Así:

- Bandeja vacía ⇒ todas subieron. No hace falta un flag aparte que pueda desincronizarse.
- Si fallan algunas, el botón cambia a **"🔄 Reintentar las que fallaron"** (`reintentarFallidas()`),
  que solo reenvía las que tienen `error` — nunca duplica las que ya entraron.
- No hay que volver a buscar los archivos en el disco: el `File` sigue vivo en la bandeja.

Un archivo que falla en el POST **no deja borrador** en el back — por eso es seguro reintentarlo.

**`enVuelo` es un contador, no un booleano.** Con un `subiendo = true/false` compartido, la
primera respuesta apagaba el indicador aunque quedaran 9 peticiones vivas. También es el guard
que impide subir dos veces o mutar la bandeja a media subida (`subirTodas()`,
`limpiarSeleccion()` y los botones salen temprano si `enVuelo > 0`).

**Detalle de memoria:** el `ObjectURL` del preview **no se revoca** al subir con éxito — se lo
queda la tarjeta del borrador, que lo sigue mostrando. Solo se revoca al quitar un archivo de la
bandeja, al quitar una tarjeta, o en `ngOnDestroy`. Revocarlo en el `next` dejaría la miniatura
rota.

### ⚠️ Dos motivos por los que una miniatura sale rota aquí (ambos ya corregidos)

**1. Angular 14 BLOQUEA las URLs `blob:`.** Su lista blanca de sanitización de URLs
(`SAFE_URL_PATTERN` en `@angular/core`) es:

```
/^(?:(?:https?|mailto|data|ftp|tel|file|sms):|[^&:/?#]*(?:[/?#]|$))/gi
```

`blob:` **no está**. Un `[src]="objectUrl"` crudo se reescribe a `unsafe:blob:...` y el navegador
no lo carga — la imagen sale rota **sin ningún error en consola**, que es lo que lo hace difícil
de diagnosticar. Verificado corriendo el regex a mano contra `blob:http://localhost:4200/abc`
→ no matchea.

Fix: `sanitizer.bypassSecurityTrustUrl(objectUrl)` **al crear el objeto**, no en el template.
Llamarlo desde un binding devuelve una instancia nueva en cada ciclo de detección de cambios y
Angular no deja de repintar. Por eso cada item guarda **dos** campos: `preview`/`previewLocal`
(el `SafeUrl`, para el `[src]`) y `previewUrl` (el string crudo, único que sirve para
`URL.revokeObjectURL`).

**2. `urlImagen` del back es un endpoint protegido.** Un `<img src>` nativo no pasa por
`TokenInterceptor` — no manda el JWT y responde 401. Por eso **todo el proyecto** carga imágenes
del servidor con `| imagenSrc | async`, que las baja por `HttpClient` (con token) y devuelve un
`data:` URL. Aquí se usa el pipe solo cuando NO hay miniatura local: las fotos de la sesión ya
tienen su blob saneado, y solo las que vienen de `GET /fallidas` al entrar necesitan el pipe.

**Regla general:** en este proyecto, una imagen que viene del back **siempre** va con
`| imagenSrc | async`; un archivo local **siempre** va con `bypassSecurityTrustUrl`. Nunca un
`[src]` crudo con ninguno de los dos.

### Regla — una foto ya subida no se vuelve a subir

Cada archivo se identifica por una **firma** `nombre|size|lastModified`. Si ya existe una tarjeta
con esa firma, se omite y sale un Swal informativo. Evita crear un producto borrador duplicado
por cada intento accidental (el back **no** detecta imágenes repetidas — esta barrera es
únicamente del front, y solo dentro de la sesión de captura).

Complemento de la misma regla: **el botón de reintentar solo aparece si la imagen falló.** Una
tarjeta `EXITOSO` no ofrece re-subir — para cambiar la imagen de un producto ya cargado se usa
el flujo normal de edición de producto.

### Admin-only en DOS capas

- Ruta: `canActivate: [AuthGuard, AdminGuardGuard, CarritoGuard]` en `app-routing.module.ts` +
  el mismo par de guards dentro de `carga-imagenes-routing.module.ts`.
- Menú: el link vive dentro del accordion **📦 Inventario**, que ya es `*ngIf="isAdminUser"`.

El back responde 403 a no-admin, pero el spec pide explícitamente que eso **no sea la única
barrera** — si un cliente llega a ver el botón, es bug de UX aunque el request falle.

### Detalles a no romper

- **El código de barras autogenerado (`BRD-...`) NUNCA se muestra ni se precarga.** El campo
  "Código de barras real" arranca vacío; al mandarlo, el back crea el código real y borra el
  placeholder solo.
- `limpiar()` quita del body los campos vacíos/null antes del PUT — el back interpreta ausente
  como "no tocar este campo", así que mandar `''` pisaría un valor bueno con vacío.
- `ngOnInit` llama `GET /fallidas` como red de seguridad: si el usuario recargó la página a
  media carga y perdió los `productoId` en memoria, ahí aparecen los que quedaron rotos. Falla
  en silencio a propósito — es un extra, no debe bloquear la captura.
- `quitarTarjeta()` solo saca la tarjeta de la vista; **el borrador sigue existiendo en el back**
  y se retoma desde `GET /v1/productos/admin/no-habilitados`.

**⚠️ Requiere que el back corra `migration_carga_imagenes.sql`** (columnas `codigo_barras_generado`,
`estado_imagen`, `mensaje_error_imagen` en `producto`). No corre sola (`ddl-auto: none`). Hasta
entonces los endpoints no responden en dev/qa.

**Archivos nuevos:** `src/app/carga-imagenes/` — `models/carga-imagen.model.ts`,
`service/carga-imagenes.service.ts`, `carga-imagenes.component.ts/.html/.scss`,
`carga-imagenes.module.ts`, `carga-imagenes-routing.module.ts` (prefijo BEM `ci-`, dark/light
vía variables globales).

**Archivos modificados:** `src/app/app-routing.module.ts` (ruta lazy),
`src/app/navbar/navbar.component.html` (link en Inventario).

**Aparte:** `CAMBIOS_FRONT.md` estaba duplicado (12 320 líneas = dos copias casi idénticas). Se
conservó la **segunda** (la más nueva: incluye `codigoBarras` en promos, la expiración mensual
del código de reclamo, y `POST /v1/ventas/{ventaId}/asignarCliente` — que la primera copia no
tenía). Quedó en 6 320 líneas.

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**
⚠️ No probado en vivo: requiere la migración SQL corrida en el back.

### Extra — botón "generar código automático" en "Completar datos" (2026-07-21)

No todos los borradores tienen un código de barras legible a la mano (foto suelta de una prenda
sin etiqueta/empaque, por ejemplo) — el admin necesitaba la misma opción que ya existe en
"Agregar producto" para inventarle uno. Se agregó el botón 🎲 junto al campo "Código de barras
real" del modal de completar → `generarCodigoBarras()`, mismo formato que
`AddComponent.generarCodigoBarras()` (`MMDDAAAA` + 5 dígitos aleatorios, 13 caracteres) — solo
llena el campo, el admin sigue pudiendo editarlo antes de guardar. A diferencia del formulario de
"Agregar producto" (que tiene un toggle "Generar código automático" con lógica de
validadores/auto-regeneración), aquí es un botón puntual y nada más — no hay riesgo de
duplicar nada porque este formulario siempre guarda con `PUT /completar` (matchea por `id`).

**Archivos modificados:**
- `src/app/carga-imagenes/carga-imagenes.component.ts` → `generarCodigoBarras()`
- `src/app/carga-imagenes/carga-imagenes.component.html` → botón junto al campo
- `src/app/carga-imagenes/carga-imagenes.component.scss` → `.ci-field__con-btn`, `.ci-btn-generar`

**Verificado con `ng build --configuration=development` sin errores.**

---

