## ❓ SIN RESOLVER — "Tomar foto" (carga-imágenes) sigue sin verse bien tras 2 rondas de fix (2026-08-01)

El usuario reportó por tercera vez que el botón "📷 Tomar foto" no se ve como debería. Ya se
corrigió el contraste (`color: #fff` fijo → `var(--app-accent-ink)`) hace 2 sesiones — confirmado
en el código que el fix sigue ahí, no se revirtió. Revisado el HTML completo: es un `<label>`
con un `<input type="file" hidden>` adentro, sin `*ngIf` ni dependencia de ningún dato del
servidor — no hay ninguna razón por la que esto dependa del back.

**Anotado en el repo compartido** (`documentos_front_back_nodevedaades_jade/CAMBIOS_FRONT.md`)
por transparencia, a petición del usuario — sin ninguna pista concreta de que sea un tema de
backend, se les preguntó si ven algo que se nos esté escapando.

**Sigue bloqueado por falta de una captura de pantalla del usuario** — sin eso no se puede
diagnosticar con precisión si el problema real es de contraste (¿todavía?), el emoji 📷 sin
renderizar en su navegador/SO, o algo funcional (en escritorio ese input abre el selector de
archivos normal, no una cámara — `capture="environment"` es soporte de navegador/dispositivo).
**No inventar un tercer fix a ciegas sin la captura** — mismo patrón que ya pasó 2 veces en esta
sesión (Clientes, buscador de mis-pedidos): una descripción en texto sola no bastó para acertar.

### Actualización — captura recibida, el texto SÍ se ve en la imagen (mismo día)

El usuario mandó la captura pedida. **En la imagen el texto "Tomar foto" se ve blanco y
legible**, mismo peso/tamaño que "Elegir de galería o PC" — sin ningún problema visible de
contraste ahí. Se le preguntó si el reporte era sobre la función de cámara (en escritorio
`capture="environment"` no abre cámara real, es comportamiento normal del navegador, no un bug)
— confirmó que no, que es específicamente que "no se ve el texto".

**Contradicción sin resolver:** contraste calculado a mano (blanco sobre `#00875A`, acento en
modo claro) da ~4.6:1 — pasa AA incluso para texto normal, y el texto se ve bien en la captura
que el usuario mismo mandó. Hipótesis más probable: la pestaña donde lo prueba en vivo sigue
con una versión vieja en caché (aunque la captura que mandó sí muestre la versión nueva) — no
se puede descartar sin que confirme después de un hard-refresh real.

**Reforzado de todos modos, sin esperar confirmación de la causa:** `.ci-btn` sube de
`font-weight: 600` a `700` + `text-shadow: 0 1px 2px rgba(0,0,0,.25)` — no hace daño en ningún
tema, y cubre el caso de que el contraste real percibido sea más débil que lo calculado (brillo
de pantalla, iluminación ambiente, etc.).

**Archivo modificado:** `src/app/carga-imagenes/carga-imagenes.component.scss` → `.ci-btn`

---

