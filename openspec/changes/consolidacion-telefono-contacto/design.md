# Design

## Context

El motivo está en `proposal.md` y los requisitos, en las specs delta. Puntos de partida observados en el código:

- **Teléfono del invitado.** Pertenece a Reportes (`envios_incidente.telefono_contacto`, escrito en `prisma-envios.adapter.ts:75`) y hoy no se lee en ninguna parte.
- **Teléfono de la cuenta.** Pertenece a Identidad (`usuarios.telefono` y `telefono_compartir_consentido_at`). `PrismaCuentasAdapter.obtenerPerfil` ya lee ambos.
- **Patrón de lectura autorizada.** La bandeja (`consultas/aplicacion/bandeja.use-case.ts`) autoriza por ámbito y participación (`participacionDe`) antes de llamar a Reportes. Las fotos usan este mismo patrón: Consultas autoriza, Reportes entrega y registra el acceso en `accesos_evidencia` (`LecturaEvidencias`).
- **Datos de la fila.** `FilaOperaciones`, la fila de Operaciones, trae `papel`, `estado`, `vinculado` y `responsableId` (la asignación activa de la institución del operador). Con eso basta para decidir el acceso sin consultar otra tabla de Operaciones.
- **Arquitectura.** `arquitectura:verificar` prohíbe importar internos de otro módulo. Las dependencias entre módulos se conectan en `src/composicion.ts`.

## Goals / Non-Goals

**Goals:**
- Una sola ruta de lectura del teléfono, autorizada en Consultas, entregada y auditada en Reportes, con el teléfono de la cuenta pedido a Identidad mediante un puerto.
- Que la revocación de la autorización tenga efecto inmediato. Por eso el teléfono de la cuenta se lee en cada consulta y no se copia al envío.

**Non-Goals:**
- Copiar el teléfono del perfil al envío en el momento de reportar.
- Notificar al ciudadano cada consulta.
- Eliminar la auditoría por plazos (cambio 10).

## Decisions

1. **Autorización en Consultas con los datos de la fila.** `BandejaInstitucional.contacto` resuelve el ámbito y `participacionDe`, igual que las fotos (404 si no participa). Después exige, en este orden:
   - `vinculado` falso; si no, 403 con motivo `vinculado`;
   - `estado` distinto de CERRADO; si no, 403 con motivo `cerrado`;
   - `papel` igual a `principal` y `responsableId` igual al operador; si no, 403 con motivo `no_responsable`.

   El orden da un motivo estable cuando hay varias causas. **Alternativa descartada:** un método nuevo en Operaciones. Duplicaría una lectura que la fila ya trae.
2. **Entrega y auditoría en Reportes (`LecturaContacto`).**
   - **Pasos:** lee la modalidad y el teléfono del envío. Si es una cuenta, pide a Identidad el teléfono autorizado mediante el puerto `TelefonoAutorizadoPort`. Si hay número, inserta el acceso en `accesos_contacto` y solo después lo devuelve. Si la inserción falla, responde 503 sin número.
   - **Ubicación de la auditoría:** va en Reportes porque el envío y su modalidad son suyos. Identidad solo responde la pregunta «¿teléfono autorizado de esta cuenta?».
   - **Alternativa descartada:** auditar en Consultas. Consultas no tiene tablas de negocio y rompería el patrón de las fotos.
3. **Contrato de Identidad `telefonoAutorizado(usuarioId)`.** Devuelve el número si la cuenta es ciudadana y activa, tiene teléfono y tiene una autorización vigente; si no, `null`. No distingue entre «sin teléfono» y «sin autorización», de modo que el operador no puede inferir si existe un número.
4. **Migración aditiva `accesos_contacto`.**
   - **Columnas:** `id`, `incidente_id` (FK a `envios_incidente`, RESTRICT), `usuario_id` (FK a `usuarios`), `modalidad` (CHECK `invitado`/`cuenta`) y `accedido_en`. Índice `(incidente_id, accedido_en)`.
   - **Sin columna para el número**, así la auditoría no puede contenerlo.
   - **Prueba de esquema:** se añade la tabla a la lista cerrada de `esquema.test.ts`.
5. **Respuestas HTTP.**
   - **200:** `{ modalidad, telefono, motivo }`, con `telefono` nulo y `motivo: 'no_compartido'` cuando no hay número que mostrar.
   - **403:** `CONTACTO_RESTRINGIDO`, con `motivo` en el cuerpo.
   - **404:** se reutiliza el de la bandeja.
   - **Cabeceras:** `no-store` y `nosniff`.
   - **Sin cuerpo en la petición:** es un GET.
   - **Errores:** el teléfono no entra en los mensajes de error ni en el logger.
6. **Web: el componente `TelefonoContacto` solo consulta cuando se pulsa el botón.** La visibilidad del bloque se calcula a partir del resumen ya recibido: `papel === 'principal'`, `responsable.esUsted`, estado no cerrado y `!vinculado`. Así coincide con la autorización de la API, que es quien decide. El número se guarda solo en el estado del componente y desaparece al desmontarlo.
7. **Contenido v4.** «Tu teléfono» y «Quién ve tu reporte» pasan a decir que el responsable de la institución principal puede ver el teléfono del invitado y, con autorización, el de la cuenta, mientras el caso está abierto, y que cada consulta queda registrada.

## Risks / Trade-offs

- **[Riesgo] Se libera la asignación justo después de autorizar.** → Es una lectura, no una escritura. La ventana es de milisegundos y la auditoría registra quién la obtuvo. No se bloquean filas de Operaciones para una lectura.
- **[Riesgo] Exposición nueva de un dato personal.** → La exposición es de una sola persona por caso, mientras el caso está abierto, con auditoría y `no-store`. Se excluye de la bandeja, los avisos y los logs, y cada exclusión tiene su prueba.
- **[Compromiso] El teléfono de la cuenta se lee en vivo.** Si el ciudadano cambia de número, el responsable ve el nuevo. Es coherente con la revocación inmediata.

## Migration Plan

La migración es aditiva (`20261203100000_accesos_contacto`). Se despliega con `npx prisma migrate deploy`, que en desarrollo se aplica sobre `ayni_safe_dev` antes de la prueba manual. Para volver atrás, se revierte el código: la tabla nueva queda sin uso.
