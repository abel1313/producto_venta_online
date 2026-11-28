## REFACTOR MÓDULO RIFAS — ACORDEÓN UNIFICADO EN `AgregarRifaComponent` (2026-06-19)

> `RifaMesComponent` sin tocar en ningún momento.

### Arquitectura anterior vs nueva

**Antes:** tab-bar (`rf-tabs`) con 4 pestañas — Configurar / Ruleta / Transición / Resumen. Configurar estaba FUERA del acordeón. Al retomar, los datos cargaban en el form superior.

**Ahora:** acordeón único (`rf-acordeon`) que engloba TODO el contenido — configuración Y sorteo. El panel activo siempre está expandido; los demás (`rifasAnteriores`) aparecen colapsados debajo.

### Flujo 1 — Crear rifas nuevas
1. Form activo arriba (Sección A: tipo/fecha/palabra/prueba, Sección B: premios, Sección C: participantes)
2. "Guardar configuración" → guarda en backend
3. "➕ Agregar otra rifa" → rifa actual colapsa a acordeón; form se limpia
4. Repetir para más rifas
5. "🎡 Ir al sorteo" → modo sorteo; `modoSorteo = true`

### Flujo 2 — Modo sorteo
- Panel activo muestra la ruleta canvas + premio + elegibles
- Rifas anteriores colapsadas con CTA "🎡 Ver sorteo ►"
- Clic en colapsada → carga esa rifa con `_retomar()` → va directo a `paso='ruleta'` (porque `modoSorteo=true`)

### Flujo 3 — Retomar (desde `buscar-rifa`)
- Rifas existentes cargan en el acordeón (panel activo = la primera)
- `modoSorteo = false` → `_retomar()` fuerza `paso='configurar'` aunque la rifa esté completa
- Config precompletada editable antes de ir al sorteo
- CTA de colapsadas: "📋 Ver config ►" mientras `modoSorteo=false`

### Flag `modoSorteo`
| Valor | Quién lo establece | Efecto en `_retomar()` |
|---|---|---|
| `false` (default) | `nuevaRifa()`, `agregarOtraRifa()` | fuerza `paso='configurar'` siempre |
| `true` | `irARuleta()` | permite `paso='ruleta'` si rifa completa |

### Estructura HTML (acordeón)
```
<div class="rf-acordeon">
  <div class="rf-acord-item rf-acord-item--open">   ← panel activo (siempre abierto)
    <div class="rf-acord-hdr rf-acord-hdr--active">
      [título: "✨ Nueva rifa" o "Rifa #ID" + badge prueba + pill estado]
    </div>
    <div class="rf-acord-body">
      <div *ngIf="paso === 'configurar'">     ← Secciones A, B, C + botones
      <div *ngIf="paso === 'ruleta'">         ← canvas + elegibles + descartados
      <div *ngIf="paso === 'transicion'">     ← pantalla ganador en vivo
      <div *ngIf="paso === 'resumen'">        ← resumen final
    </div>
  </div>
  <div *ngFor="let a of rifasAnteriores">    ← colapsadas, clic → editarRifaAnterior(i)
</div>
```

### SCSS nuevo (reemplaza `rf-tabs`)
- `.rf-acordeon`: contenedor con `border-radius: 14px`, `overflow: hidden`, `border: 1.5px solid var(--card-border)`
- `.rf-acord-item`: fila colapsada; hover suave con `var(--form-section-bg)`
- `.rf-acord-item--open`: panel activo, `cursor: default`
- `.rf-acord-hdr`: flex con pill de estado y CTA condicional por `modoSorteo`
- `.rf-acord-hdr--active`: fondo índigo sutil, `border-bottom: 1px solid rgba(99,102,241,0.2)`
- `.rf-btn--secondary` / `.rf-btn--add-rifa`: botón "Agregar otra rifa"

**Archivos modificados:**
- `src/app/rifas/agregar-rifa/agregar-rifa.component.html` → elimina `rf-tabs`, todo dentro de `rf-acordeon`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.ts` → `modoSorteo` field; `irARuleta()` lo activa; `_retomar()` lo respeta; `nuevaRifa()` + `agregarOtraRifa()` lo resetean a `false`
- `src/app/rifas/agregar-rifa/agregar-rifa.component.scss` → reemplaza bloque `rf-tabs` con clases `rf-acordeon`

**Verificado con `ng build --configuration=development` sin errores.**

---

