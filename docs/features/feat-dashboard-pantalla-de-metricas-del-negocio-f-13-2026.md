## FEAT DASHBOARD — PANTALLA DE MÉTRICAS DEL NEGOCIO F-13 (2026-07-02)

> Backend: `GET /v1/dashboard/resumen`. Módulo lazy en `/dashboard`, solo admin.

### Archivos nuevos

| Archivo | Qué hace |
|---|---|
| `src/app/dashboard/service/dashboard.service.ts` | `DashboardResumen` interface + `getResumen()` → `GET /v1/dashboard/resumen` |
| `src/app/dashboard/dashboard.component.ts` | 9 metric cards + auto-refresh cada 5 min |
| `src/app/dashboard/dashboard.component.html` | Grid de cards con `ngIf` y clases de color por tipo |
| `src/app/dashboard/dashboard.component.scss` | Grid auto-fill, dark/light mode, tira de color por card |
| `src/app/dashboard/dashboard-routing.module.ts` | Ruta raíz `''` → `DashboardComponent` |
| `src/app/dashboard/dashboard.module.ts` | Módulo lazy (solo `CommonModule`) |

### Archivos modificados

| Archivo | Qué se agregó |
|---|---|
| `src/app/app-routing.module.ts` | Ruta lazy `/dashboard` con guards `AuthGuard + AdminGuardGuard + CarritoGuard` |
| `src/app/navbar/navbar.component.html` | Link "🏠 Dashboard" → `/dashboard` en accordion Pedidos (solo admin), antes de "📊 Reportes" |

### Métricas mostradas

| Campo backend | Card | Color |
|---|---|---|
| `ventasHoy` | 💰 Ventas hoy | Verde |
| `ventasMes` | 📆 Ventas del mes | Azul |
| `gananciaMes` | 📈 Ganancia mes | Teal |
| `gastosMes` | 💸 Gastos mes | Naranja |
| `gananciaNetaMes` | 🏦 Ganancia neta | Verde/Rojo (positivo/negativo) |
| `pedidosPendientesEntregar` | 📦 Pedidos por entregar | Amarillo |
| `creditosActivos` | 💳 Créditos activos | Índigo |
| `montoPorCobrar` | 🗂️ Por cobrar | Púrpura |
| `productosStockBajo` | ⚠️ Stock bajo | Rojo/Verde (0 ok / >0 alerta) |

**"Clientes nuevos este mes" NO incluido:** `Cliente` no tiene columna de fecha de registro en BD — no hay forma de calcularlo retroactivamente.

**Verificado con `ng build --configuration=development` sin errores.**

---

