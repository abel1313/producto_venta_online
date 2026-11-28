## FEAT FAVORITOS (2026-07-13)

> Tercera de las 4 features nuevas de `CAMBIOS_FRONT.md` (2026-07-13). Requiere estar logueado
> **con perfil de Cliente completo** — si no, el back responde `400` con
> `"Tu cuenta todavia no tiene un perfil de cliente completo"` (mismo patrón ya usado en otros
> flujos de "datosCompletos"). Migración `migration_favoritos_resenas.sql` ya ejecutada.

### Archivos nuevos — módulo lazy `/favoritos`

| Archivo | Qué hace |
|---|---|
| `src/app/favoritos/service/favorito.service.ts` | 4 endpoints: `agregar()`, `quitar()` (ambos idempotentes), `listar()` (paginado, mismo shape que `/variantes/buscar`), `listarIds()` |
| `src/app/favoritos/favoritos.component.ts/.html/.scss` | Pantalla "❤️ Mis favoritos" — grid de cards con imagen, precio, stock, botón agregar/quitar carrito y botón quitar de favoritos. Prefijo BEM `fv-`, dark/light completo |
| `src/app/favoritos/favoritos.module.ts` | Módulo lazy — importa `SharedModule` (para el pipe `imagenSrc`) |
| `src/app/favoritos/favoritos-routing.module.ts` | Ruta raíz `''` → `FavoritosComponent` |

### Archivos modificados

| Archivo | Qué se agregó |
|---|---|
| `src/app/app-routing.module.ts` | Ruta lazy `/favoritos`, guards `AuthGuard + CarritoGuard` (mismo criterio que `/promociones` — cualquier logueado, no exclusivo admin) |
| `src/app/navbar/navbar.component.html` | Link "❤️ Favoritos" para `!isAnonymous`, junto a "🎁 Promociones" |
| `src/app/variante/buscar/buscar.component.ts` | `roles`, `isAnonymous`, `favoritosIds: Set<number>` (poblado con `listarIds()` al detectar sesión no-anónima), `esFavorito()`, `toggleFavorito()` (optimista: cambia el Set de inmediato, revierte solo si el back falla) |
| `src/app/variante/buscar/buscar.component.html` | Botón corazón (❤️/🤍) sobre la imagen de cada card, solo si `!isAnonymous` |
| `src/app/variante/buscar/buscar.component.scss` | `.vb-card__heart` (esquina inferior derecha de la imagen — evita chocar con el checkbox de selección admin en la esquina superior izquierda y el badge "Deshabilitado" en la superior derecha) + animación `vb-heart-pop` |

**Dónde se puede marcar/quitar favorito:** por ahora solo desde `/variantes/buscar` (el catálogo
principal). No se agregó a `detalle-productos` ni a otras pantallas de variantes — si se necesita
ahí también, es una extensión puntual del mismo patrón (`FavoritoService` ya es reusable).

**Verificado con `ng build --configuration=development` sin errores ni warnings nuevos.**

---

