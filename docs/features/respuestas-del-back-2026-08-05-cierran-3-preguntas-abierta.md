## RESPUESTAS DEL BACK — 2026-08-05 (cierran 3 preguntas abiertas)

1. **`scheduledPublishTime`:** el servidor corre en `America/Mexico_City` (`ENV TZ` en su
   Dockerfile, aplica a qa y prod). Como el admin está en esa misma zona, **no hay que convertir
   nada** — se manda el `LocalDateTime` tal cual sale del date-time picker. La implementación
   actual ya lo hace así; sin cambios.

2. **Omitir el part vacío era correcto y es obligatorio.** Si se mandara `imagenId` como string
   vacío, el back intenta convertir `""` a `Long`, falla, y cae en el manejador genérico →
   **500 feo**, no un 400 claro. Ellos lo anotaron como mejora pendiente de su lado; mientras
   tanto el front NO debe mandar el part cuando no aplique.

3. **El campo del login es `debeCambiarPassword`, no `passwordTemporal`.** `AuthResponse.java`
   solo expone `accessToken` y `debeCambiarPassword`; `passwordTemporal` es un campo interno de
   la entidad `Usuario` que nunca viaja al front. **Se quitó el fallback** que se había puesto
   por precaución en `login-form.component.ts` y `verificar-correo.component.ts`.

4. **`seguridad.exigir-header-refresh` sigue en `false`** en todos los ambientes. El front ya
   manda `X-Requested-With`, así que pueden encenderlo cuando quieran — pero recordar que
   conviene hacerlo **después** de que esto llegue a producción.

---

