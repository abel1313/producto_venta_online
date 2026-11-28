## MÓDULO RIFAS — RIFA MENSUAL/DIARIA + MODO PRUEBA + EDICIÓN DE CONCURSANTES (2026-06-12)

> Integración de los cambios de back descritos en `RIFA_MENSUAL_FLUJO.md` y `RIFA_DIARIA_PROPUESTA.md`,
> incorporados a los componentes existentes (`AgregarRifaComponent`, `RifaMesComponent`, `BuscarRifaComponent`)
> sin crear componentes nuevos, tal como se acordó.

### Modelos (`src/app/rifas/models/`)
- `configurar-rifa.model.ts`: nuevo `export type TipoRifa = 'MENSUAL' | 'DIARIA'`. `IConfigurarRifa` e `IConfigurarRifaRequest` ahora incluyen `tipo?`, `mesReferencia?: string | null` (formato `YYYY-MM`), `esPrueba?: boolean`.
- `concursante.model.ts`: `IConcursante` agrega `agregadoEnPrueba?: boolean`. Nuevas interfaces `IOmitidoYaRegistrado { clientePedidoId, nombre }` e `IImportarDePedidosResponse { importados: IConcursante[], omitidosYaRegistrados: IOmitidoYaRegistrado[] }`.

### Servicio (`src/app/rifas/service/rifa.service.ts`)
- `configurarRifa()`: el body ahora incluye `tipo`, `mesReferencia`, `esPrueba`.
- Nuevo `setEsPrueba(rifaId, esPrueba)` → `PUT /v1/configurarRifa/{id}/esPrueba`.
- Nuevo `buscarConfiguraciones({ tipo?, mesReferencia?, desde?, hasta? })` → `GET /v1/configurarRifa/buscar?...`.
- `eliminarConcursante(id)`: cambió de `DELETE /v1/concursante/delete` (body=id) a `DELETE /v1/concursante/{id}` (path param). Puede devolver `400 { mensaje }` si el concursante ya participó en un sorteo.
- Nuevo `actualizarConcursante(id, data: Partial<IConcursante>)` → `PUT /v1/concursante/{id}` (campos parciales: nombre, apellidoPaterno, telefono, palabraClave, ordenDesde).
- `importarDePedidos()`: el response cambió de `IConcursante[]` a `{ importados, omitidosYaRegistrados }`.

### AgregarRifaComponent (`src/app/rifas/agregar-rifa/`)
- **Sección A (Datos generales):** `configForm` agrega selector `tipo` (Mensual/Diaria) y campo `mesReferencia` (input `month`, solo visible si `tipo === 'MENSUAL'`). Checkbox "Crear como rifa de prueba" (`esPrueba`, solo visible antes de guardar).
- **Banner modo prueba:** si `rifaConfig.esPrueba === true`, se muestra banner ⚠️ con botón "Pasar a sorteo real" → llama `toggleModoPrueba()` → `setEsPrueba()`. El backend limpia sorteos demo y des-descarta participantes al desactivar.
- **Importar del mes:** oculto cuando `tipo === 'DIARIA'` (getter `esRifaDiaria`).
- **Import de pedidos:** ahora usa `res.importados` y `res.omitidosYaRegistrados`. Si hay omitidos, se muestra alerta ℹ️ con los nombres (getter `omitidosNombres`), dismissable con `cerrarOmitidosImport()`.
- **Eliminar concursante:** si el back devuelve `400 { mensaje: "...ya participó en un sorteo" }`, se muestra en alerta ⚠️ (`errorConcursante`), dismissable.
- **Editar concursante inline:** nuevo `editConcursanteForm` + `editandoConcursanteId`. Botón ✏️ por fila abre un mini-form (nombre, apellido, teléfono, palabra clave) con "💾 Guardar" / "Cancelar" → `actualizarConcursante()`.
- **Listas de participantes:** se separaron en dos tablas usando getters `concursantesParticipantes` (≡ `!agregadoEnPrueba`) y `concursantesEnPrueba` (≡ `agregadoEnPrueba`, header "🧪 Agregados durante la prueba").
- **Rifa Diaria (`tipo === 'DIARIA'`):** dentro del form "Agregar participante" se agrega un buscador de clientes registrados (`onBuscarCliente()` → `ClienteService.buscarClientes()`, debounce 400ms). Al seleccionar un cliente (`seleccionarCliente()`) se precargan nombre/apellido/teléfono en `concursanteForm` para registrar uno por uno vía `registrarConcursante()` (sin `clientePedidoId` → backend asigna `boletos = 1`).

### RifaMesComponent (`src/app/rifas/rifa-mes/`)
- `crearRifaEImportar()`: `configurarRifa()` ahora envía `tipo: 'MENSUAL'`, `mesReferencia: this.mesSeleccionado`, `esPrueba: false`.
- Consume el nuevo shape de `importarDePedidos()`: `concursantes = res.importados`, `omitidosImport = res.omitidosYaRegistrados`.
- Nueva alerta ℹ️ en "Paso 2: Participantes" (clase `.rm-alert--warn`, agregada en `rifa-mes.component.scss`) mostrando `omitidosImport` con `cerrarOmitidosImport()`. `nueva()` resetea `omitidosImport`.

### BuscarRifaComponent (`src/app/rifas/buscar-rifa/`)
- Cada `br-card` muestra badges de `tipo` (☀️ Diaria / 📅 Mensual + `mesReferencia`) y 🧪 Prueba si `esPrueba`.
- Nueva pestaña "🔎 Buscar" (`tab === 'buscar'`) con filtro `tipo` / `mesReferencia` (solo si tipo=MENSUAL) / `desde` / `hasta` → botón "Buscar" llama `buscarConfiguraciones()` y llena `rifasBuscadas`. Mensajes vacíos diferenciados por pestaña.
- Nuevos estilos en `buscar-rifa.component.scss`: `.br-filtro`, `.br-field`, `.br-label`, `.br-input`, `.br-btn--filtro`, `.br-card__badges`, `.br-card__badge--prueba`.

### Notas
- Verificado con `ng build --configuration=development` sin errores (incluye chequeo estricto de templates).
- Nota técnica: los templates de Angular NO permiten arrow functions (`=>`) dentro de interpolaciones `{{ }}` — por eso `omitidosImport.map(...).join(...)` se expuso como getter `omitidosNombres` en TS en vez de inline en el HTML (afecta a `AgregarRifaComponent` y `RifaMesComponent`).
- Pendiente (fuera de alcance de esta integración, preguntas abiertas al equipo de back en `RIFA_MENSUAL_FLUJO.md`): reportes, notificación al ganador, validación de `palabraClave`.

---

