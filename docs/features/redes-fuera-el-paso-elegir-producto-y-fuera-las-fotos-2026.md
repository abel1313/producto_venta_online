## REDES — FUERA EL PASO "ELEGIR PRODUCTO" Y FUERA LAS FOTOS (2026-08-19)

**Decisión del dueño**, revisando la pantalla: *"tienes una opción para seleccionar el producto o
la variante, eso no me interesa, solo se subirá a redes videos y nada más"*.

Es coherente con lo que ya venía diciendo desde que se rediseñó la pantalla (el flujo que él
describe empieza en el video, el producto nunca apareció en él, y ya había preguntado *"elegir
producto ¿a qué se refiere?"*). Un video del local, un saludo o una promo general **no son de una
variante del catálogo** — obligarlo a elegir una cualquiera solo para poder publicar es pedirle
que meta un dato falso.

### Qué se quitó

| | Por qué |
|---|---|
| Paso "¿De qué producto es?" (buscador + selección) | Lo pidió explícitamente |
| Tipo **📷 Foto** completo (origen de imagen, galería, subir una nueva) | Consecuencia directa: *"solo videos y nada más"*. Y sin producto la foto **no puede funcionar** — es de donde sale la imagen (Instagram exige una ya guardada) |
| La sugerencia automática de texto a partir del producto | Sin producto no hay de dónde sacarla. El texto se escribe a mano |

La pantalla queda en 3 pasos: **1 Qué vas a publicar (video + texto) · 2 Redes y hashtags ·
3 Cuándo**. El botón ya no dice "falta el producto" sino qué falta de verdad (el video o el texto).

### ✅ El back ya lo desplegó (2026-08-19) — sin cambios de nuestro lado

Se pidió que `varianteId` fuera opcional en los 4 endpoints de video/Reel y el back lo hizo el
mismo día, por su cuenta y por el mismo motivo. Detalles que dejaron confirmados:

- La tabla real se llama **`publicacion_social`** (no `publicacion_red`), y su `variante_id` ya
  es `NULL`-able. **La FK a `variantes` no se tocó** — un FK no valida la fila cuando el valor es
  nulo.
- El job de publicaciones programadas no dependía de la variante.
- ⚠️ **Único efecto**: una publicación sin variante no aparece en el historial *por variante*
  (`GET .../historial?varianteId=…`); sí en los listados generales, con `varianteId: null`. Hoy
  no consumimos ese historial desde ninguna pantalla — si algún día se hace, contar con que los
  videos no van a estar ahí.
- De paso corrigieron un bug suyo de clasificación de errores: un parámetro obligatorio faltante
  en **cualquier** endpoint respondía `500`; ahora responde `400 "Falta el parámetro requerido:
  <nombre>"`. Aplica a todo el back, no solo a redes.

Los endpoints de **foto** se quedaron con la variante obligatoria — ahí sí hace falta, es de donde
sale la imagen. No los llamamos desde ninguna pantalla.

⚠️ Se documentó como **`VARIANTE_OPCIONAL`** en `publicacion.model.ts` — ahí está el porqué
completo, y los `varianteId?` de las 3 interfaces apuntan a esa nota.

⚠️ **El part se omite, no se manda vacío** (`agregarVariante()` en el servicio): mandar `"null"`
haría que el back intente convertirlo a `Long` y responda un **500 feo** en vez de tomarlo como
ausente — es exactamente lo que ya pasó una vez con `imagenId` (ver "FIX — el parseo tolerante",
mismo patrón).

### Lo que NO se borró

- **`publicarFoto()` y `publicarInstagram()` siguen en el servicio.** Quedaron sin uso (confirmado
  con grep), pero los endpoints del back existen y funcionan; borrarlos sería tirar código
  probado para tener que reescribirlo si algún día quiere volver a publicar fotos.
- **`TipoPublicacion` conserva `'foto'`** — el back lo devuelve en publicaciones viejas.

### La chuleta se actualizó junto con el código

Se le quitó la columna 📷 Foto y la nota de "TikTok no publica fotos" (ya no hay forma de estar en
Foto). El bloqueo que queda es el de Instagram con "video de feed", y su botón de salida ahora
dice **"Cambiar a Reel"**. Es justo la regla que dejó escrita la sección anterior: **si cambian
las capacidades de una red, la tabla se actualiza además del código** — aquí cambió la pantalla,
no la red, pero aplica igual.

**Archivos modificados:**
- `src/app/redes-sociales/models/publicacion.model.ts` → `varianteId?` en Video/Reel/TikTok, nota
  `VARIANTE_OPCIONAL`
- `src/app/redes-sociales/service/redes-sociales.service.ts` → `agregarVariante()` privado
- `src/app/admin/redes-sociales/publicar-facebook.component.ts` → reescrito sin buscador ni foto
  (fuera `VarianteService`, `OnInit`, `descripcionSugerida`, todo el bloque de imagen)
- `.html` → 3 pasos, sin producto ni foto; `.scss` → fuera `.fb-search-*`, `.fb-dropdown`,
  `.fb-sel`, `.fb-origen`, `.fb-galeria`, `.fb-file`

**Verificado con `ng build` y en pantalla** (claro y oscuro, sesión admin): no queda rastro del
paso de producto ni del botón de Foto, los 3 pasos se numeran bien, con Video Instagram se cae
sola con su motivo y su botón "Cambiar a Reel", y con Reel quedan las 3 redes disponibles.

---

