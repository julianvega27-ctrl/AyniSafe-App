# Proposal

## Why

RF34 y el documento 11 §6 piden que el administrador reciba avisos de las designaciones pendientes y de las **tareas de reasignación**. El documento 11 §5 dice que deshabilitar una cuenta o una sede deja una tarea visible de reasignación. Hoy esa tarea solo se ve en Inicio y en «Responsables activos»: no genera aviso, porque Identidad no publica ningún evento al suspender un operador ni al deshabilitar una sede (pendiente C5 de `docs/validacion/p8-avisos.md`). La plantilla `ADMIN_REASIGNACION` existe, pero nadie la usa.

RF17 pide además la trazabilidad de las acciones. Los cambios de instituciones, sedes, coberturas, competencias y operadores no tienen tabla de auditoría. El Historial lo declara como pendiente (spec `consultas/historial-auditoria`, requisito «Auditoría de organización pendiente»).

Es el cambio 12 del plan de consolidación (`docs/revision-consolidacion.md` §9, prioridad C). Por la decisión 1 del 29/11/2026 entra en el Sprint 2.

## What Changes

- **Eventos de Identidad (C5).** Al suspender un operador, Identidad publica `OperadorSuspendido` en la misma transacción. Al deshabilitar una sede para atención, sea directamente o al suspenderla, publica `SedeDeshabilitada`. Los eventos solo se publican si el estado cambia de verdad. Su carga lleva solo identificadores y enumerados.
- **Aviso al administrador.** El consumidor `alertas.avisos` atiende los dos eventos nuevos. Pide a Operaciones las asignaciones activas que **siguen** necesitando reasignación (incidente abierto y responsable no disponible) del operador o de la sede afectados. Por cada una crea un aviso `ADMIN_REASIGNACION` a cada administrador activo, con la clave `reasig:<asignación>`. Si el operador se reactivó antes de procesar el evento, no hay aviso. El texto no incluye el nombre del operador ni el motivo.
- **Auditoría de organización.** Identidad crea la tabla `historial_organizacion` y registra en la misma transacción cada cambio confirmado: institución, alta y edición de sede, cobertura, competencias, habilitación, alta, suspensión y reactivación de operadores, y reenvío de invitación. Cada entrada guarda el actor y los nombres de los campos cambiados, sin sus valores.
- **Consulta.** `GET /administrador/organizacion/historial` (solo el administrador) lista esos cambios con periodo (por defecto 7 días, máximo 31) y paginación por cursor. Devuelve los nombres de la sede, el operador y el actor, sin correos ni teléfonos.
- **Panel web.** El Historial del administrador añade la sección «Cambios de organización», con sus propios periodo, carga, error, vacío y paginación. Además se retira el aviso de auditoría pendiente.
- **Conservación.** La purga de auditoría de Identidad (cambio 10) borra también las entradas de `historial_organizacion` con más de 12 meses (documento 11 §7).

**Fuera de alcance, declarado:**
- **Motivo en los cambios de organización:** las rutas de P3 no lo piden, y exigirlo cambiaría su contrato y el formulario. Queda como decisión pendiente del responsable.
- **Push de los avisos del administrador:** depende del cambio 13 (FCM).
- **App móvil:** no tiene perfil de administrador; no cambia.
- **Desactivar una institución:** no genera evento, porque exige no tener sedes habilitadas y cada deshabilitación ya generó el suyo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `identidad/organizacion-institucional`: eventos al suspender un operador o deshabilitar una sede, auditoría de los cambios y su consulta.
- `alertas/avisos`: el administrador recibe avisos de reasignación pendiente.
- `consultas/historial-auditoria`: se retira el requisito «Auditoría de organización pendiente»; la auditoría vive en Identidad.
- `web/panel-institucional`: el Historial del administrador muestra los cambios de organización.

## Impact

- **BD:** migración nueva con la tabla `historial_organizacion`, su CHECK de acciones y el índice por fecha.
- **API:**
  - Identidad: adaptador de organización con publicador de eventos y auditoría; caso de uso y ruta de consulta.
  - Alertas: el generador consume los dos eventos nuevos y gana un puerto de asignaciones por reasignar.
  - Operaciones: `ServicioAtencion.porReasignar()`.
  - Composición, `main.ts` y arnés de pruebas; purga de auditoría de Identidad.
- **Contrato:** `openapi.yaml`, con una versión menor nueva por la ruta de historial.
- **Web:** sección nueva en `HistorialPanel` y cliente de la API.
- **Pruebas:** Jest de unidad (generador, auditoría) e integración con PostgreSQL (evento, aviso, idempotencia, reactivación previa, auditoría, permisos, periodo y purga); Vitest de la sección web.
