## REDES — HASHTAGS FIJOS POR RED, SE PRECARGAN SOLOS (2026-08-19)

> Idea del dueño, implementada por el back el mismo día: guardar un set fijo de hashtags por red
> para no reescribir siempre lo mismo. Migración ya corrida en dev y qa.

| Método | URL | Devuelve |
|---|---|---|
| `GET` | `/v1/redes-sociales/hashtags-default` | **`lista`** con las 3 filas, siempre |
| `PUT` | `/v1/redes-sociales/hashtags-default/{redSocial}` | **`data`** con la fila actualizada |

⚠️ **El GET responde en `lista` y el PUT en `data`** — shapes distintos del mismo recurso. Leer el
campo equivocado devuelve `undefined` **sin ningún error** (mismo tropiezo que ya costó una sesión
con `colores-flor/por-tipo-flor`). Anotado en `IHashtagsDefault`.

⚠️ El PUT **reemplaza** el string completo, no agrega. Por eso el mismo botón sirve para las tres
cosas que pidió el back (agregar, editar y borrar): se manda el texto ya corregido, o vacío.

### Dónde quedó — sin pantalla aparte, a propósito

El back pidió "una pantalla de gestión de hashtags" **y** una opción en la de publicar. Se hizo
todo **en la de publicar**, dentro del paso 2, porque ahí ya existe un campo de hashtags por red
(con su radio) — una pantalla aparte obligaría a salirse de la publicación a medias, y sumaría un
ítem más al menú para dos campos de texto.

Debajo del campo de cada red:
- **💾 Dejar estos fijos** → `PUT`. Deshabilitado si lo escrito ya es igual a lo guardado.
- **↩ Volver a los fijos** → deshace un cambio hecho solo para este post. Aparece solo si difieren.
- Y si no difieren, el texto dice cuál es el estado: *"✓ Son los que tienes guardados"* o
  *"Todavía no tienes hashtags fijos para esta red"* — sin eso, dos botones apagados no explican
  nada.

**La precarga solo pisa el campo si está vacío.** Si la respuesta del GET tarda y el admin ya
alcanzó a teclear, sobrescribirle lo que escribió sería perderle el trabajo sin avisar.

**Si el GET falla no se bloquea nada** (se escriben a mano), pero **sí se avisa** — si no, el
admin se queda esperando una precarga que nunca va a llegar.

### ✅ El 413 de las pruebas en vivo no era nuestro ni del back

El primer intento real de subir video a las 3 redes dio `413 Request Entity Too Large` **antes de
llegar a Spring**: el Nginx de la VPS no tenía `client_max_body_size` y el default son 1 MB. Ya
está en 200 MB. No fue la lógica de publicación — no hubo nada que corregir en el front.

### 💡 Lección de prueba — `ngOnInit` NO se dispara al navegar fuera de la zona

Ya estaba anotado que `router.navigateByUrl()` desde `page.evaluate()` no repinta. Esta vez pasó
algo más específico y peor de diagnosticar: **el componente se crea (`ng.getComponent` lo
encuentra) pero `ngOnInit` nunca corre**, porque los hooks se ejecutan en el primer ciclo de
detección — que fuera de la zona no ocurre. Síntoma: la petición del `ngOnInit` **no aparece ni en
el Network**, así que parece que el código no la hace.

Ni `applyChanges` ni un `dispatchEvent('click')` sobre el link del menú lo resolvieron. Lo que
funciona es llamar `c.ngOnInit()` a mano — con una trampa: **Angular lo vuelve a llamar** cuando
por fin corre su primer ciclo (lo dispara cualquier evento que sí entre a la zona, p. ej. cerrar
un Swal), así que la carga inicial se ve **dos veces** y la segunda pisa lo que se probó en medio.
Se ve como "el guardado no tomó efecto" y no lo es.

Otros dos estorbos del harness, sin relación con el código: sin backend, **el overlay global de
carga queda tapando la pantalla** y ningún clic llega (se apaga con
`addStyleTag('app-loading{display:none}')` o mockeando todo el host con `p.route(/localhost:9091/)`
como catch-all), y `p.hover('app-navbar')` falla porque el host no tiene tamaño — hay que apuntar
a `aside.sidebar`.

**Archivos modificados:**
- `src/app/redes-sociales/models/publicacion.model.ts` → `IHashtagsDefault`
- `src/app/redes-sociales/service/redes-sociales.service.ts` → `hashtagsDefault()`,
  `guardarHashtagsDefault()`
- `src/app/admin/redes-sociales/publicar-facebook.component.ts` → `ngOnInit` + `cargarFijos()`,
  `guardarFijos()`, `restaurarFijos()`, `fijosSinCambios()`
