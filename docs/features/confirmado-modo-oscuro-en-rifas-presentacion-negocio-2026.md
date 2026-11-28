## CONFIRMADO — MODO OSCURO EN RIFAS/PRESENTACIÓN/NEGOCIO (2026-08-25)

> Cierra la sección 3 de `PENDIENTES_REVISION_QA.md`, pendiente desde el fix global del 30 de
> julio (regla que pintaba de blanco cualquier `<span>`, incluidos los de dentro de botones).

Se levantó `ng serve`, se entró con sesión admin simulada (Playwright), se forzó modo oscuro y
se compararon capturas reales de `rifas/agregar`, `rifas/buscar`, `admin/presentacion` y
`admin/negocio`. **Las 4 se ven bien** — botones, checks/toggles y campos de texto legibles en
las cuatro, sin ningún caso de texto invisible. El fix de julio sí las cubrió, no había ningún
color hardcodeado escapándose. Sin cambios de código en esta sección — solo confirmación.

---

