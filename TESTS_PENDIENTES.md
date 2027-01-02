# Tests pendientes — front (producto_venta_online)

Regla en `CLAUDE.md` (2026-10-06): ya no se escriben tests automáticos (Jasmine/Karma ni Playwright
`e2e/`) mientras las pantallas cambian tanto. Cada cambio nuevo deja aquí **qué test le falta y qué
tiene que comprobar**. Lo más nuevo va arriba.

Formato de cada entrada:

```


## 2027-01-01 — Detalle del pedido: el abono de «Ir pagando» abre con el saldo completo

**Qué se hizo:** antes «Pasar a Pagado» / «Registrar abono» abría con monto 0 en Ir pagando (solo Apartado precargaba), y parecía que no hacía nada. Ahora los dos precargan el saldo pendiente; en Ir pagando se puede editar.

**Dónde vive:** `DetallePedidoComponent.abrirFormAbono()` y su html.

**Debe comprobar:**
- Ir pagando, total 1190, pagado 500 → «Pasar a Pagado»: monto 690, editable, «Guardar abono» habilitado; guardar deja el saldo en 0.
- Mismo pedido con «💳 Registrar abono» → 690; cambiarlo a 200 → «Quedaría debiendo $490.00» y se registran 200.
- Borrar el monto o poner 0 → «Guardar abono» deshabilitado; 700 → «Es más de lo que se debe».
- Cancelar después de editar y volver a abrir → otra vez 690.
- Apartado → saldo completo, fijo (solo lectura), sin el aviso de abono parcial.
- Sin saldo en el detalle (null) → monto 0, sin error, «Guardar abono» deshabilitado.

## 2026-12-29 — Sistema → API keys (pantalla `admin/api-keys`)

**Qué se hizo:** pantalla para generar, editar, dar más tiempo, cambiar y revocar claves de API, y ver su bitácora (`docs/PLAN_API_KEYS_FRONT_2026-12-29.md` del back). El back y `migration_api_key.sql` todavía no existen: solo se probó con la API simulada.

**Dónde vive:** `admin/api-keys/api-keys.component.{ts,html,scss}`, `services/api-keys/`.

**Debe comprobar:**
- Generar → abre con «Solo lectura» y «90 días»; manda `{nombre, perfil, modo, permisosExtra, vigencia, fecha:null}` y muestra la clave una vez; la ventana solo se cierra con «Ya la guardé».
- «Lectura y escritura» → no se mandan permisos extra; con `ROLE_ADMIN` pide confirmar y «Cancelar» no manda nada.
- Editar → no muestra «Vence» y no cambia el vencimiento.
- Dar más tiempo, 30 días, a una vencida → «Quedaría» cuenta desde hoy; a una vigente, desde su fecha; «Elegir fecha» no deja hoy ni días pasados.
- Revocada → solo «Bitácora». Usuario sin la pantalla `admin/api-keys` → la dirección no abre.
- Rechazo del back (ej. 409 «Ya hay una clave con ese nombre») → se muestra su `mensaje`.

**Bitácora (2026-12-30):** con `data.registros` del back → se ven los movimientos (antes salía «Sin movimientos»); con `totalPaginas` 2 → aparece «Ver más».

## 2026-12-29 — Campo «Sexo»: el ícono ya no tapa el texto

**Qué se hizo:** en las listas con ícono, el estilo global de los `select` pisaba el margen izquierdo. En «Agregar cliente» además el ícono no existía.

**Dónde vive:** `clietes/{clientes-add,clientes-mostrar,mis-datos}` (`.component.scss`; en `clientes-add` también el `.html`).

**Debe comprobar:**
- `/clientes/agregar`, `/clientes/mostrar/:id` y `/clientes/mis-datos` → en «Sexo» se ve el ícono y, separado, el texto elegido.
- Cualquier select nuevo con ícono dentro → el texto no queda debajo del ícono.

## 2026-12-29 — Actualizar usuario: «Volver» visible e ícono de «Rol»

**Qué se hizo:** la pantalla cortaba la parte de arriba (no se veía «Volver») y el ícono del select «Rol» quedaba encima del texto.

**Dónde vive:** `usuarios/usuarios/add-usuarios/add-usuarios.component.scss` (`.split-form--full`, `select.field-input`).

**Debe comprobar:**
- `/usuarios/update` como admin, en ventana baja (1000×530) → «Volver» y el campo «Usuario» se ven al entrar y se puede bajar hasta las excepciones de pantalla.
- En celular (390px) → «Volver» no queda debajo del botón del menú.
- «Rol» → el ícono no se encima con `ROLE_ADMIN`.
- Registro (`/usuarios/add`) se ve igual que antes.

## 2026-12-25 — Venta directa: montos, buscadores y venta de solo combos

**Qué se hizo:** puntos B3, B9, B10, B23, B32 y B33 de `docs/163` del back (rama `claude/eager-rubin-qnhoqn`). El contado en efectivo no se cobra si lo recibido no alcanza; el enganche no puede ser mayor al total; el billete del enganche se guarda; los buscadores ya no se quedan con una respuesta vieja; con solo combos salen el total, «Monto recibido» y «Limpiar»; la siguiente venta empieza sin forma de pago elegida.

**Dónde vive:** `variante/venta-directa/venta-directa.component.{ts,html}` (`errorDelMonto`, `hayAlgoEnLaVenta`, `puedeCobrar`, `buscarVariantes`, `buscarClientes`, `vaciarListaDeClientes`, `limpiarTodo`).

**Debe comprobar:**
- Contado de $400 en efectivo con monto recibido 200 → «Cobrar» apagado y sale «Se recibieron $200.00 y hay que cobrar $400.00…»; con 400, 500 o vacío → se puede cobrar.
- $150 pagados con saldo a favor y 250 recibidos en ese mismo pedido → se puede cobrar.
- Ir pagando de $400 con enganche 500 → apagado con aviso; con 400 → se puede.
- Enganche de $100 con billete de $200 → el abono se guarda con `montoDado = 200` y el ticket dice cambio $100; con transferencia no se manda `montoDado`.
- Buscar «ana», quitar al cliente con ✕ y volver a escribir «ana» → vuelve a buscar. Dejar 2 letras → la lista se vacía.
- Escribir rápido «mar» y luego «maria» con la primera respuesta más lenta → se queda la lista de «maria». Lo mismo en artículos.
- Venta de solo un combo → salen total, «Monto recibido», ticket por correo y «Limpiar».
- Cobrar una venta con Transferencia → la siguiente empieza sin forma de pago elegida.

## 2026-12-25 — Mis pedidos, detalle y Créditos/Abonos: cobrar una vez, todos los pedidos del cliente y aviso de pérdida

**Qué se hizo:** puntos B2, B7, B11, B14, B27, B28 y B29 de `docs/163`. Un contado que viene de un crédito pagado (`PAGADO` + `NORMAL`) se ve «Pagado» y no ofrece cobrar; la card cambia a pagado solo si el servidor confirma, y el botón se apaga mientras responde; el cliente ve todos sus pedidos; cancelar un Ir pagando que ya se llevaron avisa la pérdida con el mismo texto en las dos pantallas; un pedido pagado no ofrece «No se presentó».

**Dónde vive:** `pedidos/mis-pedidos/mis-pedidos.component.{ts,html}` (`estaPagadoElPedido`, `confirmarCobro`, `cobrando`, `hayMasPedidos`, `cargarMasPedidos`, `recargarListaDelCliente`, `cancelarPedido`), `pedidos/detalle-pedido/detalle-pedido.component.ts` (`contadoCobrado`), `abonos/abonos.component.ts` (`cancelarPedido`, `aplicarTransferencia`), `shared/motivo-cancelacion.util.ts` (`avisoDePerdidaAlCancelar`). `EstadoCuenta.entregado` lo manda el back de la rama `fix/dinero-y-existencias-pedidos`; sin él la pantalla sigue como antes.

**Debe comprobar:**
- Pedido `NORMAL` con `estado_pedido = PAGADO` → card y detalle «Pagado», «Cobrar» apagado, sí deja imprimir ticket.
- Cobrar y que el servidor rechace → la card sigue «Falta pagar». Doble clic en «Confirmar cobro» → una sola petición.
- Cliente con 25 pedidos → ve 10, luego 20 y 25, al bajar o con «Ver más pedidos»; el botón desaparece al llegar a 25 y no hay repetidos. En pantalla ancha (sin barra de desplazamiento) el botón también sale.
- Buscar el #15 y borrar la búsqueda → regresa la lista completa desde la primera página, sin el #15 repetido.
- Cancelar un Ir pagando con `entregado = true` y $300 por pagar → en Mis pedidos y en Abonos sale «El cliente ya se llevó los artículos: no regresan a existencias y los $300.00 que faltan…». Con `entregado = false` → no sale, y en Abonos el botón dice «Sí, cancelar y devolver stock».
- Cancelar un Ir pagando o Apartado ya pagado → no aparece «No se presentó» y el título dice «ya pagado».
- «Aplicar a otro producto» de $250 con $300 transferidos → el aviso dice que sobran $50 y se queda hasta cerrarlo.

## 2026-12-25 — Foto principal: se manda de qué producto es

**Qué se hizo:** al marcar la foto principal de un producto se manda `?productoId=`. Lo pide el micro de imágenes de la rama `claude/keen-curie-ic2mm5` cuando la foto la usan varios productos; el micro de antes lo ignora.

**Dónde vive:** `imagene/imagenes.service.ts` (`setPrincipalProducto`), `productos/producto/update/update.component.ts` (`setPrincipal`).

**Debe comprobar:**
- Foto usada por los productos A y B, marcada principal desde A → `PUT …/principal?productoId=A`; B conserva la suya.

## 2026-12-24 — Configuración: conteo real en Imágenes de presentación y «No aplica» en comisión de efectivo y transferencia

**Qué se hizo:** el subtítulo de Imágenes de presentación decía fijo «4 login · 4 registro»; ahora cuenta las que hay. En Reglas del negocio, las formas de pago Efectivo y Transferencia (o «Trasferencia») muestran «No aplica» en las columnas de comisión e IVA de sus planes, porque el back nunca les cobra comisión de terminal.

**Dónde vive:** `admin/presentacion-imagenes/presentacion-imagenes.component.html` (getters `login` y `registro`); `admin/reglas-negocio/reglas-negocio.component.ts` → `formaSinComision()` y su `.html`.

**Debe comprobar:**
- Con 3 imágenes LOGIN y 3 REGISTRO → el subtítulo dice «3 login · 3 registro»; con 0 y 2 → «0 login · 2 registro».
- `formaSinComision` con «Efectivo», «EFECTIVO », «Transferencia», «Trasferencia», «Transferencia SPEI», «Tránsferencia» → `true`.
- `formaSinComision` con «Tarjeta de crédito», «Efectivo y tarjeta», «Pago en efectivo», «» o `null` → `false`.
- En Efectivo y Trasferencia, cada plan (y la fila de plan nuevo) muestra «No aplica» dos veces en lugar de los selects de comisión e IVA, y aparece el aviso «Con … no se cobra comisión de terminal».
- En una forma con comisión (tarjeta), siguen los selects de comisión e IVA como antes.
- Guardar un plan de Efectivo cambiando solo pagos o nombre manda el `tarifaId` y el `ivaId` que ya tenía (no los borra).

## 2026-12-25 — Venta directa: el total con campaña es el mismo que guarda el back

**Qué se hizo:** para la meta de la campaña la pantalla ya cuenta igual que el back. La compra en curso suma también en Apartado, y suma a precio normal aunque se cobre más barata por cantidad o con descuento. El aviso de Ir pagando sale también cuando el cliente llega a la meta gracias a esta compra. Al escanear el QR de otro cliente se quita el avance del anterior. En Términos se corrigió que la compra apartada también cuenta. Puntos B16, B17, B18 y B35 de `docs/163` del back.

**Dónde vive:** `variante/venta-directa/venta-directa.component.ts` (`ticketSinJuguetes`, `ticketQueSuma`, `esRecurrente`, `seriaRecurrenteSinIrPagando`, `avisoIrPagandoSinDescuento`, `aplicarCodigo`), `legal/terminos/terminos.component.html`.

**Debe comprobar** (meta $1,500, juguete de $250 que en campaña cuesta $200, cliente sin compras):
- Bolsas por $1,500 y el juguete, en Apartado → la pantalla dice $1,700 y el pedido se guarda en $1,700.
- 3 bolsas de $500 a $450 por cantidad y el juguete, de contado → la pantalla dice $1,550 (no $1,600) y la venta se guarda en $1,550.
- Una bolsa con descuento desde el carrito ($350 normal, $320 con descuento) → para la meta suma $350.
- Bolsas por $1,500 y el juguete, al pasar a Ir pagando → el total es $1,750 y sale el aviso de que sube $50; con $1,000 en bolsas no sale.
- Cliente que ya llegó a la meta con lo pagado antes → el aviso de Ir pagando sale igual que antes.
- Elegir a Ana (lleva $900) y escanear el QR de Luis → «Cambiarlo»; al borrar el código se ve el avance de Luis, nunca el de Ana.
- Términos, sección de la campaña → dice «si la pagas de contado o la apartas».

## 2026-12-24 — WhatsApp del admin: lista del más reciente, «Ver más» y aviso de «unsupported»

Dónde: `admin/whatsapp/whatsapp-admin.component.{ts,html,scss}` (`cargarLista`, `cuantasConversaciones`, `hayMasConversaciones`, `verMasConversaciones`, `contenidoVisible`). El orden lo da el back (PR 130 de proyecto_key: `ultimaActividadAt` desc).

Debe comprobar:
- [ ] Con 120 conversaciones abre con 50; «Ver más conversaciones» sube a 100 (una petición `size=100`) y luego a 150 (dos peticiones de 100, recortadas a 150, sin repetidas).
- [ ] Con 50 o menos el botón no sale; con 51 sí.
- [ ] El refresco de cada 5 s conserva las que ya se veían (no regresa a 50 tras «Ver más»).
- [ ] Un mensaje `tipo: 'unsupported'` muestra «⚠️ WhatsApp no deja ver este mensaje aquí…» en vez de «📎 unsupported».
- [ ] Los demás tipos (texto, plantilla, foto, audio…) se ven igual que antes.
## 2026-12-24 — Flores: precio de especie mayor a $0 y horas de entrega en 12 horas

**Qué se hizo:** en Catálogos › Tipos de flor, el botón «+ Agregar» y el «Guardar» de la edición se apagan
si el precio por flor es 0 o negativo, y sale «El precio tiene que ser mayor a $0.» bajo el campo.
Antes el botón se prendía con -5 y al presionarlo no pasaba nada ni avisaba. En Entregas, las horas del
resumen salen como «6:00 p.m.» en lugar de «18:00:00».

**Dónde vive:** `CatalogosFloresComponent.esPrecioMayorACero`, `precioNoValido`, `guardarEdicion`
(`src/app/flores/catalogos/`) y `ConfigEntregasComponent` usando `eco()` en el resumen
(`src/app/flores/entregas/config-entregas.component.html`).

**Debe comprobar:**
- Precio vacío → botón apagado y sin aviso rojo.
- Precio -5 o 0 → botón apagado y aviso «El precio tiene que ser mayor a $0.»; no se manda nada al back.
- Precio 30 con nombre → botón prendido; al guardar, la especie aparece en la lista.
- Editar una especie y poner -1 → «Guardar» apagado y aviso; poner 25 → se guarda.
- Entregas: configuración con hora `18:00:00` → la tarjeta dice «Normal: 1 día(s) · 6:00 p.m.».
- Urgente con `09:30` y límite `12:00` → «9:30 a.m.» y «pedir antes de 12:00 p.m.».
- Medianoche `00:00` → «12:00 a.m.».

## 2026-12-24 — Promociones y redes: cuatro arreglos de QA

Dónde: `publicar-facebook.component.ts` (`esArchivoDeVideo`), `gestion-promociones.component.{ts,html}` (`badgeEstado`, `claseBadge`, `yaVencio`, `textoPiezas`, `textoCombos`, `toggleActivo`), `grupos-precio.component.html`, `campanas.component.{ts,html}` (`llevarLaVistaAlReporte`).

Debe comprobar:
- Publicar en redes: elegir un .txt con «haz clic para buscarlo» → aviso «Eso no es un video» y no queda archivo elegido. Lo mismo al arrastrarlo. Un MP4 sí entra.
- Gestionar promociones: un combo con renglones x2, x1, x1 dice «4 piezas de 3 artículos»; con un solo renglón x1, «1 pieza de 1 artículo».
- Combos: «1 combo disponible» en singular; 0 o 2 o más, «N combos disponibles».
- Cada renglón dice «x2 · $298.00 c/u»; la columna del formulario dice «Precio promo c/u $».
- Promoción vencida, activa o no → «🔴 Vencida». No vencida e inactiva → «⚫ Inactiva». No vencida y activa → «🟢 Activa».
- «Activar» en una vencida → aviso «Esta promoción ya venció» y no se llama al back. En una no vencida → pregunta y activa como antes.
- Grupos de precio y Campañas: un producto sin nombre sale «Sin nombre · producto 123» en el catálogo y en la tarjeta, no en blanco.
- Campañas: «Reporte» en la última tarjeta → la página baja sola hasta el reporte.

## 2026-12-24 — Cargar Excel: el mismo archivo se procesa una sola vez

Qué se hizo: después de procesar un Excel, el botón cambia a «✅ Ya procesado» y queda bloqueado hasta elegir otro archivo
o pulsar «Limpiar». Antes seguía activo y un segundo clic volvía a sumar el stock de los productos que ya existían. El
aviso «Error al procesar el archivo» ya no se cierra solo a los 2 s: se queda hasta pulsar «Entendido». Pedido del dueño en QA.
Dónde: `documentos/carga-archivo/carga-archivo.component.ts` (`archivoYaProcesado`, `subir`, `setArchivo`, `limpiar`) y su HTML.

Debe comprobar:
- Procesar un Excel → el botón dice «✅ Ya procesado», está deshabilitado y aparece la nota «Este archivo ya se procesó…».
- Llamar `subir()` con `archivoYaProcesado = true` → no llama al servicio.
- Elegir otro archivo (clic o arrastrar) → el botón vuelve a «🚀 Subir y procesar» y se habilita.
- «Limpiar» → vuelve al estado inicial.
- Error del back (ej. texto renombrado a .xlsx) → el aviso muestra el `mensaje` y se queda hasta pulsar «Entendido»;
  el botón sigue activo (no se marcó como procesado).

## 2026-12-24 — Carga rápida: solo entran fotos

Qué se hizo: al elegir archivos en Carga rápida de imágenes se leen sus primeros bytes y solo entran a la bandeja los JPG,
PNG, GIF o WEBP; los demás se avisan con «Ese archivo no es una foto» y no se agregan. Lo mismo al reintentar la foto de
un borrador. Antes un archivo que no era foto entraba y, al subirlo, creaba un borrador que quedaba en «Falló». El back
también lo rechaza ahora (PR del back). Pedido del dueño en QA.
Dónde: `carga-imagenes/carga-imagenes.component.ts` (`onArchivos`, `onReintentar`, `esFotoAceptada`).

Debe comprobar:
- Elegir un .txt → aviso «Ese archivo no es una foto», la bandeja sigue vacía.
- Un .txt renombrado a .jpg → mismo aviso (se revisan los bytes, no el nombre).
- Elegir 1 PNG y 1 .txt juntos → entra solo el PNG; el aviso dice «"x.txt" no se agregó».
- Elegir 2 .txt → «2 archivos no son fotos».
- Un PNG ya en la bandeja más un .txt → aviso de no-foto que también cuenta el repetido.
- JPG, PNG, GIF y WEBP reales → entran con su miniatura.
- Reintentar un borrador con «Falló» usando un .txt → aviso y no se manda nada al back.

## 2026-12-24 — Agregar artículo: el stock nace con lo libre y las tallas con 1

Qué se hizo: al elegir un producto en Agregar artículo, el campo Stock se llena con lo libre del producto (antes nacía
vacío y, como el color y la marca ya venían del producto, se podía guardar con stock 0 sin aviso). Cada talla por letra o
numérica nace con 1. Con tallas, el stock de arriba se vacía solo (si nadie lo cambió) para no contar un artículo de más.
Guardar con algún artículo en stock 0 ahora pregunta «¿Guardar con stock 0?». Pedido del dueño («Arréglalo», QA).
Dónde: `variante/agregar/agregar.component.ts` (`precargarStockLibre`, `stockSigueComoSePrecargo`,
`acomodarStockDeArribaConTallas`, `quitarPrecargados`, `articulosSinStock`, `guardar` → `enviarArticulos`, `resetForm`).

Debe comprobar:
- Producto con stock 11 y 8 repartidos (libre 3) → Stock = 3 al elegirlo.
- Producto con libre 0 → Stock queda vacío; al guardar sale «¿Guardar con stock 0?»; «Ponerle stock» no manda nada.
- Escribir 2 a mano y luego cambiar de producto → el 2 se queda (no se pisa).
- Dejar el 3 precargado y cambiar a otro producto con libre 5 → Stock = 5.
- Marcar tallas S y M → cada una con stock 1, Stock de arriba vacío, botón «Guardar 2 artículos» (no 3).
- Quitar las dos tallas → Stock de arriba vuelve a 3.
- Escribir 1 arriba a mano y luego agregar tallas → el 1 se queda y cuenta como artículo.
- Talla con stock 0 a mano → al guardar pregunta con el número de artículos en 0; «Sí, guardar así» los manda.
- Guardar con éxito → la pantalla se limpia y el Stock queda vacío; tallas numéricas vuelven a 1.
- Guardar en el modal «Agregar varios artículos» → al cerrar, el Stock precargado se pone con el nuevo libre.

## 2026-12-23 — Ticket sin la línea de garantía y con los QR de 2 en 2

Qué se hizo: el pie del ticket ya no imprime «Garantía de 90 días desde que lo recibes» (el cliente acepta la garantía con
el aviso de privacidad y los términos), y los QR de «Síguenos» van en filas de 2 (antes 3 arriba y 1 abajo). Pedido del
dueño. Aplica a los 4 tickets (venta, abono, liquidado, cancelación) porque todos salen de la misma plantilla, y al correo.
Dónde: `shared/ticket.util.ts` (`generarHtmlTicket`, `fijarTextosDelTicket`, CSS `.qr-row` en `imprimirTicket`),
`shared/ticket-correo.util.ts` (`filaDeCorreo`, caso `qr-row`), `AppComponent`.

Debe comprobar:
- Ticket de venta, abono, liquidado y cancelación → después de «¡Gracias por tu compra!» no sale ninguna línea de garantía.
- Con la regla TEXTO_GARANTIA_TICKET cambiada en «Reglas del negocio» → el ticket sigue sin línea de garantía.
- Con 4 QR configurados → 2 filas de 2, centradas, cada uno con su etiqueta debajo.
- Con 3 o 5 QR → filas de 2 y el último solo, centrado. Con 2 → una fila. Con 1 → centrado. Con 0 → no sale «Síguenos».
- Correo del ticket con 4 QR → tabla de 2 filas × 2; con 3 → el tercero centrado en su fila (colspan 2).
- El texto de WhatsApp no cambia (nunca llevó garantía ni QR).

## 2026-12-23 — Hotfix: con 1 pieza libre, «Mismo stock para todos» viene en 1 y aplicado

Dónde: `AltaArticulosComponent.ngOnInit()` → `aplicarMismoStockSiSoloHayUno()`, y el aviso de `aplicarMismoStock()`.
Antes: el artículo ya traía stock 1, pero el campo «Mismo stock para todos» salía vacío (placeholder «Ej: 2»).

Debe comprobar:
- Producto con stock 1 (libre 1) → «¿Cuántos artículos?» 1, «Mismo stock para todos» 1, aviso «1 artículo de 1. Ya está repartido todo el stock.», artículo 1 con stock 1, «Repartido: 1 · Te quedan 0», Guardar habilitado.
- Producto con stock 5 y 4 ya en artículos (libre 1) → igual que arriba.
- Producto con libre 2 → «Mismo stock para todos» vacío, sin aviso; 1 artículo con stock 2 (como antes).
- Libre 0 → no se aplica nada (sale el aviso de que no queda stock libre).
- Libre 10, mismo stock 5, 2 artículos → aviso «2 artículos de 5. Ya está repartido todo el stock.»
- Libre 10, mismo stock 5, 1 artículo → aviso «1 artículo de 5. Quedan 5 libres para hacer más artículos después.» (como antes).

## 2026-12-23 — Hotfix: al Liquidar o Dar abono desde la card sí pregunta «¿Ya se lo llevó?» aunque la card ya no salga

Dónde: `MisPedidosComponent.alCobrarCredito()` y `preguntarEntregaSegunDetalle()`.
Antes: la pregunta solo salía si la card del pedido seguía en la lista recargada. Con un filtro
puesto (p. ej. Pago: «Falta pagar») el pedido liquidado ya no salía y no se preguntaba nada.

Debe comprobar:
- Apartado sin filtros → Liquidar → aviso del cobro → «¿Ya se lo llevó?».
- Apartado con filtro Pago «Falta pagar» → Liquidar → también sale «¿Ya se lo llevó?» (lee el detalle).
- «📦 Todavía no» → el pedido queda Pagado / Falta entregar, con 📦 Entregar.
- «✅ Sí, ya se lo llevó» → queda entregado.
- Ir pagando con abono que no termina de pagar → no pregunta.
- Ir pagando con abono que deja saldo 0 (con y sin filtro) → pregunta.
- Ir pagando ya entregado con saldo → sigue «Entregado» y «Falta pagar»; al terminar de pagar no pregunta.
- Usuario sin la acción «entregar» → no pregunta.

## 2026-12-23 — Rifas por boletos: los campos de cada renglón van de 2 en 2

Dónde: `boletos-rifa.component.scss` (`.bg-part` del alta y `.bp-fila--nueva` de «Agregar boleto»).

Debe comprobar:
- En pantalla ancha, cada renglón queda en dos líneas: «URL de la publicación» | «¿Qué hizo?» arriba, «Única/Se repite» | «Boletos [n]» abajo, con ✕ (o ✔ ✕) a la derecha de Boletos.
- Ningún campo queda solo en una línea aparte.
- Con varios renglones en el alta, una línea punteada separa cada renglón.
- En celular (≤ 640 px): URL y ¿Qué hizo? completas, una debajo de otra; Única/Se repite y Boletos juntas en la misma línea.

## 2026-12-23 — Rifas por boletos: cuántos boletos también al dar de alta al participante

Dónde vive: `BoletosRifaComponent` (`grupoParticipaciones[].cantidad`, `boletosDelFormulario`, `guardarGrupo`) y el formulario «Red social» de `boletos-rifa.component.html`.

Debe comprobar:
- Cada renglón del alta trae el campo «Boletos» con 1.
- Un renglón con Boletos = 3 → el botón dice «Guardar 3 boleto(s)» y al guardar el participante queda con 3 🎟️.
- Dos renglones (2 y 1) → «Guardar 3 boleto(s)».
- Boletos = 0 o 51 → aviso «Revisa cuántos boletos — En el renglón N pon un número de 1 a 50.» y no se manda nada.
- «＋ Otro boleto» arranca el renglón nuevo con Boletos = 1.
- El aviso «Boletos cargados» dice el total sumado (ej. «Se sumaron 3 boleto(s).»).

### 2026-12-23 — Rifas por boletos: agregar varios boletos iguales de una vez
Dónde vive: `BoletosRifaComponent` (`nuevaFila.cantidad`, `guardarNuevaFila`, `enviarNuevaFila`, `MAXIMO_BOLETOS_DE_UNA_VEZ`), campo «Boletos» en la fila nueva de cada red, `INuevaParticipacion.cantidad`.

Debe comprobar:
- [ ] Red con 7 boletos: abrir «＋ Agregar boleto», poner URL, qué hizo y Boletos = 4, ✔ → el contador pasa a 11 y salen 4 filas nuevas iguales.
- [ ] Sin tocar el campo (queda 1) → suma 1, como antes.
- [ ] Boletos = 0, 51 o vacío → aviso «Revisa cuántos boletos» y no se manda nada.
- [ ] Después de guardar, la fila sigue abierta con la misma URL, «Se repite» y Boletos vuelve a 1.
- [ ] Única con una URL que ya existía en otra persona → sale el aviso de siempre; si se acepta cargarla igual, se cargan las 4.
- [ ] Enter en el campo Boletos guarda igual que el ✔.
- [ ] En celular la fila se acomoda sin salirse de la pantalla.

### 2026-12-23 — Rifas por boletos: se les puede poner nombre
Dónde vive: `BoletosRifaComponent` (`configNombre`, `crearRifa`, `guardarRangoBoletos`, `guardarYContinuar`, `hayCambiosSinGuardar`, `etiquetaRifa`), `IConfigurarRifa.descripcion`, `RifaService.actualizarConfiguracion`, tarjeta de `buscar-rifa`.

Debe comprobar:
- [ ] Nueva rifa con nombre "Rifa de Navidad" → al crearla, el selector de arriba dice «Rifa de Navidad · #N · fecha a fecha».
- [ ] Nueva rifa sin nombre → el selector dice «Rifa #N · …» como antes.
- [ ] El campo no deja escribir más de 80 letras.
- [ ] Rifa abierta: cambiar el nombre → sale «Sin guardar» y el botón «Guardar cambios»; al guardar, el selector muestra el nombre nuevo y vuelve a «Guardado».
- [ ] Borrar el nombre y guardar → vuelve a «Rifa #N».
- [ ] Cambiar solo el nombre y darle al paso 2 (Boletos) → lo guarda antes de pasar.
- [ ] Al recargar la página la rifa sigue con su nombre.
- [ ] Buscar rifas: la tarjeta muestra «Nombre · #N» si tiene nombre y «Rifa #N» si no.

### 2026-12-23 — Venta directa: el botón Cobrar dice lo que pasa con el dinero
Dónde vive: `VentaDirectaComponent.textoDelBotonCobrar` (`venta-directa.component.ts`), usado en el botón de arriba (`venta-directa.component.html`).

Debe comprobar:
- [ ] Contado (cualquier forma de pago) → el botón dice «💰 Cobrar».
- [ ] Apartado (sin dinero) → «📦 Apartar».
- [ ] Ir pagando con pago inicial 0 → «💳 Registrar Ir pagando».
- [ ] Ir pagando con pago inicial menor al total (ej. $100 de $500) → «💳 Abonar».
- [ ] Ir pagando con pago inicial igual o mayor al total → «💰 Cobrar».
- [ ] Apartado y luego escribir un enganche > 0 → pasa solo a Ir pagando y el botón cambia a «💳 Abonar».
- [ ] Cambiar de Ir pagando a Contado → vuelve a «💰 Cobrar» (el pago inicial se pone en 0).
- [ ] Al limpiar la venta → «💰 Cobrar».

### 2026-12-22 — El menú izquierdo sale de la base (y se edita en Menús y submenús)
Dónde vive: `navbar.component.ts` (`cargarMenu`, `armarMenu`, `grupoDeUnaSolaPantallaComoEnlace`, `computeActiveGroup`, `activaSoloExacta`), `navbar.component.html`, `UsuarioService.menuSinSesion`, `menu-admin/gestion` («¿Quién la ve en el menú?» y «Sale en el menú»), ruta `escaner-qr` con `data.pantalla: 'escaner-qr'`.

Debe comprobar:
- [ ] Sin sesión: el menú pide `GET /v1/menu-lateral/sin-sesion` y pinta Inicio, Código QR y Login, en ese orden; no pide `mi-menu`.
- [ ] Cliente (ROLE_USER): pinta Inicio, Tienda (enlace directo, no grupo), Mis pedidos (enlace directo: su grupo solo tiene esa), Promociones activas (directo), Flores eternas (grupo con Ramos y Arma tu ramo), Favoritos, Chat y Código QR; nada de Login.
- [ ] Administrador: los 12 grupos en el orden de la base (Tienda, Vender, Pedidos y entregas, Dinero, Reportes, Catálogo, Promociones y redes, Mensajes de clientes, Rifas, Flores eternas, Configuración, Sistema) con Inicio antes y Favoritos, Código QR después; sin Chat ni Login; el botón 🟢/🔴 del negocio queda debajo de Inicio.
- [ ] Una pantalla cuya ruta no existe en la app no se pinta; una con `enMenu` false no se pinta.
- [ ] Al abrir `/reportes/corte-caja` se abre el grupo Reportes y solo «Corte de caja» queda marcado (no también «Reportes de ventas»); en `/gestion-menu/roles` solo «Gestión de roles».
- [ ] Con el back caído y una copia guardada en `localStorage` (`menu.lateral.<usuario>`), se pinta la copia; sin copia, Inicio y Tienda (con sesión) o Inicio y Login (sin sesión).
- [ ] Salir de la cuenta → el menú cambia al de sin sesión sin recargar; entrar con otra cuenta → se pinta el de esa cuenta, no la copia de la anterior.
- [ ] Gestión de menús: editar una pantalla, poner «Solo clientes» y quitar «Sale en el menú» → el PUT manda `quienLaVe` "SOLO_CLIENTES", `enMenu` false y el `tieneEscritura` que ya tenía (antes se volvía true al editar); la tabla muestra «🙈 fuera del menú» y «👀 Solo clientes…» y ya no dice «⚠️ no existe en la app» para esa.
- [ ] Pantalla nueva sin tocar esos campos → se guarda con `CON_PERMISO` y `enMenu` true.
- [ ] `/escaner-qr` con un perfil que tiene `escaner-celular` pero no `escaner-qr` → el guard no deja entrar; con `escaner-qr` sí.
- [ ] Textos movidos: «Dinero → Fletes» en Agregar producto y la calculadora; «Pedidos y entregas → …» y «Vender → Venta directa» en Zonas de entrega y su ayuda.

### 2026-12-22 — Tienda: scroll infinito de 12 en 12 (sin botones Anterior / Siguiente)
Dónde vive: `variante/buscar/buscar.component` — `cargarMas`, `empezarCarga`, `recibirArticulos`, `terminarCargaDeMasConError`, `seguirSiElFinalSigueALaVista`, el `@ViewChild('finDeLista')` y `ARTICULOS_POR_CARGA = 12`.

Debe comprobar:
- [ ] La primera carga pide `size=12`; con 3 columnas (PC) las 4 filas quedan completas, con 2 columnas 6 filas y con 1 columna 12 tarjetas. Ninguna carga deja una tarjeta sola, salvo el final de todo el catálogo si el total no se reparte parejo.
- [ ] Bajar hasta 600 px antes del final pide la página siguiente (`pagina=2&size=12`) y la agrega abajo sin borrar ni repetir las de arriba; no se pide dos veces la misma página aunque lleguen varios eventos de scroll.
- [ ] En la última página ya no hay marca ni botón «Ver más artículos» y no se piden más páginas.
- [ ] El botón «Ver más artículos» hace lo mismo que el scroll; mientras carga se ve «Cargando más artículos…».
- [ ] Una pantalla alta donde 12 tarjetas no llegan al final: sigue cargando sola hasta llenar la pantalla o acabar.
- [ ] Con filtros de admin, con filtros públicos (talla, color, marca, precio), con texto buscado y en modo «por producto» (`?productoId=`): cada vuelta del scroll respeta los mismos filtros.
- [ ] Cambiar un filtro o el texto vuelve a la página 1 y reemplaza la lista; una respuesta vieja de «cargar más» que llegue después no se agrega.
- [ ] Ir al detalle de un artículo y regresar con 3 cargas hechas: se ven las 36 al instante y el refresco pide `pagina=1&size=36` (máximo 16 cargas = 192); el lugar no se pierde y el scroll sigue con `pagina=4&size=12`.
- [ ] Agregar foto a un artículo de la carga 3: la lista se refresca completa (36) y la tarjeta muestra la foto.
- [ ] Si «cargar más» falla (500 o 404), la lista se queda como estaba y deja de pedir; si falla la primera carga sigue el mensaje de error de antes.
- [ ] «Cargar más» no vuelve a guardar los filtros del usuario (`preferenciaFiltro.guardar` solo en la página 1 y al refrescar).
- [ ] Los seleccionados no se borran al cargar más; «seleccionar todos» marca todos los artículos cargados.

### 2026-12-22 — «⚙️ Reglas del negocio» (Sistema) y lo que la usa
Dónde vive: `admin/reglas-negocio/reglas-negocio.component` (ruta `admin/reglas-negocio` con `PantallaGuard`, enlace en el menú de Sistema), `services/reglas-negocio/reglas-negocio.service.ts` (`publicas$`, `reglasPublicasDe`), `shared/ticket.util.ts` (`fijarTextosDelTicket`), `app.component.ts`, `venta-variante` (días para recoger y pago en línea), `mis-pedidos.puedePagarEnLinea`, `gestion-lugares` (texto) y `configurar-ramo` (% de anticipo).

Debe comprobar:
- [ ] `reglasPublicasDe` con `{}` o `null` → los valores de fábrica (3, 50, false y los dos textos de siempre); con `DIAS_PARA_RECOGER: "abc"` → 3; con `PAGO_EN_LINEA_CLIENTES: "true"` → true.
- [ ] Si `/v1/reglas-negocio/publicas` falla, el ticket, la venta y los ramos se ven como antes (valores de fábrica) y no sale ningún error.
- [ ] Con «Días para recoger» en 5: en el carrito, al elegir «recoger en tienda», la etiqueta dice «hoy + 5 días» y el calendario deja elegir hasta hoy+5; en Lugares de entrega el texto dice 5.
- [ ] Con «Clientes pagan en línea» en Sí: un cliente ve el botón de pagar con tarjeta en Mis pedidos (pedido normal pendiente) y al terminar su compra se le ofrece; en No, no lo ve (el admin siempre).
- [ ] Con «% de anticipo de flores» en 30: el aviso de ramo urgente y la alerta de urgencia sin cobrar dicen 30 %.
- [ ] Textos del ticket cambiados: el ticket impreso y el texto de WhatsApp los usan; un texto con `<b>` se imprime tal cual (escapado), no en negritas.
- [ ] Pantalla: carga los 4 grupos con su valor; «Guardar» se prende solo si cambió; guardar fuera de rango muestra el `mensaje` del back; «Volver al de fábrica» solo sale cuando no es el de fábrica y pide confirmar.
- [ ] «Lo cambió … el …» muestra la fecha como `22/12/2026 08:50` (números, sin mes en inglés ni AM/PM).
- [ ] Rol que solo ve la pantalla (sin ✏️ Editar): campos apagados, sin botones, y el aviso «Puedes ver las reglas, pero no cambiarlas».
- [ ] Comisiones: cambiar el % de una comisión avisa cuántos planes la usan y que los reportes pasados se recalculan; solo cambiar el nombre no lo avisa; agregar una nueva aparece en la lista y en los selects de los planes.
- [ ] Planes: cambiar pagos, nombre, comisión o IVA de un plan y guardar → se ve el catálogo nuevo; elegir comisión sin IVA → el 400 del back; agregar un plan a una forma sin planes → aparece en esa forma.
- [ ] El enlace «⚙️ Reglas del negocio» sale en Sistema solo con la pantalla `admin/reglas-negocio`; no sale repetido en «Otros menús».

### 2026-12-22 — Carritos guardados (admin): guardar sin cliente, retomar y descartar
Dónde vive: `guardarCarrito`, `enviarCarritoAGuardar`, `retomarCarrito`, `descartarCarrito`, `lineaDeCarritoGuardado`, `juntarConElCarrito` y la tarjeta «💾 Carritos guardados» de `VentaVarianteComponent` (`/tienda/carrito`); `CarritosGuardadosService`; `reemplazarArticulos` de `CarritoVarianteService`.

Debe comprobar:
- [ ] Admin con artículos en el carrito → sale «💾 Guardar carrito»; sin artículos (o solo combos) está apagado; un cliente no lo ve ni ve la tarjeta.
- [ ] Guardar con nombre y nota → el carrito queda vacío, aparece en la tarjeta con nombre, fecha, piezas, total y artículos, y el stock del artículo baja en la tienda.
- [ ] Guardar sin nombre → sale «Carrito sin nombre». Con combos en el carrito → avisa que no se guardan y se quedan en el carrito.
- [ ] Artículo con stock 1 guardado → en tienda/buscar ya no se puede agregar a otro carrito; si ya estaba en otra pestaña, «Guardar» o «Cobrar» dan el error de stock del back.
- [ ] El back responde 400 al guardar → alerta con su mensaje y el carrito no se vacía.
- [ ] Retomar con el carrito vacío → carga las líneas con precio, «Usar» y piezas con descuento como estaban, y el stock libre de ahora; el carrito sale de la tarjeta.
- [ ] Retomar con artículos en el carrito → pregunta «Juntar y retomar»; un artículo que ya estaba suma las piezas y conserva su precio; los demás se agregan.
- [ ] Descartar → confirma; el carrito sale de la tarjeta y el stock sube en la tienda.
- [ ] Retomar o descartar uno que otra pestaña ya cerró → alerta con el 409 y la lista se recarga.

### 2026-12-22 — «Pasar a Pagado» y «Dar abono» en un contado sin cobrar
Dónde vive: `puedePasarAPagado`, `pasarAPagado`, `puedeDarAbonoAContado`, `darAbonoAContado`, `notaPago` y el `@Output cobrarContado` de `DetallePedidoComponent`; `cobrarDesdeDetalle` y `pedidoACobrarDesdeDetalle` de `MisPedidosComponent`. Antes el botón «Pasar a Pagado» de un contado no hacía nada (el formulario de abono solo se pinta a crédito).

Debe comprobar:
- [ ] Contado sin cobrar (Pendiente, también uno regresado con «Pasar a Falta pagar») → «💳 Pasar a Pagado» cierra el detalle, busca el pedido por número y abre «Cobrar pedido» con el total vigente (si en el detalle se bajó un precio de 400 a 350, cobra 350).
- [ ] Con filtros puestos en Mis pedidos que esconderían el pedido → igual lo encuentra y abre el cobro.
- [ ] Al terminar el cobro queda Pagado como con «Cobrar» de la card; cancelar el diálogo no cambia nada.
- [ ] Apartado / Ir pagando sin liquidar → «Pasar a Pagado» abre el formulario de abono del detalle, como antes.
- [ ] Sin la acción `cobrar` (contado) o `abonar` (crédito) → no sale «Pasar a Pagado».
- [ ] Contado sin cobrar con `cambiar-tipo` → sale «💰 Dar abono»; abre «🔁 Cambiar forma de cobro» ya en Ir pagando. Sin `cambiar-tipo`, cobrado, cancelado o ramo → no sale.
- [ ] La nota de Pago en un contado sin cobrar dice «Cóbralo completo con «Pasar a Pagado»…» (sin «Dar abono» si no hay `cambiar-tipo`).

### 2026-12-22 — «Pasar a Falta pagar» directo en un pedido de contado cobrado
Dónde vive: `puedePasarAFaltaPagar`, `puedeRegresarContadoAFaltaPagar`, `regresarContadoAFaltaPagar`, `notaPago` y `puedeCambiarPrecio` de `DetallePedidoComponent` (pedidos/detalle-pedido); `regresarContadoAFaltaPagar` de `PedidosService`. Back: `PUT /v1/pedidos/{id}/regresar-a-falta-pagar`.

Debe comprobar:
- [ ] Admin con `anular-abono`, contado cobrado y entregado → en Estado del pedido sale «↩️ Pasar a Falta pagar» (sin «anular el pago») y la nota «Se cobró de contado. Si fue por error, regrésalo…».
- [ ] Al tocarlo pide el motivo; vacío → no deja; «No» → nada cambia; con motivo → llama al back, sale «Regresado a Falta pagar» y el detalle recarga en Falta pagar y Falta entregar.
- [ ] Después, en ese pedido salen el «$» de cada artículo (cambiar precio), cambiar artículo y 🔁 Cambiar forma de cobro, igual que en un contado sin cobrar.
- [ ] Sin `anular-abono`, no admin, ramo, cancelado o unido a un grupo → no sale el botón y la nota dice que use «🔁 Cambiar forma de cobro».
- [ ] Apartado / Ir pagando pagado → el botón sigue diciendo «(anular el pago)» y anula el pago como antes.
- [ ] Error del back (p. ej. ya hubo dinero regresado) → se muestra su mensaje tal cual.

### 2026-12-22 — Corregir el precio de un pedido ya cobrado (botón «$» en el detalle)
Dónde vive: `puedeCorregirPrecioCobrado`, `corregirPrecioCobrado` y `leerLaCorreccionDePrecio` de `DetallePedidoComponent` (pedidos/detalle-pedido); `corregirPrecioCobrado` de `PedidosService`; tipos en `models/devolucion.model.ts`. Back: `POST /v1/devoluciones/pedido/{id}/corregir-precio`.

Debe comprobar:
- [ ] Admin con la acción `devolver-articulos`, contado pagado y entregado → cada línea sin promoción muestra el «$» de corregir; una línea de promoción no lo muestra; un pedido sin cobrar, cancelado o un ramo no lo muestra.
- [ ] Ventana: dice el precio cobrado y las piezas; opciones «No se le cobró», «Se la regresé» y, si el pedido tiene datos del cliente, «Le queda a favor de …»; en un Apartado / Ir pagando liquidado no aparece «No se le cobró».
- [ ] Sin precio, 0, igual al de ahora o mayor → mensaje en la ventana y no se llama al back; sin elegir opción → «Elige qué pasó con la diferencia.»; nota con «<b>» o de más de 200 letras → mensaje.
- [ ] Bolsa de $35 → $30 con «No se le cobró» → aviso «Precio corregido» con el mensaje del back; el detalle muestra $30 y total $270; la tarjeta de Mis pedidos muestra $270 sin recargar.
- [ ] Un 400 del back → se muestra su `mensaje` tal cual y el detalle no cambia.

### 2026-12-22 — Dos pestañas abiertas: una se quedaba congelada
Dónde vive: el escucha de `storage` en `NavbarComponent.ngOnInit` (navbar) y `validarCarrito` de `CarritoService` (services/carrito).
Causa: cualquier cambio del almacén en otra pestaña llamaba `validarCarrito`; con el carrito vacío, `limpiarCarrito` escribía `'[]'` y luego lo borraba, y esas dos escrituras avisaban a la otra pestaña, que hacía lo mismo: un ida y vuelta sin fin.

Debe comprobar:
- [ ] Dos pestañas de la tienda con el carrito vacío → las dos se mueven normal; no hay escrituras repetidas de `carritoDetalle` en el almacén (contar eventos `storage` en la otra pestaña: 0 en reposo).
- [ ] Un cambio de otra clave (ej. `escaner.pestana`, el token) en la pestaña A → la pestaña B no llama `validarCarrito`.
- [ ] Pestaña B con 2 artículos en el carrito y la pestaña A vacía el carrito (o termina la compra) → B queda con el carrito vacío y el contador en 0.
- [ ] Pestaña B ya vacía y A vacía el carrito → B no escribe nada en el almacén.
- [ ] `localStorage.clear()` en A (evento con `key` null) → B revisa el carrito igual que con `carritoDetalle`.

### 2026-12-21 — Agregar producto: stock 1 por defecto y artículo directo con 1 pieza
Dónde vive: `buildForm`, `resetForm` y `STOCK_POR_DEFECTO` de `AddComponent` (productos/producto/add); `ngOnInit` de `AltaArticulosComponent` (shared/alta-articulos).

Debe comprobar:
- Abrir «Agregar producto» → el campo Stock ya trae 1.
- Guardar un producto con stock 1 → se abre directo el formulario del artículo (sin la pregunta «¿Cuántos artículos?»), con stock 1 puesto y «Guardar 1 artículo» activo.
- Guardar con stock 5 → sale la pregunta «¿Cuántos artículos?» como antes; con 1 artículo el stock se llena con 5.
- Después de guardar, el formulario vuelve a quedar con Stock 1, no vacío.
- Editar un producto con stock 8 → el campo muestra 8 (no 1) y sigue bloqueado.
- Botón 🧩 Artículos del listado con 1 pieza libre → igual que antes (ya iba directo al formulario).

### 2026-12-21 — Botón 🔴/🟢 del menú lateral pregunta antes de abrir o cerrar el negocio
Dónde vive: `toggleNegocioRapido`, `confirmarCambioDeNegocio` y `cambiarEstadoNegocio` de `NavbarComponent`. Antes abría o cerraba la tienda con un solo clic.

Debe comprobar:
- [ ] Negocio abierto, clic en 🟢 → sale «¿Cerrar el negocio?» con «Sí, cerrar» y «Cancelar»; el foco queda en «Cancelar».
- [ ] Con «Cancelar» (o Esc, o clic fuera) → no se llama a `cerrar()` y el botón sigue en 🟢.
- [ ] Con «Sí, cerrar» → se llama una vez a `cerrar()`, el botón pasa a 🔴 y sale «Negocio cerrado».
- [ ] Negocio cerrado, clic en 🔴 → sale «¿Abrir el negocio?»; con «Sí, abrir» se llama a `abrir()` y pasa a 🟢.
- [ ] Mientras `negocioAbierto` es null o `activandoNegocio` es true → el clic no abre el diálogo.
- [ ] El back falla → aviso rojo «No se pudo cambiar el estado» con el `mensaje` del back y el botón no cambia.

### 2026-12-21 — Reconciliación de imágenes: «Limpiar BD» y «Limpiar disco» preguntan antes de borrar
Dónde vive: `confirmarLimpiarBD`, `confirmarLimpiarDisco`, `limpiarBD` (ahora privado) y `verResultado` de `ReconciliacionImagenesComponent` (`admin/reconciliacion-imagenes`). Antes los dos botones borraban con un solo clic, el error de «Limpiar BD» no decía la razón y «Ver resultado» sin corridas previas no mostraba nada.

Debe comprobar:
- [ ] Clic en «🗑️ Limpiar BD» → sale «¿Borrar de la BD las imágenes sin archivo?»; con «Cancelar» no se llama a `POST /limpiar-bd`.
- [ ] Con «Sí, limpiar BD» → se llama una vez y se ve el `data` del back en el aviso azul.
- [ ] El back responde 400 con `mensaje` «No encontré archivos en la carpeta de imágenes…» → el aviso rojo muestra ese texto, no «No se pudo ejecutar la limpieza de BD».
- [ ] Clic en «🧹 Limpiar disco» → sale «¿Borrar del disco las imágenes huérfanas?»; «Cancelar» no llama a `POST /limpiar-disco`.
- [ ] «📋 Ver resultado» con `data` null → «Todavía no se ha corrido nada desde que se reinició el servidor.»
- [ ] Resultado con `avisoDeLimpieza` «No borré nada: a 6 de 10 imágenes…» → aparece en amarillo bajo la fecha; con `avisoDeLimpieza` null no aparece.

### 2026-12-21 — Usuarios: «Eliminar» pregunta antes de desactivar y dice por qué falló
Dónde vive: `removeUsuario` y `desactivarUsuarioConfirmado` de `AllUsuariosComponent` (`usuarios/usuarios/all-usuarios`). Antes desactivaba con un solo toque y, si fallaba, salía «Ocurrio un erro al eliminar el usuario» sin razón.

Debe comprobar:
- [ ] Tocar «Eliminar» en otro usuario → sale «¿Desactivar a <usuario>?»; «Cancelar» no llama al back y el usuario sigue en la lista.
- [ ] «Sí, desactivar» → «Usuario desactivado», sale de la lista y aparece en «Ver desactivados».
- [ ] «Eliminar» en tu propia fila y «Sí, desactivar» → «No se pudo desactivar» con el mensaje del back «No puedes desactivar tu propia cuenta…»; sigues en la lista.
- [ ] Un usuario con un nombre con etiquetas (ej. «<b>x</b>») → el título lo muestra como texto, no en negritas.

### 2026-12-21 — La pantalla del ganador de la rifa se dibuja completa (premio, palabra y botones)
Dónde vive: getter `nombrePremioGanado` de `AgregarRifaComponent` (`rifas/agregar-rifa`), su uso en la pantalla «transición», y el modelo `IGanadorRifa` (`rifas/models/ganador-rifa.model.ts`), que ahora lee `varianteActual` como lo manda el back.

Debe comprobar:
- [ ] Rifa de prueba con 1 artículo y 1 participante, girar hasta el ganador → dice «Prueba Qa ganó Bolsa cartera», no «ganó» solo.
- [ ] Debajo sale «Palabra: "BOLSA"».
- [ ] La casilla «🧪 Es de prueba» sale marcada y con «🧪 Modo prueba».
- [ ] Es el último artículo → sale el botón «🏁 Ver resumen final» y lleva al resumen.
- [ ] Rifa con 2 artículos, ganador del primero → salen las opciones «Usar restantes» / «Todos desde cero» y se puede seguir con el segundo.
- [ ] Si el resultado no trae el artículo → usa el nombre del artículo en curso; si tampoco hay, «—».

### 2026-12-20 — El ticket reimpreso de un Apartado o Ir pagando dice con qué se pagó (antes «MÉTODO: N/A»)
Dónde vive: `pagoParaReimprimir` y la fila de pago de `generarHtmlTicket` en `shared/ticket.util.ts`; la usan `DetallePedidoComponent.imprimirConDetalle` / `enviarTicketConDetalle` y `MisPedidosComponent.buildAndPrintTicket` / `enviarComprobanteConDatos`.

Debe comprobar:
- [ ] Ir pagando con un abono de $50 en efectivo, entregó $100 → el ticket reimpreso dice «ENTREGÓ: $100.00» y «CAMBIO: $50.00», no «MÉTODO: N/A».
- [ ] Apartado cuyo último abono fue por transferencia → «MÉTODO: TRANSFERENCIA».
- [ ] Pago mixto (una parte del saldo a favor y otra en efectivo) → toma la parte en efectivo, no «SALDO_A_FAVOR».
- [ ] Todos los abonos salieron del saldo a favor → «MÉTODO: SALDO A FAVOR» (con espacio, sin guion bajo).
- [ ] Pedido de contado con `metodoPago` guardado → sale igual que antes.
- [ ] Contado viejo sin `metodoPago`: se elige «Tarjeta» en la pregunta → «MÉTODO: TARJETA».
- [ ] Efectivo sin monto entregado → «MÉTODO: EFECTIVO» y no dos renglones vacíos de ENTREGÓ y CAMBIO.

### 2026-12-20 — Cobrar pedido no pide forma de pago si todo sale del saldo a favor
Dónde vive: `MisPedidosComponent.todoSaleDelSaldo`, `elegirFormaSinCobro` y `alCambiarSaldoDelCobro`; aviso en el diálogo «Cobrar pedido».

Debe comprobar:
- [ ] Contado de $150 con $160 a favor, marcar «Usar el saldo a favor» → desaparece «Forma de pago», sale «Todo sale del saldo a favor…» y «Confirmar cobro» se puede presionar.
- [ ] Confirmar → el pedido queda Pagado; la venta se guarda con Efectivo y los reportes no suben dinero.
- [ ] Desmarcar el saldo → vuelve «Forma de pago» vacío y Confirmar se apaga hasta elegir una.
- [ ] Saldo de $120 para $150 → «Forma de pago» sigue y pide el resto, sin tarjeta.
- [ ] El catálogo no tiene Efectivo → se pide la forma de pago como antes.
- [ ] Cobro de un grupo → no cambia nada.

### 2026-12-20 — Venta directa: buscar el mismo código otra vez y con Enter
Dónde vive: `VentaDirectaComponent.onInputVariante`, `buscarVarianteAhora`, `borrarBusquedaVariante` y `buscarVariantes`; buscador «Buscar artículo por nombre o código de barras…».

Debe comprobar:
- [ ] Buscar 2098000000104, borrar con ✕ y teclear el mismo código + Enter → sale el artículo (antes «Sin resultados»).
- [ ] Teclear el código y Enter → busca en ese momento y una sola vez.
- [ ] Mientras espera la búsqueda sale «🔎 Buscando…», no «Sin resultados».
- [ ] Un texto sin coincidencias → «Sin resultados» y ya no se queda la lista de la búsqueda anterior.
- [ ] Menos de 3 caracteres → «Escribe mínimo 3 caracteres» y Enter no busca.
- [ ] El escáner del celular (📱) sigue agregando el código al buscador y buscándolo.

### 2026-12-20 — La card dice por qué no se puede cancelar (hotfix, caso #139 unido con #138)
Dónde vive: `MisPedidosComponent.motivoSinCancelar` y el párrafo `.motivo-sin-cancelar` debajo de ✖ Cancelar.

Debe comprobar:
- [ ] Pedido normal sin cancelar → Cancelar activo y sin texto abajo.
- [ ] Pedido cancelado suelto → Cancelar apagado y abajo «Este pedido ya está cancelado.».
- [ ] Card de un grupo cuyo titular (#139) está cancelado y con #138 vivo → apagado y «El pedido #139 ya está cancelado. Del grupo sigue #138: hay que arreglar el grupo para que salga con su propia card.».
- [ ] Usuario sin ROLE_ADMIN con un pedido Entregado → apagado y «Solo un administrador puede cancelar un pedido ya entregado.».
- [ ] Sin la acción `cancelar-pedido` no sale ni el botón ni el texto.

### 2026-12-20 Venta directa: elegir a un cliente sin registro que ya compró
Dónde vive: `VarianteService.buscarClientesSinRegistro` (`GET /v1/clientes-sin-registro/buscar`); Venta directa, `buscarClientes`, `buscarClientesSinRegistro` y `seleccionarClienteSinRegistro`; grupo «Sin registro, ya compraron» del desplegable de clientes.

Debe comprobar:
- [ ] Escribir «PRUEBA 33» en «Buscar cliente por nombre…» → el desplegable trae los clientes registrados y, abajo, «Sin registro, ya compraron» con «Prueba 33 SR».
- [ ] Sin clientes registrados que coincidan pero sí sin registro → el desplegable sale solo con ese grupo. Sin nada → no sale.
- [ ] Si la búsqueda de sin registro falla (500 o 403), los registrados se siguen mostrando.
- [ ] Elegir uno sin registro → sale su chip «sin registro» con nombre y teléfono, no se crea otro cliente (`POST /v1/clientes-sin-registro` no se llama) y la venta manda su `clienteSinRegistroId`.
- [ ] De contado y con saldo a favor → aparece «Usar el saldo a favor» con su monto; con Apartado o Ir pagando no.
- [ ] Quitar el chip (✕) → vuelve la búsqueda vacía, sin cliente y sin la casilla del saldo. Elegir un registrado después → no queda `clienteSinRegistroId`.

### 2026-12-20 Pagar de contado con el saldo a favor (R12 del back)
Dónde vive: `shared/usar-saldo-a-favor` (nuevo `@Input clienteSinRegistroId`), `DineroDevueltoService.delClienteSinRegistroOSinDatos`; Mis pedidos, diálogo «Cobrar pedido» (`alCambiarSaldoDelCobro`, `opcionesDelCobro`, `confirmarCobro`); Venta directa (`alCambiarSaldoContado`, `opcionesDeContado`, `porCobrarContado`, request y ticket).

Debe comprobar:
- [ ] Cobrar pedido de un cliente con $80 a favor y total $150: sale «Usar el saldo a favor»; al marcarlo dice «Del saldo $80, por cobrar $70» y el aviso de efectivo o transferencia.
- [ ] Con el saldo marcado, la lista de formas de pago no trae tarjeta; si ya estaba elegida tarjeta, se borra la elección y sale «Confirmar cobro».
- [ ] Confirmar manda `montoConSaldo: 80` en `PUT /v1/pedidos/confirmar/{id}`; sin marcarlo no manda el campo. Un grupo de pedidos no muestra el saldo.
- [ ] Cerrar y abrir el diálogo con otro pedido deja el saldo sin marcar y `montoConSaldo` en 0.
- [ ] Venta directa de contado con un cliente sin registro con $60 a favor: llama `GET /v1/dinero-devuelto/cliente-sin-registro/{id}` y ofrece el saldo; con Apartado o Ir pagando no sale; sin cliente sin registro no sale.
- [ ] Venta de $150 con $60 del saldo y efectivo $100 → cambio $10 (no −$50); manda `montoConSaldo: 60`; el ticket dice «EFECTIVO + $60.00 del saldo a favor» y cambio $10.
- [ ] Cambiar a Ir pagando después de marcar el saldo → el request ya no lleva `montoConSaldo`.
- [ ] Si el back responde 400 (saldo insuficiente, tarjeta), se ve el mensaje del back y no se limpia la venta.

### 2026-12-20 Aviso al pasar un Apartado a Ir pagando: cuánto sube el total (R-C1)
Dónde vive: `pedidos/aviso-ir-pagando-campana.ts` (`subidaAlQuitarPrecioDeCampana`, `avisoIrPagandoConMontos`, `enPesos`); `DetallePedidoComponent` (getter `avisoIrPagandoCampana` y el aviso de éxito de `cambiarTipo`); `LiquidarApartadoComponent` (getter `avisoIrPagandoCampana`); `VentaDirectaComponent` (`precioCampanaSinMirarFormaDeCobro`, `subidaPorIrPagando` y sus dos avisos); `TerminosComponent` (Formas de pago → Ir pagando).

Debe comprobar:
- [ ] `subidaAlQuitarPrecioDeCampana`: línea con campaña, 2 piezas, precio normal $150, subTotal $240 → 60; línea sin `conPrecioDeCampana` o sin `precioNormal` → 0; lista vacía o null → 0; una línea cuyo subTotal ya es mayor que el normal → cuenta 0, no negativo.
- [ ] `avisoIrPagandoConMontos(240, 60)` → dice «sube $60.00», «pasa de $240.00 a $300.00» y «Avísale al cliente»; con subida 0 → regresa el texto general de siempre.
- [ ] Detalle del pedido, Apartado con juguetes de campaña, elegir Ir pagando en «Cambiar forma de cobro» → el aviso trae los montos; Apartado sin campaña → no sale aviso.
- [ ] Tras confirmar el cambio → el aviso de éxito dice «el total pasó de $A a $B» con el total de antes y el nuevo del back.
- [ ] Mis pedidos → Liquidar de un Apartado con campaña → el aviso bajo «¿Dejó solo una parte?» trae los montos.
- [ ] Venta directa con campaña y cliente recurrente: Apartado → sin aviso; Ir pagando → el aviso del panel de campaña dice cuánto sube y los dos totales; escribir enganche en Apartado (pasa solo a Ir pagando) → sale también el aviso junto a la forma de pago.
- [ ] Venta directa: un juguete con precio por cantidad más bajo que el de campaña → no cuenta en la subida.
- [ ] Términos y condiciones → Formas de pago → Ir pagando dice que no entra a precios de campaña.

### 2026-12-18 Devolver artículos de un pedido ya cobrado (R-G2)
Dónde vive: `DetallePedidoComponent` (`puedeDevolverArticulos`, `devolverArticulos`, `leerLaDevolucion`; fila «Devolver» de «Estado del pedido»); `PedidosService.devolverArticulos`; `pedidos/models/devolucion.model.ts`; `ReportesComponent` (tarjeta «Pérdida por dañados» del diario y del mensual, columna «Dañados ($)» por día) y campo opcional `perdidaPorDanados` en `ReportesService`. Back: `POST /v1/devoluciones/pedido/{id}`.

Debe comprobar:
- [ ] Sin la acción `devolver-articulos` → no sale la fila «Devolver».
- [ ] Con la acción: contado «Entregado» o crédito «PAGADO» → sale «↩ Devolver artículos»; pedido pendiente, crédito sin liquidar, cancelado o ramo de flores → no sale.
- [ ] La ventana lista cada línea con «Tiene», «Buenas» y «Dañadas»; una línea de promoción dice «se devuelve completa».
- [ ] Todo en 0 → «Escribe cuántas piezas regresan.» y no manda nada.
- [ ] Buenas 2 + dañadas 2 en una línea de 3 → «De «…» solo hay 3.».
- [ ] Nota con `<script>` o `javascript:` → «La nota no puede llevar código…»; nota con «<3» sí pasa.
- [ ] Con datos del cliente salen las dos opciones del dinero y viene marcada «Dejarlo a favor»; manda `DEJARLO_A_FAVOR` o `REGRESARLO` según lo elegido.
- [ ] Sin datos del cliente sale el aviso de que se le regresa y manda `REGRESARLO`.
- [ ] Manda `{ lineas:[{detalleId, buenas, danadas}], nota, destinoDinero }` solo con las líneas que tienen piezas; nota vacía va como null.
- [ ] Respuesta OK → sale el `mensaje` del back y se recarga el detalle. Error 400 → sale el mensaje del back (ej. «para eso cancélalo»).
- [ ] Reportes: `perdidaPorDanados` 60 → tarjeta «Pérdida por dañados −$60.00» en diario y mensual; en 0 o sin el campo (back viejo) no sale; la tabla por día muestra «Dañados ($)» solo con valor.

### 2026-12-18 Reportes de ventas: el dinero cuenta el día que entra (R-A1)
Dónde vive: `ReportesComponent` (tarjetas «Dinero que entró», «Dinero regresado» y «Queda» del diario y del mensual, nota `rp-nota`, columnas «Entró ($)» y «Regresado ($)» de la tabla por día, título y etiqueta de la gráfica); `ReportesService` (campos opcionales `salidasDeDinero` y `dineroNeto`). Back: `hexagonal/dineroporfecha`.

Debe comprobar:
- [ ] Reporte diario con `totalVenta` 300, `salidasDeDinero` 0 → sale «Dinero que entró $300.00» y no salen «Dinero regresado» ni «Queda».
- [ ] `salidasDeDinero` 60 y `dineroNeto` 240 → salen «Dinero regresado −$60.00» y «Queda $240.00».
- [ ] Día con abonos y sin ventas (`cantidadVentas` 0, `totalVenta` 100) → no sale «Sin ventas»; sí sale el dinero.
- [ ] Día sin nada (`totalVenta` 0 y 0 ventas) → sale «Sin ventas».
- [ ] Mensual: la tabla tiene «Entró ($)» y «Regresado ($)» por día; un día sin salidas muestra $0.00.
- [ ] Back viejo (sin `salidasDeDinero` ni `dineroNeto`) → no truena: sin tarjetas de regresado ni queda y la columna sale en $0.00.
- [ ] La gráfica dice «Dinero que entró vs Ganancia por día» y su serie «Dinero que entró ($)».

### 2026-12-18 Al bajarle el total a un pedido ya pagado se pregunta qué hacer con el dinero de más
Dónde vive: `DetallePedidoComponent` (`revisarDineroDeMas`, `dineroDeMasDelDetalle`, `puedeResolverDineroDeMas`, `decidirDineroDeMas`; lo prenden `reducirCantidad`, `guardarArticulo` al cambiar, `reintentarCambio` y `quitarPromocion`); fila «Sobran» de «Estado del pedido»; `shared/dinero-al-cancelar.util.ts` (`preguntarDestinoDelDineroDeMas`, `DineroDevueltoService.resolverDineroDeMas`). Back: R-E1, `POST /v1/dinero-devuelto/pedido/{id}/dinero-de-mas`.

Debe comprobar:
- [ ] Ir pagando de 2 piezas ($300) pagado de un cliente sin registro, bajar la línea a 1 con − → al llegar el detalle sale «Sobran $150.00 de lo que pagó el cliente» con «Dejarle $150.00 a favor» y «Regresarle $150.00», sin poder cerrarlo con Esc ni con clic afuera.
- [ ] Elegir «Dejarle…» → POST con `destinoDinero=DEJARLO_A_FAVOR`, sale «Listo» con el mensaje del back y la fila «Sobran» desaparece.
- [ ] Elegir «Regresarle…» → POST con `REGRESARLO`; igual.
- [ ] Pedido sin datos del cliente → solo «Regresarle $X» y «Decidir después»; con «Decidir después» no se llama al POST y queda la fila «Sobran» con su botón.
- [ ] El botón «💵 Regresarlo o dejarlo a favor» de la fila abre la misma pregunta.
- [ ] Cambiar un artículo por uno más barato o quitar una promoción en un pedido pagado → misma pregunta. Agregar un artículo, o editar un pedido de contado → no pregunta.
- [ ] Editar otro pedido del grupo desde este detalle → no pregunta por este.
- [ ] Sin permisos `cambiar-articulo`, `quitar-promocion` ni `cancelar-pedido` → no pregunta y la fila sale sin botón.
- [ ] Back viejo (sin `dineroDeMas`) → no pregunta; desde el botón sale «No se pudo revisar».
- [ ] Error del POST (400) → `avisarError` con el mensaje del back y el detalle se recarga.

### 2026-12-18 El aviso «Anular este pago» dice cuando es un pago mixto y que el saldo regresa al cliente
Dónde vive: `DetallePedidoComponent.avisoDeAnularPago` y `nombreDeFormaDePago` (los usa `anularPago`); `AbonoDetalleItem.pagoRef`. Back: `detalle.abonos[].pagoRef` (2026-12-18).

Debe comprobar:
- [ ] Apartado pagado con $130 del saldo y $20 en efectivo (dos renglones con el mismo `pagoRef`), anular el de $20 → «Pago de $150.00 del {fecha}: $130.00 del saldo a favor y $20.00 en efectivo», «Se anulan las dos partes… los $130.00 del saldo regresan a favor del cliente». Igual si se anula el de $130.
- [ ] El mismo con la otra parte por transferencia → «… y $20.00 por transferencia».
- [ ] Abono de $30 todo con el saldo (un renglón `SALDO_A_FAVOR`, `pagoRef` null) → «Pago de $30.00 del {fecha}, hecho con el saldo a favor» y «los $30.00 regresan a favor del cliente».
- [ ] Abono normal en efectivo → el texto de antes: «Pago de $X del {fecha}» y «El pedido vuelve a deber ese dinero…».
- [ ] Pago del grupo (nota «Abono del grupo…» o pedido en grupo) → el texto del grupo de antes, sin cambios.
- [ ] Back viejo sin `pagoRef` → cada renglón se trata solo (el de efectivo sale con el texto de antes).

### 2026-12-18 Pagar con el saldo a favor: todo o una parte y el resto en efectivo o transferencia
Dónde vive: `UsarSaldoAFavorComponent` (`shared/usar-saldo-a-favor`); `FormularioCobroBase.montoConSaldo` y `montoACobrar`; `CobroPedidoBase.cobrar` (💳 Dar abono y 💵 Liquidar de la card); `AbonosComponent` (`montoConSaldo`, `montoACobrar`, `ejecutarAbono`); `DetallePedidoComponent` (`montoConSaldo`, `montoACobrar`, `ejecutarAbono`); `ticket.util` (`pagoConSaldo`). Back: R8 de `hexagonal/dinerodevuelto`.

Debe comprobar:
- [ ] `GET /v1/dinero-devuelto/pedido/{id}` con `saldoAFavor: 80, puedeDejarseAFavor: true, disponible: true` → sale «💚 {nombre} tiene $80.00 a favor» con la casilla sin marcar. Con saldo 0, `puedeDejarseAFavor: false`, `disponible: false`, 403 o error de red → no sale nada y el cobro funciona como antes.
- [ ] Ir pagando, monto 30, marcar la casilla → «Del saldo: $30.00 · No se cobra nada · Le quedarán $50.00»; se esconden método y monto recibido; el POST manda `monto: 30, montoConSaldo: 30` y sin `montoDado`.
- [ ] Apartado de $150 con $50 a favor, marcar → «Del saldo: $50.00 · Por cobrar: $100.00»; monto recibido 200 → cambio $100; el POST manda `monto: 150, montoConSaldo: 50, metodoPago: EFECTIVO, montoDado: 200`.
- [ ] Monto recibido 90 con $100 por cobrar → aviso «menor a lo que se cobra» y (en la card) no deja guardar.
- [ ] Desmarcar la casilla → `montoConSaldo` vuelve a 0, regresan método y monto recibido y el cambio se calcula contra el monto completo.
- [ ] Cambiar el monto con la casilla marcada (Ir pagando) → el reparto se recalcula al escribir.
- [ ] Abrir el cobro de otro pedido → la casilla empieza sin marcar y el saldo es el del nuevo pedido (no se queda el del anterior aunque la respuesta vieja llegue tarde).
- [ ] Mensaje de éxito: dice «Del saldo a favor: $X.» antes del cambio. Ticket: renglón «DEL SALDO A FAVOR» y, si todo salió del saldo, «MÉTODO: SALDO A FAVOR»; texto de WhatsApp con «Del saldo a favor».
- [ ] Abono al grupo (card de grupo) no muestra la casilla y sigue igual.

### 2026-12-17 Pedidos atrasados: aviso ⏰ junto al sobre y filtro «Solo atrasados» que no se guarda
Dónde vive: `AvisoPedidosAtrasadosComponent` (`shared/aviso-pedidos-atrasados`), `SoloAtrasadosEnPantallaService`, `PedidosService.contarAtrasados`, `.avisos-flotantes` en `app.component`; en `MisPedidosComponent`: `soloAtrasados`, `mostrarSoloAtrasados`, `quitarSoloAtrasados`, `guardarFiltros` y la lectura de `?atrasados=1`.

Debe comprobar:
- [ ] Con la acción `pedidos/mis-pedidos:aviso-atrasados` y el back contestando `{cantidad: 3}` → se ve ⏰ 3 a la izquierda del sobre ✉️; con `cantidad: 0`, con 403 o con error de red → no se ve nada y la página no truena.
- [ ] Sin la acción → nunca se llama a `/v1/pedidos/atrasados/conteo`.
- [ ] Con la pestaña oculta no consulta; consulta una vez por minuto y nunca dos peticiones a la vez.
- [ ] Con el sobre y el reloj a la vez, los dos se tocan bien (en celular de 360 px también) y el hueco entre ellos no tapa la página.
- [ ] Tocar ⏰ desde otra pantalla → abre Mis pedidos con el aviso «Solo pedidos atrasados…» y la búsqueda manda `entrega=PENDIENTES_ATRASADOS`; la dirección queda sin `?atrasados=1`.
- [ ] Tocar ⏰ estando ya en Mis pedidos con otros filtros → cambia a «Solo atrasados»; «Quitar» regresa exactamente a los filtros de antes.
- [ ] Llegar directo con `?atrasados=1` y tocar «Quitar» → se cargan los filtros guardados de la persona.
- [ ] Con «Solo atrasados» puesto, marcar otro chip (ej. Ir pagando) → busca pero **no** guarda en `preferenciafiltro`; recargar la página → salen los filtros guardados de antes, no los atrasados.
- [ ] Con «Solo atrasados» puesto en Mis pedidos, el ⏰ se esconde; al quitarlo o salir de la pantalla vuelve a verse.
- [ ] El resumen dice «Buscando: ⏰ Solo atrasados · N pedidos» y N es el mismo número que tenía el ⏰.
- [ ] Un filtro guardado con `entrega: 'PENDIENTES_ATRASADOS'` (de otra versión) se ignora al leerlo.

### 2026-12-17 Entregas por zona: el punto de encuentro no lleva código y el aviso no pinta HTML
Dónde vive: `EntregasZonaComponent` (`entregas-zona`): validadores de `puntoEncuentro`, `[min]="hoy"` en la fecha y el `html` del aviso de `programar()`.

Debe comprobar:
- [ ] Escribir en Punto de encuentro una etiqueta de script → «No puede llevar código. Escribe solo el texto.» y «Avisar» queda desactivado.
- [ ] Solo espacios → «No puede quedar con solo espacios»; vacío después de tocarlo → «Escribe dónde los vas a esperar».
- [ ] El calendario de la fecha no deja escoger un día antes de hoy.
- [ ] Punto `Frente a <b>la iglesia</b>` (sin código peligroso pero con etiqueta) → no deja avisar; con `Frente a "La Iglesia" & tienda` → el aviso de confirmación lo muestra tal cual, sin pintar HTML.
- [ ] Al cancelar el aviso de confirmación no se manda nada (no cambia ningún pedido).

### 2026-12-17 Zonas de entrega: el nombre no lleva código y los negativos avisan
Dónde vive: `GestionLugaresComponent` (`lugares-entrega/gestion`): validadores del `form`, getter `hayDatosNoValidos`, `guardar()` y `eliminar()`.

Debe comprobar:
- [ ] Escribir `Qa zona <script>alert(1)</script>` → sale «No puede llevar código. Escribe solo el texto.» y ➕ Agregar queda desactivado.
- [ ] Solo espacios → «No puede quedar con solo espacios» y no se manda nada.
- [ ] Envío `-50` → «El envío no puede ser negativo» y el botón desactivado; `0` → se guarda.
- [ ] Horas extra `-3` o `721` → «Las horas extra van de 0 a 720»; `24` → se guarda.
- [ ] Con envío negativo escrito, prender 🏬 Recoger en tienda → el botón se vuelve a activar (envío y horas no aplican al local y se mandan en null).
- [ ] 🗑️ en una zona cuyo nombre trae `<b>` o una etiqueta de script (creada por API viejo) → el aviso muestra el nombre tal cual como texto, sin pintar HTML.
- [ ] Si el back responde 400 al guardar, el mensaje sale como texto (`titleText`).
- [ ] Al abrir la pantalla con el formulario vacío, Agregar no aparece desactivado; al presionarlo sale «El nombre es obligatorio».

### 2026-12-17 Categorías: el nombre no lleva código y el aviso de eliminar no pinta HTML
Dónde vive: `palabras-clave/gestion/gestion-palabras-clave.component` (`sinCodigo` en el form, mensajes por error, `titleText` en los Swal de guardar y eliminar, mensaje del back al fallar el borrado).

Debe comprobar:
- [ ] Escribir `<script>alert(1)</script>` → sale «No puede llevar código. Escribe solo el texto.» y ➕ Agregar queda deshabilitado; no se llama al back.
- [ ] Escribir solo espacios → «No puede quedar con solo espacios» y Agregar deshabilitado; vaciar el campo después de escribir → «El nombre es obligatorio».
- [ ] `TALLA <3` → no marca error y se guarda.
- [ ] Editar una categoría y poner una etiqueta de script → «💾 Actualizar» deshabilitado con el mismo mensaje.
- [ ] Si el back responde 400 con `mensaje`, el Swal muestra ese texto tal cual (como texto, no HTML).
- [ ] 🗑️ sobre una categoría cuyo nombre trae `<b>X</b>` (creada por BD) → el aviso dice literalmente `¿Eliminar "<B>X</B>"?`, sin negritas.
- [ ] Si el borrado falla, el Swal dice «Error al eliminar» y abajo el mensaje del back (o «No se pudo eliminar la categoría. Intenta de nuevo.»).

### 2026-12-16 Descuento solo a algunas piezas del mismo artículo (hotfix: termo $350, 2 piezas, 1 a $320)
Dónde vive: `variante/models/partes-de-linea.ts`, `CarritoVarianteService.cambiarPiezasConOtroPrecio`, `venta-variante` (control «N de M con descuento» y el `flatMap` del pedido), `venta-directa` (precarga del carrito y `puedeSumarPieza`) y el 💲 de `buscar.component.ts` (`abrirModalPrecio`).

Debe comprobar:
- [ ] 💲 con "Precio venta": la caja del descuento se puede escribir; con 320 y normal 350 guarda `{precioVenta: 350, precioRebaja: 320, usarDescuento: false}` y la tienda sigue mostrando $350.
- [ ] 💲 caja vacía → guarda descuento 0 (si había uno) o no guarda nada (si no había); `350`, `400` → «tiene que ser menor al normal»; `320.555` → «hasta dos decimales»; `-1` → mensaje de números.
- [ ] 💲 con "Precio descuento" y caja vacía → «Escribe el precio con descuento, o elige "Precio venta"» (como antes).
- [ ] Carrito con 2 piezas del termo y "Usar" marcado → sale «2 de 2 con descuento»; con − queda «1 de 2», el precio dice «1 × $320.00 + 1 × $350.00» y el total $670.
- [ ] Con 1 pieza no sale el control; al quitar "Usar" se borra lo elegido; al bajar la cantidad a menos de N, N baja con ella.
- [ ] Recargar la página conserva «1 de 2» (localStorage).
- [ ] Al hacer el pedido viajan 2 detalles del mismo `varianteId`: cantidad 1 a 320 y cantidad 1 a 350.
- [ ] Venta directa desde el carrito: salen 2 líneas del termo (una con «Con descuento»); el + de cada una se apaga cuando la suma de las dos llega al stock; agregar el termo desde el buscador suma a la línea normal, no a la del descuento.
- [ ] Un precio de grupo por cantidad más bajo sigue ganando en cada parte.

### 2026-12-16 Botón Volver: solo la flecha y pegado al formulario, igual en todas las pantallas
Dónde vive: `shared/boton-volver` (html, scss y `@Output() alVolver`) y la regla «Botón Volver homologado» al final de `src/styles.scss`.
Ahora también lo usan el detalle de pedido (`(alVolver)="irPedido()"`) y el escáner del celular (`fallback="/home"`).

Debe comprobar:
- [ ] En `/tienda/venta` (Nuevo artículo) el botón es un círculo de ~40px con solo la flecha, y entre el botón y la tarjeta hay ~12px, no ~50px.
- [ ] Al pasar el mouse sale «Volver» (title) y un lector de pantalla lo lee como «Volver» (aria-label).
- [ ] Al hacer scroll el botón se queda visible arriba (sticky) y no tapa campos al no hacer scroll.
- [ ] Clic regresa a la pantalla anterior con sus filtros; si se entró por URL directa, va al `fallback` de cada pantalla.
- [ ] Detalle de pedido: el botón cierra el detalle y vuelve a la lista de pedidos (no navega con el historial).
- [ ] Escáner del celular: el botón regresa a la pantalla anterior o a `/home`.
- [ ] Revisar a la vista las pantallas que lo traen arriba: agregar/actualizar producto, agregar/actualizar artículo, clientes, mis datos, mi perfil, compra, entregas por zona, carga de archivo, gastos y logos: el formulario queda pegado al botón y nada se encima.
- [ ] Con el modo oscuro y sin el diseño jade el botón se sigue viendo con borde.

### 2026-12-16 Buscador de Producto en Nuevo artículo: mismo alto que un campo
Dónde vive: `tema-jade.scss`, regla «Buscadores en píldora» (`.vf-product-search__input` y `.vf-product-search__wrap`).
Lo usan `variante/agregar` y `variante/update-variante`.

Debe comprobar:
- En `/tienda/venta`, el buscador «Buscar producto por nombre o código…» mide lo mismo que el campo Talla (~44px), no ~70px.
- En Actualizar artículo, si se muestra el buscador, también mide ~44px.
- Escribir en el buscador sigue mostrando la lista de productos debajo, y al elegir uno se llena el producto.
- En celular (≤576px) el texto del buscador sigue en 16px o más (sin zoom de Safari).

### 2026-12-16 Agregar y actualizar producto: precio de venta mayor a $0 (QA 2.1, segunda vuelta)
Dónde vive: `AddComponent.buildForm` (validador `min(0.01)` en `precioVenta`) y el mensaje en `add.component.html`.

Debe comprobar:
- [ ] Precio de venta `0` → bajo el campo sale «Tiene que ser mayor a $0.» y «💾 Guardar» queda deshabilitado.
- [ ] Precio de venta `0.00` → lo mismo.
- [ ] Precio de venta `0.01` → no hay error y se puede guardar.
- [ ] Precio de venta `abc` → «Número válido requerido» (el texto de antes).
- [ ] Editar un producto que ya estaba en $0 → el campo sale en rojo y no deja guardar hasta ponerle precio.
- [ ] El pie dice «Falta llenar o corregir: …» y nombra «Precio de venta».

### 2026-12-16 Nuevo y Actualizar artículo: los textos no llevan código (QA 2.3, segunda vuelta)
Dónde vive: `shared/sin-codigo.validator.ts` (`sinCodigo`, `ETIQUETA_O_SCRIPT`), usado en `variante/agregar` (formulario de arriba y cada talla extra) y `variante/update-variante`. El back hace la misma revisión.

Debe comprobar:
- [ ] Presentación `<i>QA</i>` → bajo el campo sale «No puede llevar código. Escribe solo el texto.» en rojo y «💾 Guardar artículo» queda deshabilitado, con el aviso «Quita el código de los campos marcados en rojo…».
- [ ] Lo mismo en talla, color, marca, contenido neto y descripción (`<script>alert(1)</script>`, `javascript:alert(1)`).
- [ ] Con dos tallas extra, poner código solo en la descripción de la segunda → se marca esa talla y no deja guardar.
- [ ] Quitar el código → el aviso se va y se puede guardar.
- [ ] `2 < 3 piezas` y `Te quiero <3` → sin aviso.
- [ ] Actualizar artículo con código en la marca → aviso bajo la marca y «Guardar» deshabilitado.

### 2026-12-16 Agregar/editar producto: nombre, marca, descripción y contenido sin código (QA 2.1, segunda vuelta)
Dónde vive: `AddComponent.sinCodigo` y `mensajeDeError` (`src/app/productos/producto/add/add.component.ts`), mensaje bajo el campo en `add.component.html`.

Debe comprobar:
- [ ] Nombre `QA <b>PRODUCTO</b>` → bajo el campo «No puede llevar código. Escribe solo el texto.», «Guardar» deshabilitado y «Falta llenar» nombra Nombre.
- [ ] Descripción con `<script>alert(1)</script>`, marca `<img src=x>` o contenido `javascript:x` → el mismo mensaje en su campo y «Guardar» deshabilitado.
- [ ] Nombre `Te quiero <3` y descripción `2 < 3 piezas` → se puede guardar.
- [ ] Editar un producto que ya tenía `<b>` en el nombre → el campo sale marcado al tocarlo y no deja guardar hasta quitarlo.
- [ ] Si el back responde 400 «El nombre no puede llevar código…» (llamada directa) → el aviso «Error al guardar» muestra ese mensaje.

### 2026-12-16 Deploy de QA y de producción en fila (concurrency)
Dónde vive: `.github/workflows/producto-actions-qa.yml` y `proyecto-front-actions.yml`.

Debe comprobar:
- [ ] Dos merges a `qa` con segundos de diferencia → la segunda corrida espera a que termine la primera, y QA queda con el código del último merge.

### 2026-12-16 Agregar/editar producto: aviso «¿Actualizar también el viaje?» con el texto nuevo
Dónde vive: `AddComponent.preguntarActualizarViaje` (`src/app/productos/producto/add/add.component.ts`).

Debe comprobar:
- [ ] Producto en un viaje con flete $20 por pieza; en la calculadora se pone $30 y se guarda → el aviso dice que lo ya vendido de ese viaje también contará con el flete nuevo y que el total y la ganancia de esas ventas no cambian.
- [ ] «Sí, actualizar el viaje» → en Fletes el producto queda en $30 y «Recuperado» del viaje sube también por lo ya vendido.
- [ ] «No, dejar el viaje como está» → el viaje sigue en $20.

### 2026-12-16 — Liquidar / abonar desde Mis pedidos: «¿Ya se lo llevó?» sale después del aviso del cobro (hotfix)

Pedido del dueño: al dar Liquidar salía primero el aviso del cobro y enseguida «¿Ya se lo llevó?» lo tapaba. Ahora sale uno y, ya que se cierra, el siguiente.

Dónde: `FormularioCobroBase.guardar` espera `avisosDespuesDeCobrar` antes de emitir `cobrado`; lo llenan `CobroPedidoBase.mostrarResultado` (resultado → imprimir ticket → pedir correo) y `CobroGrupoBase.mostrarResultado`.

Debe comprobar:
- [ ] Liquidar un apartado de $250 → sale «¡Pedido liquidado!» y se queda hasta que se pulsa «Cerrar» o «Imprimir ticket»; recién entonces sale «¿Ya se lo llevó?».
- [ ] Cliente sin correo → después del resultado sale «¿Enviar ticket por correo?»; con «No, gracias» sigue «¿Ya se lo llevó?»; con un correo, sale «✅ Enviado» (o el error) y después «¿Ya se lo llevó?».
- [ ] Abono que no liquida → sale «Abono registrado» y no sale «¿Ya se lo llevó?» (la card se recarga al cerrarlo).
- [ ] Liquidar un grupo → «Grupo pagado» y, al cerrarlo, «¿Ya se lo llevó?».
- [ ] Mientras está el aviso del cobro, el botón de cobrar sigue apagado: no se puede cobrar dos veces.
- [ ] Si el cobro falla → sale «No se pudo cobrar» y el formulario se queda abierto, como antes.

### 2026-12-16 — Debajo de las fotos va el nombre del producto o artículo, no el del archivo (hotfix)

Pedido del dueño: "el nombre de la foto no es el que debe aparecer … debe aparecer … el nombre del producto o del artículo". Antes se veía el nombre del archivo como se subió (ej. `IMG_1605.JPG`).

Dónde: `UpdateComponent.nombreDelProductoEnFotos` (productos/producto/update), `UpdateVarianteComponent.nombreDelArticuloEnFotos` (variante/update-variante) y la etiqueta del carrusel de `detalle-producto.component.html`. También el texto del aviso «¿Eliminar imagen?» de las dos pantallas de editar.

Debe comprobar:
- [ ] Actualizar producto «CARTERA COACH» con fotos `IMG_1605.JPG` e `IMG_1604.JPG` → debajo de cada foto dice «CARTERA COACH»; ningún texto ni `alt` dice `IMG_`.
- [ ] Producto sin nombre (vacío o solo espacios) → debajo dice «Producto».
- [ ] Detalle del producto → la etiqueta y el `alt` de cada foto son el nombre del producto.
- [ ] Editar artículo con producto «BLUSA», talla «M» y color «ROJO» → debajo dice «BLUSA · M · ROJO»; sin talla ni color → «BLUSA»; sin nada → «Artículo».
- [ ] Quitar una foto (✕) en editar producto o artículo → el aviso dice «Se quitará esta foto de «…»» con el nombre, no el del archivo; un nombre con `<b>` se ve como texto, no como negritas.

### 2026-12-16 — Cinta (admin): el conteo dice cuántas frases se ven hoy, y la liga no dice «ya no existe» mientras carga
**Dónde:** `admin/cinta` (`GestionCintaComponent.activos` / `seVeHoy` / `descripcionDeLiga` / `estadoDePromociones`).
**Debe comprobar:**
- 4 frases sueltas encendidas + 1 ligada a un descuento activo hoy + 1 ligada a una campaña apagada → «Frases · 5 de 6 se ven hoy».
- Una frase apagada (👁️) nunca cuenta, esté ligada o no.
- Si `promociones-para-ligar` falla (lista vacía) → las ligadas no cuentan y las sueltas sí.
- Mientras `promociones-para-ligar` no responde → la frase ligada dice «🔗 Campaña · revisando…», nunca «que ya no existe».
- Si `promociones-para-ligar` falla → «🔗 Descuento por cantidad · no se pudo revisar si se ve hoy».
- Ya cargadas, una frase ligada a la campaña 99 que no viene en la lista → «🔗 Campaña que ya no existe · hoy no se ve».

### 2026-12-16 — Cinta de anuncios: frases ligadas a la campaña o a un descuento por cantidad, con explicación y botón al chat
**Dónde:** `cinta` (`CintaComponent.tieneDetalle` / `abrirDetalle` / `preguntarEnElChat` / `fechaLegible`), `cinta.model.ts` (`problemaDeLaFrase`, `diceGrupo`), `CintaService.crear` / `actualizar` / `promocionesParaLigar`, `admin/cinta` (`GestionCintaComponent`) y `ChatbotService.abrirCon` + `ChatbotComponent.ngOnInit`.
**Debe comprobar:**
- Frase sin explicación ni promoción → se pinta como texto, sin clic (como antes).
- Frase con `promocion` o `explicacion` → es un botón con «›»; al darle clic se abre la ventana con el texto de la frase como título.
- Descuento por cantidad con `piezasMinimas = 3` y 2 artículos → la ventana dice «Llevando 3 piezas o más de estos productos (puedes combinarlos)…» y lista los 2 con su precio; con `articulosDeMas = 4` → «y 4 productos más.». En ninguna parte dice «grupo».
- Campaña sin explicación → «Pregúntanos en el chat cómo participar.»; con explicación → se ve la explicación con sus saltos de línea.
- `hasta = 2027-01-06` → «Válido hasta el 6 de enero.»; `hasta = null` → no sale esa línea.
- «💬 Preguntar en el chat» → se cierra la ventana, se abre el chat (si estaba minimizado) y la caja trae «Quiero saber más de: {frase}» **sin mandarlo**. Con el chat oculto por bloqueo → no hace nada.
- La ventana se cierra con ✕, con clic fuera de la caja, con Escape y al cambiar de pantalla.
- Una explicación con `<b>` guardada por otra vía se ve como texto (no se interpreta como HTML).
- Admin: el selector «Cuándo se ve» lista campañas y descuentos con «activa hoy» / «apagada o fuera de fechas»; si `promociones-para-ligar` falla, solo queda «Siempre».
- Admin: texto con `<script>` o `javascript:` → aviso rojo y + Agregar deshabilitado; explicación de más de 300 → no deja escribir más (maxlength).
- Admin: frase ligada a un descuento con «Grupo» en el texto o la explicación → aviso «En la tienda no se usa la palabra «grupo»…» y no deja guardar; la misma frase con «Siempre» o con campaña → sí deja.
- Admin: al agregar, se manda `campanaId` o `descuentoPorCantidadId` según la opción (nunca los dos) y la explicación sin espacios de sobra (vacía → `null`); el formulario se limpia.
- Admin: Editar carga el texto, la liga y la explicación de la frase; Guardar manda los tres; Cancelar los limpia.
- Admin: en la lista, una frase ligada muestra «🔗 Campaña: X · se ve hoy» o «· hoy no se ve»; si la promoción ya no existe, «… que ya no existe · hoy no se ve».
- `CintaService.actualizar` no manda el campo `promocion`.

### 2026-12-16 — Campañas: el precio de un juguete agotado se puede bajar si está más caro que su venta (QA 2.7)
**Dónde:** `campanas` (`CampanasComponent.precioBloqueado`, casilla «Precio de campaña» en `campanas.component.html`).
**Debe comprobar:**
- Juguete agotado (stock 0) con precio de campaña 400 y venta 285 → la casilla de precio está **habilitada** y marcada en rojo; al bajarla a 285 o menos y salir del campo, el aviso se va y la casilla vuelve a quedar bloqueada.
- Juguete agotado con precio de campaña menor o igual a su venta → la casilla sigue bloqueada (como antes).
- Juguete con stock → la casilla siempre se puede cambiar.
- Mientras se escribe en la casilla de un agotado (por ejemplo «2», «25», «250») no se bloquea a media escritura.

### 2026-12-15 — Campañas: botones según permiso, nombre y descripción sin código y precio de campaña no mayor que el de venta (QA 2.7)
**Dónde:** `campanas` (`CampanasComponent.puedeEditar`, `puedeVerReporte`, `problemaDelNombre`, `problemaDeLaDescripcion`, `esMayorQueVenta`, `motivosParaNoGuardar`, `refrescarOrden`, `cuantosMasCarosQueVenta`).
**Debe comprobar:**
- Admin → ve «Nueva campaña» y en cada tarjeta Editar, Activar/Apagar, Reporte, Duplicar y Eliminar.
- Perfil con la pantalla `productos/campanas` sin ✏️ Editar → ve la lista sin esos botones y sin Reporte; el texto vacío no dice «Crea una…».
- Perfil con Ver y ✏️ Editar → ve Nueva campaña, Editar, Activar/Apagar, Duplicar y Eliminar, pero **no** Reporte.
- Nombre `QA <b>X</b>` o `javascript:x` → aviso bajo el campo «…no puede llevar código…», sale en la lista de motivos y «Guardar campaña» queda apagado; `Reyes "2x1"` o `Juguetes < 100` → sin aviso.
- Descripción con `<script>` → aviso bajo la descripción y Guardar apagado; con varios párrafos → sin aviso.
- Juguete de $100 con precio de campaña 150 → la casilla se marca, «No puede ser mayor que el precio de venta.», el motivo con su nombre y Guardar apagado; 100 o 99.99 → sin aviso.
- Abrir una campaña vieja con un juguete más caro que su venta → ese juguete sale primero en la lista (antes que los «sin descuento») con el aviso «⚠ 1 juguete con el precio de campaña mayor que el de venta…».
- El encabezado dice «Catálogo» (ya no «Catálogo · solo administrador»).
- La ventana de Eliminar sigue mostrando el nombre como texto (`<b>` sin negrita).

### 2026-12-15 — Grupos de precio por cantidad: botones según permiso, nombre sin código, mínimo entero y ventana de Eliminar como texto (QA 2.6)
**Dónde:** `precio-cantidad/grupos-precio` (`GruposPrecioComponent.puedeEditar`, `problemaDelNombre`, `problemaDelMinimo`, `puedeGuardar`, `eliminar`).
**Debe comprobar:**
- Admin → ve «Nuevo grupo» y en cada tarjeta Editar, Apagar y Eliminar.
- Perfil con la pantalla `productos/grupos-precio` pero sin ✏️ Editar → ve la lista sin esos botones; «Todavía no hay grupos.» sin la frase de crear.
- Perfil con Ver y ✏️ Editar (o la excepción de Editar de la persona) → ve los botones.
- Nombre `<b>Navidad</b>` o `javascript:x` → «El nombre no puede llevar código…» y «Guardar grupo» apagado; `D'ANGELO` o `Bolsas < 100` → sin aviso.
- Mínimo 2.5, 1, vacío o -3 → «El mínimo de piezas debe ser un número entero de 2 o más.» y Guardar apagado; 2 y 10 → sin aviso.
- Grupo guardado antes con nombre `<b>X</b>` → «Eliminar» muestra `¿Eliminar «<b>X</b>»?` con las etiquetas como texto, no en negrita.
- La promoción mayor que el precio normal sigue apagando Guardar (PR #15).

### 2026-12-15 — Agregar artículos: el stock se llena solo con 1 artículo y se respeta lo escrito a mano
**Dónde:** `shared/alta-articulos` (`AltaArticulosComponent.llenarStockPorDefecto`, `stockSugeridoPara`, `stockEscritoAMano`, `aplicarMismoStock`; campo `stockAutomatico` de cada formulario).
**Debe comprobar:**
- Producto con 1 libre, 1 artículo → el stock viene en 1, sin «Falta: stock», y se puede guardar sin pulsar «Aplicar».
- Producto con 10 libres, 1 artículo → el stock viene en 10; «Te quedan 0».
- 10 libres, 1 artículo, la persona escribe 4 → se queda en 4 (no vuelve a 10); «Te quedan 6».
- 10 libres, cambiar la cantidad de 1 a 2 → los dos stocks quedan vacíos (el 10 que puso la pantalla se quita); si el primero se escribió a mano, ese se conserva.
- 3 libres, 3 artículos → cada uno viene con 1.
- 10 libres, 3 artículos → los tres vacíos.
- «Mismo stock para todos» = 2 y «Aplicar» → todos en 2; luego cambiar la cantidad no los pisa.
- Volver a 1 artículo después de escribir a mano → se conserva lo escrito.

### 2026-12-15 — Agregar producto: solo espacios, mensajes por campo y aviso de error que no se cierra solo (fallas 2.1.2, 2.1.3 y 2.1.4 de QA)
**Dónde:** `productos/producto/add` (`AddComponent.sinSoloEspacios`, `mensajeDeError`, `buildForm`, error de `ejecutarGuardar`).
**Debe comprobar:**
- Nombre, marca, descripción o código con solo espacios → el campo se marca con «No puede ser solo espacios», sale en «Falta llenar» y Guardar queda deshabilitado.
- Nombre vacío → «Campo requerido»; nombre de 101+ caracteres → «Máximo 100 caracteres (llevas N)».
- Stock -5 → «No puede ser negativo» (antes decía «Campo requerido»).
- Nombre con espacios a los lados → se manda sin ellos.
- El back responde 409 por código repetido → el aviso «Error al guardar» muestra su mensaje y se queda hasta pulsar «Entendido»; el formulario no se borra.

### 2026-12-14 — Perfiles y menús: fallas 1.1.3, 1.2.3, 1.2.6 y 1.3.4 de QA
**Dónde:** `navbar` (`cargarMenusExtra`, `armarMenusExtra`, grupo «Otros menús» del template); `shared/rutas-de-la-app.ts` (`RUTAS_QUE_YA_PINTA_EL_MENU`, `rutaExisteEnLaApp`); `menu-admin/gestion` (`rutaExiste`, aviso al guardar); `menu-admin/gestion-roles` (`sePuedeRenombrar`); `usuarios/add-usuarios` (`estadoEditar`, `ciclarEditar`, botón ✏️ por pantalla); `UsuarioService.miMenu` y `…ExcepcionEditar`.
**Debe comprobar:**
- Menú «Pruebas» nuevo con una pantalla de ruta existente que el menú fijo no pinta, dada a un perfil → quien tiene ese perfil la ve en el menú izquierdo dentro de «Pruebas»; quien no la tiene, no.
- Pantalla con ruta que la app no tiene (ej. `inventado/x`) → no sale en el menú; en Gestión de menús la fila dice «⚠️ no existe en la app» y al guardar sale el aviso amarillo «Guardado, pero la ruta no existe en la tienda».
- Pantalla nueva sin grupo → sale suelta, con su icono (o 📄).
- Una ruta que el menú fijo ya pinta (ej. `productos/buscar`) no sale repetida en «Otros menús».
- Sin sesión no se pide `/v1/usuarios/mi-menu`; si esa petición falla, el menú fijo sale igual.
- Al estar en una pantalla de «Otros menús», al abrir el menú queda abierto ese grupo.
- Gestión de perfiles: el ✏️ de ROLE_ADMIN y ROLE_USUARIO sale deshabilitado con el aviso; un nombre repetido muestra el mensaje del back.
- Usuarios → editar persona → excepciones: el botón ✏️ de cada pantalla cicla «Editar según su rol» → «✏️ Puede editar» → «✏️ No puede editar» → «Editar según su rol», y cada cambio se guarda; el contador del grupo cuenta también las de Editar.
- Si el back falla al guardar Editar → alerta con el `mensaje` del back.

### 2026-12-14 — Cada pantalla pide su propio permiso al abrirla (no basta con otra del mismo grupo)
**Dónde:** `guard/pantalla.guard.ts` (`data.pantallaExacta`); rutas hijas de `productos` (`producto-routing.module.ts`), `admin` (`admin-routing.module.ts`), `rifas` (`rifas-routing.module.ts`), `gastos` (`mis-gastos-routing.module.ts`), `gestion-menu` (`menu-admin.module.ts`) y `reportes` (`reportes-routing.module.ts`).
**Debe comprobar:**
- Perfil con solo «Productos» (`productos/buscar`): escribir /productos/agregar → aviso «Esa pantalla no está disponible para tu cuenta.» y lo regresa a la Tienda. /productos/buscar, el ✏️ Actualizar y el 🔍 Detalle sí abren.
- Perfil con solo «Agregar producto» (`productos/agregar`): /productos/agregar abre; /productos/buscar, /productos/update y /productos/detalle-producto/1 se bloquean.
- Perfil con solo `admin/chat`: /admin/chat abre; /admin/negocio, /admin/cache y /admin/promociones se bloquean.
- Perfil con solo `rifas/buscar`: /rifas/agregar, /rifas/mes y /rifas/boletos se bloquean; /rifas (redirige a agregar) también.
- Perfil con `gastos/buscar`: /gastos/buscar y /gastos/agregar abren. Sin él, los dos se bloquean.
- Perfil con solo `gestion-menu`: /gestion-menu abre y /gestion-menu/roles se bloquea; con solo `gestion-menu/roles`, al revés.
- Perfil con solo `reportes/corte-caja`: abre en la pestaña del corte, y /reportes se bloquea. Con solo `reportes`, /reportes/corte-caja se bloquea.
- ROLE_ADMIN (tiene todas las pantallas): todas las direcciones de arriba siguen abriendo.

### 2026-12-13 — Foto en el carrito para lo agregado desde el detalle
**Dónde:** `variante/detalle-variante` (`toResumen` manda `imagenUrl` de la primera foto).
**Debe comprobar:**
- Agregar al carrito desde el detalle de un artículo con fotos → en el carrito el botón 🖼 está prendido y abre la primera foto.
- Artículo sin fotos (o cuyas fotos solo traen base64) → el botón 🖼 sigue apagado, sin error.

### 2026-12-13 — Re-prueba QA del menú del cliente (segunda vuelta)
**Dónde:** `variante/buscar` (`yaTodoEnCarrito`, `textoDeStock`, renglón «Creado» con `puedeFiltroFecha`); `variante/detalle-variante` (`cargaInicialCompletada` pública, `toResumen` con `nombreProducto` y `productoId`); `flores/configurar` (texto para 1 flor).
**Debe comprobar:**
- «Creado»: el cliente no lo ve en las tarjetas de la Tienda (aunque tenga `tienda/buscar`); el admin con la acción `filtro-fecha-creacion` sí lo ve.
- Tarjeta de la Tienda con todas sus piezas ya en el carrito → la etiqueta dice «Ya está en tu carrito» (no «Agotado») y el botón «🛒 En tu carrito» está apagado con la ayuda «Ya tienes todas en tu carrito». Con stock 0 → «Agotado» como antes. Con 3 y 1 en el carrito → «2 unidades».
- Agregar al carrito desde el detalle del artículo → en el carrito sale el nombre del producto, no «Artículo #<id>».
- Detalle de un artículo: mientras llegan las fotos dice «Cargando imágenes…»; si al terminar no hay fotos, o el servidor falla, dice «Sin imágenes disponibles».
- Arma tu ramo con 1 flor → «Elige el color de tu flor» (no «Reparte tus 1 flor»); con 5 → «Reparte tus 5 flores entre colores».

### 2026-12-13 — Correcciones de las pruebas QA menú por menú del cliente
**Dónde:** `navbar` («Inicio», contraste del carrito en oscuro); `variante/buscar` (`avisoRangoPrecio`, «unidad», «Creado» solo admin); `variante/detalle-variante` (`avisoOtroArticulo`, error 400, título, «Ya tienes todas en tu carrito»); `variante/venta-variante` (columna Artículo, código y stock solo admin, `resumenDelPedidoParaConfirmar`, espacio para los botones flotantes); `CarritoVarianteService.agregar` (`nombreProducto`); `clietes/mis-datos` (`cpCodigoQueFallo`); `pedidos/mis-pedidos` (`textoCliente$`, `buscarComoCliente`, `MAXIMO_DIGITOS_NUMERO_DE_PEDIDO`); `favoritos` (`textoDeStock`); `chatbot` (`separarNegritas`); `qr-ventas-jade` (`revisarArticulo`, `enlaceDeArticulo`); `ThemeService` (`tema_elegido`); `clietes/mi-perfil` (validador sin solo espacios, `cerrarSesionPorUsuarioNuevo`); `clietes/mensaje-de-error-del-servidor.ts`; `flores/configurar` (`textoDeFlores`, `numeroDePasoListon`, `numeroDePasoEntrega`); `PantallaGuard` (aviso al regresar).
**Debe comprobar:**
- M1-7: el primer renglón del menú lateral dice «Inicio».
- M1-6: en modo oscuro, con algo en el carrito, el ícono del carrito del menú se ve claro y el contador se lee (fondo claro, número oscuro). En modo claro se ve igual que antes.
- M2-5: en Tienda, precio mínimo 500 y máximo 100 → «El precio mínimo no puede ser mayor que el máximo.» y no busca; mínimo -5 → «Los precios no pueden ser negativos.»; 100 y 500 → busca normal.
- M2-11: una tarjeta con 1 pieza dice «1 unidad»; con 3, «3 unidades». El cliente no ve «Creado»; el admin sí.
- M2-8: `/tienda/detalle/<id que no es de ese producto>?productoId=<id real>` → muestra otro artículo del producto y el aviso «El artículo de esta liga ya no está disponible…». `/tienda/detalle/abc` (el back responde 400) → «No encontramos ese artículo. Búscalo en la tienda.».
- M2-9: en el detalle, con todas las piezas ya en el carrito → el botón dice «Ya tienes todas en tu carrito» y está apagado; con stock 0 → «Sin stock».
- M3-2: el carrito del cliente tiene columna «Artículo» con el nombre del producto y NO tiene «Código de barras» ni «Stock orig.»; el admin sí ve las dos. Un carrito viejo guardado sin nombre → «Artículo #<id>». Carrito vacío → el aviso ocupa todo el ancho de la tabla.
- M3-8: «Generar pedido» → el aviso lista hasta 5 renglones «2 × Nombre (talla · color)», «y N más…» si hay más, y «Entrega: <lugar elegido>» o «sin especificar». Un nombre con `<b>` se ve como texto, no en negritas.
- M3-9: en computadora (1440 px), el botón de TikTok y los demás redondos ya no tapan «Generar pedido». En celular se ve igual que antes.
- M3-7: en Mis datos, un CP que el servicio no encuentra o no contesta → sale el aviso y NO aparece a la vez «Buscando el municipio…», ni siquiera al salir del campo. Cambiar el CP y volver a escribir el mismo → sí lo vuelve a buscar.
- M4-7: como cliente, escribir «12345» rápido en Mis pedidos → una sola búsqueda al dejar de escribir (ver en la pestaña Red). «99999999999» (11 dígitos) → no se pregunta al servidor y sale «No encontramos ese pedido entre los tuyos». Letras → «Escribe solo el número…». Borrar todo → vuelve la lista. El admin busca igual que antes.
- M4-5: cliente abre `/pedidos/historial-mp` → regresa a la Tienda con el aviso «Esa pantalla no está disponible para tu cuenta.».
- M7-5: en Favoritos, un artículo con 1 pieza que ya está en el carrito → «Ya está en tu carrito» y el botón «🛒 Ya está en tu carrito» apagado; con stock 0 → «Agotado» y «🚫 Sin stock»; con 3 y 1 en el carrito → «2 unidades».
- M8-4: respuesta del asistente con «**Termo**» → «Termo» en negritas, sin asteriscos. «**<img src=x>**» → se ve el texto, no una imagen. Un código de barras dentro de las negritas sigue siendo botón de copiar.
- M9-4: en QR → Artículo, «99999999» → «Buscando el artículo…» y luego «No encontramos el artículo #99999999…», sin QR. Un número real → «✅ <nombre>» y el QR lleva `?productoId=`. Si el servidor no contesta → deja hacer el QR con el aviso «No pudimos revisar si el artículo existe…».
- M9-5: la ayuda dice que el número va al final de la dirección del artículo.
- M10-2: elegir modo claro de noche y recargar → sigue claro; elegir oscuro de día y recargar → sigue oscuro. Sin haber elegido nunca (borrar `tema_elegido` de localStorage) → por la hora, como antes.
- M11-5: en Mi perfil, usuario con solo espacios → «Escribe tu nombre de usuario» y no se manda nada.
- M11-6: cambiar el usuario en Mi perfil → se cierra la sesión y sale «Vuelve a iniciar sesión con tu usuario nuevo: <usuario>». Guardar sin cambiar el usuario → «¡Perfil actualizado!» y la sesión sigue.
- Mensajes del servidor como texto: Cambiar contraseña con la actual mal → sale el mensaje del servidor («La contraseña actual es incorrecta» o similar), no «No se pudo cambiar la contraseña.». Mi perfil con un usuario ya usado → «Ese nombre de usuario ya está en uso». Si el servidor manda una página HTML o un texto de más de 300 letras → sale el aviso genérico.
- M5-10: en Arma tu ramo sin accesorios los pasos van 1, 2, 3, 4 (listón), 5 (entrega); con accesorios 1…6; al editar sin listón, la entrega es el 4 o el 5. Con 1 flor → «1 flor», «Falta 1 flor por repartir» y «Reparte tus 1 flor entre colores».

### 2026-12-12 — Correcciones de las pruebas QA de login, registro y ronda exploratoria
**Dónde:** `login/verificar-correo` (`ngOnInit`, `reenviarCodigo`, `alCambiarCodigo`, `codigoSolicitado`, `avisoMsg`); `usuarios/add-usuarios` (`agregarValidacionesDelRegistro`, liga «Iniciar sesión»); `validador/validador.ts` (`sinSoloEspacios`, `PATRON_USUARIO_SIN_SIGNOS`, `PATRON_CORREO_CON_DOMINIO`); `login/login-form` (maxlength del usuario); `chatbot` (`largoMaximoDelMensaje`, error 400); `ProductoService.getDataNombreCodigoBarra` (recorte a 100); `app-routing` (`demo-tablas` con `AdminGuardGuard`); `variante/buscar` (`buscando` empieza en true, «Cargando productos…»); imágenes de respaldo `alFallarImagen` en login y registro; `olvide-password.volverACambiarCorreo`; `.split-page` de login y registro (lugar del menú lateral); botón deshabilitado en modo oscuro; ruta `''` y aviso de `rifas/ruleta-publica`.
**Debe comprobar:**
- R-01: abrir `/login/verificar-correo?u=<usuario>` en una pestaña nueva → NO manda código solo; dice «Toca Enviar código…» y el botón dice «Enviar código». Al tocarlo → aviso verde «…te enviamos un código…» y contador de 60 s. Desde el registro o el login sin verificar → ya viene con el contador y sin volver a mandar.
- R-10: «Reenviar código» → aviso verde «…te enviamos un código nuevo. El anterior ya no sirve.» y la caja del código se vacía.
- R-07: el texto de arriba ya no afirma «Enviamos un código»; dice «Si tu cuenta necesita verificarse…».
- R-02: pegar «12a3b4c56» en la caja del código → queda «123456»; escribir letras no hace nada; nunca pasa de 6.
- Registro (R-04, R-09, B2.4, H-03, X13): usuario «ab» → «Mínimo 3 caracteres»; «   » → «No puede ser solo espacios»; «<b>x</b>» → «No puede llevar los signos…»; 101 letras → «Máximo 100»; correo «abc@dominio» → «Formato inválido…»; «abc@dominio.com» pasa. Al ACTUALIZAR un usuario existente (admin) no se exigen estas reglas.
- H-11: en el registro, «Iniciar sesión» se alcanza con Tab y lleva a `/login`.
- X12: el usuario del login no deja escribir más de 150 caracteres.
- X17: la caja del chat no deja pasar de 1000 caracteres y desde 900 muestra «N de 1000 caracteres»; si el back responde 400 sale «No pude leer tu mensaje…», no «No pude conectar».
- X4: buscar con 150 caracteres en un buscador de productos → la petición lleva solo los primeros 100 (ver en la pestaña Red) y no sale error 400.
- H-08: `/demo-tablas` sin sesión → manda a `/login`; con cliente → a `/tienda/buscar`; con admin → abre.
- R-06: entrar a `/tienda/buscar` con la red lenta → «Cargando productos…» y ya no «No se encontraron productos» antes de que lleguen.
- H-01: en `/login` y `/usuarios/registrar`, si la imagen de presentación de la API no carga (URL rota o micro caído) → ese lugar muestra la imagen de respaldo y no el ícono roto con «imagen 1/2/3». Si sí carga → se ve la de la API.
- H-02: `/login/olvide-password` → mandar código → escribir algo en el código y la contraseña → «← Cambiar correo» → «Enviar código» otra vez → el paso 2 sale vacío y sin mensajes rojos.
- H-04: en computadora (más de 768 px de ancho), en `/login` y `/usuarios/registrar` el menú lateral se ve completo a la izquierda, sus botones (🏠, 🔑, 🌙) se pueden tocar y al pasar el mouse se abre encima de la pantalla; las imágenes ya no quedan debajo del menú. En celular se ve igual que antes.
- H-05: en modo oscuro, «Entrar» del login y «Registrarse» deshabilitados → texto gris apagado, no blanco en negritas. Al llenar el formulario → vuelven a su color normal.
- H-09: `/ruleta` sin número → «Por ahora no hay una ruleta para mostrar…»; `/ruleta/<id de una rifa real>` → la ruleta como antes; `/ruleta/abc` → el mismo aviso.

### 2026-12-03 — Filtros por defecto: guardar limpia la memoria de Tienda/Productos
**Dónde:** `admin/filtros-defecto` (`guardar`, rama `next`)
**Debe comprobar:** abrir Tienda → Buscar y Productos → Buscar (sin categoría), ir a Filtros por defecto, marcar categoría en las dos y Guardar, volver a las dos SIN recargar → las dos abren con esa categoría. Quitarla y guardar → abren sin categoría.

### 2026-12-03 — Filtros por defecto: la categoría no coincidía por mayúsculas
**Dónde:** `NegocioService.opcionDeLista`, `variante/buscar.validarPorDefecto`, `productos/producto/all` (`ngOnInit`)
**Debe comprobar:** el back guarda `JUGUETES`; si la lista de Tienda trae «Juguetes» la categoría del por defecto se pone igual (con la ortografía de la lista). `opcionDeLista('JUGUETES',['Juguetes'])` → `'Juguetes'`; `('X',['Juguetes'])` → undefined; `(null, [...])` → undefined.

### 2026-12-03 — Filtros por defecto: lo guardado manda, el por defecto llena lo vacío
**Dónde:** `NegocioService.mezclarConPorDefecto`, `variante/buscar` (`arrancarConFiltrosGuardados`, `validarPorDefecto`), `productos/producto/all` (`ngOnInit`, rama sin memoria)
**Debe comprobar:** (1) admin SIN nada guardado + categoría por defecto marcada en Tienda y Productos → las dos pantallas abren con esa categoría. (2) admin CON casillas guardadas (ej. «Con stock») y sin categoría guardada → conserva sus casillas y le entra la categoría por defecto. (3) admin con categoría guardada distinta → gana la suya. (4) casillas por defecto (Con stock…) solo entran si el admin no tiene ninguna casilla marcada. (5) cliente/visitante en Tienda: ve la categoría/talla/color/marca/precio por defecto, NUNCA se le marcan casillas del panel. (6) categoría por defecto que ya no existe en la lista → se ignora (en Tienda cuenta solo la de artículos a la venta; si no cargan las opciones, se confía en el valor). (7) `mezclarConPorDefecto(null, {})` → `{}`; `({mostrarConStock:false}, {mostrarConStock:true})` → true; `({mostrarSinStock:true}, {mostrarConStock:true})` → conserva `mostrarConStock` sin cambiar.

### 2026-12-02 — Filtros por defecto de tienda/buscar y productos/buscar
**Dónde:** `admin/filtros-defecto` (pantalla nueva, ruta `admin/filtros-defecto`), `NegocioService.getFiltrosPorDefecto/actualizarFiltrosPorDefecto/valoresParaPantalla`, `variante/buscar` (`filtrosPorDefecto$`, `aplicarFiltrosPorDefecto`), `productos/producto/all`
**Debe comprobar:** lista completa en `TESTS_PENDIENTES.md` del back (misma fecha): defaults solo sin filtros guardados, cliente/visitante sin cambios, opciones que ya no existen se ignoran, casillas Tienda/Productos por filtro, Guardar apagado hasta cargar.

### 2026-11-12 — Fletes: «Ver productos» de la card se desbordaba y «Piezas» no se entendía
**Dónde:** `fletes/fletes.component.*` (`.fl-tabla-wrap--card`, `renglonesVisibles`, `filtroDetalle`, encabezado «Piezas del viaje» y su ayuda)
**Debe comprobar:** en la card de un viaje con 150+ productos, «Ver productos» abre una tabla que NO se sale de la card, tiene su propio scroll (unos 20rem) con encabezado fijo y un buscador (con más de 8 productos) que filtra por nombre o código; al abrir otra card el buscador se limpia; a 400 px no hay scroll horizontal de la página. En Editar viaje la columna se llama «Piezas del viaje» y una nota explica que NO cambian el stock del producto. Comprobado en navegador con 186 productos; falta el uso real en QA.

### 2026-11-11 — Un solo flete entre el viaje y «Calcular precio»
**Dónde:** `shared/calculadora-precio/*` (`viajeVigente`, `ponerFleteDelViaje`, `difiereDelViaje`, `viaje` en `IResultadoCalculo`), `productos/producto/add/add.component.ts` (`preguntarActualizarViaje`)
**Debe comprobar:** un producto en un viaje con flete $20: al abrir «Calcular precio» el transporte sale en $20 con «Tomado del viaje X» y no pisa un valor que ya escribiste; con varios viajes se toma el más viejo que todavía tiene piezas del producto por vender (si ninguno tiene, el más reciente); al cambiar el transporte a $30 sale el aviso «el viaje dice $20 y aquí pusiste $30»; al «Usar este precio» y guardar el producto sale «¿Actualizar también el viaje?»: «Sí» deja el flete del producto en el viaje en $30 (sin tocar los otros productos del viaje ni las ventas ya ligadas), «No» lo deja en $20; si el transporte es igual al del viaje no pregunta nada; un producto sin viajes se comporta como antes; si el viaje ya no tiene el producto o falla el guardado, el producto y su cálculo ya quedaron guardados y solo se avisa. No se comprobó en pantalla (solo compila).

### 2026-11-11 — Fletes: la lista de productos del viaje se traba con muchos productos
**Dónde:** `fletes/fletes.component.*` (`productosDelViaje`, `productosDeLaPaginaViaje`, `filtroViaje`, `.fl-tabla-wrap--viaje`, `.fl-pie`)
**Debe comprobar:** con una campaña de 186 productos traída al viaje solo se pintan 25 renglones por página (8 páginas) y el scroll de la página ya no se traba; el buscador «entre los productos del viaje» (solo con más de 25) filtra por nombre o código sin acentos y vuelve a la página 1; quitar productos en la última página no deja una página vacía; la tabla tiene su propio scroll (unos 26rem) con el encabezado fijo; en pantallas de 900 px o más el resumen y «Guardar viaje / Cancelar» quedan pegados abajo (compactos) y en celular no; cambiar piezas o flete de un renglón actualiza el resumen al momento; las tablas de «Ligar ventas anteriores» y de ligas manuales también tienen su scroll. Comprobado en navegador con 186 productos (25 renglones y 75 campos en pantalla en vez de 186 y 558); falta el uso real en QA.

### 2026-11-11 — Campo «Categoría» de Nuevo/Actualizar producto muy alto (~65 px)
**Dónde:** `src/tema-jade.scss` (`.pka-search__input` y `.pka-search` en la regla de buscadores en píldora)
**Debe comprobar:** el campo Categoría (componente `palabra-clave-autocomplete`) mide lo mismo que Color y Piezas (~44 px) en Nuevo producto y Actualizar producto, de día y de noche, en escritorio y a 400 px; con una categoría elegida el chip y el ✕ siguen bien alineados; el desplegable de resultados sigue saliendo debajo; el diseño Clásico no cambia. El mismo componente se usa en otras pantallas con categoría: revisar que no se vea apretado.

### 2026-11-11 — Fletes: deshacer ligas manuales
**Dónde:** `fletes/fletes.component.*` (tabla «Ligas hechas a mano en este viaje»), `FletesService.ligasManuales/quitarLiga`
**Debe comprobar:** tras ligar ventas anteriores aparece la liga en la tabla; «↩ Deshacer» pide confirmación, la quita, la venta vuelve a salir en «Buscar ventas» como pendiente y la barra de «recuperado» del viaje baja; las ligas automáticas (hechas al vender) NO aparecen ni se pueden deshacer; sin ligas manuales la tabla no se muestra.

### 2026-11-11 — Fletes: el flete por pieza sale de lo guardado en «Calcular precio» (reemplaza al cálculo automático)
**Dónde:** `fletes/fletes.component.*` (`incorporar`, `importarCampana`, `llenarFleteQueFalta`, `sinFleteIds`), `FletesService.productosParaViaje`, `admin/cache` (tipo CAMPANA)
**Debe comprobar:** al agregar productos (uno por uno, categoría o campaña) llegan con 1 pieza, su costo y su flete guardado; los sin flete guardado quedan en $0 con la marca y NO se llenan solos; «Llenar el flete que falta» reparte lo que falta (a cubrir − el flete de los demás) solo entre ellos y no toca a los otros; sin pulsarlo quedan en $0; volver a traer la misma campaña o categoría no duplica; cambiar piezas, gastos o flete total NO mueve ningún flete; editar un viaje guardado y agregar productos no cambia los que ya estaban; con más de 300 productos se parte en varias consultas; el recuadro 🧪 muestra «campaña de …» para el dato de la prueba F.

### 2026-11-11 — Fletes entrega 5: categoría, «Otros», agregar categoría completa e importar viaje en Campañas
**Dónde:** `fletes/fletes.component.*` (buscador del viaje), `campanas/campanas.component.*` (selector «Otros» e «Importar los productos de un viaje»), `ProductoService.adminFiltrar(sinCategoria)`
**Debe comprobar:** elegir una categoría en Nuevo viaje lista sus productos sin escribir; «Otros» lista solo los sin categoría; «Agregar los N de esta búsqueda» agrega todos los de todas las páginas, salta los ya agregados (sin duplicar) y muestra cuántos se agregaron/saltaron; en Campañas «Otros» filtra bien y «Importar viaje» no duplica productos que ya estaban ni rompe el precio de cada uno; celular 400 px sin scroll horizontal, día y noche.

### AAAA-MM-DD — Qué se hizo
**Dónde:** componente / servicio / método
**Tipo:** unitario (componente o servicio con HttpTestingController) · e2e (Playwright contra QA)
**Debe comprobar:**
- [ ] acción → resultado esperado
```

---

### 2026-11-29 — Icono de sobre ✉️ parpadeante de WhatsApp en todas las páginas

**Qué se hizo:** `app-aviso-whatsapp` (en `app.component.html`) consulta `GET /v1/whatsapp/pendientes` cada 15 s y, si el back dice `mostrarIcono`, pinta un sobre que parpadea (distinto del icono de WhatsApp de redes). Lleva a Sistema → WhatsApp. Sonido configurable por navegador con un interruptor en esa pantalla.
**Dónde vive:** `shared/aviso-whatsapp/*`, `whatsapp/service/aviso-whatsapp-prefs.service.ts`, `WhatsappService.pendientes`, `admin/whatsapp/whatsapp-admin.component.*` (interruptor «🔔 Sonido del aviso»).
**Compila** (`ng build --configuration development`); **no se ha visto en pantalla ni probado con el back**.

**Debe comprobar:**
- [ ] Con una conversación marcada y hora dentro del horario: aparece el sobre arriba a la derecha con el número y parpadea; al tocarlo abre `/admin/whatsapp`.
- [ ] Fuera de horario, o sin conversaciones marcadas, o ya en `/admin/whatsapp`: no aparece.
- [ ] Un usuario sin la pantalla `admin/whatsapp` nunca consulta nada (revisar la red) y no ve el icono; un visitante tampoco.
- [ ] Sonido: con la casilla marcada suenan dos pitidos cuando sube la cantidad; desmarcada, mudo; la preferencia sobrevive a recargar. Sin localStorage no truena.
- [ ] Error del back (403/401/red) → no aparece el icono ni se rompe la página.
- [ ] No se encima con el chatbot (abajo a la derecha), la ayuda (abajo a la izquierda) ni el menú; de día y de noche se lee; en celular se acomoda; con «reducir movimiento» no parpadea.
- [ ] Pestaña oculta → no consulta.

---

### 2026-11-11 — Buscadores en píldora: misma altura que un campo (44 px)
**Dónde:** `src/tema-jade.scss` (sección «Buscadores en píldora»).
**Debe comprobar:**
- [ ] Tienda → Buscar, Productos → Buscar, Venta directa, Usuarios y el buscador de Tienda → venta miden lo mismo que un campo de formulario (44 px), de día y de noche; ya no se ven «anchos».
- [ ] El botón de la cámara y el 📱 de Tienda → Buscar siguen cabiendo dentro de la píldora sin agrandarla; el texto y el placeholder se ven completos; el foco sigue mostrando el borde.
- [ ] Con el diseño «Clásico» (sin capa Jade) y en Login/Registro no cambia nada.

### 2026-11-11 — Campañas: precio de venta y de descuento (solo lectura) y filas sin descuento
**Dónde:** `campanas/campanas.component.{ts,html,scss}`, `campanas.service.ts`.
**Debe comprobar:**
- [ ] En «Juguetes y su precio de campaña» cada fila muestra «Precio de venta» y «Con descuento» deshabilitados (no se pueden editar) y «Precio de campaña» editable; un producto sin descuento muestra «—».
- [ ] Un juguete con precio de campaña **igual** al precio de venta: fila marcada con el color de aviso, sale al inicio de la lista y arriba aparece «⚠ N juguetes con el precio de campaña igual al de venta».
- [ ] Al escribir un precio la fila no se brinca de lugar; se reacomoda al salir del campo. Al agregar un juguete nuevo con precio igual al de venta, también sale marcado.
- [ ] Guardar la campaña no manda precioVenta ni precioRebaja; celular (≤560 px): los tres precios debajo del nombre; día y noche.

### 2026-11-11 — Fletes entrega 4: botones ⬇ Excel y ⬇ PDF del viaje
**Dónde:** `fletes/*` (botones en cada tarjeta, `descargar`), `fletes.service.ts` (`descargarReporte`).
**Debe comprobar:**
- [ ] Cada tarjeta de Fletes tiene ⬇ Excel y ⬇ PDF; mientras se arma dice «Armando…» y los dos botones se bloquean; el archivo se descarga con nombre `reporte-viaje-<nombre>.xlsx|pdf`.
- [ ] Si falla, sale «No se pudo armar el archivo del viaje» y los botones vuelven a servir; día y noche, celular y escritorio.

### 2026-11-11 — Fletes entrega 3: ligar ventas anteriores, calculadora con viaje y bloque en el producto
**Dónde:** `fletes/*` (panel «Ligar ventas anteriores»), `shared/calculadora-precio/*`, `productos/producto/add/*`.
**Debe comprobar:**
- [ ] Fletes → «Ligar ventas anteriores» en un viaje: elegir producto, fechas opcionales, «Buscar ventas», cantidades por venta, «Llenar de la más vieja a la más nueva» (no pasa de lo que le queda al viaje), resumen «Se ligarán N pieza(s)» y avisos claros si algo no cuadra; «Ligar al viaje» guarda y refresca el avance del viaje.
- [ ] Calculadora: en un producto con viaje salen los botones «Usar el flete de un viaje» (llenan «Transporte por pieza»); el aviso de flete duplicado solo salta con «Poner también el costo total» marcada; sin viaje no cambia nada.
- [ ] Actualizar producto: bloque «🚚 Viajes de compra» (solo lectura) con fecha, viaje, piezas, costo y flete por pieza; no aparece en producto nuevo ni sin viajes.
- [ ] Día y noche, celular y escritorio.

### 2026-11-11 — Fletes entrega 2: avance de cada viaje y flete real en el reporte por categoría
**Dónde:** `fletes/*` (barra de recuperado, detalle de productos), `reportes/reporte-categoria/*`, `reportes/service/reportes.service.ts`.
**Debe comprobar:**
- [ ] Cada tarjeta de Fletes muestra su estado (Abierto / Flete cubierto / Vendido por completo), la barra «Recuperado $X de $Y», «falta», «ya es ganancia», piezas vendidas y quedan, y la fecha en que se cubrió; «Ver productos» abre el detalle por producto.
- [ ] Si el reporte de viajes falla, la lista se ve igual sin barras (nada se rompe); día y noche, celular y escritorio.
- [ ] Reportes → Por categoría: columnas «Flete real (viajes)» y «Piezas sin viaje» con su total; la tarjeta Flete dice «(real $X)»; la leyenda explica real vs estimado.

### 2026-11-11 — Fletes (Catálogo → Fletes) y aviso de flete duplicado en la calculadora
**Dónde:** `fletes/*` (servicio, módulo, componente), `app-routing.module.ts`, `navbar` (item + `GROUP_ROUTES`), `shared/calculadora-precio/*`.
**Debe comprobar:**
- [ ] Menú Catálogo → «🚚 Fletes» (solo administrador; hay que volver a entrar tras correr la migración). Lista de viajes en tarjetas con flete total, costo a cubrir, compra, productos/piezas y la etiqueta «Falta repartir $X» / «Flete repartido».
- [ ] Nuevo viaje: nombre, fecha (hoy por defecto), flete total, nota; gastos opcionales con «Cuenta para cubrir»; buscar producto por nombre o código y agregarlo (1 pieza, su costo de hoy); «Repartir el flete por igual» pone en todos costo a cubrir ÷ piezas.
- [ ] El resumen en vivo cambia al escribir: costo a cubrir, flete repartido, falta por repartir (color de aviso) y flete de más; sin nombre/fecha o con piezas inválidas no deja guardar y dice por qué.
- [ ] Guardar, editar (se ve lo guardado) y eliminar (con confirmación) un viaje; el mismo producto no se agrega dos veces.
- [ ] Calculadora de precio en un producto que está en un viaje: aviso «ya tiene su flete registrado en «viaje» (…por pieza)»; con transporte > 0 o con la casilla de costo total marcada dice que se contará dos veces; la casilla arranca desmarcada. En un producto sin viaje no cambia nada.
- [ ] Día y noche, escritorio y celular (≤560 px).

### 2026-11-11 — Reporte por categoría: un solo reporte con inversión, flete y tipo de precio
**Dónde:** `reportes/reporte-categoria/*`, `reportes/service/reportes.service.ts`.
**Debe comprobar:**
- [ ] No hay selector «Tipo de reporte». Tarjetas: productos, inversión, flete, total vendido, ganancia, a precio normal, a rebaja, a campaña.
- [ ] Tabla: columnas Inversión y Flete por producto; por cada tipo (normal, rebaja, campaña) piezas · precio · total, **vacío** si no se vendió así; «Otro» y «Piezas con tipo estimado»; «por vender» al final; fila de totales completa.
- [ ] Caso A/B/C: A vendió 2 normales → solo en Normal; B vendió 1 en campaña → solo en Campaña con su precio; C 1 normal + 1 campaña → en las dos; totales = suma.
- [ ] Excel y PDF salen con el mismo diseño; día y noche, escritorio y celular (scroll horizontal dentro de su caja).

### 2026-11-10 — Reportes → pestaña «🗂️ Por categoría» (solo administrador)
**Dónde:** `reportes/reporte-categoria/*` (componente nuevo), `reportes/service/reportes.service.ts` (`getPorCategoria`, `generarReporteCategoria`, `getReportesGenerados`, `getEstadoReporteGenerado`, `descargarReporteGenerado`), `reportes.component.{ts,html}` (pestaña), `reportes.module.ts`, `loading.interceptor.ts` (`/v1/reportes/ventas/por-categoria/generados` sin overlay).
**Tipo:** e2e (Playwright contra QA) · unitario de componente (HttpTestingController).
**Debe comprobar:**
- [ ] La pestaña solo la ve el administrador (los demás no la ven ni por URL: el back responde 401/403).
- [ ] Modo «Por categoría»: con fechas y categoría trae lo vendido; «Otros (sin categoría)» trae solo productos sin categoría; «Todas» trae todo, paginado; los totales de arriba y de la fila final son de TODAS las páginas.
- [ ] Un producto vendido 2 veces (cantidad 2 y 3) sale con 5 piezas; una venta cancelada («Devuelta») no cuenta; el último día de las fechas sí.
- [ ] «Solo lo vendido» / «Solo lo que no se ha vendido» / «Vendido y por vender» cambian las filas y la ganancia por vender.
- [ ] Modo «Productos elegidos»: buscar por nombre o código de barras, agregar/quitar, «Quitar todos»; el reporte suma solo esos productos; sin elegir ninguno no deja consultar.
- [ ] Columnas: precio de compra, venta, rebaja, rebaja de campaña, piezas, ventas, total, costo, ganancia, % calculado, % real, flete, «Sin flete», por vender, ganancia por vender, ganancia total.
- [ ] «⬇ Excel» y «⬇ PDF»: aparece «Armando tu reporte…», la pantalla sigue usable, y al estar listo se descarga solo; «Mis reportes» lista los últimos con «Descargar»; un reporte con error muestra el motivo. El Excel y el PDF traen los mismos números que la pantalla y la fila de totales al final.
- [ ] Pedir 4 reportes seguidos → aviso de que hay muchos armándose.
- [ ] Día y noche, 1360 y 400 px: sin scroll horizontal de la página (la tabla hace su propio scroll).
- [ ] Efecto en la base (back): el reporte generado guarda en el historial de cálculos los productos que no tenían (sin flete); la pantalla no guarda nada.

### 2026-11-10 — Cámara de los buscadores: mismo lector que el escáner del celular
**Dónde:** `shared/barcode-scanner.util.ts` (`iniciarEscanerConAutofoco`; lo usan Tienda → Buscar, Productos → Buscar, Nuevo producto, carga de imágenes y «Código del cliente»), `escaner-celular/escaner-celular-pagina.component.ts` (opción `soloZxing` en su respaldo).
**Debe comprobar (en el celular, Chrome y también Safari/iPhone):**
- [ ] Tienda → Buscar → 📷: la cámara abre en 1280×720, enfoca igual de rápido que el menú «Escáner», lee el código, lo pone en el buscador y busca; la cámara se apaga sola.
- [ ] Lo mismo en Productos → Buscar, Nuevo producto (código de barras) y carga de imágenes.
- [ ] iPhone / Safari (sin lector nativo): sigue funcionando con zxing.
- [ ] «Código del cliente» (QR en Venta directa): sigue leyendo el QR con la cámara.
- [ ] Menú «Escáner» y «Escáner QR» del celular: sin cambios (siguen mandando a la PC).
- [ ] Cerrar el cuadro de la cámara sin escanear apaga la luz de la cámara.
- [ ] Enfoque: al TOCAR la imagen reenfoca al instante y vuelve al continuo (Chrome Android).

### 2026-11-10 — Tienda → Buscar: la categoría se combina con el texto
**Dónde:** `variante/buscar/buscar.component.{ts,html}` (`categoriaParaBackend`; se quitó el aviso «Buscando en todas las categorías»).
**Debe comprobar:**
- [ ] Con JUGUETES elegido y «bolsa» escrito no sale ninguna bolsa; si nada coincide, «sin resultados». Con «Todas» sí salen. «Limpiar» deja Todas.



### 2026-11-10 — La compra en curso cuenta para la meta (solo lo que NO son juguetes)
**Dónde:** `venta-directa.component.ts/.html` (`avance`, `ticketQueSuma`, `faltaParaMeta`, `esRecurrente`, `consultarAvanceDelCliente`), `CampanasService.acumuladoDelCliente`, `terminos.component.html`.
**Debe comprobar:**
- Meta $1,499; el cliente ya pagó $800; compra de Contado con $1,600 en artículos que no son juguetes + 2 juguetes: los juguetes salen con precio de campaña en pantalla, en el ticket y en lo que cobra el back; al quitar artículos hasta bajar de la meta vuelven a precio normal en ese momento.
- Una compra solo de juguetes no se califica sola (con $800 pagados sigue en precio normal).
- Apartado e Ir pagando: la compra en curso no suma. Ir pagando: normal.
- Cliente reconocido SIN código (elegido de la lista o sin registro con correo/teléfono ya registrados): aparece «Cliente reconocido · lleva $X de $Y» y el precio se recalcula igual.
- El aviso «le faltan $X» cuenta lo que no son juguetes del ticket y se actualiza al agregar o quitar artículos.

### 2026-11-10 — Reglas finales de campaña (front)
**Dónde:** `variante/venta-directa/venta-directa.component.*`, `shared/escaner-celular/escaner-receptor.service.ts`, `shared/escaner-celular/escaner-celular.component.ts`, `escaner-celular/escaner-celular-pagina.component.ts`, `campanas/campanas.component.ts`, `pedidos/detalle-pedido/*`, `pedidos/mis-pedidos/*`, `pedidos/cobro/liquidar-apartado/*`, `pedidos/aviso-ir-pagando-campana.ts`, `productos/service/producto.service.ts` (`categoriasAdmin`), `productos/producto/all/all.component.ts`, `variante/buscar/buscar.component.ts`, `legal/terminos/*`, `legal/privacidad/*`
**Tipo:** e2e (Playwright contra QA) · unitario de componente/servicio (HttpTestingController)
**Debe comprobar:**
- [ ] Venta directa con campaña vigente, sin cliente, casilla «Cliente recurrente» marcada → «No registrar» / «No registrar y cobrar»: aviso «Se cobra a precio normal» con el total nuevo; el request NO lleva `campana`; `precioVenta` y el ticket impreso salen a precio normal. «Volver» deja la pantalla como estaba (casilla marcada, precio de campaña).
- [ ] El modal de registro (con campaña) muestra «Sin datos del cliente no se aplica el precio de campaña.»; el botón «Guardar cliente» sigue deshabilitado sin el Aviso de privacidad.
- [ ] Con cliente identificado la casilla «Cliente recurrente» sigue aplicando el precio de campaña y manda `campana.recurrenteManual=true`.
- [ ] Contado con «📧 Correo electrónico»: el POST `/v1/ventas/save` ya NO lleva `notificacion`; tras la respuesta sale UN `POST /v1/pedidos/{pedidoId}/notificar` con el HTML de los `renglones` reales (total y cambio del back). Si el notificar falla → aviso «La venta quedó registrada…» y la venta no se repite. Cliente con correo sin verificar → no se manda y se dice. Sin `pedidoId` en la respuesta de contado → aviso de reenviar desde Mis pedidos (depende del back, ver abajo).
- [ ] Tarjeta (módulo nuevo): el correo sale una sola vez al aprobarse el cobro (no al crear el pedido Pendiente); cancelar o dejar pendiente no lo manda.
- [ ] Ticket impreso y WhatsApp iguales que antes.
- [ ] Tienda → Buscar y Productos → Buscar: elegir «Todas» (o «Limpiar») y recargar → abre en JUGUETES (si existe). Elegir BOLSAS y recargar → abre en BOLSAS.
- [ ] Productos → Buscar: el selector pide `GET /mis-productos/v1/productos/admin/categorias` (arreglo plano en MAYÚSCULAS, incluye categorías sin artículos); si da 404/500 o viene vacío usa `filtros-disponibles`. Tienda → Buscar sigue con `filtros-disponibles`.
- [ ] Escáner del celular (canal de la cuenta): un UUID con solo el buscador de artículos abierto NO llega al buscador (ni a ninguna receptora sin filtro); con Venta directa + campaña vigente llega solo a «Código del cliente». Los códigos de barras siguen yendo al buscador. La PC pide `acepta=codigo,uuid` solo mientras «Código del cliente» está abierto. El celular dice «La computadora no tiene abierta Venta directa con campaña vigente» cuando el back responde `false` (requiere el cambio del back de abajo). Escáner por QR de sesión (visitante): un UUID no se entrega al campo.
- [ ] Campañas: «Apagar» una vigente pide confirmación (advierte que corta los descuentos); una encendida fuera de fechas se apaga sin preguntar. Guardar/activar una campaña cuyas fechas se enciman con otra → toast informativo «Esta campaña se encima con «X» (fechas)» sin bloquear. «Eliminar» una con compras ligadas → 409 del back: se muestra su mensaje + «Apágala para conservar el historial» y ofrece «Apagarla» si está encendida (texto plano, nada de html).
- [ ] Mis pedidos → Liquidar Apartado con juguetes a precio de campaña: se ve el aviso de Ir pagando; «Cámbialo a Ir pagando» abre el detalle ya en «Cambiar forma de cobro» con Ir pagando elegido y el mismo aviso; al confirmar el total se refresca de inmediato (y la card al volver a la lista).
- [ ] Términos y Privacidad: textos nuevos (Ir pagando a precio normal, Apartado→Ir pagando regresa a precio normal y recalcula, Ir pagando→Apartado no devuelve el precio especial; sin datos no hay precio especial, participación voluntaria, reconocimiento por QR/correo/teléfono, borrado solo a petición e historial conservado); «Última actualización: 10 de noviembre de 2026».

**Depende del back (no se pudo hacer solo en el front):**
- `POST /v1/ventas/save` de contado debe devolver `pedidoId` (hoy solo lo trae en crédito/tarjeta nueva): sin él no hay a qué pedido mandar `/v1/pedidos/{id}/notificar`.
- Canal del escáner: entender `acepta=…,uuid` y que `POST /v1/escaner/canal/codigos` con un UUID devuelva `false` (y no lo entregue) si ninguna pregunta abierta tiene `uuid`.

**Mejora futura:** paginar el reporte de campaña cuando crezca (hoy trae a todas las personas en una sola respuesta).

### 2026-11-09 — Revisión profunda de campaña (front: campañas y filtros)
**Dónde:** `campanas/campanas.component.*`, `variante/buscar/buscar.component.*`, `productos/producto/all/all.component.ts`
**Tipo:** e2e (Playwright contra QA) · unitario de componente (HttpTestingController)
**Qué se corrigió:**
- Campañas: Enter en el buscador del catálogo (o un lector de código de barras, que manda Enter) o en un precio **guardaba la campaña y cerraba el formulario**; ahora solo guarda el botón. `guardar()` ya no manda dos POST si llega otro submit mientras guarda.
- Campañas: XSS en los cuadros de confirmación: el nombre de la persona del reporte (dato del cliente) y el nombre de la campaña iban en `title` de SweetAlert (se pinta como HTML). Ahora `titleText`. Lo mismo en «¿Dar de baja …?» de Tienda → Buscar.
- Campañas: respuestas del catálogo fuera de orden (escribir rápido / cambiar de página) pisaban la lista; ahora gana la última (switchMap). Al abrir otra campaña y escribir lo mismo que antes, el catálogo no buscaba (distinctUntilChanged viejo).
- Campañas: precio 0.004 pasaba la validación y el back lo guardaba como $0.00; ahora se valida ya redondeado a centavos. Lista de motivos de por qué no se puede guardar (incluye juguetes ocultos por el buscador sin precio válido) y precio inválido marcado. Un producto sin precio de venta llega vacío (no en 0).
- Campañas: fechas de la lista en «10 nov 2026 → 5 ene 2027» sin pasar por `Date` (no se corre un día por UTC). Reporte: texto de «suman» actualizado a la regla vigente (lo pagado entre las fechas, juguetes incluidos); «Eliminar datos» sin doble clic, quita la fila al momento y avisa si el refresco falla; el reporte se cierra al editar/crear o al borrar su campaña. Activar/Apagar/Duplicar/Eliminar sin doble clic. «Ver QR» con routerLink. Suscripciones con takeUntil. En celular el ✕ de cada juguete queda junto al nombre. Tabla del reporte con ancho mínimo (scroll horizontal en celular).
- Filtro Categoría: una sola petición a `filtros-disponibles` al entrar a Tienda → Buscar (antes dos). «Todas» (✕ o «Limpiar») se recuerda al recargar en Tienda y en Productos (antes volvía sola a JUGUETES; el contrato dice que se recuerda). En Productos elegir otra categoría sin filtros de admin no se recordaba en la memoria de la pantalla. Con 1-2 letras en el buscador de Productos ya no dice «buscando en todas». La categoría elegida se ve en el botón «⚙️ Filtros» aunque el panel esté cerrado y cuenta como filtro activo.
**Debe comprobar:**
- [ ] Campañas → Nueva: escribir en el buscador del catálogo y pulsar Enter (o escanear con lector USB) → NO se guarda ni se cierra; solo «Guardar campaña» guarda, y una sola vez aunque se pulse rápido dos veces.
- [ ] Fechas 10-nov-2026 a 5-ene-2027: el body manda `2026-11-10` / `2027-01-05` y la tarjeta muestra «10 nov 2026 → 5 ene 2027» (probar con el navegador en zona de México).
- [ ] Precio vacío, 0, negativo o 0.004 → botón deshabilitado y el motivo dice qué juguete; con el buscador de la lista filtrando, el motivo avisa que puede estar oculto. Guardar con la vista filtrada manda TODOS los juguetes.
- [ ] Agregar un juguete que estuvo en otra campaña → llega con el precio de la campaña con fecha de fin más reciente (sin contar la que se edita) y «precio de «…»»; uno que nunca estuvo → su precio de venta.
- [ ] Buscar «lego», cancelar, abrir otra campaña y buscar «lego» otra vez → sí busca. Escribir rápido varias búsquedas → queda la última.
- [ ] Reporte: una persona con nombre `<img src=x onerror=alert(1)>` → al pulsar «Eliminar datos» el cuadro muestra el texto tal cual, sin alerta. Tras eliminar, la fila desaparece y los totales se actualizan. 100+ personas: la tabla tiene su propio scroll (y horizontal en celular).
- [ ] Doble clic en Activar / Duplicar / Eliminar → una sola petición.
- [ ] Tienda → Buscar y Productos → Buscar (personal con filtros guardados): primera vez JUGUETES; quitarla (✕) y recargar → sigue en Todas; elegir BOLSAS, ir a otra pantalla y volver → BOLSAS; una sola petición a `filtros-disponibles` al entrar a Tienda.
- [ ] Tienda: con el panel de filtros cerrado se ve «JUGUETES» en el botón «⚙️ Filtros»; con 3+ letras escritas dice «Todas las categorías (buscando)».
- [ ] Día y noche, 400 px y escritorio: Campañas (formulario, lista, reporte) y botón de filtros de Tienda.

### 2026-11-09 — Revisión profunda de campaña (front: venta, QR, tickets)
**Dónde:** `variante/venta-directa/*`, `shared/entrada-codigo-qr/*`, `shared/ticket-correo.util.ts`, `assets/escaner/escaner.html`.
**Tipo:** e2e (Playwright contra QA) · unitario para `extraerCodigo` y `htmlTicketParaCorreo`.
**Qué se corrigió:** ticket impreso con total/cambio = suma de lo que cobró el back (renglones); quitar o cambiar el cliente borra la verificación y el
código confirmado del anterior; respuesta tardía de «Buscar código» ya no repone un código viejo; aviso de Ir pagando solo si de verdad le tocaba
campaña; un solo cobro a la vez (doble clic / perfil del admin); cerrar con clic fuera/Esc la ventana «Correo sin verificar» ya no cobra; correo
escapado en «Verificar correo»; la campaña se revisa con la fecha local (pestaña abierta de un día para otro) y se vuelve a pedir al volver a la
pestaña / cada 10 min (sin venta a medias); la recarga por versión nueva ya no borra combos, cliente, código, modal, terminal ni «¿Imprimir?»;
«Guardar cliente» exige la casilla de privacidad con campaña; cámara del QR: ya no se queda encendida si se cierra mientras arranca, no abre dos y
solo acepta UUID; `extraerCodigo` corrige el apóstrofe del lector USB también dentro de la liga; correo del ticket escapa comillas y rehace el
precio tachado desde texto; `escaner.html` (zxing) ya no reinicia la cámara en cada regreso a la pestaña; `type="button"` y `aria-label` en ✕/±.
**Debe comprobar:**
- [ ] Contado con juguete de campaña y cliente recurrente: pantalla, ticket impreso (normal tachado + «Precio de campaña») y total = lo que cobró el back; si el back cobra distinto, el ticket dice lo del back y el aviso de éxito muestra «Total cobrado».
- [ ] Escanear el QR de A (se llena A), quitar a A con ✕ → sin descuento y campo de código vacío; elegir a B después → sin código de A.
- [ ] Código de A con B ya elegido → pregunta «¿Cambiarlo?»; «No» → sin descuento; «Sí» → queda A.
- [ ] Ir pagando con cliente que NO llega a la meta → no sale el aviso «no entra el descuento»; con recurrente → sí sale.
- [ ] Doble clic rápido en «Cobrar» (con y sin cliente, también «No registrar») → una sola venta.
- [ ] «Correo sin verificar»: clic fuera / Esc → no cobra; «No, solo cobrar» → cobra.
- [ ] Modal «Cliente sin registro» con campaña: «Guardar cliente» deshabilitado sin la casilla de privacidad; «No registrar y cobrar» cobra con el admin; ✕/«Cancelar» no cobra. Sin campaña, la casilla no aparece y se guarda como siempre.
- [ ] Pestaña abierta el 5-ene y usada el 6-ene (cambiar la hora del equipo): ya no se muestra la campaña ni se manda `campana`.
- [ ] Lector USB con distribución española (escribe `'`): UUID solo y liga completa → se llena el cliente.
- [ ] 📷 del código: cerrar enseguida de abrir (o salir de la pantalla) → la luz de la cámara se apaga; un código de barras frente a la cámara no se pone en el campo.
- [ ] Recarga por versión nueva: con solo un combo, con cliente elegido o con el «¿Imprimir ticket?» abierto NO recarga; con todo vacío sí.
- [ ] Correo del ticket con nombre `<img src=x onerror=alert(1)>`: se ve como texto.
- [ ] Página `/escaner.html` (visitante, iPhone sin BarcodeDetector): bloquear/desbloquear la pantalla → la cámara sigue sin reiniciarse si estaba viva.

### 2026-11-09 — Filtro Categoría (JUGUETES por defecto) en Tienda → Buscar y Productos → Buscar
**Dónde:** `variante/buscar/buscar.component.*`, `productos/producto/all/all.component.*`, `VarianteService.buscarFiltrado/adminFiltrar`, `ProductoService.adminFiltrar`.
**Debe comprobar:**
- Primera vez (sin filtros guardados ni memoria): ambas pantallas abren con **JUGUETES** elegido y solo juguetes; si no existe la categoría o la lista no carga, abren en todas.
- Escribir 3+ letras en el buscador busca en **todas** las categorías y sale el aviso «Buscando … en todas las categorías»; al borrar el texto vuelve la categoría elegida.
- Elegir otra categoría, salir y volver (memoria) y recargar la página (filtro guardado): se conserva. Dejarla vacía (todas) también se conserva mientras haya algún filtro guardado.
- «✕ Limpiar» (Tienda) y «Limpiar filtros» (Productos) dejan Todas.
- Paginación y «cargar más» respetan la categoría; los demás filtros se combinan con ella.
- Se ve igual de día y de noche, escritorio y celular (selector junto a los demás filtros).

### 2026-11-09 — Modal «Cliente sin registro»: ya no se corta arriba ni abajo (alto máximo, scroll interno, botones fijos)
**Dónde:** `variante/venta-directa/venta-directa.component.scss` (`.vd-modal-overlay`, `.vd-modal`, `.vd-modal__form`, `.vd-modal__actions`)
**Tipo:** e2e manual (varios tamaños de pantalla)
**Debe comprobar:**
- [ ] a 1360×700, 1280×560 y 400×700 el cuadro no toca el borde de arriba, el encabezado se ve, el formulario hace scroll adentro y «Cancelar / No registrar y cobrar / Guardar cliente» siempre se ven abajo
- [ ] con y sin campaña vigente (con la casilla del Aviso de privacidad), de día y de noche; los pasos «verificar correo» y «código» también caben
- [ ] clic en el fondo / ✕ se comportan igual que antes (con campaña no se cierra con clic fuera)

### 2026-11-08 — Venta directa: aviso que distingue «a mano» de «llegó a la meta», marca de versión y recarga cuando hay versión nueva
**Dónde:** `variante/venta-directa/venta-directa.component.{ts,html}` (`hayVersionNueva`, `revisarVersion`, aviso del bloque de campaña)
**Tipo:** unitario (componente con `hayVersionNueva` simulado) · e2e manual en QA
**Debe comprobar:**
- [ ] casilla «Cliente recurrente» marcada → el aviso dice «recurrente a mano (casilla marcada)»; desmarcada y con $1,000 de $1,499 → «le faltan $499 pagados…»; con lo pagado ≥ meta → «ya es recurrente (llegó a la meta)»
- [ ] con una versión nueva publicada y el carrito vacío, al volver a la pestaña (o en ≤ 10 min) Venta directa se recarga sola; con artículos en el carrito o cobrando NO se recarga y muestra «Hay una versión nueva: recarga la página…»

### 2026-11-08 — Ticket por correo con diseño (estilos en línea) y QR de «Síguenos» incrustados
**Dónde:** `shared/ticket-correo.util.ts` (`htmlTicketParaCorreo`) · `pedidos/pedidos.service.ts` (`reenviarComprobante`) · `venta-directa`, `abonos` y `cobro-pedido.base` (`notificacion.ticketHtml`) · back `EmailService.enviarTicket` (`incrustarQrRemotos`)
**Tipo:** unitario (`htmlTicketParaCorreo` con un ticket de ejemplo; `enviarTicket` con `JavaMailSender` simulado) · e2e manual en QA (correo real)
**Debe comprobar:**
- [ ] el correo del ticket se ve con tabla: artículo a la izquierda e importe a la derecha, línea verde «🎁 Precio de campaña» con el normal tachado, TOTAL grande sobre fondo verde suave, Entregó/Cambio o Método, «¡Gracias por tu compra!», garantía y «Síguenos»; sin clases CSS (todo en línea)
- [ ] los QR de Tienda / WhatsApp / Facebook / Instagram / TikTok se ven **sin** pulsar «cargar imágenes» (van dentro del correo)
- [ ] abono, liquidado, saldo pendiente, cancelación y reenvío de comprobante (Mis pedidos, Detalle, Abonos, Cobro) también salen con diseño
- [ ] el ticket que se IMPRIME (térmico) y el texto de WhatsApp quedan idénticos a antes
- [ ] si el HTML ya viene sin clases de ticket, `htmlTicketParaCorreo` lo deja igual; si falla, manda el original

### 2026-11-08 — Meta: el ticket de la venta en curso ya no cuenta para calificar (`esRecurrente`)
**Dónde:** `variante/venta-directa/venta-directa.component.{ts,html}` (`esRecurrente`, aviso «le faltan $X pagados»)
**Tipo:** unitario (componente) · e2e manual en QA
**Debe comprobar:**
- [ ] cliente con código verificado que lleva $1,000 de $1,499: el bloque dice «le faltan $499 pagados para el precio de campaña» y los juguetes NO bajan, aunque el carrito pase de $1,499
- [ ] con lo ya pagado ≥ la meta dice «ya es recurrente» y los juguetes bajan; con la casilla «Cliente recurrente» también

### 2026-11-08 — Marca de versión temporal (QR-4) y recarga automática de la página del escáner del celular
**Dónde:** `shared/version-nueva.util.ts` (`hayVersionNueva`) · `escaner-celular-pagina.component.{ts,html}` · `navbar.component.{ts,html}`
**Tipo:** unitario (`hayVersionNueva` con `fetch` simulado) · e2e manual en QA
**Debe comprobar:**
- [ ] con la página del celular abierta, se publica una versión nueva → al volver a primer plano o en ≤ 10 min la página se recarga sola y sigue conectada
- [ ] `hayVersionNueva()` devuelve false sin red, sin hash en el nombre (desarrollo) o si es la misma versión; no recarga mientras hay una foto en vista previa

### 2026-11-08 — «Escáner QR» del celular (menú aparte): QR de cliente con cámara o foto → campo «Código del cliente» de Venta directa
**Dónde:** `escaner-celular/escaner-celular-pagina.component.{ts,html}` (`modoQr`, `alLeer`, `alElegirFotoQr`) · ruta `escaner-qr` (`app-routing.module.ts`, `data: { modo: 'qr' }`) · `navbar.component.html` («Escáner QR»)
**Tipo:** unitario (componente con `ActivatedRoute` simulado y `EscanerCelularService` simulado) · e2e manual en QA con celular real
**Debe comprobar:**
- [ ] `/escaner-qr` muestra «Escáner de QR de clientes» y SOLO los botones «📸 Foto del QR» y «🖼️ Elegir de la galería» (no «Tomar foto» ni «Cámara del celular»); `/escaner-celular` queda como antes
- [ ] cámara: un QR con un UUID (solo o dentro de `…/codigo-campana/<uuid>`) se manda con `canalEnviar(uuid)`; un código de barras u otro QR se ignora con «Ese QR no es un código de cliente»
- [ ] foto del QR (cámara nativa o galería): se lee con `leerQrDeImagen` y se manda como CÓDIGO (no como foto); sin QR legible → «No encontré un QR en esa foto…»
- [ ] sin Venta directa abierta en la PC → «La computadora no tiene abierta Venta directa con una campaña vigente»; con ella abierta, el UUID llena el campo y el cliente
- [ ] los códigos de barras del «Escáner» de siempre siguen yendo al buscador (con y sin campaña)
- [ ] el menú «Escáner QR» sale con sesión, igual que «Escáner»

### 2026-11-08 — Reporte de Campañas: botón «Ver QR» por persona
**Dónde:** `campanas/campanas.component.html` (`.cp-acciones-fila`)
**Tipo:** e2e manual en QA
**Debe comprobar:**
- [ ] Campañas → Reporte → «Ver QR» abre en pestaña nueva `/codigo-campana/<uuid>` con el QR de esa persona (sin iniciar sesión); «Eliminar datos» sigue funcionando

### 2026-11-08 — Campañas: scroll propio en la tarjeta de cada campaña y en el reporte
**Dónde:** `campanas/campanas.component.scss` (`.cp-card__productos`, `.cp-tabla`)
**Tipo:** e2e manual en QA (solo estilos)
**Debe comprobar:**
- [ ] campaña con 60+ juguetes → la tarjeta de la lista no se alarga: la lista de juguetes (alto ~16rem) hace scroll adentro y el scroll de la página no se mueve
- [ ] reporte con 30+ personas → la tabla hace scroll adentro (alto ~28rem) con el encabezado fijo
- [ ] celular (≤ 900px) y escritorio, de día y de noche: se ve igual de ordenado

### 2026-11-08 — Campañas: el QR llena al cliente, modal que no se cierra, 📱 con QR, imagen del QR, ticket con descuento
**Dónde:** `variante/venta-directa` (`cobrar()`, `alHacerClicEnElFondo`, `noRegistrarYCobrar`, `alCambiarCodigo`, `buscarCodigo`, `aplicarCodigo`, `ticketQueSuma`, `articulosDelTicket`) ·
`campanas/campanas.service.ts` (`buscarPorCodigo`) · `shared/entrada-codigo-qr/*` (`leerQrDeImagen`, `esUuid`, Enter, receptor) · `shared/escaner-celular/escaner-receptor.service.ts` (`destinoDelCodigo`) ·
`escaner-celular/escaner-celular-pagina.component.ts` y `assets/escaner/escaner.html` (`qr_code`) · `campanas/codigo-publico/*` (Descargar / Compartir) · `shared/ticket.util.ts` (`articuloDeDetalle`, `subTotalNormal`, `etiqueta`)
**Tipo:** unitario (componentes y utilidades; se probaron a mano en Karma temporal el 2026-11-08 y se borraron) · e2e manual en QA
**Debe comprobar:**
- [ ] Cobrar sin cliente con campaña vigente: la ventana «¿Registrar los datos del cliente?» NO se cierra con clic fuera ni Esc; «No registrar» cobra a nombre del administrador; sin campaña, clic fuera/Esc cierra y YA NO cobra
- [ ] Modal de datos del cliente con campaña: clic en el fondo no lo cierra; la ✕ sí; «No registrar y cobrar» solo sale si se abrió desde «Cobrar»; casilla de privacidad desmarcada → se guarda el cliente pero no se crea QR
- [ ] Pegar/escribir/escanear un UUID completo → llama a `buscar-por-codigo` solo; válido con `clienteId` → selecciona al cliente (`clienteSeleccionado`) y limpia el sin registro; con `clienteSinRegistroId` → llena el modal y el id; sin ids → pide elegir al cliente y valida por correo/teléfono
- [ ] UUID de otro cliente con la venta ya con cliente → pregunta «¿Cambiarlo?»; «No» limpia el código
- [ ] Código inexistente → «Ese código no existe», precio normal
- [ ] Meta en pantalla: Contado suma todo el ticket (1000 + 1000 ≥ 1500 → recurrente); Apartado no suma el ticket de hoy
- [ ] 📱: un UUID del celular entra al campo de campaña; un código de barras sigue entrando al buscador (con y sin campo de campaña, en cualquier orden de registro); en Android con `BarcodeDetector` sin `qr_code` se usa zxing o el detector sin `qr_code` sin fallar
- [ ] Imagen del QR: PNG normal, JPEG comprimido, QR de 120 px, 2400 px y captura grande con margen → se leen; imagen sin QR → aviso (ya probado en Chrome 141 el 2026-11-08)
- [ ] Lector USB: el UUID termina con Enter → busca; con teclado en otro idioma (`'` por `-`) se corrige
- [ ] Página `/codigo-campana/:uuid`: QR 600 px margen 4; «Descargar imagen» baja un PNG con el UUID escrito; «Compartir» solo sale si el navegador lo soporta; liga con texto que no es UUID → «no trae un código válido»
- [ ] Ticket: sin descuento sale idéntico a antes; con campaña muestra el normal tachado y «Precio de campaña»; impreso tras guardar usa `renglones[]` del back; en Mis pedidos / detalle / abonos usa `precioNormal` + `conPrecioDeCampana`
- [ ] Línea de Venta directa muestra «$X c/u» con el descuento aplicado

---

### 2026-11-09 — Campañas: el catálogo para agregar va primero en pantalla angosta
**Dónde:** `campanas.component.scss` (`.cp-columnas` a 900 px o menos), título y placeholder del catálogo
**Tipo:** revisión visual · e2e manual
**Debe comprobar:**
- [ ] a 900 px o menos: arriba salen «Agregar juguetes: catálogo de productos» con su buscador y sus 12 resultados, y debajo la lista de los ya agregados (con su buscador)
- [ ] a más de 900 px: sigue en dos columnas (los agregados a la izquierda, el catálogo a la derecha)
- [ ] buscar por nombre y por código de barras en el catálogo trae el producto y «＋ Agregar» lo pasa a la lista; día y noche

---


### 2026-11-09 — Campañas: buscador en «Juguetes y su precio de campaña»
**Dónde:** `CampanasComponent.productosFiltrados` / `alEscribirEnCampana` (Catálogo → Campañas, formulario)
**Tipo:** unitario (componente con el buscador de catálogo simulado) · e2e manual en QA
**Debe comprobar:**
- [ ] escribir parte de un nombre (sin importar mayúsculas ni acentos) deja solo esos juguetes y el contador dice «Mostrando X de N»
- [ ] escribir el código de barras de un juguete que está en la campaña → aparece (se halla por el buscador del catálogo)
- [ ] código de un producto que existe pero no está en la campaña → «Ese producto está en el catálogo, pero todavía no está en la campaña»; texto que no coincide con nada → «Ningún juguete de la campaña coincide…»
- [ ] «✕ Limpiar» regresa todos; entrar a otra campaña o cancelar limpia el filtro
- [ ] cambiar el precio o quitar un juguete con el filtro puesto conserva los demás; al guardar se guardan todos los juguetes (no solo los visibles)
- [ ] Enter dentro del buscador no guarda la campaña
- [ ] el buscador de catálogo falla o responde 404 → no sale error y sigue filtrando por nombre

---


### 2026-11-09 — Reportes → «Precios calculados» y el indicador de cálculo en Actualizar producto
**Dónde:** `PreciosCalculadosComponent` (pestaña nueva de Reportes, solo administrador), `CalculoPrecioService.listar/historial`, bloque «Cálculo de precio» de `AddComponent`
**Tipo:** unitario (componentes con el servicio simulado) · e2e manual en QA
**Debe comprobar:**
- [ ] la pestaña «💲 Precios calculados» solo la ve el administrador y lista el último cálculo de cada producto (calculó, se cobra, ganancia real, costo total, fecha y quién)
- [ ] filtros por nombre y por fechas (incluye los dos extremos); «Limpiar» regresa todo; fechas al revés muestran aviso y no buscan; páginas Anterior/Siguiente
- [ ] «Ver cálculos anteriores» abre el historial del producto (del más nuevo al más viejo) y «Ocultar» lo cierra
- [ ] producto cuyo precio de venta de hoy ya no es el del cálculo → aviso ⚠️ con el precio de hoy
- [ ] sin la migración o con error del back → mensaje claro y no se rompe la pantalla
- [ ] Actualizar producto: producto sin cálculo → «Todavía no se ha calculado el precio de este producto»; con cálculo → bloque con lo calculado, aviso si el precio del formulario ya no coincide, y «Ver cálculos anteriores»; al guardar un cálculo nuevo el bloque se actualiza
- [ ] en Nuevo producto no aparece ningún bloque de cálculo
- [ ] día y noche, escritorio y celular (400 px)

---


### 2026-11-09 — Campañas: el juguete llega con el precio que ya tiene en otra campaña
**Dónde:** `CampanasComponent.agregarProducto` / `precioPrevio` (Catálogo → Campañas)
**Tipo:** unitario (componente con campañas simuladas) · e2e manual en QA
**Debe comprobar:**
- [ ] juguete A con $100 en la campaña «Reyes 2026» → agregarlo a otra campaña llega en $100 y la fila dice «precio de «Reyes 2026»»
- [ ] juguete B que nunca estuvo en una campaña → llega con su precio de venta y sin etiqueta
- [ ] si el juguete está en varias campañas, toma la de fecha de fin más reciente (y, a igual fecha, la de id mayor)
- [ ] al editar una campaña, no toma su propio precio guardado como «previo»
- [ ] «Agregar los N de esta página» mezcla bien los dos casos; el precio se puede cambiar y se guarda el que se ve
- [ ] el cuerpo que se manda al guardar solo trae `productoId` y `precio` (sin `origen`)

---


### 2026-11-09 — Calculadora de precio: comisión de la terminal, precio de campaña, costo total y guardado del cálculo
**Dónde:** `CalculadoraPrecioComponent`, `calculo-precio.ts`, `CalculoPrecioService`, `AddComponent` (`usarPrecioCalculado`, `guardarCalculoPrecio`, bloque «Último cálculo de precio»)
**Tipo:** unitario (funciones puras y componente) · e2e manual en QA
**Debe comprobar:**
- [ ] costo $115, margen 30 %, comisión 3.6 % → exacto $173.19; sin comisión → $164.29 / $165
- [ ] el selector «Comisión de tarjeta» lista las comisiones de la terminal ya dadas de alta (tarifa + IVA); si no se pueden leer, solo «Sin comisión»
- [ ] con un producto que está en la campaña vigente aparece su precio de campaña y cuánto se gana (o pérdida); en Nuevo producto y sin campaña no aparece
- [ ] casilla «Poner también el costo total real en Precio de compra»: solo sale si hay transporte u otros gastos; marcada, «Usar este precio» pone el costo total en «Precio de compra»; desmarcada, no lo toca
- [ ] «Usar este precio» + Guardar producto → se guarda el cálculo con el precio de venta que quedó (aunque se haya editado a mano) y en Actualizar aparece «Último cálculo de precio» (calculó vs. se cobra)
- [ ] «Cerrar» no cambia ni el precio ni el costo, y no guarda ningún cálculo
- [ ] si falla el guardado del cálculo (por ejemplo, sin la migración) el producto sí queda guardado y sale el aviso
- [ ] el bloque «Gasto total del viaje / Piezas que trajiste» solo hace la división y no se guarda
(Comprobado a mano con una página temporal que se borró: el evento `usar` entrega precio, costo total y el cálculo; el modal se ve bien a 1360 y 400 px.)

---


### 2026-10-28 — Cobro con tarjeta: terminal (admin) y pago en línea (cliente) con el módulo nuevo
**Dónde:** `pedidos/pago-tarjeta.service.ts` y `pedidos/models/pago-tarjeta.model.ts` (nuevos); `pedidos/mis-pedidos` (`enviarATerminalNuevo`, `aplicarEstadoTarjeta`, `startPollingTarjeta`, `cancelarTerminal`, `opcionesMesesVisibles`, `motivoSinMeses`, `puedePagarEnLinea`); `pedidos/cobro/cobro-tarjeta` (componente nuevo)
**Tipo:** unitario (componente y servicio con HttpTestingController) · e2e (Playwright contra QA, pasarela simulada)
**Debe comprobar:**
- [ ] **Terminal, admin, pedido de contado:** Cobrar → Tarjeta → «Enviar a terminal» manda `POST /v1/pagos-tarjeta` con `{pedidoId, canal:'TERMINAL', cuotas}` (nunca monto) y pregunta `GET /{id}` cada 3 s; al `APROBADO` **no** llama a `updateService` (el back ya dejó el pedido Pagado y Entregado) y solo refresca la lista
- [ ] Por los centavos del total en QA: `.00` aprueba a los ~4 s · `.01` rechaza («La tarjeta fue rechazada…») · `.02` nunca contesta (queda «Esperando respuesta…») · `.03` cancela
- [ ] **Meses:** el «Plan de pago» solo ofrece los plazos de `GET /pedido/{id}/meses`; sin meses se lee «Solo de contado: <motivo>» (artículo que no acepta, mínimo $300…)
- [ ] **Grupo** de pedidos y ambientes donde el módulo está apagado (404 en `/meses`) siguen por el camino viejo `/v1/mp` sin cambios
- [ ] 5xx al iniciar → estado «bloqueado» (no se puede reintentar a ciegas); 5 errores seguidos al preguntar → «bloqueado» con aviso; un error al preguntar **no** cuenta como rechazo
- [ ] Cerrar el diálogo con el cobro «procesando» lo cancela; `Cancelar` si el back dice que «ya se aprobó» pregunta el estado y muestra el pago aprobado
- [ ] `COBRADO_SIN_APLICAR` → mensaje «Hay que devolver el dinero al cliente (cobro #N)»
- [ ] **Cliente, pedido de contado «Pendiente»:** card con «Pagar con tarjeta» (no aparece en Apartado, Ir pagando, grupos, cancelados ni para el admin); elegir contado o meses; `.00` aprueba y la lista queda «Pagado, falta entregar»; rechazo permite «Intentar de nuevo»; cerrar con el cobro en proceso lo cancela
- [ ] Un cliente que abre el pago de un pedido ajeno recibe «no está disponible» (404 del back)
- [ ] **Venta directa** (`variante/venta-directa`) **no cambia**: sigue por `/v1/mp`
- [ ] Con un cobro del camino viejo (`/v1/mp`) todavía en la terminal, iniciar el nuevo responde 400 «…por el camino anterior»; y al revés

### 2026-10-28 — Casilla «Acepta meses sin intereses» (producto, artículo y chip en la Tienda)
**Dónde:** `shared/acepta-msi.service.ts` (nuevo), `productos/producto/add` (control `aceptaMsi`, `cargarAceptaMsi`, `guardarAceptaMsi`), `shared/alta-articulos` (campo por artículo, `msiDisponible`), `variante/update-variante` (select tri-estado), `variante/buscar` (setter de `variantes`, `msiEfectivo`, chip «MSI»)
**Tipo:** unitario (componentes y servicio con HttpTestingController) · e2e (Playwright contra QA)
**Debe comprobar:**
- [ ] Admin abre **Actualizar producto** → la casilla refleja `GET /v1/acepta-msi/producto/{id}`; la cambia y guarda → se manda `PUT` solo si cambió; en **producto nuevo** solo se manda si la marcó
- [ ] Si el `PUT` responde 409 (ambiente sin migración) → el producto SÍ se guardó y sale el aviso «El producto se guardó, pero…»
- [ ] Si el `GET` responde 404/409 → la casilla **no aparece** (en producto, en alta de artículos y en editar artículo) y nada se rompe
- [ ] Alta de artículos: «Igual al producto (sí acepta / no acepta)» por defecto = no se manda nada; «Sí acepta» / «No acepta» → se manda `PUT` al artículo **correcto** (los artículos vuelven en el mismo orden que se mandan); si falla alguno, el aviso dice cuántos
- [ ] Editar artículo: pasar de «Sí acepta» a «Igual al producto» manda `aceptaMsi: null`
- [ ] Tienda (admin): artículos que aceptan meses muestran el chip **MSI**; un usuario sin rol ADMIN no ve chips ni hace llamadas que fallen en pantalla
- [ ] Producto con casilla apagada y un artículo con «Sí acepta» → el artículo muestra MSI y los demás del producto no
- [ ] El guardado normal de producto/artículo (`/productos/save`, `/variantes/guardarConImagenes`, update) **no cambia** de contrato

---

### 2026-10-14 — Card de Tienda → Buscar: «Deshabilitado» en franja propia
**Dónde:** `variante/buscar/buscar.component.html` / `.scss` (`.vb-badge-disabled`, `.vb-card__header--con-check`, `.vb-card__header--con-baja`)
**Tipo:** unitario (componente) · e2e visual (Playwright)
**Debe comprobar:**
- [ ] Artículo deshabilitado visto por admin → hay una franja «⛔ Deshabilitado» debajo del encabezado; habilitado → no hay franja
- [ ] Con permiso `tienda/buscar:habilitar` y `tienda/buscar:eliminar`, las cajas de la casilla, el puntito de color, el precio, «Agotado», la ✕ y la franja **no se intersectan** (a 1100 y a 400 px, día y noche)
- [ ] Sin esos permisos el encabezado no deja el espacio extra a la izquierda ni a la derecha

### 2026-10-14 — Tarjeta del chat de la tienda: "Disponible" en vez de piezas, sin código de barras
**Dónde:** `chatbot/chatbot.component.html` (tarjeta `cb-card`)
**Tipo:** unitario (componente)
**Debe comprobar:**
- [ ] Producto con `stock: 3` → la tarjeta dice "✅ Disponible" y no aparece "3"
- [ ] `stock: 0` → "Agotado" y el botón 🛒 Agregar deshabilitado (como antes)
- [ ] Producto sin talla ni color y con `codigoBarras` → la tarjeta **no** pinta el código
- [ ] Agregar al carrito desde el chat sigue respetando el tope de `stock`

### 2026-10-14 — Calendario por año y mes, modo nacimiento y Mis datos (nombres, teléfono, código postal)
**Dónde:** `shared/selector-fecha` (`verMeses`, `verAnios`, `elegirAnio`, `elegirMes`, `anterior`/`siguiente`, `alEscribir`, `confirmarEscrito`, `@Input() modo`), `clietes/validaciones-cliente.ts` (`PATRON_NOMBRE`, `limpiarNombre`, `soloDigitos`, `soloTelefono`), `ClienteService.buscarCodigoPostal()`, `mis-datos` (`alEscribirTelefono`, `alEscribirCodigoPostal`, `buscarCodigoPostal`, `camposConError`, `guardarCliente`), `clientes-mostrar.getCodigoPostal()`
**Tipo:** unitario (componente y servicio con HttpTestingController) · e2e (Playwright contra QA)
**Debe comprobar:**
- [ ] Calendario normal: tocar el mes del título → 12 meses; tocar el año → lista de años con el de la vista centrado; año → meses → día escribe `aaaa-mm-dd` igual que antes; en la vista de meses ‹ › mueven un año; respeta `min`/`max` (meses y días fuera, deshabilitados)
- [ ] Modo `nacimiento` vacío → abre en años (centrado en hoy − 30); no hay botón **Hoy**; no deja días después de hoy ni antes de 1900
- [ ] Escribir `15031985` → «15/03/1985» y guarda `1985-03-15`; `31021990` → «Esa fecha no existe. Revisa el día y el mes.»; mañana → «La fecha de nacimiento no puede ser después de hoy.»
- [ ] `PATRON_NOMBRE`: acepta «María José», «De la Cruz», «O'Neil», «Ñuñez», «Müller»; rechaza «Ana1», «@na», «  » (vacío lo marca `required`)
- [ ] `soloTelefono`: «55 1234-56789» → `5512345678`; «+52 55 1234 5678» → `5512345678`; «521 55 1234 5678» → `5512345678`; «abc» → «»
- [ ] Mis datos: con el foco en un campo vacío, **un** clic en **Guardar cambios** abre el aviso (el botón no se mueve); el aviso lista los campos («Calle · Colonia»; uno solo → «Revisa este campo (está en rojo): Calle»); Referencias vacío no bloquea
- [ ] `buscarCodigoPostal`: 200 con municipio → `encontrado: true` y colonias; 200 con `error: true` o 404 → «No encontramos ese código postal…»; 502 o sin red → «No pudimos buscar el código postal en este momento…»; nunca lanza error
- [ ] Mis datos: al 5.º dígito del código postal pide una sola vez; llena Municipio; con una colonia la llena; con varias las pone en el `datalist`
- [ ] Ver cliente (admin): código postal no encontrado → ventana informativa, no error

### 2026-10-14 — Agregar stock al modelo desde el artículo, pregunta al actualizar y checks por artículo
**Dónde:** `update-variante` (`ofrecerStockAlModelo`, `actualizar`, `faltaEnElModelo`), `add.component` (Actualizar modelo → `stockDisponible`, `alCerrarAltaArticulos`), `alta-articulos` (`continuar`, `alMarcar`, `sinLlenar`, `igualAlModelo`, `guardar`)
**Tipo:** unitario (componente con HttpTestingController) · e2e (Playwright contra QA)
**Debe comprobar:**
- [ ] Editar artículo con modelo en 0 y "Actualizar stock" = 1 → 💾 no manda `guardarConImagenes`; abre la ventana con 1 escrito
- [ ] En la ventana, 0 o 1.5 → mensaje de validación y no llama al back; 10 → `PUT /v1/stock/producto/{id}/ajuste` `{ ajuste: 10 }`; el stock del artículo sigue igual y "Actualizar stock" conserva lo escrito
- [ ] Después del ajuste, 💾 manda `guardarConImagenes` con `stock = actual + 1`
- [ ] `guardarConImagenes` responde 422 → pide `GET /v1/stock/producto/{id}` y abre la ventana (no el error)
- [ ] Sin permiso (no admin, sin escritura en productos/buscar, productos/agregar ni tienda/venta) → aviso informativo, sin campo ni `PUT`
- [ ] Actualizar modelo con `articulosQueAunCaben` ≥ 1 → abre `app-alta-articulos` con título "✅ Modelo actualizado"; con 0 o si el `GET` falla → "¡Modelo actualizado!" y navega a `/productos/buscar`; "Ahora no" también navega
- [ ] Pregunta: 0, 1.5 o más que lo libre → Continuar apagado; 2 → dos formularios
- [ ] Ningún check marcado → el request lleva `color/marca/descripcion/contenidoNeto` vacíos, `palabraClaveId: null`, `listImagenes: []` y `usarImagenDelModelo` = el modelo tiene foto
- [ ] Marcar Descripción → el campo aparece con la del modelo; el request lleva el texto cambiado solo en ese artículo
- [ ] Marcar Foto sin subir, o Color vacío → Guardar apagado; con foto → `listImagenes` con 1 y `usarImagenDelModelo: false`
- [ ] 2 o 3 artículos → todos abiertos; 20 → solo el 1 abierto; pasar de 2 a 9 → el 1 y el 2 conservan lo llenado y su estado, del 3 al 9 plegados
- [ ] Plegado: el resumen dice "Talla S · Stock 1 · Cambia: Descripción" / "Igual al modelo" y "⚠️ Falta: stock" mientras no tenga stock
- [ ] "Cerrar todos" / "Abrir todos" / "Abrir solo esos" (abre solo los incompletos); el texto de abajo: "Al artículo 1…", "A los artículos 2, 5 y 7…", "…y 13 más", "A todos los artículos…"
- [ ] Plegar un artículo con categoría o foto elegida y volver a abrirlo → siguen ahí y se mandan al guardar
- [ ] e2e: `crearModelo()` (support/modelo.ts) pasa con la ventana y "Ahora no"

### 2026-10-13 — Carrito → Mis datos, grupo completo y Mis pedidos sin lo terminado
**Dónde:** `venta-variante` (`pedirCompletarRegistro`, `irAMisDatos`), `mis-datos` (`volver`, teléfono obligatorio), `detalle-productos`, `variante/buscar`, `mis-pedidos` (link y `vistaSinTerminados`), `configurar-ramo`, `favoritos`, `detalle-pedido` (`cambiarTipoDelGrupo`, `tieneDinero` del grupo), `grupo-pedido.service` (`cambiarFormaDeCobro`), `design-system.scss` (`.pk-aviso`)
**Tipo:** unitario (componente con HttpTestingController) · e2e (Playwright contra QA)
**Debe comprobar:**
- [ ] Carrito con cliente incompleto → navega a `/clientes/mis-datos?volver=/tienda/carrito`; el aviso "Completar datos" ya no va a `/mis-datos`
- [ ] `volver`: acepta `/tienda/carrito`; ignora `//sitio.com` y `https://…`; al guardar con `datosCompletos` regresa, sin `datosCompletos` se queda
- [ ] Mis datos sin teléfono → no guarda (campo en rojo)
- [ ] Detalle de un pedido unido → 🔁 manda `PUT /v1/grupos-pedido/{id}/tipo` (no `/v1/pedidos/{id}/tipo`); "De contado" deshabilitado; Apartado bloqueado si `pagadoGrupo > 0`
- [ ] Mis pedidos admin sin filtros ni texto → la petición lleva `estado=SIN_TERMINAR` y sale el aviso; con un filtro o texto no lo lleva

### 2026-10-08 — 404 de verdad (`/no-encontrada`), Home y página 404 nuevas
**Dónde:** `app-routing` (`no-encontrada`), `pagina-no-disponible` (redirección en la primera carga, `noindex`), `default.conf` (`location = /no-encontrada` con 404 y `Cache-Control … always`), `home`, `detalle-variante` (404 → "ya no está disponible" + `noindex`), `ruleta-publica`, `a.pk-btn` en `design-system.scss`
**Tipo:** e2e (Playwright) · prueba de nginx
**Debe comprobar:**
- [ ] Primera carga de una ruta inexistente → termina en `/no-encontrada` y el documento responde **404** (probado a mano con nginx local el 2026-10-08)
- [ ] Navegando dentro de la app a una ruta inexistente → misma pantalla, sin recargar
- [ ] Home y 404 de día y de noche, 1280 y 390 px: textos legibles y botón principal del color del tema (no azul)
- [ ] Ficha de artículo inexistente → "Este producto ya no está disponible." y `<meta name="robots" content="noindex">`
### 2026-10-08 — Pantallas que usan los endpoints de artículos dicen "artículo" (rama `rename/variante-a-articulo`)
**Dónde:** `update-variante`, `venta-directa`, `detalle-pedido`, `abonos`, `gestion-promociones`, `publicar-facebook`, `agregar-rifa`, `rifa-mes`, `buscar-rifa`, `boletos-rifa`, `reportes`, `dashboard`, `config-negocio`, `buscar` (avisos de admin), `detalle-variante` (independizar), `navbar`, `ayuda-pantallas.catalog.ts`
**Tipo:** e2e (textos visibles)
**Debe comprobar:**
- [ ] Editar artículo: título "Editar artículo #N", botón "💾 Actualizar artículo".
- [ ] Menú Rifas: "🎡 Rifa de artículos"; Reportes: "Top N artículos más vendidos"; Dashboard: "Artículos con 1–4 piezas".
- [ ] Tienda → Buscar (admin): dar de baja un artículo sin nombre pregunta "¿Dar de baja este artículo?"; 💲 tiene el botón "Usar el del modelo".
- [ ] Tienda → Buscar sin sesión, ficha, Favoritos y carrito siguen diciendo "producto".

### 2026-10-07 — Datos legales: de dónde sale cada campo
**Dónde:** `admin/config-negocio` (recuadro `.cn-legal-origen` y un `.cn-hint` por campo)
**Tipo:** e2e (captura día/noche, 1360 y 400 px)
**Debe comprobar:**
- [ ] Los 6 campos tienen su "De dónde" y "Se ve en"; a 400 px los textos bajan de línea sin scroll lateral

### 2026-10-07 — 🕓 Pendiente en filtros y card, 🔁 desde Pendiente, íconos ⓘ
**Dónde:** `filtros-pedidos.model.ts` (`PENDIENTE`, campo `ayuda`), `mis-pedidos` (`esPedidoEnLinea`, badge, ⓘ por bloque, `opcionesUnidosConAyuda`), `detalle-pedido` (`esPedidoEnLinea` en el form 🔁), `shared/ayuda-opciones` (nuevo), `entregas-zona` (ⓘ del título)
**Tipo:** unitario (componente) · e2e
**Debe comprobar:**
- [ ] `esPedidoEnLinea`: NORMAL/null + 'Pendiente' (cualquier mayúscula) → true; APARTADO + 'Pendiente' → false; NORMAL + 'Entregado' → false
- [ ] Filtro guardado con `PENDIENTE` se vuelve a pintar marcado al cargar
- [ ] `app-ayuda-opciones`: sin `ayuda-contextual` y sin admin → no se pinta; opciones sin `ayuda` no salen; si ninguna tiene, no hay ícono
- [ ] Popover: abre/cierra con clic, Esc y clic afuera; el clic no alterna el filtro de abajo; a 400 px cabe sin scroll lateral
- [ ] Form 🔁 de un Pendiente: "Ahora está como 🕓 Pendiente…"; el botón Normal deshabilitado dice "Para cobrarlo completo usa Cobrar en la card"

### 2026-10-07 — Agregar producto: la categoría del modelo se precarga en el artículo
**Dónde:** `variante/agregar` (`precargarDelModelo` / `quitarPrecargados` con `categoriaPrecargada`), `palabra-clave-autocomplete` (`valorInicial = null` ahora limpia el texto), `IProductoDTO.palabraClave`
**Tipo:** unitario (componente) · e2e
**Debe comprobar:**
- [ ] Modelo con `palabraClave` → `palabraClaveSeleccionada` = esa; el autocomplete muestra su nombre
- [ ] Modelo sin `palabraClave` → queda `null`
- [ ] Ya había una categoría elegida a mano → no se pisa
- [ ] ✕ del modelo (o elegir otro): se quita la precargada solo si nadie la cambió
- [ ] Autocomplete: `valorInicial` pasa de X a `null` → texto vacío; en Agregar modelo, actualizar artículo, detalle de artículo y Carga de imágenes nada cambia al elegir / limpiar
- [ ] Al guardar, `palabraClaveId` del payload = el id precargado

### 2026-10-07 — Agregar artículo con código de barras; interruptor y recuadro en Lugares / Entregas por zona
**Dónde:** `variante/agregar` (resultados y chip con `codigoBarras`), `design-system.scss` (`.pk-switch`), `lugares-entrega/gestion` (interruptor "Recoger en tienda", `.pk-wrap` con `--filtros-panel-bg`), `entregas-zona` (`.ez-wrap` igual)
**Tipo:** unitario (plantilla) · e2e (captura día/noche, 1360 y 400 px)
**Debe comprobar:**
- [ ] Resultado con `codigoBarras` → "NOMBRE · CODIGO"; sin código → solo el nombre
- [ ] `.pk-switch`: clic y tecla espacio cambian `esRecogerEnTienda`; foco visible con Tab
- [ ] Recuadro de Lugares y Entregas por zona con fondo `--filtros-panel-bg`; a 400 px sin scroll horizontal
- [ ] Botón Volver de Entregas por zona alineado con el borde izquierdo del recuadro
- [ ] Zonas de entrega: recuadro `.pk-explica` (`<details open>`) visible al entrar; `summary` lo cierra/abre; día y noche
- [ ] Interruptor "Recoger en tienda" prendido → sin Envío/Horas/Día/anillos, nota visible; el body manda esos tres en `null`
- [ ] Segunda fila de recoger en tienda → Swal con el `mensaje` del back (400)
- [ ] Zonas de entrega sin select de día; el body manda `diaEntregaSemanal: null` (al editar se borra el viejo)
- [ ] Entregas por zona: la fecha del viaje no se prellena con `fechaSugerida`
- [ ] `.pk-wrap` y `.ez-wrap` con `--card-bg` (mismo fondo que Agregar Modelo); la tabla de zonas sigue con su borde

### 2026-10-07 — HOTFIX prod: 🧩 Productos del modelo con el stock disponible real
**Dónde:** `productos/producto/all/all.component.ts` (`inicializarVariantes`), `variante.model.ts` (`IVarianteDto.habilitado`)
**Tipo:** unitario (componente con `VarianteService` y `Swal` simulados)
**Debe comprobar:**
- [ ] Modelo 3, artículos `[{stock:1,habilitado:'1'},{stock:2,habilitado:'1'}]` → no abre el formulario; Swal "No queda stock para artículos nuevos" con 3 y 3
- [ ] Artículos deshabilitados (`'0'`) o con stock 0 no cuentan
- [ ] Modelo 5, artículos con 3 → muestra "Puedes crear: 2"; cantidad 3 → "Puedes crear hasta 2"
- [ ] Fotos elegidas sin "Misma imagen para todas" → no envía y avisa
- [ ] Si `getPorProducto` falla → abre con disponible = stock del modelo (valida el back)

### 2026-10-07 — Recuadro de búsqueda y filtros con fondo, configurable desde Personalización
**Dónde:** `styles.scss` (regla `[class*="-header__content"]` sin `vb-`/`pl-`; tokens `--filtros-panel-bg` y `--filtro-bg` en día y noche), `variante/buscar/buscar.component.scss` y `.html` (`vb-header__content`, pills, subtítulo sin `text-white-50`), `productos/producto/all/all.component.scss` y `.html` (lo mismo con `pl-`), `tema-admin/models/presets-diseno.ts` (los 5 diseños traen las 2 claves)
**Tipo:** e2e (captura de día y de noche, 1360 y 400 px) · unitario (presets)
**Debe comprobar:**
- [ ] Tienda y Catálogo → Modelos, de día: `getComputedStyle(.vb-header__content).backgroundColor` = `rgba(255, 255, 255, 0.7)`; de noche `rgb(28, 30, 44)` (con los valores de fábrica)
- [ ] Créditos / Abonos, Clientes, Reportes, Gastos: su `*-header__content` sigue `transparent` (no cambió)
- [ ] El subtítulo de Tienda ("Todos nuestros productos") y de Modelos ("Catálogo de productos") tiene color `--app-text-muted`, no blanco
- [ ] Casillas, fechas, `$ mín` / `$ máx` y "✕ Limpiar filtros" con `--filtro-bg`; Talla / Color / Marca con `--input-bg` (regla global de selects)
- [ ] Cambiar `filtros-panel-bg` en Personalización (inline en `body`) cambia el recuadro sin recargar
- [ ] Cada uno de los 5 `PRESETS_DISENO` tiene `filtros-panel-bg` y `filtro-bg` en `claro` y `oscuro`; los 3 de paleta: de día = `sb-body-bg`, de noche = `form-section-bg` de su paleta
- [ ] A 400 px el recuadro no provoca scroll horizontal (`scrollWidth` = ancho de la ventana)

### 2026-10-07 — Encabezados de seguridad en el nginx de la tienda
**Dónde:** `default.conf` (las dos `location`: archivos y `/`)
**Tipo:** e2e contra QA (o `curl -sI`)
**Debe comprobar:**
- [ ] `/`, una ruta de Angular (`/tienda/buscar`) y un `.js` responden 200 y traen `X-Frame-Options: SAMEORIGIN`, `Content-Security-Policy: frame-ancestors 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`, `Strict-Transport-Security: max-age=31536000`
- [ ] `Server: nginx` sin versión
- [ ] Los `.js` siguen con `Cache-Control: public, max-age=31536000, immutable` y `/` con `no-cache`
- [ ] Escanear código de barras (cámara) y "📡 Usar mi ubicación" siguen pidiendo permiso y funcionan
- [ ] Una página de otro dominio con `<iframe src="https://qa.shop…">` no la muestra

### 2026-10-07 — Datos legales: pie de página, Términos, Aviso de privacidad y Configuración
**Dónde:** `legal/datos-legales.service.ts`, `AppComponent` (pie), `TerminosComponent`, `PrivacidadComponent`, `ConfigNegocioComponent` (`guardarDatosLegales`), `loading.interceptor.ts`
**Tipo:** unitario (servicio y componentes con HttpTestingController) · e2e
**Debe comprobar:**
- [ ] Una sola petición a `/v1/datos-legales` por carga de la app (shareReplay) y sin spinner global
- [ ] El back falla → pie y páginas legales muestran `contacto@novedades-jade.com.mx`, sin error en pantalla
- [ ] Pie: con nombre, domicilio, teléfono y correo los muestra; sin domicilio no pinta esa parte; teléfono `5512345678` → "Tel. 55 1234 5678" y `href="tel:+525512345678"`
- [ ] Configuración → Datos legales: carga lo guardado; "⚠️ Falta: …" con lo que falte; RFC inválido → mensaje y no envía; 400 del back → Swal con el `mensaje`
- [ ] Términos: muestran 90 días, 5 días hábiles, Apartado, Ir pagando sin intereses (CAT 0%), PROFECO
- [ ] Aviso de privacidad: responsable, finalidades separadas, OVHcloud/Google/OpenAI/Mercado Pago, plazos ARCO 5 + 15 días hábiles

### 2026-10-07 — Registro: aviso corto y casilla de Términos
**Dónde:** `AddUsuariosComponent` (`aceptoTerminos`, `darAltaUser`)
**Tipo:** unitario (componente)
**Debe comprobar:**
- [ ] Sin marcar Términos → botón Registrarse deshabilitado y mensaje al tocar la casilla
- [ ] Con las dos casillas → manda `aceptoPrivacidad: true` y `aceptoTerminos: true`
- [ ] "Actualizar usuario" (admin) no pide ninguna de las dos

### 2026-10-07 — Ir pagando / Apartado: precio de contado y sin intereses, y ticket
**Dónde:** `VentaDirectaComponent` (`.vd-nota-legal`), `VentaVarianteComponent` (`.venta-nota-legal`), `shared/ticket.util.ts` (`fijarDatosNegocioTicket`, `encabezadoNegocio`, `filaSinIntereses`)
**Tipo:** unitario
**Debe comprobar:**
- [ ] Ir pagando con total $350 → "Precio de contado $350.00 · Total a pagar $350.00 (CAT 0%)"
- [ ] Apartado → "Se paga completo ($350.00) al recogerlo"; Contado → ninguna nota
- [ ] `generarHtmlTicket` con datos del negocio → los imprime arriba, escapando `<` y `&`; sin datos → ticket igual que antes
- [ ] Ticket de abono y de liquidado → "Abonos sin intereses (CAT 0%)"; de venta de contado → no
- [ ] Todos los tickets → "Garantía de 90 días desde que lo recibes"

### 2026-10-07 — SEO: título por artículo, datos de producto, noindex y sitemap
**Dónde:** `shared/seo/seo.service.ts`, `DetalleVarianteComponent.seleccionar()`, `PaginaNoDisponibleComponent`, `src/sitemap.xml`, `src/robots.txt`, `index.html`
**Tipo:** unitario · e2e
**Debe comprobar:**
- [ ] Detalle de un artículo → `document.title` = "<nombre talla color> — Novedades Jade" y un `<script type="application/ld+json">` con `@type: Product`, precio en MXN y `InStock`/`OutOfStock`
- [ ] Cambiar de artículo en el detalle → hay un solo script JSON-LD (no se acumulan)
- [ ] Salir del detalle → título y descripción vuelven a los de index.html y se quita el JSON-LD
- [ ] Ruta inexistente → `<meta name="robots" content="noindex">`; al salir vuelve a `index, follow`
- [ ] Fotos de la tienda y de Favoritos con `alt` = nombre del artículo (no "Imagen variante")

### 2026-10-07 — Card de pedido: Pagado / Falta pagar y Entregado / Falta entregar, 📦 Entregar y ↺
**Dónde:** `pedidos/entrega/entrega.ts` (`etiquetaPago`, `etiquetaEntrega`, `preguntarSiSeLoLlevo`, `preguntarYEntregar`), `MisPedidosComponent` (`pagoDeCard`, `entregadoDeCard`, `puedeEntregar`, `entregar`, `regresarEntrega`), `PedidosService.entregar/regresarEntrega`
**Tipo:** unitario (funciones y componente con HttpTestingController) · e2e
**Debe comprobar:**
- [ ] Contado cobrado + entregado → "✅ Pagado" verde y "🤝 Entregado" verde; Apartado abierto → "Falta pagar" rojo y "Falta entregar" rojo
- [ ] Cancelado → solo "Cancelado", sin etiqueta de entrega ni botón 📦
- [ ] Grupo: usa `grupo.entregadoGrupo`, no el `entregado` del titular
- [ ] 📦 Entregar sale solo con la acción `entregar`, si falta entregar y (pagado o Ir pagando); ↺ solo con `regresar-entrega` y entregado
- [ ] 📦 → `POST /v1/pedidos/{id}/entrega`; 400 → Swal con el `mensaje` del back; 200 → la card se recarga en Entregado
- [ ] ↺ pide confirmación y manda `DELETE`; "Cancelar" en la confirmación no llama al back
- [ ] `preguntarSiSeLoLlevo`: "Sí" → true; "Todavía no" o cerrar con Esc → false (queda Falta entregar con 📦 en la card); clic fuera no la cierra

### 2026-10-07 — "¿Ya se lo llevó?" al terminar de pagar o al vender
**Dónde:** `DetallePedidoComponent` (liquidar abono), `GrupoPedidoComponent` (grupo pagado), `AbonosComponent` (Créditos / Abonos), `MisPedidosComponent` (`alCobrarCredito`, `confirmarCobro`, `confirmarCobroGrupo`), `VentaDirectaComponent` (manda `entregado`), `VentaVarianteComponent` (Ir pagando)
**Tipo:** unitario (componente) · e2e
**Debe comprobar:**
- [ ] Abono que liquida un Apartado → pregunta; "Sí" → `POST …/entrega`; "Todavía no" → no llama
- [ ] Abono que **no** liquida → no pregunta
- [ ] Liquidar un pedido que ya está entregado (`detalle.entregado === true`) → no pregunta
- [ ] Cobro de contado desde la card → pregunta y la card se **recarga** (ya no desaparece de la lista)
- [ ] Grupo pagado completo → pregunta una vez y entrega a todos
- [ ] Venta directa contado: pregunta **antes** de guardar y manda `entregado: true|false`; Apartado no pregunta
- [ ] Venta Ir pagando (venta por artículo) → pregunta después de crear el pedido

### 2026-10-07 — ⚙️ Filtros de Mis pedidos: bloque Pago y bloque Entrega
**Dónde:** `filtros-pedidos.model.ts` (`OPCIONES_ESTADO_PAGO`, `OPCIONES_ESTADO_ENTREGA`, `ESTADOS_ANTERIORES`), `MisPedidosComponent` (panel de filtros, carga de filtros guardados)
**Tipo:** unitario
**Debe comprobar:**
- [ ] Marcar "Pagado" + "Falta entregar" → `estado=PAGADO&estado=FALTA_ENTREGAR`
- [ ] Filtro guardado viejo con `PENDIENTE` o `POR_COBRAR` → se carga como "Falta pagar" (una sola vez, sin duplicar)
- [ ] Cada opción se esconde sin su acción (`filtro-por-cobrar`, `filtro-pagados`, `filtro-cancelados`, `filtro-pendientes`, `filtro-entregados`)

### 2026-10-07 — Agregar artículo: stock total del modelo bloqueado + agregar / quitar stock
**Dónde:** `AgregarComponent` de artículo (`ajusteStockModelo`, `stockModeloQuedaria`, `disponibleConAjuste`, `ajusteInvalido`, `puedeAjustarStockModelo`)
**Tipo:** unitario (componente)
**Debe comprobar:**
- [ ] Modelo 10, repartido 10, ajuste +3 → "Repartido: 10 · Libre: 3 · El modelo quedaría en 13"; artículo con 3 se deja guardar
- [ ] Ajuste −3 con modelo 10 y repartido 8 → "No se puede dejar el modelo en 7: ya tiene 8 repartidos." y Guardar no envía
- [ ] Sin permiso de editar modelos → el campo de ajuste no sale (solo se ve el stock bloqueado)
- [ ] El ajuste viaja **solo** en el primer detalle (`ajusteStockModelo`) y después de guardar se recarga el stock del modelo
- [ ] El campo "Stock total del modelo" no se puede editar

### 2026-10-07 — Homologación de pantallas: ancho, encabezados, selects, tablas y "Volver"
**Dónde:** `styles.scss` (regla de encabezados por token, `--form-ancho`, `--lista-ancho`, `select` global), `design-system.scss` (`.pk-tabla`), Clientes, Palabras clave (tablas), Gastos, Cambiar contraseña, `app-boton-volver` en todas las pantallas
**Tipo:** e2e (captura de día y de noche)
**Debe comprobar:**
- [ ] Formularios (Agregar modelo, Nuevo producto, Carga rápida, Lugares, Entregas por zona, Cinta, Hashtags, Configuración, Diagnóstico, Reconciliación, Caché, Agregar mi compra, Mi perfil, Mis datos, Cambiar contraseña, Publicar en redes) miden 820px y quedan centrados
- [ ] Encabezado de cada card con el color de **Personalización** (`--card-header-bg`), sin "un div dentro de otro div"
- [ ] Las etiquetas y botones dentro del encabezado conservan su color
- [ ] Clientes y Palabras clave: tabla diseño A de día y colores Jade oscuros de noche
- [ ] Todos los selects iguales (alto, borde, flecha) de día y de noche
- [ ] Todos los botones de regresar dicen "Volver"; Cambiar contraseña no lo tiene y el formulario queda arriba
- [ ] Gastos sin permiso de agregar → no dice "agrega uno"

### 2026-10-06 — HOTFIX prod: Mis datos se quedaba con el spinner encima
**Dónde:** `MisDatosComponent.cargarCliente()` / `aFechaIso()` y `SelectorFechaComponent.writeValue()`
**Tipo:** unitario (componente)
**Contexto:** Mis datos le pasaba un `Date` al campo de fecha, que solo entiende texto `yyyy-MM-dd`; el campo tronaba (`iso.split is not a function`) en cada ciclo y el spinner global nunca se quitaba.
**Debe comprobar:**
- [ ] El back manda `fechaNacimiento: "1990-05-12"` → el campo muestra "12 de mayo de 1990" y el spinner se quita
- [ ] `fechaNacimiento: null` → campo vacío, sin error
- [ ] `writeValue(new Date(1990, 4, 12))` → `valor = "1990-05-12"`; `writeValue(new Date("x"))` → `valor = ""`
- [ ] Guardar sin tocar la fecha → manda la misma fecha (no un día antes)


### 2026-10-06 — Cada bloque de ⚙️ Filtros de Mis pedidos pide su acción de Gestión de roles
**Dónde:** `MisPedidosComponent.puedeFiltro()`, `algunaVisible()`, `puedeVerOpcion()`, `aplicarFiltrosGuardados()` · `models/filtros-pedidos.model.ts` (campo `accion` de cada opción) · plantilla del panel
**Tipo:** unitario del componente (`AuthService.tieneAccion` simulado) + e2e con un rol recortado
**Debe comprobar:**
- [ ] Con todas las acciones: salen los 8 bloques y todas sus opciones (igual que antes).
- [ ] Sin `filtro-dinero`: no sale el bloque Dinero; los demás sí.
- [ ] Sin `filtro-pendientes`: en Estado no sale ⏳ Pendiente, las otras 4 sí.
- [ ] Sin ninguna de las 5 de Estado: no sale el bloque ni su título.
- [ ] Sin `filtro-registrado` pero con `filtro-total`: sale solo el rango de montos.
- [ ] Filtros guardados con `dinero: ['CON_SALDO']`, `lugarEntregaId: 3`, `soloRamos: true`, `totalDesde: 100` y sin esas acciones → se cargan vacíos (null / false / []); con las acciones → se cargan tal cual.
- [ ] `entrega: 'HOY'` guardado sin `filtro-fecha-entrega` → `null`.
- [ ] El orden (Ordenar) no depende de ninguna acción.
- [ ] Ayuda "?" de `pedidos/mis-pedidos` y `abonos`: textos nuevos (`ayuda-pantallas.catalog.ts`).

### 2026-10-06 — Cobro a crédito desde la card de Mis pedidos (rama `feature/cobro-desde-card`)
**Dónde:** `pedidos/cobro/` (`FormularioCobroBase`, `CobroPedidoBase`, `CobroGrupoBase`, `LiquidarApartadoComponent`, `DarAbonoComponent`, `LiquidarGrupoComponent`, `AbonarGrupoComponent`, `CampoPagoComponent`) · `MisPedidosComponent.formaCobroCredito()`, `textoBotonCobro()`, `puedeCobrarCard()`, `cobrarAdmin()`
**Tipo:** unitario de cada formulario (servicios simulados) + componente de la lista + e2e
**Debe comprobar:**
- [ ] Botón de la card: Apartado suelto → "Liquidar"; Ir pagando suelto → "Dar abono"; Apartados unidos → "Liquidar"; Ir pagando unidos → "Abonar al grupo"; contado (suelto o unido) → "Cobrar" y abre el diálogo de siempre.
- [ ] Un miembro de grupo abierto por su número cobra contra el grupo (no como pedido suelto).
- [ ] Contado pide la acción `cobrar`; crédito pide `abonar`. Sin la acción, no sale el botón.
- [ ] Liquidar Apartado: monto = saldo del detalle y no se puede escribir; manda `POST /v1/abonos/{id}` con ese monto.
- [ ] Dar abono: monto 0 al abrir; 600 con saldo 500 → aviso "Es más de lo que se debe" y botón apagado; "Liquidar todo" pone 500.
- [ ] Efectivo con monto recibido 200 y monto 100 → cambio $100 y `montoDado: 200` en el request; recibido 50 → aviso y no deja guardar. Transferencia → no manda `montoDado`.
- [ ] Ramo urgente: si `revalidar-antes-de-pagar` dice `cargoRecienAplicado`, no cobra, avisa el total nuevo y recarga el saldo. Si esa llamada falla, cobra igual.
- [ ] Con correo del cliente y la casilla marcada → manda `notificacion.ticketHtml`. Sin correo → al terminar pregunta a qué correo.
- [ ] Liquidar grupo: monto = `saldoGrupo` fresco (leído de `/por-pedido`), fijo; manda `POST /v1/grupos-pedido/{grupoId}/abonos`.
- [ ] Abonar al grupo: monto libre hasta `saldoGrupo`; el resumen dice "Pagado del grupo" y "Falta".
- [ ] Grupo ya deshecho al abrir → "Este pedido ya no está unido" y se cierra.
- [ ] Al cobrar, la lista se vuelve a pedir en la misma página (`buscarPedidoAdmin(false)`).
- [ ] "¿Dejó solo una parte?" en Liquidar abre el detalle del pedido.
- [ ] A 360 px el formulario cabe sin mover la página de lado y queda encima del chat flotante (z-index 12000) y debajo de los avisos.

### 2026-10-06 — Detalle del pedido en celular
**Dónde:** `detalle-pedido.component.scss` (`@media (max-width: 575px)`), `DetallePedidoComponent.abrirBuscadorArticulo()`, `grupo-pedido.component.scss` (`.gp__tabla--miembros`)
**Tipo:** e2e (Playwright con viewport 320 y 360) + unitario para el scroll
**Debe comprobar:**
- [ ] A 320 y 360 px, `document.documentElement.scrollWidth` = ancho de la ventana en el detalle, con el formulario de abono, el de forma de cobro y el buscador abiertos.
- [ ] Tabla del grupo a 360 px: se ven número, cliente, estado y total de cada pedido sin deslizar de lado (sin encabezado de tabla).
- [ ] Resultado del buscador a 360 px: el nombre completo se ve (no "B."); precio, "Otro precio" y "Elegir" quedan abajo de los datos sin encimarse.
- [ ] Al tocar "➕ Agregar artículo" o "⇄", el campo del buscador queda en pantalla y con el cursor puesto.
- [ ] A 1280 px el detalle y la tabla del grupo se ven igual que antes (tabla con encabezado).

### 2026-10-06 — Card de un pedido unido muestra el estado del grupo
**Dónde:** `MisPedidosComponent.estadoBadge()` y `esperaEntrega()` (vía `textoEntrega()` / `diasAtraso()`)
**Tipo:** unitario del componente
**Debe comprobar:**
- [ ] Titular de grupo de Ir pagando con `saldoGrupo` 100 y estado propio `PAGADO` → "Por cobrar".
- [ ] Mismo grupo con `saldoGrupo` 0 → "Pagado". Grupo de contado con saldo → "Pendiente"; sin saldo → "Entregado".
- [ ] `totalGrupo` 0 (todos cancelados) → "Cancelado".
- [ ] Card de un miembro abierto por número (`esTitular=false`) → usa su propio estado, como antes.
- [ ] `textoEntrega()` del titular pagado con `saldoGrupo` > 0 y fecha → devuelve el texto; con `saldoGrupo` 0 → `null`.
- [ ] Pedido sin grupo → mismo resultado que antes en los 5 estados.

### 2026-10-06 — Buscador de Mis pedidos: flechas/Tab no vuelven a buscar
**Dónde:** `MisPedidosComponent.prepararBusquedaAdmin()` / `ultimoTextoAdmin`
**Tipo:** unitario con `fakeAsync`
**Debe comprobar:**
- [ ] Escribir "maria", esperar 400 ms → 1 llamada a `buscarPedidosAdmin`.
- [ ] Estando en la página 2, un keyup sin cambiar el texto → 0 llamadas nuevas y `page` sigue en 1 (página 2).
- [ ] Cambiar a "marian" → 1 llamada nueva con página 0.
- [ ] `abrirOtroPedido(905)` y luego escribir el mismo texto que había antes → sí busca (el último texto ya era "905").

### 2026-10-06 — Datos del cliente escapados en los avisos
**Dónde:** `MisPedidosComponent.escaparHtml()` (modal Entrega, Reenviar ticket) · `escaparHtml()` en `detalle-pedido.component.ts`
**Tipo:** unitario
**Debe comprobar:**
- [ ] `Ana "La Güera" López` → `Ana &quot;La Güera&quot; López`, y en el modal el input muestra el texto completo.
- [ ] `<img src=x onerror=alert(1)>` → se ve como texto, no se crea ningún `<img>` dentro del aviso.
- [ ] `null` / `undefined` → `''`.

### 2026-10-06 — Botón "−" manda la línea exacta
**Dónde:** `PedidosService.eliminarDetalle(pedidoId, productoId, detalleId?, cantidad)` · `DetallePedidoComponent.reducirCantidad()`
**Tipo:** unitario del servicio (HttpTestingController) + componente
**Debe comprobar:**
- [ ] Con `detalleId` 11 → URL `.../detalle/{productoId}?cantidad=1&detalleId=11`.
- [ ] Sin `detalleId` → URL sin `detalleId` (como antes).
- [ ] `reducirCantidad(item)` manda `item.id` como `detalleId`.

### 2026-10-06 — ⇄ con varias piezas pregunta cuántas (R10)
**Dónde:** `DetallePedidoComponent.elegirArticulo()` / `guardarArticulo()` / `reintentarCambio()`
**Tipo:** unitario del componente (Swal simulado) + e2e
**Debe comprobar:**
- [ ] Línea con 1 pieza → no pregunta; manda `cantidad: 1`.
- [ ] Línea con 3 piezas → pregunta; el validador rechaza 0, 4 y 1.5; con 2 manda `cantidad: 2`.
- [ ] Línea de promoción con 2 piezas → no pregunta; manda `cantidad: 2`.
- [ ] Cancelar la pregunta → no hay llamada al back.
- [ ] Respuesta 409 (combo) → `reintentarCambio` manda la misma `cantidad` elegida y el `modo`.
- [ ] Mensaje de éxito "Se cambiaron 1 pieza(s); quedan 2 del artículo de antes." solo cuando quedan piezas.

---

### 2026-11-09 — Aviso de privacidad y Términos con la campaña de Reyes
**Dónde:** `privacidad.component.html`, `terminos.component.html` (rutas públicas `/privacidad` y `/termConditions`)
**Tipo:** revisión de texto · e2e manual
**Debe comprobar:**
- [ ] `/privacidad` muestra la sección «Campaña de temporada (Día de Reyes 2026–2027)», los dos puntos nuevos en «Qué datos recabamos» y «Para lo que tú decides», y el párrafo en «Cuánto tiempo los conservamos»; fecha al pie «9 de noviembre de 2026»
- [ ] `/termConditions` muestra la sección de la campaña y su liga «Aviso de privacidad» abre `/privacidad`
- [ ] los dos textos se leen bien de día y de noche y en celular, y siguen abriendo sin iniciar sesión
- [ ] el contenido coincide con lo que hace el sistema (lo pagado, canceladas y devueltas se descuentan, apartados, «Ir pagando» sin precio especial)

---

### 2026-11-09 — Reportes → «Precios calculados» y el indicador de cálculo en Actualizar producto
**Dónde:** `PreciosCalculadosComponent` (pestaña nueva de Reportes, solo administrador), `CalculoPrecioService.listar/historial`, bloque «Cálculo de precio» de `AddComponent`
**Tipo:** unitario (componentes con el servicio simulado) · e2e manual en QA
**Debe comprobar:**
- [ ] la pestaña «💲 Precios calculados» solo la ve el administrador y lista el último cálculo de cada producto (calculó, se cobra, ganancia real, costo total, fecha y quién)
- [ ] filtros por nombre y por fechas (incluye los dos extremos); «Limpiar» regresa todo; fechas al revés muestran aviso y no buscan; páginas Anterior/Siguiente
- [ ] «Ver cálculos anteriores» abre el historial del producto (del más nuevo al más viejo) y «Ocultar» lo cierra
- [ ] producto cuyo precio de venta de hoy ya no es el del cálculo → aviso ⚠️ con el precio de hoy
- [ ] sin la migración o con error del back → mensaje claro y no se rompe la pantalla
- [ ] Actualizar producto: producto sin cálculo → «Todavía no se ha calculado el precio de este producto»; con cálculo → bloque con lo calculado, aviso si el precio del formulario ya no coincide, y «Ver cálculos anteriores»; al guardar un cálculo nuevo el bloque se actualiza
- [ ] en Nuevo producto no aparece ningún bloque de cálculo
- [ ] día y noche, escritorio y celular (400 px)

---

### 2026-11-09 — Calculadora de precio: comisión de la terminal, costo total y guardado del cálculo
**Dónde:** `CalculadoraPrecioComponent`, `calculo-precio.ts`, `CalculoPrecioService`, `AddComponent` (`usarPrecioCalculado`, `guardarCalculoPrecio`, bloque «Último cálculo de precio»)
**Tipo:** unitario (funciones puras y componente) · e2e manual en QA
**Debe comprobar:**
- [ ] costo $115, margen 30 %, comisión 3.6 % → exacto $173.19; sin comisión → $164.29 / $165
- [ ] el selector «Comisión de tarjeta» lista las comisiones de la terminal ya dadas de alta (tarifa + IVA); si no se pueden leer, solo «Sin comisión»
- [ ] casilla «Poner también el costo total real en Precio de compra»: solo sale si hay transporte u otros gastos; marcada, «Usar este precio» pone el costo total en «Precio de compra»; desmarcada, no lo toca
- [ ] «Usar este precio» + Guardar producto → se guarda el cálculo con el precio de venta que quedó (aunque se haya editado a mano) y en Actualizar aparece «Último cálculo de precio» (calculó vs. se cobra)
- [ ] «Cerrar» no cambia ni el precio ni el costo, y no guarda ningún cálculo
- [ ] si falla el guardado del cálculo (por ejemplo, sin la migración) el producto sí queda guardado y sale el aviso
- [ ] el bloque «Gasto total del viaje / Piezas que trajiste» solo hace la división y no se guarda
(Comprobado a mano con una página temporal que se borró: el evento `usar` entrega precio, costo total y el cálculo; el modal se ve bien a 1360 y 400 px.)

---


## Tests existentes que quedaron viejos

| Test | Desde | Por qué falla |
|---|---|---|
| `e2e/tests/login.spec.ts`, `e2e/tests/modelo.spec.ts` | 2026-10-08 (rama `rename/variante-a-articulo`) | Buscan el buscador de Modelos por `'Buscar nombre o código…'`; en la rama dice `'Buscar modelo por nombre o código…'`. |
| `e2e/support/articulo.ts` → `crearArticulo()` (lo usa `descuento.spec.ts`) | 2026-10-08 (rama `rename/variante-a-articulo`) | Busca el botón `/Guardar producto/`; en la rama dice "💾 Guardar artículo". **Ojo:** el workflow de e2e corre solo después del deploy de QA, así que cuando la rama llegue a `qa` estas 3 pruebas van a salir en rojo hasta que se ajusten. |

## 2026-10-28 · Pagar con tarjeta al generar el pedido
- Cliente (no admin): carrito → Generar pedido → Confirmar → ventana «¿Quieres pagar ahora con tarjeta?». «No» deja el pedido Pendiente y vuelve a la tienda; «Pagar ahora» abre el cobro (contado/meses) y al terminar lleva a Mis pedidos. Admin: no sale la ventana.

## 2026-10-29 · Venta directa con tarjeta por el módulo nuevo
- Admin: Venta directa → forma de pago tarjeta → Cobrar: se abre «Cobrar con la terminal» (meses solo si el pedido cumple). Total .00 aprueba (ticket, venta pagada y entregada); .01 rechaza; .02 no contesta; .03 cancela. Tras rechazo/cancelación: Intentar de nuevo / Cancelar la venta (regresa stock) / Dejarla pendiente (queda en Mis pedidos). Efectivo, Apartado e Ir pagando: igual que antes.

## 2026-10-29 · Pago en línea con Mercado Pago (Checkout Pro)
- Cliente: Generar pedido → Pagar ahora → llega a Mercado Pago (prueba), paga con tarjeta de prueba → regresa a «Confirmando tu pago…» → «¡Pago aprobado!». Tarjeta rechazada → «No se pudo cobrar». Cerrar la pestaña de pago y volver → el pedido sigue Pendiente. Entrar a `pedidos/pago-resultado` sin parámetros o con un id ajeno → «No encontramos ese pago». Con la pasarela simulada el flujo es el de siempre.

## 2026-11-01 · Revisión de ventas (pestaña nueva en Reportes)
- Admin: Reportes → «🔎 Revisión» (si no aparece: correr `migration_accion_reporte_revision.sql` en la base y volver a iniciar sesión). Debe cargar sola al abrir la pestaña y mostrar «Todo en orden» o «N cosa(s) por revisar».
- Lo grave sale abierto con sus casos; lo que está bien sale en «Sin problemas». Cambiar «Desde/Hasta» y pulsar «Revisar» recalcula; fechas al revés → mensaje de error.
- Caso conocido para ver una alerta real en QA: «Great Jeans talla 14 AZUL MARINO» (artículo con stock y modelo en 0) debe salir en «Se ve con stock en la tienda pero el pedido lo rechaza».
- Un empleado (sin la acción) NO debe ver la pestaña; llamar el endpoint sin ser admin → 403.
- Noche y día: leerse bien, sin colores fijos; celular: sin scroll horizontal.

## 2026-11-01 · Gráficas del Dashboard
- Admin: Dashboard → debajo de las tarjetas deben salir «Cómo te pagan» y «Ventas, gastos y ganancia — últimos 12 meses». Con ventas: dona con colores del diseño y la tabla al lado (Forma de pago, Ventas, Total, %, Comisión); con tarjeta, la comisión sale en pesos; la fila Total coincide con «Ventas del mes» de la tarjeta de arriba cuando el periodo es «Este mes».
- Cambiar «Este mes / Mes anterior / 90 días» redibuja la dona y la tabla. Sin ventas en el periodo: mensaje «No hubo ventas …» (no gráfica vacía).
- Mes a mes: 12 barras de ventas y gastos + línea de ganancia neta; el mes actual coincide con las tarjetas «Ventas del mes», «Gastos mes» y «Ganancia neta». Mes sin movimiento = barra en cero (no hueco).
- Noche y día: textos y colores se leen bien; celular: tabla con scroll horizontal dentro de su caja, sin scroll horizontal de toda la página.
- Una venta «Devuelta» NO debe sumar en ninguna de las dos.

## 2026-11-01 · Más paneles del Dashboard (por cobrar, mercancía parada, pedidos)
- Admin: Dashboard → después de las dos gráficas anteriores deben salir «Lo que te deben, por antigüedad», «Mercancía que no se mueve» y «En qué punto están los pedidos».
- Por cobrar: el total que dice arriba a la derecha coincide con la tarjeta «Por cobrar»; las 3 barras suman ese total; la tabla «A quién cobrarle primero» va del más viejo al más nuevo y los días salen en verde (≤7), ámbar (≤30) o rojo.
- Mercancía parada: cambiar 30/60/90 días recarga; un artículo vendido hace poco NO debe salir; uno recién dado de alta (menos de esos días) NO debe salir; pasar el mouse/dedo sobre una barra dice cuántas piezas, a cuánto y hace cuántos días no se vende (o «Nunca se ha vendido»).
- Pedidos: salen las 6 categorías; «Pagado, falta entregar» y los «atrasados» deben coincidir con lo que se ve en Mis pedidos. ⚠️ Si salen muchos «falta entregar»/«atrasados» de pedidos viejos que ya se entregaron, son pedidos anteriores a la columna `entregado` (ver README de `graficasventas`).
- Noche y día; celular (las tablas con scroll dentro de su caja, sin scroll horizontal de toda la página).

## 2026-11-02 · Paneles para conocer el negocio (cuándo se vende, clientes, zonas)
- Admin: Dashboard → al final deben salir «Cuándo se vende», «Quién te compra» y «A dónde van los pedidos».
- Cuándo se vende: mapa con 7 filas (Lun–Dom) y columnas de hora; los cuadros más oscuros son donde más se vendió; el número del cuadro es cuántas ventas; pasar el mouse/dedo dice «Lunes a las 10 a. m.: 2 venta(s), $300». «El día que más vendes» y «la hora que más vendes» deben coincidir con lo que se ve oscuro. Cambiar 30/90/180 días recarga. En celular el mapa se desplaza dentro de su caja (sin scroll de toda la página). El número debe leerse también en los cuadros más oscuros, de día y de noche.
- Quién te compra: «clientes compraron» no cuenta ventas sin cliente ni las de mostrador (si vendes sin cliente, esa venta NO suma aquí); un cliente que compra por primera vez este mes sale en «Nuevos» y el mes siguiente en «Recurrentes». Los totales de la tabla «Los que más compraron» deben coincidir con lo que ves en Reportes → Por cliente.
- Entregas: la suma de pedidos coincide con Mis pedidos del periodo sin contar cancelados; «Recoger en tienda» sale con otro color.
- Una venta/pedido cancelado o devuelto NO debe sumar en ninguno.

## Dashboard: comparativo del mes y ganancia por producto (2026-11-02)
- Admin: Dashboard → debe salir «Este mes contra el mes anterior» y «Qué productos dejan más ganancia».
- Comparativo: si hoy es día N, las dos columnas dicen «1 al N». Ventas y ganancia del mes actual deben coincidir con las tarjetas «Ventas del mes» / «Ganancia» del Dashboard; el mes anterior, con el reporte Mensual de Reportes para esos mismos días.
- Gastos: si bajan contra el mes anterior el cambio sale en verde (▼); si suben, en rojo (▲). Si el mes anterior fue 0 sale «sin dato del mes anterior», no un porcentaje.
- Ganancia por producto: el producto que más ganancia deja va arriba; la suma de «Piezas» de un producto incluye todos sus artículos (tallas/colores). El % de arriba dice qué parte de toda la ganancia dejan esos 10.
- Una venta devuelta NO debe sumar en ninguno de los dos paneles.

## Mis pedidos: Cobrar con el componente compartido (2026-11-02)
- Admin, QA (pasarela simulada): Mis pedidos → pedido de contado sin pagar → Cobrar → forma de pago con tarjeta → debe salir «Continuar con la tarjeta» (ya NO el panel «Terminal Mercado Pago» ni el selector de plan en este diálogo).
- Continuar → se abre «Cobrar con la terminal» con los meses permitidos de ESE pedido (si no hay, dice «Solo de contado: …»). Total con centavos .00 → aprobado: sale «Pedido cobrado correctamente» y la card queda Pagado y Entregado.
- Centavos .01 → rechazado con «Reintentar»; .03 → cancelado; cerrar el cobro sin pagar deja el pedido igual que antes.
- Cobro de un GRUPO de pedidos: debe seguir saliendo el panel anterior «Terminal Mercado Pago» (sin cambios).
- Efectivo / transferencia: igual que antes («Confirmar cobro»).

## Escanear el código de barras con el celular (2026-11-02, versión rápida)
Necesitas la PC y el celular (con cámara). QA es https, así que la cámara del celular funciona.
- **Primera vez (QR):** en la PC abre Tienda → Buscar → pulsa «📱» junto al buscador. Sale un QR. Con la cámara del celular ábrelo, toca el enlace y permite la cámara. Debe abrir **al instante** una página oscura con la cámara y «Listo: apunta al código de barras». En la PC el cuadro cambia solo de «QR» a «📱 Escanea ahora».
- **Escanear:** apunta el celular a un código de barras de producto. En la PC debe aparecer «✔ Recibido: …» casi al instante, el cuadro se cierra y el buscador muestra ese código con el artículo. El celular dice «✔ Enviado» y vibra.
- **Segunda vez (sin QR):** deja el celular abierto en esa página y vuelve a pulsar «📱» en la PC (puede ser otro campo: Buscar producto, Nuevo producto, Venta directa…). Debe abrir **sin QR**, directo en «Escanea ahora»; apuntas el celular a otro producto y llega.
- **Otras pantallas:** Productos → Agregar (campo «Código de barras»: llena el campo y apaga «generar automático»), Carga de imágenes, Venta directa, detalle del pedido → Agregar artículo, detalle del artículo → «Código de barras nuevo» (los códigos entran en MAYÚSCULAS).
- **Usar otro celular:** en el cuadro «📱 Escanea ahora» pulsa «Usar otro celular»: la próxima vez sale el QR.
- ⛔ No puede pasar: que llegue el mismo código dos veces seguidas a la PC; que la PC pida QR cada vez teniendo el celular conectado; que el celular muestre «La conexión terminó» si la PC sigue pidiendo (solo debe pasar si la PC cerró/olvidó la conexión o pasaron 5 minutos sin actividad).
- Si cierras la página del celular o se apaga la pantalla más de 45 s, la PC vuelve a mostrar el QR (el celular se reconecta abriendo el mismo enlace o escaneando el QR otra vez).
- Sin permiso de cámara: la página debe decir «No se pudo abrir la cámara» con «Intentar de nuevo».
- Venta directa: escanear dos veces seguidas el mismo artículo (con ✕ entre las dos) debe buscarlo las dos veces.
- Un solo escaneo por código: deja el celular apuntando a un producto: a la PC debe llegar UNA vez (no se repite). Retíralo (1 s) y vuelve a acercarlo: llega otra vez (así puedes agregar dos piezas iguales).
- Escanear sin haber pulsado «📱» en la PC: el celular dice «La computadora no lo está pidiendo: pulsa «📱» y vuelve a escanear» (no «Enviado»), y ese código NO debe aparecer luego en la PC.
- Bloquea el celular 10 segundos y desbloquéalo: la cámara debe volver a funcionar sola (si se ve negra, avísame con el modelo del celular).
- Si el celular apunta al QR de la pantalla de la PC (el de enlace), no debe mandarlo como código.

## Escáner por CUENTA: el celular escanea y llega a la pantalla de la PC (2026-11-02) — LA PRUEBA PRINCIPAL
Necesitas la PC y el celular, los dos con **el mismo usuario** (administrador) en QA.
1. En la PC abre **Productos → Agregar** (el campo «Código de barras» vacío). Junto al campo hay un «📱» con un puntito gris (celular no conectado).
2. En el celular entra a la tienda con tu usuario y abre el menú → **📱 Escáner**. Permite la cámara. Debe decir «Listo: apunta al código de barras».
3. En la PC el puntito del «📱» debe ponerse **verde** (celular conectado).
4. Apunta el celular a un código de barras de producto. En la PC el código debe aparecer **solo** en el campo «Código de barras» (sale un aviso «Código recibido»), sin pulsar nada. El celular dice «✔ Enviado» y vibra.
5. Cambia la PC a **Productos → Buscar** (o la tienda → Buscar): escanea otro producto con el celular (sin tocar nada en él): se llena el buscador y busca.
6. Prueba también Carga de imágenes, Venta directa, detalle del pedido → Agregar artículo, detalle del artículo → «Código de barras nuevo».
7. Cambia la PC a una pantalla SIN campo de código (Dashboard) y escanea: el celular debe avisar «La computadora no tiene abierta una pantalla con código de barras» (y no pasa nada en la PC).
8. Cierra el escáner del celular unos minutos y vuelve a abrirlo: debe reconectarse SOLO (sin QR) y el punto de la PC volver a verde.
- ⛔ No puede pasar: que el código llegue dos veces; que llegue a otra cuenta; que pida QR teniendo sesión; que con la PC en otra pestaña oculta se llene un campo.
- Pruebas aparte: dos PCs con la misma cuenta (solo debe recibir la que tengas a la vista), y un visitante sin sesión en la tienda (sigue usando el QR de «📱»).


## Foto del celular → PC (2026-11-03) 🔴 PRUEBA PENDIENTE (con celular real)
**Antes de empezar:** celular con tu usuario abierto en **📱 Escáner**; PC con tu mismo usuario en **Productos → Agregar** (o Agregar artículo / Actualizar artículo).
1. En la PC pulsa **📱 Foto del celular**: debe decir «El celular está conectado…».
2. En el celular pulsa **📷 Tomar foto** → aparece la vista previa → **Enviar a la computadora**. ✅ La foto aparece en las imágenes de la PC y sale aviso «Foto recibida del celular».
3. Repite: se **agrega** otra (no reemplaza). Prueba también **📸 Cámara del celular** (cámara nativa del iPhone/Android).
4. Guarda el producto/artículo: ✅ la imagen se guarda como las demás.
5. En la PC cambia a una pantalla sin imágenes (Dashboard) y manda otra: ✅ el celular dice «La computadora no tiene abierta una pantalla que reciba fotos».
⛔ No puede pasar: foto duplicada en la PC, error 413, la foto llega a otra cuenta.


## Agregar foto desde Buscar (2026-11-03) 🔴 PRUEBA PENDIENTE
**Antes de empezar:** un artículo sin imagen (Tienda → Buscar, filtro «sin imágenes») y tu usuario con permiso de actualizar artículos.
1. En su tarjeta pulsa **📷 Agregar foto**. ✅ Sale el cuadro con el nombre del artículo.
2. Elige una foto de la computadora. ✅ Aviso «Foto agregada», se cierra y la tarjeta ya muestra la imagen.
3. Con otro artículo sin imagen: deja el cuadro abierto y toma la foto con el celular (📱 Escáner → 📷 Tomar foto). ✅ Se sube sola al artículo.
4. Revisa el artículo: stock, precio y demás datos **iguales** que antes (solo cambió la imagen).
⛔ No puede pasar: botón visible para quien no puede actualizar artículos; la foto llegando a otro artículo; el cuadro quedando abierto tras subir.


## Seguridad, segunda tanda (2026-11-03 noche) 🔴 PRUEBA PENDIENTE (QA)
1. **Token solo a lo nuestro:** usa el mapa de ubicación (Nominatim) y la tienda normal; en F12 → Red, las llamadas a otros sitios NO llevan `Authorization`.
2. **CSP en modo reporte:** abre la tienda y recorre Tienda, Carrito, Pedidos, Chat, Escáner; en F12 → Consola busca avisos «[Report Only] Refused to…». Pásamelos para ajustar la CSP antes de activarla.
3. **Cerrar sesión borra el enlace del escáner:** después de salir, en F12 → Aplicación → Almacenamiento local no debe estar `escaner.sesion`.
4. **Refresh/logout con header obligatorio (solo QA):** iniciar sesión, esperar >15 min o forzar un refresh: la sesión se renueva sola; cerrar sesión funciona.
5. **Swagger apagado en QA:** `/swagger-ui.html` ya no abre.


## Agregar artículos con stock 1 (2026-11-03) 🔴 PRUEBA PENDIENTE
1. Un modelo con **1** de stock y sin artículos → «🧩 Agregar artículos». ✅ El Artículo 1 ya trae **Stock 1** y «Guardar 1 artículo» está activo, sin pulsar Aplicar.
2. Un modelo con 5 de stock → el stock del artículo sigue **vacío** (hay que elegirlo).
3. Guarda el de stock 1: el artículo queda con stock 1 y al modelo le quedan 0 libres.
### 2026-11-10 — Campañas: pantalla acomodada y paginación en los dos lados
**Dónde:** `campanas/campanas.component.{ts,html,scss}`, `precio-cantidad/grupos-precio.component.{html,scss}`.
- [ ] «Volver» queda a la izquierda con el contenido y «＋ Nueva campaña» no se corta (1136, 1360 y 400 px; sin scroll horizontal), de día y de noche.
- [ ] Juguetes de la campaña: de 12 en 12 con «Página X de N · a–b de total», arriba y abajo; el buscador reinicia a la página 1; al quitar el último de la última página no queda en blanco.
- [ ] Catálogo: paginador arriba y abajo con la categoría JUGUETES y con «Todas las categorías».
- [ ] Grupos de precio por cantidad: «Volver» alineado y sin cortes (mismo arreglo).

### 2026-11-10 — Productos → Buscar: la categoría va dentro del panel de Filtros, antes de «Limpiar filtros»
**Dónde:** `productos/producto/all/all.component.{html,ts,scss}`.
- [ ] Con el panel de Filtros abierto, «JUGUETES» (selector de Categoría) sale justo antes de «✕ Limpiar filtros», como una celda más; con el panel cerrado ya no sale suelto arriba.
- [ ] El contador del botón Filtros cuenta también la categoría («2 activos» = JUGUETES + un filtro).
- [ ] Quien no tiene ningún permiso de filtros (no ve el panel) sigue viendo el selector de categoría suelto, como antes.
- [ ] Cambiar o quitar la categoría sigue filtrando igual; con texto en el buscador sigue buscando en todas.

### 2026-11-10 — Actualizar producto: quitar la categoría
**Dónde:** `productos/producto/add/add.component.ts` (manda `quitarPalabraClave: true` al actualizar sin categoría), `producto.model.ts`.
- [ ] Productos → Buscar → Actualizar: quitar la categoría (✕ del campo) y guardar; al volver a abrirlo no la trae. Si no se toca, la conserva.

### 2026-11-10 — Productos → Buscar: la categoría se respeta también cuando se escribe en el buscador
**Dónde:** `productos/producto/all/all.component.{ts,html}` (`categoriaParaBackend`; se quitó el aviso «Buscando en todas las categorías»).
- [ ] Con JUGUETES elegido, escribir «BOLS» muestra solo los productos JUGUETES que coincidan (si ninguno, «sin resultados»); con la categoría quitada (✕) busca en todas.
- [ ] Texto + categoría + con stock + habilitados + con imágenes se combinan con «Y»; el contador de Filtros cuenta la categoría.
- [ ] Sin categoría y sin texto, la lista sale igual que antes; el escáner (código de barras) sigue encontrando el producto.

### 2026-11-10 — Productos → Buscar: la lista no pasaba de la primera página
**Dónde:** `productos/producto/all/all.component.ts` (`onScroll`, `buscarProductoScroll`).
- [ ] Con JUGUETES/«Con stock»/«Habilitados» (o sin filtros) y más de 12 resultados, al bajar la lista se cargan las siguientes páginas hasta el final; en pantalla con zoom o alta densidad también.
- [ ] Al llegar al final no se piden dos veces la misma página (sin productos repetidos).

## Fletes · la pregunta «¿Actualizar también el viaje?» se cerraba sola (2026-11-12)
Cambio: `productos/producto/add/add.component.ts` — después de guardar el producto, el aviso «¡Producto actualizado!» (y la pregunta de artículos) esperan a que se conteste la pregunta del viaje; antes la tapaban y te sacaban a Productos → Buscar.
Debe comprobar: en Actualizar un producto que está en un viaje, cambiar «Transporte por pieza» → Usar este precio → Guardar: la pregunta se queda hasta que se responda; con «Sí» sale «Viaje actualizado» y luego «Producto actualizado»; con «No» sigue «Producto actualizado»; sin cambiar el transporte no pregunta nada; sin viaje el aviso de guardado sale igual que antes. Nuevo producto sin viaje: igual que antes.

### Campañas · el nombre del juguete salía en vertical, letra por letra (2026-11-12, visto en producción)
Causa: la fila de cada juguete tenía el nombre y los tres precios en una sola fila (`1fr auto auto`); la columna de precios pedía todo su ancho en una línea y no dejaba ancho al nombre, y esa lista vive en una columna angosta del formulario.
Cambio: `campanas.component.scss` — el nombre y la ✕ van siempre arriba y los tres precios siempre en su propio renglón, a cualquier ancho.
Debe comprobar: Catálogo → Campañas → Editar una campaña con juguetes: el nombre y el código se leen completos (sin letras en vertical), los precios de venta, con descuento y de campaña salen debajo, la ✕ queda arriba a la derecha, con un juguete de nombre largo, a pantalla ancha y en celular (400 px), de día y de noche. La fila marcada «sin descuento» conserva su franja de aviso.

## Fletes: piezas = stock al agregar por categoría/campaña; Campañas: stock por juguete (2026-11-12)
**Debe comprobar:** (1) Fletes → viaje → traer una categoría: cada producto entra con su stock como piezas (3 de stock = 3 piezas; flete del producto = piezas × flete por pieza); los de stock 0 no entran y el aviso dice cuántos se omitieron; agregar uno de stock 0 con el buscador sí entra (1 pieza, se edita). (2) Campañas → Editar: cada juguete ya agregado muestra «Stock: N» y, si es 0, «agotado» en rojo; al agregar desde el catálogo aparece al instante. (3) Las piezas del viaje no cambian el stock del producto.

## Venta directa con campaña vigente: sin código de verificación del correo (2026-11-13)
**Debe comprobar:** con una campaña vigente, «Guardar cliente» (cliente sin registro con correo) cierra el modal y cobra sin pedir el código de 6 dígitos, y el QR llega al correo; con un cliente registrado de correo sin verificar tampoco sale la oferta de verificar. Sin campaña vigente todo sigue igual que antes (se ofrece verificar).

## Detalle del pedido: cambiar solo el precio de un artículo y enviar el código de campaña (2026-11-15)
**Debe comprobar:** (1) Administrador → Mis pedidos → detalle: junto al ⇄ de cada artículo (no combos) sale «$» SOLO si el pedido está en Apartado o Ir pagando sin liquidar (en Pagado no sale; en pedidos unidos depende del estado de cada pedido); poner otro precio recalcula Total y Resta; en Ir pagando con abonos, un total menor al pagado muestra saldo a favor; en Apartado solo cambia el total; precio 0, igual al actual o letras se rechazan. Después agregar/quitar otro artículo: el precio puesto a mano se conserva (aunque el producto tenga precio por cantidad). (2) Con campaña vigente, «🎁 Enviar código de campaña» sale en cualquier pedido no cancelado: con código reenvía al correo escrito; sin código pide correo y nombre, crea la persona, y el pedido aparece en su avance de la campaña; correo mal escrito se rechaza; sin campaña vigente el botón no sale. (3) Un usuario que no es administrador no ve ninguno de los dos botones.

## Pedido sin cliente: agregar sus datos, y QR sin cliente en Venta directa (2026-11-15)
**Debe comprobar:** (1) Administrador → Mis pedidos → detalle de un pedido de mostrador sin datos de cliente (a nombre del administrador): sale «👤 Agregar datos del cliente»; pide nombre (3 letras), apellido, correo y teléfono (10 dígitos) opcionales; correo mal escrito se rechaza; al guardar el botón desaparece, el cliente del pedido es el nuevo y el ticket y el QR ya se pueden mandar a su correo. En un pedido que ya tiene cliente, o cancelado, el botón no sale. (2) Con campaña vigente: mandar un QR desde un pedido sin código (le crea la persona sin cliente), y en Venta directa escanear o escribir ese QR: se abre la ventana «Cliente sin registro» con sus datos y el aviso; «Guardar cliente» aplica el código y los precios de campaña (si llega a la meta); cerrar con ✕ o «No registrar» deja los precios normales y avisa que sin datos no se aplica. (3) Un código de una persona que ya tiene cliente sigue llenando al cliente solo, sin ventana. (4) Ticket de abono con fecha correcta (sin NaN/NaN/NaN) desde el detalle del pedido y Mis pedidos.

## Rifas → Agregar rifa: el administrador ve todos los artículos al buscar un premio (2026-11-15)
**Debe comprobar:** como administrador, buscar por nombre o código de barras un artículo recién creado, sin foto, con 1 de stock: aparece apagado con «Sin foto: agrégala para poder rifarlo» y no se puede elegir; uno deshabilitado dice «Deshabilitado: no se puede rifar»; uno con stock 0 dice «Sin stock: no hay pieza que entregar»; uno con stock, habilitado y con foto se elige como siempre. Agregarle una foto y volver a buscar: ya se puede elegir. Un usuario que no es administrador sigue viendo solo los artículos que sí se pueden rifar.

## Venta directa: la tarjeta descuenta lo que ya está en la venta y los artículos deshabilitados no se ofrecen (2026-11-15)
**Debe comprobar:** buscar un artículo con 1 de stock y agregarlo: su tarjeta pasa a «Todo el stock ya está en la venta (1)» con el ➕ desactivado (con 3 de stock, agregar 1 dice «2 más disponibles · 1 en la venta»); un artículo o producto deshabilitado sale con «Deshabilitado: no se puede vender» y el ➕ desactivado; el cobro ya no falla con «ya no está a la venta».

## Rifa del mes y Rifa por boletos: misma búsqueda de premios para el administrador (2026-11-15)
**Debe comprobar:** en Rifas → Rifa del mes y Rifas → Boletos, como administrador, buscar por nombre o código de barras un artículo sin foto, deshabilitado o sin stock: aparece apagado con su motivo («Sin foto…», «Deshabilitado…», «Sin stock…») y no se puede elegir; uno que sí se puede rifar se elige igual que antes. Un usuario que no es administrador sigue viendo solo los que se pueden rifar.

## Rifa por boletos: el ✔ de un boleto nuevo se suma a la persona elegida (2026-11-15)
**Debe comprobar:** en Rifas → Boletos, con dos participantes que tengan el MISMO perfil en la misma red, abrir a uno, pulsar «+» en su perfil y guardar con ✔ una publicación nueva: el boleto aparece en ese participante y no en el otro (antes se sumaba al primero que se encontraba). Cargar boletos con «Agregar red», editar y quitar un boleto siguen igual.

## Datos del cliente: pedido con un cliente que solo tiene nombre (2026-11-15)
**Debe comprobar:** en el detalle de un pedido cuyo cliente aparece solo con nombre (sin correo ni teléfono), como administrador sale «👤 Agregar datos del cliente» con el nombre ya puesto; al guardar solo el correo o solo el teléfono se completan los datos de ese mismo cliente (no se crea otro) y el botón desaparece; sin correo ni teléfono pide al menos uno; un cliente que ya tiene correo o teléfono no muestra el botón.

## Fletes: aviso piezas > stock, botón «Piezas = stock actual» y categoría JUGUETES (2026-11-15)
**Debe comprobar:** (1) Fletes → un viaje (nuevo o ya armado): el buscador arranca en la categoría JUGUETES (y «Todas» sigue disponible) y lista sus productos sin escribir nada. (2) Un producto cuyas piezas del viaje superan su stock de hoy muestra «Stock hoy: N» en su fila y arriba un aviso con cuántos son. (3) «Piezas = stock actual» pide confirmación y deja en cada producto las piezas = su stock (mínimo 1); cancelar no cambia nada. (4) Al abrir un viaje ya guardado, el stock se carga solo y los avisos salen sin tener que traer los productos otra vez. Guardar el viaje no cambia el stock de ningún producto.

## Dividir un pedido: pasar un artículo a otro cliente (2026-11-15)
**Debe comprobar:** como administrador, en el detalle de un pedido Apartado o Ir pagando sin liquidar con 2 o más artículos (o 2+ piezas de uno): (1) junto al «$» sale «👥»; (2) pasar parte de las piezas a un cliente registrado crea un pedido nuevo del mismo tipo (Apartado / Ir pagando) para ese cliente, con esas piezas al mismo precio y sin abonos, y el pedido original baja su total y su cantidad; (3) pasar todas las piezas de un artículo (habiendo otros en el pedido) quita la línea del original; (4) «Cliente nuevo» crea un cliente sin registro y le arma el pedido; (5) un pedido Ir pagando con abonos: si lo ya pagado supera el nuevo total del original, rechaza con el mensaje de cuánto sobraría (los abonos se quedan en el original); (6) no sale en pedidos Pagado, entregados o cancelados, ni en combos; un pedido unido en grupo lo rechaza; una línea con precio de campaña lo rechaza; con precio puesto a mano, el precio viaja; (7) el stock no cambia; (8) mismo cliente que el del pedido: lo rechaza; (9) un solo artículo con todas sus piezas: lo rechaza.

## Detalle del pedido: datos del cliente y de quien recibe (2026-11-16)
**Debe comprobar (administrador, en el detalle de un pedido):**
1. Panel «👤 Datos del cliente y de quien recibe» con cliente, recibe, y los botones «✏️ Editar datos del cliente» (solo si el cliente es sin registro) y «✏️ Editar datos de quien recibe» / «Agregar quien recibe».
2. «Agregar datos del cliente» (pedido sin cliente) y «Editar datos del cliente» abren el mismo formulario que Venta directa (nombre, segundo nombre, apellidos, fecha de nacimiento, sexo, correo, teléfono); validaciones: nombre 3 letras, correo con forma, teléfono 10 dígitos; al editar sale con los datos ya llenos.
3. «¿Qué datos se muestran en el pedido?»: elegir «Los del cliente» o «Los de quien recibe»; la opción sin datos sale desactivada; en la card de Mis pedidos solo se ve el elegido (RECEPTOR: no se ve Cliente/correo/teléfono; CLIENTE: no se ve «Recibe»); sin elegir se ven los dos como siempre.
4. Pedido en un grupo, pagado, Apartado e Ir pagando: se puede editar igual; pedido cancelado: no sale el panel.
5. Error repetido de código de barras en Nuevo producto / Agregar artículo: sale un texto claro, no el error técnico.

## Separar un pedido: poner los datos de entrega del pedido nuevo (2026-11-16)
**Debe comprobar (administrador):** al pasar un artículo a otro cliente (👥), después de «Se creó el pedido #N» sale «Poner datos de entrega»; al aceptar se abre el mismo modal de la card («Dirección»): quien recibe, dirección, referencias, lugar de entrega, fecha, mapa, Facebook y notas, y al guardar el pedido nuevo los trae. «Más tarde» lo deja sin entrega (se puede poner después con el botón «Dirección» de su card). Un usuario sin la acción «editar-entrega» solo ve «Aceptar».

**Ajuste (2026-11-16):** «✏️ Editar datos de quien recibe» / «Agregar quien recibe» del panel del detalle ahora abre el formulario completo de entrega (quien recibe, dirección, referencias, lugar, fecha, mapa, Facebook y notas) si el usuario tiene la acción «editar-entrega»; al guardar, el detalle se recarga solo. Sin ese permiso sigue siendo el modal de solo el nombre.

## Pantalla «Sistema → WhatsApp» (2026-11-26) — `WhatsappAdminComponent`
**Debe comprobar:**
- Con `ventanaCierraEn` a futuro: el cuadro de texto está activo y «Enter» envía, «Shift+Enter» salta línea. Con la fecha ya pasada (o `null`): desaparece el cuadro y sale el selector de plantillas, sin esperar al siguiente refresco.
- Quedan < 2 h → la etiqueta de la ventana sale en alerta; ≥ 2 h → normal; cerrada → «Ventana cerrada».
- Respuesta 409 al enviar: aviso con el `mensaje` del back, el texto escrito se conserva y el mensaje bloqueado aparece en el chat con su motivo.
- Plantilla con 2 variables: la del nombre se llena con el primer nombre del cliente; con alguna vacía el botón está apagado; la vista previa sustituye {{1}} y {{2}}. `puedeEnviarPlantillas: false` → aviso y botón apagado.
- «Ver mensajes anteriores» agrega arriba sin duplicar ni mover el scroll; el refresco de 8 s no baja el scroll si la persona está leyendo arriba.
- Dos refrescos lentos no se apilan (un request en vuelo). Con la pestaña oculta no se pide nada.
- Usuario sin permiso de Editar (no admin): ve el chat pero no los botones ni el cuadro de texto.
- Abrir otra conversación mientras llega la respuesta de la anterior no mezcla los mensajes.



---

## Pruebas que solo estaban en `master` (campaña y fletes en producción, no llegaron a `dev`)

### 2026-11-12 — Fletes: la pregunta «¿Actualizar también el viaje?» se cerraba sola
**Dónde:** `productos/producto/add/add.component.ts` — después de guardar el producto, el aviso «¡Producto actualizado!» (y la pregunta de artículos) esperan a que se conteste la pregunta del viaje; antes la tapaban y te sacaban a Productos → Buscar.
**Debe comprobar:** en Actualizar un producto que está en un viaje, cambiar «Transporte por pieza» → Usar este precio → Guardar: la pregunta se queda hasta que se responda; con «Sí» sale «Viaje actualizado» y luego «Producto actualizado»; con «No» sigue «Producto actualizado»; sin cambiar el transporte no pregunta nada; sin viaje el aviso de guardado sale igual que antes. Nuevo producto sin viaje: igual que antes.
- [ ] Tienda → Buscar → 📷: la cámara abre en 1280×720, enfoca igual de rápido que el menú «Escáner» y al leer el código lo pone en el buscador y busca; la cámara se apaga sola.
- [ ] iPhone / Safari (sin lector nativo): sigue funcionando con zxing (puede tardar más; ahora también pide 1280×720).
- [ ] Enfoque: al abrir la cámara pide autoenfoque continuo; al TOCAR la imagen reenfoca al instante en ese punto y vuelve al continuo (Chrome Android). En iPhone no hay control: enfoca solo.
### 2026-11-10 — Paquete de campaña para PRODUCCIÓN (hotfix/campana-prod-front, desde master)
**Dónde:** `campanas/**` (+ `codigo-publico`), `precio-cantidad/**`, `variante/venta-directa/**`, `variante/venta-variante/*`, `pedidos/detalle-pedido/*`, `pedidos/mis-pedidos/*`, `pedidos/cobro/liquidar-apartado/*`, `pedidos/aviso-ir-pagando-campana.ts`, `shared/entrada-codigo-qr/**`, `shared/escaner-celular/*`, `escaner-celular/*`, `assets/escaner/escaner.html`, `shared/ticket.util.ts`, `shared/ticket-correo.util.ts`, `shared/version-nueva.util.ts`, `shared/calculadora-precio/*`, `variante/buscar/*`, `productos/producto/all/*`, `legal/privacidad/*`, `legal/terminos/*`, `navbar/*`, `app-routing.module.ts`.
**Tipo:** e2e (Playwright contra producción con back simulado y después contra el back real) · unitario de componente/servicio (HttpTestingController)
- [ ] Menú Catálogo: «🏷️ Grupos de precio por cantidad» y «🎁 Campañas» solo con la pantalla (`productos/grupos-precio`, `productos/campanas`; filas de submenu en la BD de producción). Sin la fila → `PantallaGuard` manda a Tienda.
- [ ] Campañas: alta, buscadores, precios, reporte con «Ver QR» y «Eliminar datos», duplicar / activar / apagar con confirmación, aviso de fechas encimadas. `/codigo-campana/:uuid` dibuja el QR sin sesión.
- [ ] Venta directa sin campaña vigente: igual que antes (sin bloque). Con campaña vigente: bloque «🎁 Campaña …» SIN marca de versión; ya pagado 800, meta 1,499, Contado con 1,600 en no-juguetes + juguetes → los juguetes bajan a precio de campaña; al quitar no-juguetes por debajo de la meta regresan a normal; Ir pagando → precio normal con aviso.
- [ ] «No registrar y cobrar» → aviso «Se cobra a precio normal» y el request sin `campana`; el modal «Cliente sin registro» exige la casilla de privacidad, tiene scroll y botones fijos en 400 px.
- [ ] Contado con correo: el `POST /v1/ventas/save` ya NO lleva `notificacion`; sale UN `POST /v1/pedidos/{pedidoId}/notificar` con el ticket de los `renglones` del back. Sin `pedidoId` en la respuesta → aviso «Reenvíalo desde Mis pedidos» (depende del back de producción).
- [ ] Doble clic en «Cobrar» → una sola venta. Pestaña abierta desde ayer después de `fechaFin` → no manda campaña. Versión nueva publicada con el carrito vacío → recarga sola; con venta a medias → aviso y no recarga.
- [ ] Carrito (venta-variante) y Venta directa: precio de grupo tachado; gana el más bajo entre normal, grupo y campaña.
- [ ] Detalle del pedido: «🎁 Enviar código de campaña» (admin, `tieneCodigoDeCampana`), aviso de Ir pagando; Liquidar Apartado → «Cámbialo a Ir pagando» abre el detalle ya en el cambio; tickets con precio normal tachado (`precioNormal`/`conPrecioDeCampana`).
- [ ] Escáner QR del celular (`/escaner-qr`, menú «🎁 Escáner QR» SIN versión): el UUID llega solo a «Código del cliente»; un código de barras sigue yendo al buscador; un UUID con solo el buscador abierto se descarta.
- [ ] Tienda → Buscar: **visitante anónimo y cliente (ROLE_USUARIO) arrancan en «Todas»** y ven todo el catálogo; ven el selector Categoría. Personal con sesión arranca en JUGUETES (si existe); «Limpiar» deja «Todas»; al recargar vuelve a JUGUETES; otra categoría guardada (BOLSAS) se recuerda. **Hotfix 2026-11-10:** el texto y la categoría se COMBINAN (antes con 3+ letras la categoría se ignoraba y «bolsa» con JUGUETES mostraba las bolsas): con JUGUETES elegido y «bolsa» escrito no sale ninguna bolsa; si nada coincide, «sin resultados»; «Limpiar» deja Todas.
- [ ] Productos → Buscar: el selector usa `GET /mis-productos/v1/productos/admin/categorias` y si falla `filtros-disponibles`; mismas reglas de JUGUETES/«Todas».
- [ ] Privacidad y Términos: «10 de noviembre de 2026», fin 5 de enero de 2027 (incluido), regla «lo ya pagado + artículos de la compra actual que no son juguetes», Ir pagando a precio normal, Apartado↔Ir pagando, sin datos no hay precio especial, datos solo se borran si lo pide.
- [ ] No hay «QR-4/QR-5/QR-6» ni «Versión:» en ninguna pantalla (`marca-version.ts` no existe en este paquete).
**Depende del back de producción:** endpoints `/v1/campanas/**`, `/v1/grupos-precio-cantidad/**` y `/v1/precio-cantidad/calcular`, `admin/categorias`, `categoria` en `buscar-filtrado`/`admin/filtrar`, `renglones` y `pedidoId` en `/v1/ventas/save` de contado, `acepta=…,uuid` en el canal del escáner, `precioNormal`/`conPrecioDeCampana`/`tieneJuguetesConPrecioDeCampana`/`tieneCodigoDeCampana` en el detalle del pedido, filas de submenu `productos/campanas` y `productos/grupos-precio`.
**Debe comprobar:** como administrador, buscar por nombre o código de barras un artículo recién creado, sin foto, con 1 de stock: aparece apagado con «Sin foto: agrégala para poder rifarlo» y no se puede elegir; uno deshabilitado dice «Deshabilitado: no se puede rifar»; uno con stock 0 dice «Sin stock: no hay pieza que entregar»; uno con stock, habilitado y con foto se elige como siempre. Un usuario que no es administrador sigue viendo solo los artículos que sí se pueden rifar.
**Debe comprobar:** en Rifas → Rifa del mes y Rifas → Boletos, como administrador, buscar por nombre o código de barras un artículo sin foto, deshabilitado o sin stock: aparece apagado con su motivo y no se puede elegir; uno que sí se puede rifar se elige igual que antes. Un usuario que no es administrador sigue viendo solo los que se pueden rifar.

## 2026-12-02 — Agregar artículos: con 1 libre, el artículo nace con stock 1
**Dónde:** `shared/alta-articulos/alta-articulos.component.ts`, `nuevoFormulario()` (lo usa productos/agregar al guardar, productos/buscar y tienda).
**Debe comprobar:**
- [ ] Producto con stock 1 y 0 en artículos (libre = 1) → el artículo 1 trae Stock = 1 y «Guardar 1 artículo» queda habilitado sin escribir en «Mismo stock para todos» ni pulsar Aplicar.
- [ ] Libre = 3, «¿Cuántos artículos?» = 1 → el stock del artículo viene vacío y Guardar deshabilitado hasta escribirlo.
- [ ] Libre = 3 con «Mismo stock» = 2 + Aplicar → los artículos nuevos siguen naciendo con 2.
- [ ] Libre = 0 → aviso «no queda stock libre», sin formularios.

## 2026-12-02 — Los formularios se limpian después de guardar (productos/agregar, productos/update, tienda/update)
**Dónde:** `productos/producto/add/add.component.ts` `resetForm()` (lo usan productos/agregar y productos/update); `productos/producto/update/update.component.ts` `ngOnDestroy()`; `variante/update-variante/update-variante.component.ts` `actualizar()` y `ngOnDestroy()`.
**Causa:** `resetForm()` solo vaciaba los campos del formulario; la categoría (`palabraClaveSeleccionada`), el cálculo de precio pendiente y los viajes se quedaban. Al salir de las pantallas de edición, el producto/artículo editado seguía guardado en `ProductoService.productoUpdate` / `VarianteService.varianteUpdate`.
**Debe comprobar:**
- [ ] productos/agregar: guardar un producto con categoría «JUGUETES» y cerrar «Agregar artículos» → la caja de Categoría queda vacía y el siguiente producto se guarda sin categoría (`palabraClaveId: null`).
- [ ] productos/agregar: usar la calculadora de precio, guardar, y luego guardar otro producto sin calcular → no se manda el cálculo del primero.
- [ ] productos/update: cambiar solo la categoría y guardar → regresa a productos/buscar; volver a entrar a otro producto no muestra datos ni categoría del anterior.
- [ ] productos/update: salir con «Volver» sin guardar y entrar directo a la URL → redirige a productos/buscar (el servicio ya no guarda el producto anterior).
- [ ] tienda/update: cambiar la categoría de un artículo y guardar → vuelve a tienda/buscar; abrir otro artículo no trae la categoría ni las fotos del anterior; con «Volver» tampoco queda el artículo guardado en el servicio.
## 2026-12-08 — Mis pedidos: el panel de filtros siempre arranca cerrado
**Dónde vive:** `MisPedidosComponent.filtrosAbiertos` / `alternarFiltros()` (`pedidos/mis-pedidos`). Ya no se guarda `mis-pedidos:filtros-abiertos` en localStorage.
**Debe comprobar:** (admin) entrar a `/pedidos/mis-pedidos` → panel cerrado aunque antes se haya dejado abierto; con 2 filtros activos el botón dice «2 activos»; tocar «⚙️ Filtros» abre y cerrar lo esconde; recargar → vuelve cerrado y el contador se conserva si los filtros siguen activos.
## 2026-12-08 — Campañas: catálogo vacío al inicio, importar al catálogo, agotados bloqueados, scroll
**Dónde vive:** `campanas/campanas.component.*` (front) · `GET /v1/productos/admin/filtrar?stockPrimero=true` (`ProductosServiceImpl.filtrarProductosAdmin`, `IProductosRepository.buscarProductosAdminOrdenado`, back).
**Debe comprobar:**
- [ ] «Nueva campaña»: la lista de juguetes de la campaña y el catálogo salen vacíos; el catálogo dice «Elige una categoría…». Sin categoría elegida, escribir en el buscador no trae nada.
- [ ] Elegir JUGUETES → solo juguetes, con los de stock > 0 primero y los agotados al final (en todas las páginas). El selector ya no tiene «Todas» ni «Otros».
- [ ] Agotado en el catálogo: dice «Agotado: no se puede agregar», sin botón; «Agregar los N de esta página» no lo cuenta ni lo agrega.
- [ ] En la campaña, un juguete agotado ya guardado tiene el «Precio de campaña» deshabilitado (el ✕ para quitarlo sigue).
- [ ] «Importar» un viaje: llena el CATÁLOGO (no la campaña) solo con los juguetes del viaje, stock primero, paginado de 12; viaje sin juguetes → «no tiene juguetes»; los no juguetes del viaje se avisan en el texto. Cambiar la categoría o escribir en el buscador sale del modo viaje.
- [ ] Ambas listas (campaña y catálogo) con scroll propio y las páginas «Anterior/Siguiente» siguen funcionando.
- [ ] Back: `admin/filtrar` sin `stockPrimero` conserva el orden de siempre (otras pantallas); con `stockPrimero=true` y texto, la relevancia sigue dentro de cada grupo (con stock / agotados).

## 2026-12-11 · Mis pedidos: correcciones visibles en la card

**Qué se hizo:** en la card de `pedidos/mis-pedidos` el ícono ↺ ahora es el botón con texto **«Falta entregar»**
(`regresarEntrega`), y hay un botón nuevo **«Forma de cobro»** (`puedeCorregirCobro`) que abre el detalle donde
está «🔁 Cambiar forma de cobro». Solo front.

**Debe comprobar:**
- Admin con acciones `regresar-entrega` y pedido Entregado → sale «Falta entregar»; al confirmarlo la card pasa a «Falta entregar» (rojo).
- Sin la acción `regresar-entrega`, o pedido cancelado, o pedido no entregado → el botón no sale.
- Admin con `cambiar-tipo` y pedido no cancelado → sale «Forma de cobro» y abre el detalle; sin la acción o cancelado → no sale.
- Pedido Ir pagando con la entrega marcada (estado FIADO, `entregado`=1): «Cambiar forma de cobro» del detalle sí se puede abrir (no depende de la entrega).

## 2026-12-11 · Anular un pago en el detalle del pedido

**Qué se hizo:** en `pedidos/detalle-pedido` cada pago de «📋 Pagos registrados» tiene «✖ Anular» (`anularPago`) que pide un motivo obligatorio y llama `AbonoService.anular`; nueva sección «🚫 Pagos anulados» (`pagosAnulados`); sale también en pedidos unidos. Al anular se emite `pagoAnulado` y Mis pedidos recarga la lista. Requiere el back con `migration_abono_anulado.sql`.

**Debe comprobar:**
- Admin con la acción `anular-abono` ve «✖ Anular»; sin ella (o no admin) no lo ve.
- El modal no deja confirmar con el motivo vacío o en blanco («Escribe el motivo…»); con motivo, anula y muestra por pedido «Falta pagar $X · Entregado/Falta entregar».
- Tras anular, el pago desaparece de «Pagos registrados», aparece en «Pagos anulados» con motivo, y la card de Mis pedidos muestra el saldo nuevo.
- Pedido unido: el modal avisa que el pago del grupo se anula completo.
- Error del back (pedido cancelado, ya anulado) → aviso con el mensaje del back, sin recargar de más.
- Si el back no tiene la migración, el detalle sigue abriendo (la carga de anulados falla en silencio).

## 2026-12-12 — Detalle del pedido: panel «Estado del pedido» (pago y entrega)
**Dónde:** `detalle-pedido.component` (`.dp-estado`, getters `notaPago`, `notaEntrega`, `pagoOk`).
**Debe comprobar:**
- Apartado sin pagar, sin entregar → Pago «Falta pagar» activo, botón «Pasar a Pagado» (abre registrar pago); Entrega «Falta entregar» activo, sin botón y con la nota «Solo se entrega un pedido ya pagado…».
- Ir pagando sin pagar → aparece «📦 Pasar a Entregado» (se puede entregar debiendo).
- Crédito pagado → «Pagado» activo y nota que manda a anular un pago; contado pagado → nota que manda a «Cambiar forma de cobro».
- Entregado → «↩️ Pasar a Falta entregar» (solo con permiso `regresar-entrega`).
- Pedido cancelado o usuario no admin → el panel no sale.

## 2026-12-12 — Panel «Estado del pedido»: botón «Pasar a Falta pagar»
**Dónde:** `detalle-pedido.component` (`puedePasarAFaltaPagar`, `pasarAFaltaPagar`).
**Debe comprobar:**
- Apartado pagado con 1 pago → el botón pide motivo; sin motivo no anula; con motivo queda «Falta pagar» y, si estaba entregado, «Falta entregar».
- Ir pagando pagado con varios pagos → el botón avisa que elijas cuál y baja a «Pagos registrados».
- Pagado sin ningún pago registrado → no sale el botón y la nota lo dice.
- Sin permiso `anular-abono` → no sale el botón.

## 2026-12-15 — Agregar artículo: aviso de stock negativo y textos sin voseo
**Dónde:** `variante/agregar/agregar.component` (`hayStockNegativo`, `guardar`).
**Debe comprobar:**
- Artículo con stock −1 → aviso «Revisa el stock» y no se llama al back.
- Una talla de la sección de varias con −2 y las demás bien → mismo aviso, no se guarda ninguna.
- Stock 0 → se manda normal.
- Sin datos → aviso «Llena al menos la talla, el color u otro dato, o ponle stock.» (sin voseo); el texto bajo el formulario también.
- Back responde 409 por artículo repetido → «Error al guardar» con el mensaje del back.

## 2026-12-15 — Buscar productos (admin): la búsqueda por texto encuentra todo
**Dónde:** `productos/producto/all/all.component` (`buscaConFiltroDeAdmin`).
**Debe comprobar:**
- Con la pantalla `productos/buscar`, sin filtros, escribir el nombre de un producto sin foto, sin stock o deshabilitado → sale (va por `admin/filtrar`).
- El mismo caso con código de barras, con el escáner de la cámara y con el del celular → sale.
- Hacer scroll en esa búsqueda → pide la página 2 a `admin/filtrar` con el mismo texto, sin repetidos.
- Borrar el texto sin filtros → vuelve la lista normal.
- Quien ve la lista sin la pantalla `productos/buscar` → sigue con el buscador público (solo con foto, stock y habilitados).

## 2026-12-15 — Agregar/Actualizar producto: nombres legibles en «Falta llenar»
**Dónde:** `productos/producto/add/add.component` (`ETIQUETAS`).
**Debe comprobar:**
- «Eliminar stock» mayor al stock → «Falta llenar: Eliminar stock» (antes «eliminarStock»).
- «Actualizar stock» inválido → «Falta llenar: Actualizar stock».

## 2026-12-15 · Grupos de precio: la promoción no puede ser más cara que el precio normal

Vive en `precio-cantidad/grupos-precio.component` (`promocionMayorQueNormal`, `puedeGuardar`, `agregarProducto`). El back también lo rechaza (contrato en `019_CAMBIOS_FRONT_2.md` del back).

Debe comprobar:
- Agregar un producto de $95 al grupo → debajo de su precio de promoción sale «Normal $95.00».
- Cambiar la promoción a 100 → el texto se pone rojo con «la promoción no puede ser mayor» y «Guardar grupo» queda apagado.
- Promoción igual (95) o menor (80) → «Guardar grupo» se habilita.
- Editar un grupo ya guardado → cada producto trae su «Normal $…» desde el back; si el back no lo manda, no sale el texto y no bloquea.
## 2026-12-15 · Categorías: no aceptar solo espacios (prueba 2.5 de QA)

**Qué se hizo y dónde:** `GestionPalabrasClaveComponent`, el campo `nombre` lleva el validador compartido `sinSoloEspacios` (`validador/validador.ts`). Antes «   » pasaba `required`, se mandaba recortado y el back guardaba una categoría en blanco.

**Debe comprobar:**
- Escribir «   » y dar Agregar → no llama al servicio y muestra «El nombre es obligatorio».
- Vacío y Agregar → el mismo mensaje.
- «  qa categoria  » → manda `{ nombre: 'qa categoria' }` (recortado).
- Editar una categoría y borrarle el nombre dejando espacios → no llama a `update`.
- Si el back responde 400 o 409, el Swal muestra `err.error.mensaje`.

## 2026-12-15 · Buscadores: seleccionar todo el texto al dar clic (pedido del dueño en QA)

**Qué se hizo y dónde:** `shared/seleccionar-al-enfocar.util.ts` (`seSeleccionaTodoAlEnfocar`, `esBuscador`) y el listener global `focusin` de `AppComponent`, que ya lo hacía con los campos de número. Un campo cuenta como buscador si es `type="search"`, tiene `data-seleccionar-al-enfocar`, se llama `name="buscar"` o su placeholder empieza con «Buscar» o «Filtrar».

**Debe comprobar:**
- Buscador de Productos con «bolsa» escrito: un clic → queda todo seleccionado; teclear «x» deja solo «x».
- Un segundo clic dentro del campo ya enfocado → pone el cursor donde se dio clic (no vuelve a seleccionar todo).
- Llegar con Tab → también selecciona todo.
- Buscadores de grupo-pedido y boletos-rifa (`type="search"`), Fletes (`name="buscar"`) y Grupos de precio («Filtrar…») → seleccionan todo.
- Un campo de texto normal (nombre, descripción, dirección) → **no** selecciona todo.
- Campos de número → siguen seleccionando todo, como antes.
- `esBuscador` con placeholder «  buscar cliente» → true; «Rebuscar» → false.

## 2026-12-15 · Detalle de producto: precio, marca y permisos propios (pruebas 2.2 de QA)

**Qué se hizo y dónde:**
- `DetalleProductoComponent`: muestra marca, contenido, categoría y la etiqueta «🔒 Deshabilitado»; si el precio viene vacío dice «Sin precio». Los botones de fotos usan `puedeQuitarImagenes` (acción `quitar-imagenes`) y `puedeCompartirConArticulos` (acción `compartir-imagenes-articulos`) en vez de `ROLE_ADMIN`. Si el producto no existe (404) avisa y regresa a Productos.
- `AllComponent`: botón «Detalle» y clic en la foto solo con `puedeVerDetalle` (acción `ver-detalle`).
- `PantallaGuard`: si la ruta trae `data.accion`, además de la pantalla pide `pantallasAcciones` con `<pantalla>:<accion>`. La ruta `detalle-producto/:id` pide `ver-detalle`.
- `DetalleVarianteComponent` (modal Independizar): el precio de venta toma primero el del artículo y luego el del producto.

**Debe comprobar:**
- Producto con precio 95 y marca NIKE → el Detalle muestra «$95.00» y «Marca: NIKE».
- Producto sin marca → «Marca: Sin marca». Sin contenido → no sale la fila.
- Producto deshabilitado → sale «🔒 Deshabilitado».
- Cuenta sin `quitar-imagenes` → no hay ✕ sobre las fotos ni barra de eliminar; con ella (sin ser admin) sí.
- Cuenta sin `compartir-imagenes-articulos` → no sale «Compartir imágenes con sus artículos».
- Cuenta sin `ver-detalle` → la tarjeta no tiene botón «Detalle», la foto no abre nada y escribir `/productos/detalle-producto/5` la manda a la Tienda con «Esa pantalla no está disponible para tu cuenta.»
- Id que no existe → aviso «Ese producto no existe.» y regresa a `/productos/buscar`.
- `PantallaGuard` en una ruta sin `data.accion` → se comporta igual que antes.
- Independizar un artículo de $120 cuyo producto vale $95 → el modal propone $120.

## 2026-12-17 · Carga rápida: revisar el formulario antes de guardar o publicar (pruebas de QA)

**Qué se hizo y dónde:**
- `CargaImagenesComponent.problemaDelFormulario(publicar)`, que llama `guardarAvance` antes de mandar nada. Usa `ETIQUETA_O_SCRIPT` de `shared/sin-codigo.validator.ts`. El aviso sale en `errorForm`, como los errores del back.

**Debe comprobar:**
- Nombre `QA <script>…`, marca `<b>QA</b>`, color `javascript:alert(1)`, contenido, descripción con una imagen con `onerror` o código de barras con una etiqueta → «El nombre (o el campo que sea) no puede llevar código. Escribe solo el texto.» y no llama al servicio.
- Precio costo -50, venta -10, rebaja -1 o piezas -3 → «… no puede ser negativo.» y no llama al servicio.
- «Guardar avance» con el nombre vacío y precio 0 → sí llama al servicio.
- «Guardar y publicar» sin nombre o solo con espacios → «Para publicar, escribe el nombre del producto.»
- «Guardar y publicar» con precio de venta vacío o 0 → «Para publicar, el precio de venta tiene que ser mayor a $0.»
- Venta 100 y rebaja 100 o 999 → «El precio rebaja tiene que ser menor al de venta ($100.00)…»; rebaja 0 u 80 → sí publica.
- «Rojo y negro», «Niño 3-4 años», «2 < 3» → pasan.

## 2026-12-17 · Cargar Excel: texto de ayuda con las 12 columnas (pruebas de QA)

**Qué se hizo y dónde:** `documentos/carga-archivo/carga-archivo.component.html`, recuadro ℹ️. Decía 11 columnas con la descripción en 7º lugar, pero el back lee 12 (la 7ª no se usa y la descripción es la 8ª). Ahora dice las 12 y las reglas de las filas.

**Debe comprobar:**
- La pantalla muestra «Son 12 columnas» con «(sin uso)» en 7º lugar y la descripción en 8º.
- Un Excel armado siguiendo esa ayuda deja la descripción, el stock, el color, la marca y el contenido cada uno en su campo.
- Al subir un Excel con una fila buena y una sin nombre, el recuadro de resultado muestra 1 insertado, 1 omitido y el error «Fila N: falta el nombre del producto.»

## 2026-12-17 · Dinero al cancelar: regresarlo o dejarlo a favor (R-D1)

**Qué se hizo:** al cancelar un pedido con dinero, después del motivo se pregunta qué pasa con el dinero.
**Dónde vive:** `shared/dinero-al-cancelar.util.ts` (`DineroDevueltoService`, `preguntarDestinoDelDinero`),
`MisPedidosComponent.cancelarPedido`, `AbonosComponent.ejecutarCancelacion`, `PedidosService.cancelarConMotivo`,
etiqueta «💚 Saldo a favor» en el historial de pagos del detalle.

**Debe comprobar:**
- Pedido sin dinero (`dineroAlCancelar = 0`) → no sale la segunda pregunta y se cancela como antes (sin `destinoDinero`).
- Apartado con $200 y datos del cliente → botones «Dejarle $200.00 a favor» (manda `DEJARLO_A_FAVOR`) y «Regresarle $200.00» (manda `REGRESARLO`); «No cancelar» → no llama al back.
- `puedeDejarseAFavor = false` → solo «Regresarle $X» y el aviso de «👤 Agregar datos del cliente».
- `disponible = false` o el GET falla (403, sin red) → no pregunta y cancela sin `destinoDinero`.
- Un nombre como `<img src=x onerror=alert(1)>` en `duenoNombre` o en el mensaje del back se ve como texto, no se ejecuta.
- Mis pedidos: el aviso de éxito muestra el texto del back («…Quedan $200.00 a favor de …») y espera Aceptar cuando hubo dinero.
- `DELETE /v1/pedidos/delete/{id}` lleva `&destinoDinero=` solo cuando se eligió.

## 2026-12-20 · Ticket con la hora: la del pedido y la de cuando se imprime o se envía

**Qué se hizo:** el ticket decía solo el día. Ahora el renglón del folio trae también la hora del pedido («20/12/2026 17:26 hrs»), y el ticket de un pedido que ya existe (reimpreso o reenviado) agrega «Ticket del: dd/MM/yyyy HH:mm hrs» con el momento en que se armó. Pedido del dueño, 2026-12-20.
**Dónde vive:** `shared/ticket.util.ts` (`fmtHora`, `fechaHoraDeAhora`, `fechaConHora`, `generarHtmlTicket`, `generarTextoWhatsapp`).

**Debe comprobar:**
- `fmtHora('20/12/2026, 05:26 p. m.')` → `17:26`; con `12:10 a. m.` → `00:10`; con `12:30 p. m.` → `12:30`; con `17:26` (sin a. m./p. m.) → `17:26`.
- `fmtHora('20/12/2026')` y `fmtHora('2026-12-20')` → `''` (no inventa «00:00»); el folio muestra solo la fecha.
- `fmtHora('2026-12-20T23:26:00Z')` → la hora local (en México, `17:26`). `fmtHora()` sin nada → la hora de ahora.
- Reimprimir el ticket de un pedido (Mis pedidos o Detalle) → «Folio #N  20/12/2026 17:26 hrs» y debajo «Ticket del: <hoy> <hora de ahora> hrs».
- Ticket de una venta nueva (Venta directa, Cobrar, abono): no trae `fecha`, así que muestra la fecha y hora de ahora en el folio y **no** sale el renglón «Ticket del».
- Texto de WhatsApp de un pedido que ya existe: «Folio #N — 20/12/2026 17:26 hrs» y la línea «Ticket del …».
- El correo del ticket (`ticket-correo.util.ts`) muestra los mismos renglones.

## 2026-12-20 · Historial Mercado Pago: «Rango MP» sin resultados y título

**Qué se hizo:** el título ya no dice «Historial Mercado Pago 1»; la consulta «Rango MP» que vuelve vacía muestra «No hay registros para mostrar.» (antes no salía nada); en «Rango MP» ya no sale «Pedido #0» porque Mercado Pago no trae el pedido.
**Dónde vive:** `HistorialMpComponent` (`rangoMpConsultado`, `setModo`, `cargar` caso `'mp'`) y su HTML.

**Debe comprobar:**
- El encabezado dice «Historial Mercado Pago», sin número.
- Rango MP, Consultar con un rango que MP devuelve vacío → sale «No hay registros para mostrar.».
- Rango MP antes de pulsar Consultar → no sale el mensaje de vacío.
- Cambiar de Rango MP a otra pestaña y volver → el mensaje de vacío no se queda de la consulta anterior.
- Rango MP con resultados → cada tarjeta no muestra el renglón «Pedido» (pedidoId 0); en Todos / Por pedido sí sale «Pedido #N».
- Error del back en Rango MP → Swal «Error al cargar historial» con el `mensaje` del back.

## 2026-12-20 · Clientes (admin): editar un cliente que no tiene dirección

**Qué se hizo:** al abrir un cliente sin direcciones ya no aparece una «Dirección 1» vacía con campos obligatorios; sale el aviso «Este cliente no tiene direcciones guardadas…» y «Guardar cambios» se puede usar. Una dirección recién agregada se puede quitar aunque sea la única.
**Dónde vive:** `ClientesMostrarComponent` (`cargar`, `direccionesGuardadas`, `sePuedeQuitarDireccion`) y su HTML.

**Debe comprobar:**
- Cliente sin direcciones → no hay tarjeta de dirección, sale el aviso, y cambiar el apellido materno habilita «Guardar cambios»; al guardar, «Cliente actualizado» y el cambio queda.
- Cliente sin direcciones → «Agregar» pone una tarjeta con «Eliminar»; quitarla vuelve al aviso y deja guardar.
- Cliente sin direcciones → «Agregar» y dejarla a medias (sin código postal) → «Guardar cambios» gris hasta completarla o quitarla.
- Cliente con 1 dirección guardada → no sale «Eliminar» en ella (no se puede dejar sin dirección por accidente); con 2 → sale en las dos.
- Cliente con 1 dirección guardada + 1 agregada → «Eliminar» en ambas; quitar la agregada deja la guardada sin botón.
- Después de guardar se recarga y el conteo de direcciones guardadas se actualiza (la agregada ya cuenta como guardada).

## 2026-12-24 · Filtro de admin: «Código generado» y «Código real» marcados a la vez traen los dos

**Qué:** con las dos casillas marcadas no se mandaba nada de código y el back escondía los generados (BRD-). Ahora se manda
`todosLosCodigos=true`.
**Dónde:** `productos/producto/all/all.component.ts` y `variante/buscar/buscar.component.ts` (getter `paramTodosLosCodigos`);
`ProductoService.adminFiltrar` y `VarianteService.adminFiltrar`.

**Debe comprobar:**
- Las dos casillas marcadas → la petición lleva `todosLosCodigos=true` y la lista muestra productos BRD- y con código real.
- Solo «Código generado» → `codigoGenerado=true`, sin `todosLosCodigos`; solo «Código real» → `codigoGenerado=false`.
- Ninguna marcada → no se manda ninguno de los dos (salen solo reales, como antes).
- «✕ Limpiar filtros» deja las dos desmarcadas y la petición ya sin `todosLosCodigos`.
- Lo mismo en Artículos (Tienda → Buscar).

## 2026-12-25 · Clientes: dar de baja sin borrar nada, y reactivar

**Qué:** botón «Dar de baja» en Clientes → Buscar, botón «Ver dados de baja» para ver la lista de bajas, y «Reactivar» ahí.
Todo depende de la acción `baja-cliente` (back: `migration_cliente_baja.sql`, solo ROLE_ADMIN).
**Dónde:** `clietes/clientes-buscar/*` (`toggleBajas`, `darDeBaja`, `reactivar`, getter `puedeDarDeBaja`);
`ClienteService.buscarClientes(…, activos)`, `darDeBaja`, `reactivar`; `IClienteBusquedaDto.fechaBaja`.

**Debe comprobar:**
- Sin la acción `baja-cliente` no se ve ni el botón 🚫 ni «Ver dados de baja».
- «Dar de baja» pide confirmación, llama `PUT /v1/clientes/{id}/baja` y el cliente sale de la lista.
- «Ver dados de baja» manda `activos=false`, muestra la fecha de baja y el nombre real, y solo el botón ♻ (más 👁).
- «Reactivar» llama `PUT /v1/clientes/{id}/reactivar` y el cliente vuelve a la lista normal.
- La búsqueda por nombre funciona igual en las dos vistas; cambiar de vista regresa a la página 1.
- Venta directa: un cliente dado de baja ya no sale al buscar cliente.
- Pedidos, tickets y gráficas muestran «Cliente dado de baja» en lugar del nombre.

## 2026-12-29 · Mis pedidos: acomodo de buscador, filtros y orden (solo visual)

**Qué:** buscador, «Filtros» y «Ordenar» en una fila de la misma altura, avisos debajo y «Historial Mercado Pago» a la derecha.
**Dónde:** `pedidos/mis-pedidos/mis-pedidos.component.{html,scss}`.

**Debe comprobar:**
- En PC los tres controles quedan alineados, haya o no aviso debajo.
- En celular el buscador ocupa el ancho completo y «Filtros» y «Ordenar» quedan abajo, sin desbordar.
- El cliente (no admin) solo ve el buscador y, si escribe letras, el aviso debajo.

### 2027-01-01 — «Pasar a Pagado» en un pedido unido no hacía nada (hotfix)
Dónde vive: `DetallePedidoComponent.abrirFormAbono` y `alCargarGrupo`; `GrupoPedidoComponent.mostrarAbono`.

Debe comprobar:
- [ ] Apartado / Ir pagando **unido** con saldo → «Pasar a Pagado» abre «Abonar al grupo» (Apartados: «Pagar el grupo completo», monto fijo = saldo del grupo) y lo trae a la vista; no sale el formulario del pedido solo.
- [ ] Unido con «Agregar pedidos» o «Separar» abierto → al dar «Pasar a Pagado» se cierran y queda el abono.
- [ ] Unido con el abono del grupo ya abierto y un monto escrito → «Pasar a Pagado» no borra el monto.
- [ ] Unido con `saldoGrupo` 0 → aviso «El grupo ya está pagado».
- [ ] Clic en «Pasar a Pagado» antes de que responda `/por-pedido` y el pedido resulta unido → se abre el abono del grupo.
- [ ] Pedido **suelto** a crédito → «Pasar a Pagado» abre «Registrar abono» y la pantalla baja hasta el formulario (probar a 360 px).