- `.html` → botones y estado bajo el campo de hashtags; `.scss` → `.fb-fijos`

**Verificado con `ng build` y en pantalla** (claro y oscuro, endpoints simulados con el shape real
`lista`/`data`): precarga las 3 redes, el estado del botón cambia bien en los 3 casos (igual,
editado, vacío) y el `PUT` sale a `/hashtags-default/facebook` con el texto correcto.

### 🐛 El dueño no lo encontró — un botón suelto no dice "aquí se dan de alta"

Apenas subido, preguntó: *"¿y dónde doy de alta hashtags?"* — **teniendo el botón enfrente**. La
primera versión era solo un `💾 Dejar estos fijos` debajo del campo, y se leía como una acción
más del post que se está escribiendo, no como el lugar donde se registran.

**Fix:** el bloque pasó a ser un recuadro con **título propio** (📌 *Mis hashtags fijos de
{red}*), que además **muestra lo que hay guardado** (`Guardados: #… — se escriben solos cada vez
que abres esta pantalla`) o dice que todavía no hay nada. El botón cambia de texto según el caso:
*Guardar como fijos* la primera vez, *Actualizar mis fijos* después.

**La lección, que ya se repitió varias veces esta semana:** si una acción es también el **lugar**
donde se configura algo, necesita título y estado visible, no solo un botón. Lo mismo pasó con el
motivo de bloqueo de TikTok (un `<small>` dentro de un `<label>` que nadie leía) y con el paso de
producto escondiendo media pantalla. **Un botón comunica "qué hago"; un recuadro con título
comunica "dónde estoy".**

### 🔁 Volvió a preguntar → ahora SÍ tiene pantalla propia (`/admin/hashtags`)

La regla que había quedado escrita arriba ("si aun así vuelve a preguntar, ahí sí conviene la
pantalla propia") se cumplió: al día siguiente preguntó otra vez, y con más detalle —
*"¿dónde los doy de alta? para cada red social, para después tomarlos"*.

Esa frase es el diagnóstico completo: **su modelo mental es "los registro en un lado y la de
publicar los toma"**, no "los guardo mientras publico". Ninguna cantidad de título o recuadro
dentro de la pantalla de publicar iba a cambiar eso, porque el problema no era que no se viera —
era que no estaba donde él lo buscaba (el menú).

Nueva pantalla **🛠️ Sistema → 🏷️ Hashtags de redes** (`/admin/hashtags`,
`GestionHashtagsComponent`, BEM `gh-`): las 3 redes, un textarea cada una, contador de hashtags,
Guardar / Deshacer y el estado ✓ Guardado / Sin guardar por red.

**Los dos caminos conviven a propósito**, enlazados entre sí ("gestionar todos ↗" desde publicar,
"📣 Ir a publicar" desde el alta): se dan de alta en su pantalla, y en la de publicar se pueden
ajustar para un post puntual sin salirse de la publicación. Ambos usan los mismos 2 endpoints.

⚠️ **Diferencia deliberada en el manejo de error:** si el GET falla, en *publicar* es un aviso
discreto (accesorio: se escriben a mano y se publica igual), pero en *esta* pantalla es un error
con botón de reintentar — aquí no hay nada más que hacer, si no cargó no sirve de nada.

### 📖 La lección, que ya se repitió tres veces esta semana

1. Paso de producto escondiendo media pantalla → *"no veo los cambios"*.
2. Motivo de bloqueo de TikTok en un `<small>` dentro de un `<label>` → *"no me deja
   seleccionarlo"*.
3. Alta de hashtags dentro de publicar → *"¿dónde los doy de alta?"* (dos veces).

Las tres son la misma: **la funcionalidad estaba, pero no donde el dueño la buscaba.** Y las tres
las reportó como si fuera un bug o un deploy fallido, lo que hace perder tiempo revisando ramas y
bundles. Regla práctica: **si algo se "da de alta" o se "configura", va en el menú**, aunque
técnicamente quepa dentro de la pantalla donde se usa. Que además esté a la mano donde se usa es
un extra, no el lugar principal.

**Archivos nuevos:** `src/app/admin/hashtags/gestion-hashtags.component.ts/.html/.scss`
**Modificados:** `admin-routing.module.ts`, `admin.module.ts`, `navbar.component.html` + `.ts`
(link y `GROUP_ROUTES`), `publicar-facebook.component.html` + `.scss` (enlace cruzado)

**Verificado con `ng build` y en pantalla** (claro y oscuro): carga las 3 redes con su contador,
el estado cambia a "Sin guardar" al editar, y el `PUT` sale a `/hashtags-default/tiktok` con el
texto correcto.

---

