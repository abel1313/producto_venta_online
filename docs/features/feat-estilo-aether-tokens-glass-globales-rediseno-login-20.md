## FEAT ESTILO "AETHER" — TOKENS GLASS GLOBALES + REDISEÑO LOGIN (2026-07-14)

> Origen: MPC "Aether Premium Motion System" generado en Stitch (Google), pegado por el
> usuario como referencia de diseño. **No se conectó ningún MCP** — Stitch no tiene una
> función técnica para "exportar" el sistema a Claude; el propio Stitch aclaró que ese texto
> ES el entregable (no hay tecnología de por medio). El servidor MCP `stitch` registrado en una
> sesión anterior (`claude mcp add-json`, scope local) quedó sin uso para este propósito — su
> endpoint además está roto del lado de Google (`$ref` sin resolver en su schema de tools).

**Decisión de color confirmada con el usuario:** mantener la paleta ámbar/crema ya homologada
(`#B08A4E`/`#C9A063`) — el spec original de Aether traía azul/morado estilo Apple
(`#007AFF`/`#5856D6`), pero eso hubiera deshecho el rebrand de julio (ver "HOMOLOGACIÓN DE
PALETA — ÁMBAR/CREMA"). Tampoco se adoptó Tailwind ni Three.js/shaders del spec original — el
proyecto es Angular 14 + SCSS puro, sin esas dependencias, y no se agregaron.

### 1. Tokens globales (`src/styles.scss`) — aplican a TODO el proyecto

- `--radius-premium: 24px` — variable nueva para radios "premium" en tarjetas flotantes.
- `.glass-panel` — clase de utilidad opcional que reutiliza `--header-brand` /
  `--header-brand-filter` / `--header-brand-border` / `--header-brand-shadow` (ya ámbar, ya con
  blur, definidos por tema) en vez de inventar color nuevo.
- **Micro-interacción de botones (todo el proyecto, automático):** cualquier `button`, `.btn`
  (Bootstrap), `.p-button` (PrimeNG) o clase BEM `*-btn` de cualquier componente
  (`.pm-btn`, `.rf-btn`, `.ab-btn`, `.vd-btn`, etc.) se encoge levemente al presionar
  (`transform: scale(0.96)` en `:active`) — mismo micro-feedback que el `.btn-primary:active`
  de Aether. Los componentes que ya definían su propio `:active` (ej. `.btn-login` con
  `translateY`) lo siguen ganando por especificidad — esto es solo el comportamiento por
  defecto para los que no tenían nada propio.

### 2. Rediseño de Login (`src/app/login/login-form/login-form.component.scss`)

Pantalla piloto del look completo Aether-lite:
- `.split-form` → de panel sólido opaco a **gradiente ámbar suave** (`--app-bg` → `--app-surface-2`).
- `.form-inner` → se convierte en **tarjeta de cristal flotante**: `background: var(--header-brand)`
  + `backdrop-filter: blur(20px)` + borde sutil + `border-radius: var(--radius-premium)` (24px)
  + sombra difusa. Mismo token que ya usan los headers/buscadores de todo el sistema — cero
  color nuevo.
- `.field-input` → de caja completa con borde 2px a **borde inferior minimalista** (sin caja,
  fondo transparente, solo `border-bottom`), foco cambia el color del borde a `--app-accent`
  sin glow.
- `.btn-login` → radio de 10px → 16px (más "premium", sigue usando el degradado ámbar +
  hover/active propios que ya tenía).
- `.brand-icon` → radio 16px → 20px. `.error-msg` → radio 8px → 12px.
- Overrides `:host-context(theme-dark)`/`:host-context(theme-light)` actualizados para el nuevo
  fondo en gradiente y el borde inferior transparente (antes seteaban `background`/`border-color`
  para la caja completa que ya no existe).

**Verificado:** `ng build --configuration=development` sin errores + captura visual con
Playwright headless en `/login` (modo claro, oscuro y viewport móvil 390×844) — tarjeta de
cristal, inputs y botón se ven correctos y legibles en los tres casos, sin errores de consola
atribuibles al cambio (los `ERR_CONNECTION_REFUSED` vistos son por backend no corriendo en
local, no por CSS).

**Pendiente/no aplicado en esta sesión:** el resto de pantallas del proyecto (buscadores,
formularios admin, modales) siguen con su estilo actual — solo el login se llevó al look
completo de tarjeta de cristal + inputs minimalistas. Si se quiere extender el mismo
tratamiento a otras pantallas, es trabajo puntual por componente (no un cambio global
automático), dado que la mayoría de componentes tienen sus propios estilos de input/card
hardcodeados por archivo.

### Corrección — LOGIN pasa a azul/morado (color local, NO global) (2026-07-15)

Tras ver la referencia real de Stitch (capturas de la app "AETHER" con fondo/tarjeta azul-morado
y botón "SIGN IN"/"INICIAR SESIÓN"), el usuario aclaró: **el layout está bien** (mantener el
split-screen con fotos de producto + tarjeta de cristal), lo que quería cambiar eran **los
colores** — de ámbar a azul/morado (`#007AFF` → `#5856D6`, mismos valores del MPC original de
Aether). Confirmado explícitamente que es **solo para el login** — el resto del proyecto (todo
lo demás: buscadores, cards, botones, admin) se queda en ámbar/crema tal cual.

**Cómo se implementó sin tocar el resto del proyecto:** `login-form.component.scss` ya NO usa
las variables CSS globales `--app-accent`/`--header-brand` (que son ámbar y las usa toda la
app) — se reemplazaron por una variable SCSS local `$accent: #007AFF` / `$accent-d: #5856D6` y
valores hardcodeados de azul/morado directamente en este archivo, con sus propios overrides de
`:host-context(theme-dark)`/`:host-context(theme-light)` (fondo navy profundo en oscuro, blanco
azulado en claro). Cero cambios en `styles.scss` ni en ninguna variable global — el resto de la
app sigue leyendo `--app-accent` ámbar sin verse afectado.

**Archivos modificados:**
- `src/app/login/login-form/login-form.component.scss` → reescritura completa de colores (azul/morado local, layout intacto)

**Verificado:** `ng build` sin errores + capturas Playwright en claro, oscuro y con el formulario
lleno (para ver el botón en su gradiente activo, no solo el estado disabled) — coincide con la
referencia de Stitch.

### Fondo animado de partículas (modo oscuro) + botón de prueba día/noche (2026-07-15)

El usuario pidió replicar el efecto de "red de partículas" (puntos conectados por líneas que se
mueven) visible en la captura de referencia de Stitch ("Galería de Productos Premium - Modo
Oscuro"). **No se pudo abrir el link de Stitch** (`stitch.withgoogle.com/projects/...`) con
`WebFetch` — es una SPA autenticada con Google, solo devuelve el cascarón vacío ("Stitch -
Design with AI") sin contenido real; se implementó a partir de las capturas que el usuario ya
había compartido en el chat.

**Implementación — canvas 2D nativo, sin Three.js ni librerías nuevas:**
- `login-form.component.ts`: `iniciarParticulas()`/`detenerParticulas()` — 55 partículas con
  velocidad aleatoria, rebotan en los bordes del canvas, se dibujan líneas entre pares a menos
  de 130px de distancia (opacidad proporcional a la distancia). Loop con `requestAnimationFrame`,
  cancelado en `ngOnDestroy` y al pasar a modo claro. Reacciona a `ThemeService.isDark$`
  (inyectado) — no duplica lógica de tema, reusa el servicio que ya usa el sidebar.
- `login-form.component.html`: `<canvas #particlesCanvas class="particles-bg" *ngIf="(isDark$ | async)">`
  dentro de `.split-form`, detrás de `.form-inner` (que ahora tiene `z-index:1` para quedar
  encima). Solo existe en el DOM en modo oscuro — en claro se destruye solo (Angular `*ngIf`),
  sin necesidad de ocultarlo manualmente.
- `login-form.component.scss`: `.particles-bg` (`position:absolute; inset:0; z-index:0;
  pointer-events:none`), `.split-form` con `position:relative` para contenerlo.

**Botón de prueba temporal (`.theme-test-btn`, ☀️/🌙):** se agregó para poder comparar
claro/oscuro en el login sin esperar a que cambiara la hora del sistema. **Ya se eliminó**
(2026-07-16) al confirmarse el diseño — el toggle de tema normal del sidebar sigue existiendo.

**Verificado:** `ng build` sin errores + capturas Playwright con el botón de prueba real
(no manipulación directa de clases) confirmando: partículas visibles y en movimiento entre dos
capturas consecutivas en oscuro, canvas ausente en claro, sin errores de consola atribuibles al
cambio.

**Archivos modificados:**
- `src/app/login/login-form/login-form.component.ts` → `ThemeService` inyectado, partículas, `toggleThemeTest()`
- `src/app/login/login-form/login-form.component.html` → `<canvas>` + botón de prueba
- `src/app/login/login-form/login-form.component.scss` → `.particles-bg`, `.theme-test-btn`

**Ajuste — malla de puntos de fondo (2026-07-15):** con una segunda captura de referencia
("Galería de Productos Premium - Modo Oscuro") se confirmó que el efecto real tiene DOS capas:
una malla de puntitos fijos estilo papel cuadriculado (estática) + la red de líneas azules
animada encima. Se agregó la malla como textura CSS pura (`radial-gradient` repetido cada 22px,
sin JS) en el fondo de `.split-form` solo en modo oscuro, y se subió un poco la opacidad de las
líneas/nodos del canvas (`0.18→0.26` líneas, `0.6→0.85` nodos) para que se vean más nítidos
sobre el fondo casi negro (`#05060F→#0E1330`, antes era azul marino más claro).

### Reemplazo — malla técnica con shader WebGL en vez de canvas 2D (2026-07-15)

El usuario pasó el código completo de un shader WebGL (fragment shader GLSL, generado por la
IA de Stitch) como "referencia definitiva" de cómo debían verse y moverse las líneas, pidiendo
aplicarlo **tal cual**. Se integró reemplazando por completo el canvas 2D de partículas
(`iniciarParticulas`/`detenerParticulas`) por un pipeline WebGL real: compila un vertex +
fragment shader, dibuja un quad de pantalla completa, y anima una malla de 9 puntos por celda
(retícula tipo Voronoi) con conexiones entre puntos cercanos — cian sobre negro, exactamente el
algoritmo que mandó el usuario (`hash()`, `get_point()`, mismas constantes `0.05/0.03`, `1.2`,
`0.015`, `0.6`).

**⚠️ El código del usuario NO compilaba tal cual — bug real, no de nuestro lado.** El shader
original indexaba un arreglo (`vec2 p[9]`) con variables no-constantes: `p[idx]` (incrementada
manualmente con `idx++`) y `p[j]` (índice de un loop interno `for (int j=i+1; ...)`, inicializado
con una expresión no-constante `i+1`). **WebGL1 (GLSL ES 1.00) prohíbe esto en tiempo de
compilación** — es una restricción real del estándar, no específica de este navegador; se
confirmó con `gl.getShaderInfoLog()` (ver método de diagnóstico abajo). Se probó primero
`canvas.getContext('webgl2')` esperando que relajara la regla — **no ayudó**: sin un pragma
`#version 300 es` explícito, ANGLE compila el shader como GLSL ES 1.00 de todas formas, con la
misma restricción, sin importar si el contexto es WebGL1 o WebGL2.

**Fix aplicado:** se "desenrolló" el arreglo dinámico a 9 variables fijas `p0`..`p8` (cada una
con su propio offset `vec2` literal) y las 36 comparaciones de pares (`i<j` de 9 puntos) a
llamadas explícitas `lineMask(gv, pX, pY)` con índices literales — **misma matemática exacta,
mismo resultado visual**, solo reescrito para que el compilador lo acepte. Es el patrón estándar
para portar shaders generados por IA (que suelen probarse contra compiladores más permisivos,
como GLSL de escritorio o Shadertoy) a WebGL1, que es mucho más estricto con indexado dinámico
de arreglos.

**Método de diagnóstico agregado (queda permanente, no es debug temporal):** `iniciarParticulas()`
ahora valida `gl.getShaderParameter(shader, gl.COMPILE_STATUS)` y
`gl.getProgramParameter(program, gl.LINK_STATUS)`, con `console.warn(gl.getShaderInfoLog(...))` si
falla — WebGL falla en silencio (no lanza excepción JS), así que sin esto un shader roto se ve
simplemente como "no aparece nada" sin ninguna pista. Si en el futuro se toca este shader y dejan
de verse las líneas, revisar la consola del navegador primero.

**Verificado:** `ng build` sin errores + capturas Playwright confirmando: sin warnings de
compilación de shader en consola, malla cian nítida sobre negro puro visible, y los nodos
cambian de posición entre dos capturas consecutivas (confirma que la animación corre, no es una
imagen estática).

**Archivos modificados:**
- `src/app/login/login-form/login-form.component.ts` → reemplaza el canvas 2D por WebGL
  (`MESH_VERTEX_SRC`, `MESH_FRAGMENT_SRC`, `iniciarParticulas()`/`detenerParticulas()` reescritos)
- `src/app/login/login-form/login-form.component.scss` → `.split-form` en oscuro vuelve a fondo
  sólido simple (la malla de puntos CSS quedó redundante — el shader ya pinta su propio negro +
  líneas, cubre todo el panel de forma opaca)

---

