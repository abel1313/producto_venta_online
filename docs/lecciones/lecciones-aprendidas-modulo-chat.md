## LECCIONES APRENDIDAS — MÓDULO CHAT

> Patrones que causaron bugs en este módulo. Revisar antes de tocar `chat-admin.service.ts`,
> `chat-live.service.ts`, `ChatAdminComponent` o `ChatUsuarioComponent`.

1. **No asumir el nombre del campo de un evento WebSocket — confirmarlo con el backend antes
   de escribir fallbacks.** Se agregó `h.contenido ?? (h as any).mensaje ?? ''` porque no
   había certeza del nombre. El backend tenía `contenido` desde siempre
   (`ChatEventoAdmin.contenido`). El fallback solo añadía ruido y enmascaraba otros bugs.
   Regla: pedir el modelo Java/Kotlin del evento antes de mapear en TypeScript, no después.

2. **No usar guards de `if (!array.length)` para decidir si cargar datos remotos** — puede
   haber datos en memoria de otra fuente (WebSocket) y el guard cortocircuita la carga REST.
   `seleccionarSesion()` tenía `if (!sesion.mensajes.length) cargarHistorial()`: si el usuario
   mandó mensajes antes de que el admin hiciera clic, `mensajes.length > 0` y el historial
   NUNCA se cargaba. Fix: siempre llamar `cargarHistorial()` al seleccionar una sesión — el
   merge por timestamp se encarga de no duplicar mensajes.

3. **SockJS intenta transporte iframe por defecto — bloqueado en servidores con `X-Frame-Options: deny`.**
   El servidor devuelve 404 en `/ws/iframe.html` y SockJS lanzaba errores de consola que podían
   interferir con la conexión. Fix estándar para cualquier conexión SockJS nueva en este proyecto:
   ```typescript
   webSocketFactory: () => new (SockJS as any)(url, null, {
     transports: ['websocket', 'xhr-streaming', 'xhr-polling']
   })
   ```
   Aplicar en ambos servicios (`chat-admin.service.ts` y `chat-live.service.ts`) y en cualquier
   otro cliente SockJS que se agregue.

4. **Al reemplazar datos de REST que se solapan con datos en tiempo real (WebSocket), siempre
   hacer merge por timestamp, no reemplazar el array completo.** `cargarHistorial()` hacía
   `s.mensajes = historialDelRest` — borraba mensajes WebSocket que ya habían llegado mientras
   el GET estaba en vuelo. Patrón correcto:
   ```typescript
   const ultimoTs = base[base.length - 1]?.timestamp ?? null;
   const rt = ultimoTs ? s.mensajes.filter(m => m.timestamp > ultimoTs) : [];
   return { ...s, mensajes: [...base, ...rt] };
   ```
   Aplica a cualquier componente donde REST + WebSocket alimentan la misma lista.

5. **Cuando el backend renombra rutas versionadas (`/v2/` → `/v1/`), hacer grep de la versión
   vieja en TODOS los servicios del proyecto** — no solo en el servicio más obvio. En esta sesión
   había DOS servicios con `/v2/` hardcodeado (`imagenes.service.ts` y `producto.service.ts`).
   Comando de búsqueda: grep por `/v2/` en `src/app/**/*.ts`.

6. **Los eventos `NUEVA_SESION` llegan con `contenido: null` por diseño** — no son un bug. El
   campo `contenido` solo tiene valor en eventos de tipo `MENSAJE`. El handler STOMP debe
   filtrar por `evento.tipo === 'MENSAJE' && evento.contenido` antes de procesar. El template
   puede usar `|| '…'` como fallback visual, pero el servicio no debe agregar ese mensaje al
   array si `contenido` es null/vacío.

7. **TODOS los endpoints REST del módulo chat usan `ResponseGeneric` — leer siempre `res?.data ?? []`.**
   Tanto `GET /v1/chat/admin/historial/{sesionId}` como `GET /v1/chat/admin/sesiones` devuelven
   `{ code, mensaje, data: [...], lista }`. Al tiparlo como el array directamente (`http.get<SesionActiva[]>`)
   el campo `data` no existe en `SesionActiva[]`, así que el guard `if (!sesiones)` o el `map()` opera
   sobre `undefined` → panel vacío. Regla: ante cualquier endpoint nuevo del chat (o del proyecto en
   general), asumir `ApiResponse<T>` y leer `res?.data ?? []` salvo confirmación explícita de que el
   back devuelve el array/objeto raíz directamente.

8. **No mantener fallbacks de identificadores viejos (`clienteId`) una vez que el backend publica un spec definitivo con el identificador canónico (`usuarioId`).** La sección "clienteId como fuente primaria" fue un parche temporal para cubrir sesiones pre-`usuarioId`. Pero el backend nunca tuvo un endpoint de historial por `clienteId` — esas sesiones antiguas simplemente no son recuperables por `usuarioId` porque no estaban vinculadas en BD. La solución correcta no es mantener el fallback sino aceptar que las sesiones anteriores a la migración se pierden (comportamiento esperado) y adoptar el identificador nuevo de forma limpia. **Regla:** cuando el backend publica un spec (`CHAT_EN_VIVO.md`), adoptarlo completo sin capas de compatibilidad que no tienen soporte en el back.

9. **Cuando el servidor QA no refleja los cambios del front, el problema casi siempre es que el bundle no se ha reconstruido — no que el código esté mal.** El backend reportó "no recibo `usuarioId` en el WS payload" cuando el código nuevo ya lo incluía incondicionalmente. El bundle del servidor QA era el antiguo. Diagnóstico rápido: cambiar un texto visible en la UI (ej. el título del chat) o agregar `version` al `environment.qa.ts` → si el browser no muestra el cambio, el servidor sigue con el bundle viejo. No invertir tiempo en depuración de código cuando la causa puede ser un deploy pendiente.

10. **`sessionStorage` puede quedar con un `sesionId` muerto si la sesión WS expiró mientras el tab estaba cerrado.** El evento `SESION_CERRADA` que limpia sessionStorage nunca llega si el front no estaba conectado. Al arrancar el componente, el código cargaba ese `sesionId` muerto en `this.sesionId`, y `onConnect()` lo reutilizaba brincando `iniciarNuevaSesion()` — por eso `/app/chat.conectar` nunca se publicaba y todos los mensajes se descartaban en el back. Fix: limpiar sessionStorage y `this.sesionId` al inicio de `conectar()`, no depender de que `SESION_CERRADA` siempre llega a tiempo.

---

