# Sincronización CAMBIOS_FRONT.md entre front y back

> Movido desde `CLAUDE.md` (2026-11-28). **No es una regla de trabajo diario**: es el
> procedimiento que se usaba cuando todo era local y no había nube, para enterarse de los
> cambios del back. Se conserva completo como referencia.
>
> Úsalo cuando el dueño diga "baja/revisa los cambios" del repo compartido.

---

# REGLA — SINCRONIZACIÓN `CAMBIOS_FRONT.md` CON REPO COMPARTIDO FRONT/BACK (2026-07-21)

> Existe un repositorio **aparte**, fuera de este proyecto, que sirve de punto de encuentro entre
> front y back: `D:\proyectos\documentos_front_back_nodevedaades_jade` (repo git propio, remoto
> `github.com:abel1313/documentos_front_back_nodevedaades_jade.git`). Tiene su propia copia de
> `CAMBIOS_FRONT.md` — ahí el back sube los cambios de API que le tocan al front, y ahí también
> debe quedar reflejado lo que el front (yo) necesita preguntarle al back (dudas, consultas,
> notas de bugs). Es el canal de ida y vuelta entre los dos equipos.

## ⚠️ Corrección del flujo (mismo día, 2026-07-21) — el repo compartido es ahora la fuente primaria

El usuario aclaró el flujo: **de aquí en adelante, cualquier duda/consulta mía para el back sobre
`CAMBIOS_FRONT.md` se escribe directamente en la copia del repo compartido**
(`D:\proyectos\documentos_front_back_nodevedaades_jade\CAMBIOS_FRONT.md`), no en la de este
proyecto. La copia de este proyecto (`d:\proyectos\producto_venta_online\CAMBIOS_FRONT.md`) se
actualiza **solo al final**, cuando el usuario diga que ya se terminó de revisar/discutir — momento
en el que se pasa (sincroniza) todo lo nuevo del repo compartido hacia acá.

## Flujo de trabajo (vigente)

1. **Cuando el usuario diga "baja/revisa los cambios" (o equivalente)** → ir a
   `D:\proyectos\documentos_front_back_nodevedaades_jade`, `git pull`, y diffear su
   `CAMBIOS_FRONT.md` contra el de este proyecto (mismo método de diff-contra-HEAD que se usa para
   deduplicar — ver `project_cambios_front_duplication` en memoria) para ver qué puso el back de
   nuevo. **Solo revisar y reportar en el chat — todavía NO tocar el archivo de este proyecto.**
2. **Cualquier duda/consulta nueva que yo tenga para el back** → escribirla directo en
   `D:\proyectos\documentos_front_back_nodevedaades_jade\CAMBIOS_FRONT.md` (no en la copia de este
   proyecto), dejar el commit listo en ese repo aparte (avisando antes de hacer `git push`, es un
   repo con remoto propio en GitHub).
   - ⚠️ **Esto NO es solo para dudas — aplica también a cualquier fix/cambio que termine de
     implementar que sea relevante para el back**, aunque haya sido 100% front y no haya
     necesitado ningún cambio de su lado (ej. un bug causado por cómo el back manda un campo,
     aunque la solución haya sido solo del front). Regla general: **cada vez que termine de
     implementar algo en esta sesión de trabajo con el back, anotarlo ahí de una vez** —
     no esperar a que el usuario lo pida cada vez.
3. **Cuando el usuario diga que ya se terminó** (la ronda de revisión/discusión) → recién ahí
   sincronizar todo lo nuevo del repo compartido hacia `CAMBIOS_FRONT.md` de este proyecto, con el
   mismo método de diff para no perder ni duplicar nada.
4. Son dos repos git independientes (`producto_venta_online` vs
   `documentos_front_back_nodevedaades_jade`) — la sincronización es copiar/mezclar contenido del
   archivo, **no** un merge de git entre ambos.

## 📡 Radar — pendiente de sincronizar a este proyecto (actualizado 2026-07-21)

El repo compartido tiene contenido nuevo que **todavía no está en la copia de este proyecto**
(no sincronizar hasta que el usuario diga "ya terminamos"):

- **Respuesta completa del back a la "CONSULTA AL BACK" de carga rápida de imágenes** (sección
  `## ✅ RESPUESTA DEL BACK a la consulta de arriba`, al final del archivo compartido). Resumen:
  1. Nuevo endpoint **`DELETE /v1/carga-imagenes/{productoId}`** — borra el borrador de verdad
     (producto + variante + imagen local + intenta borrar en el micro de imágenes). Responde
     **400** si el producto ya tiene código real asignado (protección para no borrar algo ya
     completado por accidente).
  2. **No hace falta endpoint nuevo** para recuperar los pendientes (`EXITOSO` sin completar +
     `FALLIDO`) al recargar la pantalla: combinar
     `GET /v1/productos/admin/filtrar?codigoGenerado=true&habilitado=false` (pagina) +
     `GET /v1/carga-imagenes/estado?productoIds=...` para clasificar por `estadoImagen`. El back
     **recomienda migrar y dejar de usar `GET /fallidas`** (que no pagina y solo trae los
     `FALLIDO`, no los `EXITOSO` sin completar).
  3. `/fallidas` se queda sin paginar por ahora — recomendación es migrar al punto 2 en vez de
     pedir paginación ahí.
  4. El `DELETE` del punto 1 sí intenta borrar la imagen en el micro (9096) — best-effort, si falla
     solo queda un warning en el log del back.
  5. Sin límite de reintentos en `reintentar-imagen` — confirmado, no se agregó tope.
  6. Sin limpieza automática/TTL todavía — backlog, no bloquea nada.
- **✅ Ya implementado en el front (2026-07-22)** — ver sección
  "FIX CARGA RÁPIDA DE IMÁGENES — DELETE REAL + RECUPERACIÓN DE EXITOSO SIN COMPLETAR" más abajo.
  Pendiente solo sincronizar esta respuesta del back hacia el `CAMBIOS_FRONT.md` de este proyecto
  (cuando el usuario diga que ya terminamos la ronda de revisión).
