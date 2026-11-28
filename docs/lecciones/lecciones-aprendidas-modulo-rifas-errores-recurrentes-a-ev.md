## LECCIONES APRENDIDAS — MÓDULO RIFAS (errores recurrentes a evitar)

> Registro de patrones que ya causaron bugs en este módulo. Antes de tocar `AgregarRifaComponent`
> o `RifaMesComponent` de nuevo, revisar esta lista para no repetirlos.

1. **No usar `error: () => { flag = false; }` sin capturar el mensaje del backend.**
   El backend devuelve `400 { mensaje: "..." }` para reglas de negocio (fecha límite pasada,
   concursante ya participó en sorteo, etc.). Si el `error` callback no lee `err?.error?.mensaje`
   y lo muestra en una alerta (`errorConcursante` + `.rf-alert--warn`/`.rm-alert--warn`), el
   usuario ve que "no pasa nada" al hacer clic y no sabe por qué. Patrón correcto ya
   establecido en `eliminarConcursante()` — replicar en cualquier subscribe nuevo que pueda
   fallar por reglas de negocio.

2. **Campos anidados que vienen de otra tabla/microservicio (`variante`, `producto`, etc.)
   declarar como opcionales (`campo?: Tipo`) y acceder siempre con `?.` en el template.**
   Un solo item de un array con esa propiedad en `null`/`undefined` puede tirar un `TypeError`
   en medio de un `*ngFor` y cortar el render del resto de la lista — el bug se ve como
   "solo se muestra el primero y los demás desaparecen", que es engañoso (parece problema de
   CSS/grid cuando es un error de binding).

3. **Templates de Angular NO permiten arrow functions (`=>`) dentro de `{{ }}`** (error
   `NG5002: Bindings cannot contain assignments`). Exponer un getter en el `.ts`
   (ej. `omitidosNombres`) y usar `{{ getter }}`.

4. **En wizards multi-paso (`paso: 'a' | 'b' | 'c'...`), cada pantalla "final" (ganador,
   confirmación, etc.) necesita un botón explícito para volver a un paso anterior SIN
   resetear el estado.** No asumir que "Reiniciar"/"Nueva" cubre la necesidad de "solo quiero
   ver la lista de participantes otra vez" — son acciones destructivas/de reinicio, no de
   navegación. Si se agrega un paso nuevo, agregar también su botón de regreso.

5. **Antes de afirmar "ya quedó listo"**, recordar que `ng build` solo valida tipos/templates —
   NO valida el flujo funcional contra el backend real (mensajes de error 400, shape de
   respuestas, IDs). Los bugs reportados en esta sesión (fecha límite, variante nula, falta
   de navegación) NO los detecta el build — solo aparecen probando en vivo.

6. **El patrón de la Lección #1 (capturar `err?.error?.mensaje`) hay que aplicarlo a TODOS los
   `.subscribe()` que disparan una acción del usuario, no solo al que reportó el bug original.**
   `sortear()` y `reiniciar()` (Paso 4/5) tenían el mismo `error: () => { flag = false; }` sin
   mensaje que ya se había corregido en `agregarManual()`/`eliminarConcursante()` (Paso 2) — el
   error silencioso no desapareció, solo "se movió" a otra pantalla. Al corregir este patrón,
   revisar TODOS los `subscribe()` del componente (grep por `error:` en el `.ts`), no solo el
   método mencionado en el reporte.

7. **`AgregarRifaComponent` y `RifaMesComponent` son hermanos que comparten el mismo motor
   (variantes/sorteo/modo-prueba) — un bug corregido en uno casi siempre existe también en el
   otro.** El fix de la Lección #6 (`err?.error?.mensaje` en `sortear`/`reiniciar`) se hizo en
   `RifaMesComponent`, pero `AgregarRifaComponent.guardarVarianteRifa()` tenía el MISMO patrón
   roto (`error: () => { this.guardandoVariante = false; }`) y nadie lo revisó hasta que el
   usuario chocó con él en vivo (palabraClave duplicada). Mismo caso con `descartados`: existía
   en `AgregarRifaComponent` pero no en `RifaMesComponent`. **Regla:** cuando se corrija un bug
   de este tipo en uno de los dos componentes, hacer el mismo grep (`error:`, nombre del campo
   nuevo, etc.) en el componente hermano ANTES de cerrar la tarea — no esperar a que el usuario
   lo reporte por separado en la otra pantalla.

