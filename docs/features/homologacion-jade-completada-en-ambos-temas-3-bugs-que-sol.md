## HOMOLOGACIÓN JADE — COMPLETADA EN AMBOS TEMAS + 3 BUGS QUE SOLO SE VIERON EN CAPTURA (2026-07-30)

> Continuación directa de la sección anterior (que había quedado a medias: solo el bloque
> `theme-dark` de `styles.scss` y 14 componentes). Esta pasada cierra la migración completa y
> corrige 3 problemas reales que **el `ng build` no detecta** — solo aparecieron al levantar
> `ng serve` y tomar capturas con Playwright.

### 1. Barrido completo de la pareja Aether (54 archivos)

Quedaban **123 usos de `#007AFF` + ~80 de `#5856D6`** escritos a mano en los componentes (no
leían la variable), así que la app se veía mezclada: acento jade con botones/headers azules.
Mapeo mecánico 1:1 (mismo método que la migración ámbar→azul):

| Antes | Ahora | Rol |
|---|---|---|
| `#007AFF` | `#00875A` | acento principal claro — **contraste 4.55:1 sobre blanco, mejor que el azul (4.02:1)** |
| `#5856D6` | `#005C3D` | jade profundo (stop oscuro de gradientes) |
| `#4A9EFF` | `#00D97E` | jade brillante (acento oscuro) |
| `#7FBFFF` | `#6EEBB0` | texto/chip claro sobre fondo oscuro |
| `#4FC3F7` / `#34309A` | `#4FE0A8` / `#00432C` | extremos de gradientes del registro |
| `#3D2C0C` / `#5c0f31` | `#00301F` / `#003D28` | restos de ámbar/vino dentro de gradientes de marca |

### 2. Neutros: de azul marino a sesgo jade (13 archivos)

**El paso que hace que se vea "diseñado" y no solo recoloreado.** Los grises/fondos seguían
siendo azul marino heredado de Aether (`#0B0F24`, `#161B3A`, `#F5F8FF`, `#DCE3F2`, `#12172E`…):
un neutro azulado junto a un acento verde se ve turbio. Se inclinaron hacia jade **manteniendo
la misma luminosidad** para no romper contrastes ya validados:

| Rol | Antes (azul) | Ahora (jade) |
|---|---|---|
| Fondo oscuro | `#0B0F24` | `#081410` |
| Superficie oscura | `#161B3A` | `#0F2119` |
| Borde oscuro | `#2A3050` | `#1E3A2D` |
| Texto claro | `#F1F4FF` | `#EDF7F1` |
| Fondo claro | `#F5F8FF` | `#F3FAF6` |
| Superficie-2 clara | `#E8EDFB` | `#E3F2EA` |
| Borde claro | `#DCE3F2` | `#D5E8DD` |
| Texto oscuro | `#12172E` | `#12241D` |

**Se dejó intacto a propósito:** la familia slate de Tailwind (`#1E293B`, `#64748B`, `#94A3B8`,
`#E2E8F0`, `#F1F5F9`) — lee como gris neutro, no como azul, y tocarla eran ~280 ocurrencias de
riesgo sin beneficio visible.

### 3. 🐛 Los 3 bugs que el build NO detecta (encontrados en captura)

#### 3.1 — Los botones de Bootstrap seguían AZULES en todas las pantallas
**Causa raíz:** en `angular.json`, `bootstrap.min.css` está listado **DESPUÉS** de
`src/styles.scss`. Con la misma especificidad, Bootstrap siempre gana — por eso el proyecto
arrastra tantos `!important`. `.btn-primary` de BS 5.3 hardcodea `--bs-btn-bg:#0d6efd`.

**Fix (sin `!important` y sin cambiar el orden de carga):** ganar por **especificidad**, que es
determinista e independiente del orden — `.btn.btn-primary` = (0,2,0) > `.btn-primary` = (0,1,0).
Se redefinen las custom properties `--bs-btn-*` apuntando a `--app-accent` (así respeta
hover/active/disabled en vez de pisarlos). Para las utilidades (`.text-primary`, `.bg-primary`,
`.link-primary`) basta redefinir `--bs-primary-rgb`/`--bs-link-color` **dentro de los bloques
`body.theme-*`** — `body.theme-light` = (0,1,1) es más específico que el `:root` = (0,1,0) donde
Bootstrap las declara.

> ⚠️ **NO se movió `src/styles.scss` al final del array de `angular.json`.** Es el arreglo
> arquitectónicamente correcto, pero haría que decenas de reglas sin `!important` empiecen a
> ganar donde hoy pierden, cambiando pantallas de forma impredecible sin poder probarlas todas
> (no hay backend local). Si algún día se hace, verificar pantalla por pantalla.

#### 3.2 — Texto blanco sobre jade brillante = ilegible
El paginador activo (`.p-paginator-page.p-highlight`) usaba `color: #fff` sobre el acento. En
claro el acento es oscuro (`#00875A`) y funcionaba; en oscuro es brillante (`#00D97E`) y el
blanco encima quedaba ilegible. **Fix:** nueva variable **`--app-accent-ink`** = el color del
texto que va ENCIMA del acento (`#FFFFFF` en claro, `#062015` en oscuro). Usarla siempre en vez
de `#fff` hardcodeado sobre `var(--app-accent)`.

También nuevas: `--app-accent-hover` y `--app-accent-rgb` (para los anillos de foco de Bootstrap).

#### 3.3 — Dos verdes distintos significando cosas distintas
Con la marca en jade, los badges chocaron: "Apartado"/"Ir pagando" usaban `var(--app-accent)`
(verde) y "Pagado" usaba verde de éxito (`#16a34a`) — indistinguibles de un vistazo.

**Regla nueva: el color semántico es independiente del acento de marca.** Como el azul salió de
la paleta, quedó libre para significar "en curso":

| Estado | Claro | Oscuro | Significado |
|---|---|---|---|
| Apartado | `#b45309` ámbar | `#fbbf24` | esperando |
| Ir pagando | `#2563eb` azul | `#60a5fa` | en curso |
| Pagado | `#16a34a` verde | `#4ade80` | éxito |
| Cancelado | `#dc2626` rojo | `#f87171` | error |

Archivos: `abonos.component.scss`, `pedidos/mis-pedidos/*.scss`, `pedidos/detalle-pedido/*.scss`.

### 📖 Lección — `ng build` no valida diseño

Los 3 bugs de arriba compilaban perfecto. **Al terminar una migración de paleta, levantar
`ng serve` y tomar capturas en claro Y oscuro antes de dar por cerrado.** Receta que funcionó
(sin backend, sin sesión):
1. `ng serve` → escucha en **`[::1]:4200` (IPv6)**, no en `127.0.0.1` (ver nota de entorno).
2. Playwright instalado **en el scratchpad**, no en el proyecto (`npm i playwright` en el repo
   falla con ERESOLVE por conflicto de peer deps).
3. Navegar a una pantalla pública (`/usuarios/registrar`), forzar el tema con
   `document.body.className = 'theme-dark'`, y capturar.
4. Para revisar los componentes genéricos sin necesitar login, inyectar una vitrina de HTML en
   el `body` de la app ya cargada — hereda los estilos compilados reales.

**Excepción confirmada, NO tocar:** `src/app/login/login-form/login-form.component.scss` conserva
su paleta azul/morado local a propósito (ver sección del login más arriba).

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos**, y con
capturas en claro y oscuro de `/usuarios/registrar` + vitrina de componentes.

---

