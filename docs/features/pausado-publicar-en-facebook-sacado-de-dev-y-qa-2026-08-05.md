## ⏸️ PAUSADO — PUBLICAR EN FACEBOOK: SACADO DE `dev` Y `qa` (2026-08-05)

> **Nota:** en un primer momento solo se ocultó el link del menú (commit `2b57b12`). Poco después
> se decidió sacar el feature completo de `dev`/`qa`, igual que hizo el back — ver
> "ACTUALIZACIÓN" al final de esta sección. El resto de la sección describe el contexto, que
> sigue siendo válido.

El back **sacó de `dev` y `qa`** los endpoints `POST /v1/redes-sociales/facebook/publicar` y
`/publicar-video` (repo compartido, commit `c834e85`), mientras se resuelve la configuración de
la app de Meta. Su código quedó respaldado en la rama `backup/facebook-redes-sociales` de
`proyecto_key`.

**Problema que esto creaba del lado del front:** la pantalla ya estaba mergeada a `qa` y su link
visible en el menú 🛠️ Sistema. Cualquier admin que entrara iba a recibir **404 al publicar**, sin
ninguna pista de por qué.

**Qué se hizo:** se comentó **solo el link del navbar**. La ruta `/admin/facebook`, el componente,
el servicio y los modelos **siguen intactos en el código** — no tiene sentido borrar trabajo que
está documentado y listo, y que el back también conservó en una rama. Para reactivar: descomentar
una línea en `navbar.component.html`.

**Se dejó tal cual (no se tocó):** la página pública `/privacidad`. Sigue siendo necesaria para
la app de Meta cuando se retome, y de todas formas es buena práctica tenerla.

**Estado de la configuración de Meta al momento de pausar** (por si se retoma y hay que recordar
dónde se quedó):
- App `novedadesJade`, ID `1017171384561253`, en modo **Publicada**.
- Caso de uso **"Administrar todos los aspectos de tu página"** ya agregado, con
  `pages_manage_posts` y `pages_read_engagement` en "Listo para la prueba".
- **Bloqueo real:** no se pudo generar el Page Access Token — el popup de consentimiento de
  Facebook (`facebook.com/privacy/consent/?flow=user_cookie_choice_v2`) entra en bucle infinito
  (`ERR_TOO_MANY_REDIRECTS`), tanto en Brave como en Chrome. Se descartó: cookies de terceros
  (ya permitidas globalmente), cookies viejas (borradas). **Sospecha principal sin confirmar:**
  alguna extensión del navegador (bloqueador de anuncios/rastreo) rompiendo ese flujo.
- El aviso "Currently ineligible for submission — Ícono de la app (1024×1024)" **NO era el
  bloqueo** — solo impide mandar la app a revisión, trámite que no hace falta para publicar en
  la página propia siendo admin de la app.

**Archivo modificado:** `src/app/navbar/navbar.component.html`

**Verificado con `ng build --configuration=development` sin errores.**

### ACTUALIZACIÓN (mismo día) — se sacó el feature completo, no solo el link

Ocultar el link dejaba ~1300 líneas de código muerto en `dev`/`qa` apuntando a endpoints que ya
no existen. Se sacó todo, replicando lo que hizo el back.

**Respaldo primero:** rama **`backup/facebook-redes-sociales`** (pusheada al remoto), creada
desde `dev` con el feature todavía dentro. Mismo nombre que usó el back en `proyecto_key`, a
propósito, para que las dos ramas se encuentren juntas al retomar.

> ⚠️ **No se usó `git stash`** aunque así se pidió: el código ya estaba commiteado y pusheado a
> `dev` y `qa`, así que no había nada en el árbol de trabajo que guardar. Y un stash vive solo en
> la máquina local, no viaja al remoto — se habría perdido con cualquier `git clean` o al cambiar
> de equipo. Una rama publicada cumple lo mismo y es recuperable desde cualquier lado.

**Qué se eliminó:**

| Archivo | Qué se hizo |
|---|---|
| `src/app/redes-sociales/` (modelo + servicio) | borrado |
| `src/app/admin/redes-sociales/` (componente `.ts`/`.html`/`.scss`) | borrado |
| `src/app/admin/admin-routing.module.ts` | quitada la ruta `facebook` + import |
| `src/app/admin/admin.module.ts` | quitada la declaración + import |
| `src/app/navbar/navbar.component.html` | quitado el link (queda solo un comentario) |
| `src/app/navbar/navbar.component.ts` | quitado `admin/facebook` de `GROUP_ROUTES` |
| `src/app/loading.interceptor.ts` | quitado `/redes-sociales/` de `skipUrls` |

**⚠️ Al reactivar, no olvidar `skipUrls`.** Es lo más fácil de pasar por alto porque no truena
nada: sin `/redes-sociales/` ahí, el overlay global de carga tapa la app entera durante los
minutos que tarda la subida de un video, sin decir nada. Es un archivo aparte del feature.

**Qué NO se tocó:** la página pública `/privacidad` — sigue haciendo falta para la app de Meta al
retomar, y de todos modos conviene tenerla publicada.

**Verificado:** grep de `redes-sociales|PublicarFacebook|admin/facebook` en `src/app` → sin
resultados fuera de los comentarios. `ng build --configuration=development` sin errores.

---

