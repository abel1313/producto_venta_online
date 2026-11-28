## FEAT CLIENTES — VERIFICACIÓN DE CORREO + REDISEÑO FORMULARIO (2026-07-03)

### Rediseño `/clientes/agregar`

- Formulario completamente rediseñado con design system BEM + dark/light mode
- Header con gradiente índigo + icono `pi-user-plus`
- Tres secciones: Nombre, Apellidos, Contacto — grid 2 columnas responsive
- Select de sexo con `appearance: none` + chevron overlay (soluciona texto invisible en dark mode)
- Validaciones: `correoElectronico` requerido + `Validators.email`; `numeroTelefonico` requerido + `pattern(/^[0-9]{10}$/)`
- Mensajes de error diferenciados por tipo (`required` vs `email`/`pattern`)
- `FormsModule` agregado a `ClietesModule` (necesario para `[(ngModel)]` del código de verificación)

### Verificación de correo — Opción A (inline en `/clientes/agregar`)

**Flujo:** Al guardar exitosamente el cliente, la página pasa a un **Paso 2** (sin navegar):
1. Se envía automáticamente el código de 6 dígitos al correo del cliente
2. Input numérico centrado + botón "Verificar y continuar"
3. Botón "Reenviar código" con cooldown de 60s y countdown visible
4. Botón "Verificar más tarde" (omitir) que navega sin bloquear

### Verificación de correo — Opción B (en pedido de variantes)

**Flujo:** Si `guardarPedidoVariante` devuelve 400 con mensaje que contenga "verificar":
1. `flujoVerificacion(clienteId)` → llama `enviarCodigoVerificacion` automáticamente
2. Swal con input de 6 dígitos + botón "Reenviar código" inline en el modal
3. `verificarCorreo(clienteId, codigo)` → si OK, muestra Swal "¡Verificado!" y reintenta el pedido

### Nuevos métodos en `ClienteService`

```typescript
enviarCodigoVerificacion(clienteId: number): Observable<ResponseGeneric<string>>
  // POST /v1/clientes/{id}/enviar-codigo-verificacion

verificarCorreo(clienteId: number, codigo: string): Observable<ResponseGeneric<string>>
  // POST /v1/clientes/{id}/verificar-correo { codigo }
```

### `ICliente` model

`correoVerificado?: boolean` agregado en:
- `src/app/clietes/models/cliente.model.ts`
- `src/app/clietes/mis-datos/models/cliente.model.ts`

**Archivos modificados:**
- `src/app/clietes/clientes-add/clientes-add.component.ts` → reescritura completa con paso 2
- `src/app/clietes/clientes-add/clientes-add.component.html` → rediseño + sección verificación
- `src/app/clietes/clientes-add/clientes-add.component.scss` → design system BEM + dark/light mode
- `src/app/clietes/cliente.service.ts` → +`enviarCodigoVerificacion()`, +`verificarCorreo()`
- `src/app/clietes/models/cliente.model.ts` → +`correoVerificado?`
- `src/app/clietes/mis-datos/models/cliente.model.ts` → +`correoVerificado?`
- `src/app/clietes/clietes.module.ts` → +`FormsModule`
- `src/app/variante/venta-variante/venta-variante.component.ts` → Opción B: `flujoVerificacion()`, `mostrarSwalCodigo()`

**Verificado con `ng build --configuration=development` sin errores.**

---

