## LECCIONES APRENDIDAS — GLOBALES

### L-G1 — `throwError(() => valor)` no funciona en RxJS 6 (2026-06-19)

**Síntoma:** todos los manejadores `error: (err) => { ... }` en el proyecto reciben una **función** como `err` en vez de un `HttpErrorResponse`. `err.status`, `err.error`, `err.error.mensaje` son todos `undefined`. Siempre se muestra el mensaje de fallback aunque el backend mande un error específico.

**Causa:** el proyecto usa **RxJS 6.6.7**. En RxJS 6, `throwError(valor)` tira el valor directamente. Si se pasa una arrow function (`throwError(() => valor)`), tira LA FUNCIÓN como error — nunca la llama. En RxJS 7+ sí se llama la factory.

**Cómo detectarlo:** `console.log(err)` en cualquier error handler muestra algo como `() => normalizedError` (la representación string de la función).

**Fix:** usar siempre `throwError(valor)` sin factory wrapper. Aplica a TODO el código del proyecto, especialmente en interceptores.

```typescript
// ❌ RxJS 7 (no funciona en RxJS 6)
return throwError(() => error);

// ✅ RxJS 6 correcto
return throwError(error);
```

**Dónde aplica:** `src/app/token/TokenInterceptor .ts` — ya corregido. Si se agrega un interceptor nuevo o un `throwError` en cualquier servicio, usar la sintaxis de RxJS 6.

---

### L-G2 — un `Swal.fire()` puede crearse en el DOM y quedar completamente invisible por z-index (2026-07-08)

**Síntoma:** `Swal.fire()` se ejecuta sin ningún error en consola, el modal SÍ se crea en el DOM
(`document.querySelectorAll('.swal2-container').length` devuelve `1`), pero el usuario no ve
nada en pantalla — parece que "no pasa nada" al hacer una acción que debería mostrar un popup.

**Causa:** SweetAlert2 usa `z-index: 1060` por defecto para `.swal2-container`. Varios
componentes del proyecto usan `position: fixed` con z-index más alto que eso — `.split-page`
(login) en `1100`, `navbar` en `1100`, y `chatbot`/`add-venta`/`venta-variante`/
`detalle-productos` entre `10000` y `10002`. Si un `Swal.fire()` se abre mientras alguno de
esos elementos está visible, el modal se crea en el DOM pero queda **dibujado detrás** de esa
pantalla — invisible e inaccesible, sin ningún error, porque técnicamente no hay ningún fallo:
solo perdió la pelea de stacking. Encontrado en vivo en el login: `debeCambiarPassword: true`
hacía que `forzarCambioPassword()` llamara a `Swal.fire()` correctamente, pero `.split-page`
(z-index 1100) lo tapaba por completo.

**Cómo detectarlo:** en la consola del navegador, después de disparar la acción que debería
abrir el Swal, correr `document.querySelectorAll('.swal2-container').length`. Si devuelve `1`
(o más), el modal SÍ se creó — es un problema de z-index, no de lógica JS. Si devuelve `0`, el
código nunca llegó a llamar `Swal.fire()` (ahí sí hay que revisar la lógica/el bundle
desplegado).

**Fix — NO bajar el z-index de cada componente uno por uno.** Se agregó una regla global en
`src/styles.scss`, justo antes del bloque de estilos de SweetAlert2 existente:
```scss
.swal2-container {
  z-index: 20000 !important;
}
```
Un modal de este tipo debe **siempre** ganar, sin importar qué z-index tenga la pantalla
debajo — por eso la regla es global y con `!important`, no un fix puntual por componente.

**Regla a futuro:** si se agrega un componente nuevo con `position: fixed` y z-index alto
(headers, overlays, banners), no hace falta preocuparse por SweetAlert2 — ya está cubierto
globalmente. Si en el futuro se usa OTRA librería de modales/toasts, aplicar el mismo criterio:
verificar su z-index por defecto contra los z-index más altos del proyecto (hoy el tope es
`10002`, en `chatbot.component.scss`) y forzarlo por arriba en `styles.scss` si hace falta.

---

