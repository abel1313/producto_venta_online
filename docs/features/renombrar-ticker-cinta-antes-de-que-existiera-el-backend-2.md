## RENOMBRAR — "TICKER" → "CINTA" (antes de que existiera el backend) (2026-08-10)

**Por qué:** el dueño vio "Cinta de promociones" en el menú, entró y la dirección decía
`/admin/ticker` — y preguntó de una *"¿por qué le pusiste ticket si ya tenemos algo que se llama
ticket, no se vaya a confundir?"*. Tiene razón: **"ticker" se lee prácticamente igual que
"ticket"**, y en este sistema `ticket` ya significa otra cosa muy concreta y muy usada — el
comprobante de venta (`src/app/shared/ticket.util.ts`, "🖨️ Imprimir ticket",
`POST /v1/pedidos/{id}/notificar`). *Ticker* es el término correcto en inglés para un letrero
corredizo, pero acá solo estorbaba.

**Se renombró TODO, no solo la etiqueta visible** — al revés de lo que se decidió con
`variante`/`producto` en la "TAXONOMÍA DE NOMBRES" (2026-07-16), donde solo se tradujo el texto
visible porque renombrar el código eran ~60 archivos y el backend seguía exponiendo `/variantes`
de todos modos. Acá la situación es la opuesta y por eso la decisión también:

- Es una feature **nueva**, de 7 archivos, con 5 días de vida.
- **El backend todavía no había construido nada.** La consulta pidiendo los endpoints estaba
  commiteada pero **sin pushear** — se alcanzó a corregir antes de que ellos vieran `/v1/ticker/`.
  Si se dejaba pasar, ese nombre quedaba en su tabla y en sus rutas para siempre.

| Antes | Ahora |
|---|---|
| `src/app/ticker/` | `src/app/cinta/` |
| `TickerComponent` / `app-ticker` | `CintaComponent` / `app-cinta` |
| `TickerService` | `CintaService` |
| `ITickerItem` / `TICKER_DEFAULTS` | `ICintaItem` / `CINTA_DEFAULTS` |
| `src/app/admin/ticker/gestion-ticker.component.*` | `src/app/admin/cinta/gestion-cinta.component.*` |
| `GestionTickerComponent` | `GestionCintaComponent` |
| ruta `/admin/ticker` | ruta `/admin/cinta` |
| BEM `tk-` / `gt-` | BEM `cta-` / `gca-` |
| `localStorage['ticker_promos']` | `localStorage['cinta_promos']` |

**Prefijos BEM — se verificaron las colisiones antes de elegir**, no se eligieron a ojo:
`cp-` ya lo usa `cambiar-password` y `cn-` ya lo usa `config-negocio`. Quedaron libres `cta-`
(cinta) y `gca-` (gestión cinta). Comando: `for p in cta gca cn gc; do grep -rl "\b$p-[a-z]" src/ | wc -l; done`.

**⚠️ Efecto colateral aceptado:** al cambiar la clave de `localStorage`, lo que el admin hubiera
guardado bajo `ticker_promos` deja de leerse y reaparecen las frases de fábrica. Es irrelevante
en fase dummy (esos datos no salían de un navegador de todos modos), pero **si esto se hiciera
después de conectar el backend, sí habría que migrar**.

### 🐛 Trampa al renombrar en lote: `grep -rl` alcanza los binarios de `src/assets/`

El primer intento hizo `sed -i` sobre la salida de `grep -rl "...\btk\b..."` en todo `src/` — y
**7 imágenes de `src/assets/imagenes/` entraron en la lista** (un `.jpg` contiene por casualidad
bytes que matchean patrones cortos como `tk` o `gt-`). `sed` las reescribió y las dejó
corruptas. Se detectó con `git status --porcelain src/assets/` y se revirtió con
`git checkout -- src/assets/imagenes/` antes de commitear nada.

**Regla:** al renombrar en lote con `sed`, restringir SIEMPRE por extensión
(`grep -rl --include="*.ts" --include="*.html" --include="*.scss"`) o excluir `assets/`. Y
revisar `git status` **antes** de `git add`, especialmente si el patrón tiene menos de 4
caracteres.

**Otra trampa (Windows):** `git mv src/app/ticker src/app/cinta` falló con *"Permission denied"*
porque un proceso `node` tenía tomada la carpeta (un `ng serve` de una sesión anterior). Renombrar
la carpeta pide lock exclusivo; mover **los archivos uno por uno** a un directorio nuevo sí
funcionó, sin tener que matar el proceso.

### Consulta al back (commit `96aad86` del repo compartido, sin pushear todavía)

Se pide el CRUD del catálogo (`texto`, `activo`, `orden`) — mismo patrón que `lugares-entrega` —
más dos campos de destino (`destinoTipo`, `destinoValor`) para que cada frase lleve a algún lado
al hacerle clic. **Se les pide explícitamente que NO guarden la ruta del front**: guardan *qué*
mostrar (`PROMOCIONES` / `BUSQUEDA` / `PRODUCTO` / `EXTERNO` / `NINGUNO`) y el front sabe *dónde*
vive — precedente directo del rename `/variantes` → `/tienda`, que habría roto en silencio
cualquier URL guardada como texto en la base.

Dos puntos del contrato que importan:
- **`GET /v1/cinta/activos` NO puede ser admin-only** — la cinta se pinta para el cliente; con
  rol ADMIN le saldría vacía y con un 403 en consola en cada carga.
- **`BUSQUEDA` no necesita endpoint nuevo**: el buscador del catálogo ya hace cascada
  código de barras → palabra clave → nombre, y las categorías son justo "BLUSAS"/"BOLSAS", así
  que mandar el texto tal cual devuelve la categoría completa.

**⏳ Pendiente del lado del front, para cuando exista el endpoint:** el catálogo
(`buscar.component.ts:128`) hoy solo lee `?productoId=` de los query params — hay que agregarle
el parámetro del término de búsqueda para que `destinoTipo: BUSQUEDA` funcione. Y en la pantalla
de administración, un botón **"probar"** junto al destino que corra la búsqueda y diga cuántos
resultados da, para no publicar una frase que lleve a un catálogo vacío.

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

