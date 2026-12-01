# Design

## Context

- **Identidad** gestiona la organización en `PrismaOrganizacionAdapter`. Cada operación abre su propia transacción de Prisma, pero Identidad no publica eventos.
- **Operaciones** decide si una asignación «requiere reasignación» en `ServicioAtencion.listarAsignaciones()`. Ocurre cuando falta el operador, su cuenta no está activa, su sede no es operativa o cambió de sede. El dato se lee con la fachada de Identidad (`operadoresAtencion.describir`).
- **Alertas** crea los avisos en el consumidor `alertas.avisos`, sobre el Outbox (ADR-004). La plantilla `ADMIN_REASIGNACION` y el prefijo de clave `reasig` existen desde P8, pero no se usan.
- **La web** ya lleva los avisos `ADMIN_*` a Inicio, donde está la tarjeta «Responsables activos».
- **El Historial** (`GET /panel/historial`, Consultas) solo cubre `historial_incidente`.

## Goals / Non-Goals

**Goals:**
- Que cada tarea de reasignación que nace al suspender un operador o deshabilitar una sede llegue como aviso a los administradores activos, una sola vez por asignación.
- Auditar los cambios de organización y mostrarlos al administrador.

**Non-Goals:**
- Pedir motivo en las rutas de organización (ver «Fuera de alcance» en la propuesta).
- El push de esos avisos (cambio 13).
- Cambios en la app móvil.

## Decisions

### D1. Dos eventos de Identidad, publicados en la transacción del cambio

- **`OperadorSuspendido` v1.** Agregado: el operador. Carga: `{ sedeId }`.
- **`SedeDeshabilitada` v1.** Agregado: la sede. Carga: `{ institucion, causa }`, con `causa` igual a `deshabilitada` o `suspendida`.

El adaptador recibe un `PublicadorEventos` opcional y lo llama con su cliente transaccional, convertido en `ContextoTransaccional`. Si la transacción se revierte, no queda evento.

Solo se publica cuando el estado cambia:
- **Operador:** de `activo` o `pendiente_activacion` a `suspendido`. Un operador pendiente no tiene asignaciones, pero el evento es barato y mantiene la regla simple.
- **Sede:** de `habilitada_atencion = true` a `false`, sea por `DELETE …/habilitacion` o por `PATCH` con `activa: false`.

*Alternativa descartada:* un solo evento genérico `ResponsableNoDisponible`. Mezcla dos hechos de dominio distintos y obliga a una carga condicional.

### D2. El consumidor recalcula las tareas al procesar

`alertas.avisos` suscribe los dos tipos nuevos. Al procesar un evento pide `asignacionesPorReasignar()` a un puerto nuevo de Alertas. La composición lo implementa con `ServicioAtencion.porReasignar()`, que filtra las asignaciones activas de incidentes abiertos con `requiereReasignacion` y añade `incidenteId`, `operadorId` y `sedeId`.

El consumidor se queda con las asignaciones del operador del evento, o con las de la sede del evento. Por cada una crea un aviso `ADMIN_REASIGNACION` para cada administrador activo:
- **clave:** `reasig:<asignacionId>`, de modo que repetir la entrega o recibir los dos eventos no duplica el aviso;
- **texto:** sale de la referencia y la categoría vigentes del incidente.

Si el operador se reactivó o la sede se habilitó antes de procesar, la asignación ya no requiere reasignación y no se avisa. Es la misma regla de «datos vigentes al procesar» que usan los demás avisos.

*Alternativa descartada:* calcular las asignaciones dentro de la transacción de Identidad. Identidad tendría que leer tablas de Operaciones, y las reglas de dependencia lo prohíben.

### D3. Tabla `historial_organizacion` en Identidad

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid | — |
| `accion` | text | CHECK con la lista cerrada |
| `institucion_id` | text | nulo si no aplica |
| `sede_id` | uuid | nulo si no aplica |
| `operador_id` | uuid | nulo si no aplica |
| `campos` | text[] | nombres de los campos cambiados, nunca sus valores |
| `actor_usuario_id` | uuid | — |
| `creado_en` | timestamptz(3) | `clock_timestamp()` |

Índice: `(creado_en DESC, id DESC)`.

No hay claves foráneas: la auditoría no debe impedir ni depender de otros borrados, igual que en `tareas_conservacion`.

Acciones de la lista cerrada:
- `institucion_actualizada`;
- `sede_creada`, que incluye al operador inicial;
- `sede_actualizada`;
- `cobertura_reemplazada` y `competencias_reemplazadas`;
- `sede_habilitada` y `sede_deshabilitada`;
- `operador_agregado`, `operador_suspendido` y `operador_reactivado`;
- `invitacion_reenviada`.

La entrada se inserta en la misma transacción que el cambio. Para `sede_habilitada`, `sede_deshabilitada`, `operador_suspendido` y `operador_reactivado` solo se registra si el estado cambió. Las demás se registran en cada mutación confirmada.

### D4. Consulta solo para el administrador, en Identidad

`GET /administrador/organizacion/historial?desde&hasta&cursor` acepta lo mismo que el Historial de incidentes:
- **periodo:** por defecto los últimos 7 días; máximo 31 días; 422 si es inválido;
- **paginación:** 50 entradas por página y cursor `<instante>_<id>` de la última entrada, el mismo formato que `GET /panel/historial`.

Cada entrada lleva:
- `id`, `accion`, `instante` y `campos`;
- `institucion`, el enumerado o nulo;
- `sede`, como `{ id, nombre }` o nulo;
- `operador`, como `{ nombre }` o nulo;
- `actorNombre`.

No lleva correos, teléfonos, direcciones ni valores de los campos. La ruta exige sesión de administrador, como las demás de `/administrador/organizacion`.

*Alternativa descartada:* servirla desde Consultas. Consultas tendría que leer tablas de Identidad o duplicar la fachada; el dueño de los datos es Identidad.

### D5. Web

`HistorialPanel` añade, solo para el administrador, la sección «Cambios de organización» con:
- su propio filtro de periodo;
- carga, fallo con reintento, periodo inválido, vacío y paginación;
- los componentes `Campo`, `Boton`, `Mensaje`, `FalloDeConexion` y la línea de tiempo existentes, sin estilos nuevos.

El aviso «Alcance del historial» deja de declarar la auditoría pendiente.

### D6. Conservación

`purgaAuditoriaIdentidad` borra además, por lotes, las entradas de `historial_organizacion` con más de 12 meses (documento 11 §7, auditoría de decisiones). No conserva la más reciente, porque el estado vigente está en las propias tablas.

## Risks / Trade-offs

- **Lista de asignaciones limitada.** `porReasignar` usa la lista de asignaciones activas, con el límite `LIMITE_ASIGNACIONES` del panel. En el piloto el volumen es bajo. Se declara en la evidencia.
- **Nuevos administradores.** Un administrador que se activa después del evento no recibe el aviso de una tarea antigua, pero la ve en Inicio.
- **Evento sin aviso.** Si no hay administradores activos, el evento se procesa sin crear avisos.

## Migration Plan

1. Migración `20261208100000_historial_organizacion`: la tabla, el CHECK y el índice. Aplicarla en `ayni_safe_dev` y `ayni_safe_test`.
2. Desplegar la API: los eventos nuevos solo se generan con cambios nuevos, sin reproceso.
3. Reversión: revertir el código basta. La tabla puede quedarse; los eventos sin consumidor quedan procesados por el Outbox, que no crea entregas para tipos sin suscriptor.

## Open Questions

- ¿Deben pedir motivo las acciones de organización? Por ahora, no (ver la propuesta).
