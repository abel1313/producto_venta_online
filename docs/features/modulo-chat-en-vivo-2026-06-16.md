## MÓDULO CHAT EN VIVO (2026-06-16)

> Implementación de chat en tiempo real STOMP/WebSocket según `CHAT_FRONT_DEVELOPER.md`.

### Archivos nuevos

| Archivo | Qué hace |
|---|---|
| `src/app/chat/models/chat.models.ts` | Interfaces TypeScript de todos los payloads |
| `src/app/chat/service/chat-live.service.ts` | Servicio visitante — gestiona conexión STOMP/SockJS, publica mensajes, expone `mensajes$`, `conectado$`, `sesionCerrada$`, `error$` |
| `src/app/chat/service/chat-admin.service.ts` | Servicio admin — gestiona conexión con JWT, lista de `SesionUI[]`, carga de historial REST, respuesta y cierre de sesiones |
| `src/app/chat/chat-usuario/chat-usuario.component.*` | Pantalla de chat para usuarios logueados, ruta `/chat` |
| `src/app/chat/chat-routing.module.ts` | Routing del módulo chat |
| `src/app/chat/chat.module.ts` | Módulo lazy-loaded del chat visitante |
| `src/app/admin/chat-admin/chat-admin.component.*` | Panel admin de chats activos, ruta `/admin/chat` |

### Archivos modificados

| Archivo | Qué se agregó |
|---|---|
| `src/app/app-routing.module.ts` | Ruta lazy `{ path: 'chat', loadChildren: ChatModule, canActivate: [AuthGuard] }` |
| `src/app/admin/admin-routing.module.ts` | `{ path: 'chat', component: ChatAdminComponent }` |
| `src/app/admin/admin.module.ts` | Declaración de `ChatAdminComponent` |
| `src/app/navbar/navbar.component.html` | Link "💬 Chat" para usuarios no-admin; link "💬 Chat en vivo" en submenu Admin |

### Arquitectura

- **Visitante:** ruta `/chat` → `ChatUsuarioComponent` → `ChatLiveService` (singleton). El nombre de usuario viene de `AuthService.userName$` (JWT `sub`). La sesión existe solo en memoria, no en localStorage.
- **Admin:** ruta `/admin/chat` → `ChatAdminComponent` → `ChatAdminService`. Conecta con JWT en `connectHeaders`. Panel split: lista de sesiones activas a la izquierda, historial del chat seleccionado a la derecha. Badge de mensajes no leídos se maneja 100% en el front.
- **WebSocket:** `${environment.api_Url}/ws` vía SockJS. Biblioteca `@stomp/stompjs` (ya instalada como `@stomp/ng2-stompjs` v8).

**Verificado con `ng build --configuration=development` sin errores.**

---

