## FEAT LEGAL — PÁGINA PÚBLICA DE POLÍTICA DE PRIVACIDAD `/privacidad` (2026-08-05)

**Por qué existe:** Meta la exige en **Configuración → Básico** de la app de Facebook. Sin una
URL de política de privacidad **accesible sin iniciar sesión**, Meta no deja ni siquiera generar
el token de prueba en el Graph API Explorer — o sea, bloquea por completo la configuración de
credenciales y, con ella, toda la función de "Publicar en Facebook". El back lo reportó como su
bloqueo actual en el repo compartido (2026-08-05) y no existía ninguna página de este tipo en
todo el proyecto (verificado con grep).

**⚠️ La ruta NO lleva guards, a propósito.** Ni `AuthGuard` ni `CarritoGuard`. Meta abre la URL
con un bot anónimo; si se topa con un redirect al login la da por inválida. Si alguna vez se
agrega un guard global, hay que exceptuar esta ruta.

**⚠️ Antes de publicar hay que confirmar `correoContacto`** en `privacidad.component.ts` —
está en `contacto@novedades-jade.com.mx` como valor por defecto y tiene que ser una cuenta que
alguien realmente lea: es a donde van a escribir los clientes que quieran consultar, corregir o
eliminar sus datos.

**Contenido:** redactado a partir de lo que el sistema realmente recaba (cuenta, contacto,
pedidos, datos de entrega, chat), no genérico de plantilla. Incluye una sección explícita de
redes sociales aclarando que solo se publican productos del catálogo y **nunca datos de
clientes** — relevante porque es justo lo que Meta va a revisar.

**Archivos nuevos:** `src/app/legal/privacidad/privacidad.component.ts` / `.html` / `.scss`
(prefijo BEM `pv-`, color por variables globales, dark/light automático)

**Archivos modificados:** `src/app/app-routing.module.ts` (ruta pública `privacidad`),
`src/app/app.module.ts` (declara el componente)

**Verificado con `ng build --configuration=development` sin errores.**

---

