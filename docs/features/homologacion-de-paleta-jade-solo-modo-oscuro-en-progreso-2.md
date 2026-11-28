## HOMOLOGACIÓN DE PALETA — JADE (SOLO MODO OSCURO) — EN PROGRESO (2026-07-30)

> Tras varias rondas de exploración visual en un artifact (ver conversación — se probaron paletas
> "boutique tranquilas" y una versión bold fucsia/tinta con movimiento real: marquee, glow en
> hover, paginador con resplandor). El usuario confirmó: **le gustó el diseño con movimiento**,
> **no le gustó el fucsia**, y eligió **verde jade** con un selector de color interactivo en el
> propio artifact (probó Jade/Cobalto/Ámbar/Carmín/Cian en vivo). Aplica **solo a `body.theme-dark`**
> — el modo claro sigue pendiente de decisión, no se tocó.

### Color elegido
`--app-accent` en modo oscuro: `#4A9EFF` (azul Aether) → **`#00D97E`** (jade eléctrico — literal
al nombre de la tienda, nunca antes probado: fue ámbar → azul/morado Aether → jade).

### Rampa de tonos jade usada en gradientes de 2-3 stops
| Rol | Hex | Reemplaza a |
|---|---|---|
| Jade brillante (= `--app-accent`) | `#00D97E` | `#4A9EFF` |
| Jade medio (stop oscuro de gradientes 2 colores) | `#009A5C` | `#007AFF` |
| Jade profundo (stop extra en gradientes de 3 colores) | `#00693F` | `#5856D6` (morado) |
| Texto/chip claro sobre fondo oscuro | `#6EEBB0` | `#7FBFFF` |

### Archivos modificados — núcleo global (`styles.scss`)
Bloque `body.theme-dark, [data-theme="dark"]` — variables canónicas (`--color-accent`,
`--app-accent`, `--app-accent-soft`, `--input-focus-border`, `--input-focus-shadow`,
`--header-brand-border`) + los overrides puntuales ya existentes de Bootstrap forms/SweetAlert2/
PrimeNG dropdown/glassmorphism global que tenían el azul **hardcodeado dentro del propio bloque
`body.theme-dark`** (mayor especificidad que el bloque genérico de PrimeNG agregado en la sesión
anterior — por eso ganaban sobre `var(--app-accent)` y había que tocarlos aparte).

### Archivos modificados — componentes con el gradiente Aether hardcodeado (14 archivos)
Mismo patrón en todos: `background: linear-gradient(135deg, #007AFF, #4A9EFF)` (o variantes de
ángulo/orden) → `linear-gradient(135deg, #009A5C, #00D97E)`.

- `src/app/admin/chat-admin/chat-admin.component.scss`
- `src/app/chat/chat-usuario/chat-usuario.component.scss`
- `src/app/chatbot/chatbot.component.scss` (+ `.cb-card__precio` color)
- `src/app/clietes/clientes-add/clientes-add.component.scss`
- `src/app/clietes/mi-perfil/mi-perfil.component.scss`
- `src/app/clietes/mis-datos/mis-datos.component.scss`
- `src/app/login/verificar-correo/verificar-correo.component.scss`
- `src/app/navbar/navbar.component.scss` (`--sb-accent` local + 2 usos más)
- `src/app/pedidos/detalle-pedido/detalle-pedido.component.scss` (`.dp-btn-reenviar`/`.dp-tipo-badge--fiado`)
- `src/app/rifas/agregar-rifa/agregar-rifa.component.scss`
- `src/app/rifas/buscar-rifa/buscar-rifa.component.scss` (2 gradientes, 135deg y 90deg)
- `src/app/rifas/rifa-mes/rifa-mes.component.scss`
- `src/app/usuarios/usuarios/add-usuarios/add-usuarios.component.scss`
- `src/app/variante/agregar/agregar.component.scss` (gradiente de 3 stops, incluía el morado `#5856D6`)

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

### ⚠️ PENDIENTE — segunda capa: morado `#5856D6` suelto en ~20 archivos más

Al terminar el barrido de arriba, un grep de `#5856D6` (el "accent-2" morado de la vieja pareja
Aether azul+morado) encontró que sigue presente en **~20 archivos adicionales** no cubiertos por
esta pasada — probablemente usado como color secundario de gradiente en botones/badges puntuales,
independiente del `#4A9EFF` que ya se migró. **No se tocó todavía** — es un barrido más grande y
no se quería hacer a ciegas sin confirmar antes con el usuario si:
1. Se migra igual a jade (consistencia total), o
2. Se deja como detalle secundario (algunos usos podrían ser intencionales, no todos ligados al
   acento principal).

**Excepción confirmada que NO se debe tocar:** `src/app/login/login-form/login-form.component.scss`
usa su propia paleta azul/morado local (`$accent`/`$accent-d`) **a propósito, solo para el login**
— ver sección "Corrección — LOGIN pasa a azul/morado (color local, NO global)" más arriba. Verificar
cada archivo del grep antes de tocarlo, no asumir que todos aplican.

### Pendiente — modo claro (`body.theme-light`)
Sin decisión todavía. El usuario pidió primero ver claro el análisis del oscuro antes de decidir
si el modo claro lleva la misma energía, una versión más tranquila, o casi no se usa por ahora.

### Pendiente — ticker de promociones (el elemento "marquee" del artifact)

> ⚠️ Reconfirmado con el usuario el 2026-08-01 — la sesión donde se discutió esto por primera
> vez quedó documentada arriba con un plan más elaborado (entidad `TickerPromocion` con
> enlace/orden/activo, CRUD admin) que el usuario, al preguntarle de nuevo, **no reconoció** —
> ese nivel de detalle no fue lo que se acordó con él directamente, probablemente se sobre-
> diseñó en esa sesión sin su confirmación explícita. **No asumir ese plan como válido.**

**Lo confirmado directamente con el usuario:** una barra fija arriba de la pantalla con texto
que se desliza de derecha a izquierda sin parar (estilo noticiero de TV), y una pantalla para
que el admin escriba/edite ese texto (ej. "🎉 Promo perfumes esta semana"). Nada de enlaces,
orden ni catálogo de múltiples entradas — solo el texto deslizante y dónde editarlo. Esto es
lo único confirmado; cualquier detalle adicional (¿un solo texto o varios rotando?, ¿el
componente vive en `styles.scss`/`app.component` o es condicional por pantalla?) no se ha
preguntado todavía.

**Nunca se implementó — verificado con grep de "ticker"/"marquee" en todo `src/app`, cero
resultados.** El elemento que el usuario vio "moverse arriba para perfumes, promociones, etc."
solo existió como maqueta visual dentro de un artifact de exploración de diseño (la misma
sesión donde se decidió la paleta jade) — nunca se llevó al código real de la app.

**Estado:** dejado pendiente a petición explícita del usuario (2026-08-01) — no implementar
hasta que lo pida. Cuando se retome, empezar simple (texto fijo editable + animación CSS) y
preguntar el resto de los detalles antes de diseñar de más otra vez.

---

