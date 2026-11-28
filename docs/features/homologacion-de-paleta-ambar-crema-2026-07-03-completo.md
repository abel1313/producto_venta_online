## HOMOLOGACIÓN DE PALETA — ÁMBAR/CREMA (2026-07-03) ✅ COMPLETO

**Cambio de marca:** la paleta índigo (`#6366f1`/`#4f46e5`/`#818cf8`) fue reemplazada globalmente por ámbar/crema:
- Accent claro: `#B08A4E` | Accent oscuro: `#C9A063` | Hover: `#8A6A38`
- Gradiente principal: `linear-gradient(135deg, #8A6A38, #B08A4E)`
- Tira de cards: `linear-gradient(135deg, rgba(61,44,12,0.88) 0%, rgba(176,138,78,0.72) 100%)`
- Shadows: `rgba(176,138,78,...)` reemplaza `rgba(99,102,241,...)`
- Regla: NUNCA hardcodear hex — usar siempre `var(--app-accent)`, `var(--header-brand)`, etc.

**Archivos modificados (todos los SCSS de la app):**
`loading`, `gastos/all`, `palabras-clave/autocomplete`, `palabras-clave/gestion`, `usuarios/all-usuarios`, `clientes-add`, `add-usuarios`, `detalle-productos`, `chat-usuario`, `chat-admin`, `buscar-rifa`, `diagnostico-imagenes`, `config-negocio`, `presentacion-imagenes`, `carga-archivo`, `productos/add`, `productos/all`, `venta-variante`, `add-venta`, `variante/buscar`, `detalle-variante`, `update-variante`, `update-producto`

**Estado verificado:** `ng build --configuration=development` sin errores. Grep de `#6366f1|#4f46e5|99,102,241` en todos los SCSS → cero resultados.