8. **La Lección #7 ("revisar el hermano") se aplicó de nuevo de forma incompleta — y el usuario
   volvió a chocar con el MISMO bug por TERCERA vez, ahora en `RifaMesComponent.guardarVariante()`.**
   El fix de la sección 12 corrigió `AgregarRifaComponent.guardarVarianteRifa()` (palabraClave
   duplicada), pero su método hermano directo `RifaMesComponent.guardarVariante()` ("Paso 3:
   Variante/Premio") tenía exactamente el mismo `error: () => { this.guardandoVariante = false; }`
   sin leer `err?.error?.mensaje`, y nadie lo revisó. **Regla más fuerte:** cuando se corrija el
   patrón de error silencioso (Lección #1/#6/#7) en CUALQUIER método de uno de los dos
   componentes, hacer un grep de `error: () =>` (y variantes con espacios) en AMBOS archivos
   `.ts` completos de `agregar-rifa` y `rifa-mes` ANTES de cerrar la tarea — no solo revisar el
   método "equivalente" más obvio. Una revisión puntual del hermano no es suficiente; tiene que
   ser un grep exhaustivo de TODO el archivo.

9. **Dropdowns de búsqueda (`.rm-dropdown`/`.rf-dropdown`) dentro de `.rm-card`/`.rf-card`
   (`overflow: hidden`) se recortan visualmente aunque tengan más resultados — el bug se ve
   como "solo aparece 1 resultado, el scroll no sirve", que es engañoso (parece problema de
   altura/scroll cuando es recorte por `overflow:hidden` del ancestro).** Fix establecido:
   getter `dropdownStyleXxx` con `getBoundingClientRect()` del wrapper (`#searchWrapXxx`) →
   `{ position: 'fixed', 'top.px', 'left.px', 'width.px' }` vía `[ngStyle]` — `position: fixed`
   escapa el `overflow: hidden` sin tocar el SCSS del card. Si se agrega un dropdown nuevo en
   este módulo (o en otro con cards `overflow: hidden`), replicar este patrón en vez de tocar
   `overflow`.

   **Y, en la misma sesión, doble-submit por falta de guard de re-entrada**: un doble clic
   antes de que `[disabled]` se refleje en el DOM puede disparar el mismo método de guardado
   dos veces → el segundo POST llega con datos ya guardados por el primero y el backend
   responde 400/404 de "ya existe" (que a su vez solo se ve si la Lección #1 está aplicada).
   Fix: agregar `|| this.guardandoX` a la guarda de entrada (primer `return` síncrono) de
   cualquier método de guardado nuevo — no asumir que `[disabled]` por sí solo previene la
   doble invocación.

10. **El flag `guardandoX`/`creandoX` debe permanecer `true` durante TODA la cadena de
    llamadas encadenadas, no solo la primera.** La Lección #9 agregó el guard
    `|| this.guardandoVariante`, pero `guardarVariante()` ponía `guardandoVariante = false`
    en el `next` del PRIMER POST (`configurarRifaVariante/save`), antes de que el SEGUNDO
    POST encadenado (`getElegibles()`) terminara. Durante esa ventana el botón se
    rehabilita y, como `RifaMesComponent` NO limpia los campos del form al guardar (a
    diferencia de `AgregarRifaComponent.guardarVarianteRifa()` → `resetFormVariante()`), un
    re-clic reenvía el MISMO `palabraClave`/`varianteId` ya guardado → 400 "ya existe". El
    guard de la Lección #9 solo cubre el doble-clic síncrono; esto es un re-clic
    ASÍNCRONO con datos obsoletos. **Regla:** en cualquier método con 2+ llamadas HTTP
    encadenadas donde el form NO se limpia en el `next` intermedio, el flag de
    re-entrada debe resetearse a `false` SOLO en el `next`/`error` TERMINAL de la última
    llamada de la cadena (y en el `error` de cada llamada intermedia). Aplica a
    `guardarVariante()` y `crearRifaEImportar()` en `RifaMesComponent` — revisar cualquier
    otro método con `.subscribe()` anidado en ambos componentes con el mismo criterio.

11. **`descartado=true` en un concursante NO se limpia navegando entre pasos — solo con
    `POST /v1/ganadorRifa/reiniciar/{id}`.** Si una pantalla permite "volver a sortear con
    los mismos participantes" (típicamente en `esPrueba=true`, donde el usuario espera poder
    repetir la prueba indefinidamente), y esa pantalla re-llama a `getElegibles()` sin haber
    llamado antes a `reiniciar(id, false)`, el resultado excluirá a quien ya ganó/fue
    descartado en la ronda anterior — se ve como "ahora solo aparece 1 concursante menos"
    (engañoso: parece que el back perdió participantes, pero solo están marcados
    `descartado=true`). Antes de reportar esto como bug del back, probar manualmente
    "🔄 Reiniciar (mismos participantes)" — si eso restaura la lista completa, el fix es
    encadenar `reiniciar(id, false)` ANTES de `getElegibles()` en el flujo de re-confirmación
    (solo cuando `esPrueba === true`; en rifas reales el flag debe persistir).

---

