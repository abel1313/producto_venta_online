## PROBLEMA CONOCIDO — TOKEN JWT EXPIRA EN FORMULARIOS

**Síntoma:** usuario llena un formulario largo (producto, variante, etc.), tarda más de X minutos sin guardar, intenta guardar y recibe error "no se puede sacar el nombre del JWT" o 401. Pierde todos los cambios escritos.

**Causa:** el access token expira en memoria (`AuthenticateService`) y el request llega al back con token vencido.

**Solución pendiente:** crear un `HttpInterceptor` que:
1. Capture respuestas 401
2. Llame a `AccederService.refresh()` → `POST /auth/refresh` (ya existe, usa cookie HTTP-only con el refresh token)
3. Actualice el token en `AuthenticateService` + roles en `AuthService`
4. Reintente la request original

**Estado:** ✅ Corregido (2026-05-21)

**Bug encontrado:** `TokenInterceptor` (`src/app/token/TokenInterceptor .ts`) ya tenía el refresh implementado, pero `handleRefresh()` extraía el token como `response.accessToken` directo. El backend devuelve `{ response: { accessToken } }` (formato envuelto), así que `response.accessToken` era `undefined` → se guardaba `undefined` → el retry fallaba con "no se puede sacar el nombre del JWT".

**Fix:** alinear el parsing del refresh con el mismo patrón que usa `bootstrapAuth` en `app.module.ts`:
```typescript
const token = response?.response?.accessToken ?? response?.accessToken ?? response?.data?.accessToken ?? response?.token ?? '';
```

**Archivos modificados:** `src/app/token/TokenInterceptor .ts` → `handleRefresh()`

---

