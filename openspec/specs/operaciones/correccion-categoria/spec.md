# operaciones/correccion-categoria Specification

## Purpose

Permitir que el responsable asignado de la institución principal corrija la categoría de un incidente abierto con motivo, y recalcular en la misma operación destinatarios, permisos, prioridad propuesta y avisos, conservando el envío original y el historial (RF11, RF40, documento 11 §2 y documento 09 paso 8).

## Requirements

### Requirement: Corrección por el responsable de la principal
`POST /operador/incidentes/{id}/categoria` MUST aceptar exactamente `categoriaId` y `motivo` (10 a 500 caracteres) y aplicarse solo si el operador es el responsable activo de la institución principal, su sede participa dentro de su ámbito vigente y el incidente está abierto y no vinculado como duplicado. La categoría MUST pertenecer al catálogo activo y tener regla de enrutamiento. El ciudadano MUST NOT poder cambiar la categoría después de enviar.

#### Scenario: Corrección válida
- **WHEN** el responsable de la principal corrige Robo a Asalto con un motivo válido
- **THEN** la categoría vigente del incidente es Asalto y la respuesta indica la categoría, la prioridad y si su sede conserva el acceso

#### Scenario: Apoyo u otro operador
- **WHEN** lo intenta un operador de apoyo o un operador de la principal que no es el responsable
- **THEN** recibe 403 y nada cambia

#### Scenario: Cerrado o vinculado
- **WHEN** el incidente está cerrado o vinculado como duplicado
- **THEN** recibe 409 con el código correspondiente y nada cambia

#### Scenario: Misma categoría o categoría inválida
- **WHEN** envía la categoría vigente, una categoría inactiva o inexistente, un motivo fuera de rango o campos adicionales
- **THEN** recibe 409 `CATEGORIA_SIN_CAMBIO` o 400 con el campo inválido, y nada cambia

#### Scenario: No participante
- **WHEN** la sede del operador no participa en el incidente
- **THEN** recibe el mismo 404 que la bandeja

### Requirement: Recálculo de destinatarios y permisos
La corrección MUST resolver en la misma transacción los destinatarios con la matriz, la categoría nueva y la condición médica vigentes. Las sedes elegibles MUST participar con el papel nuevo, conservando la participación si ya existía. Las designadas MUST conservarse mientras su institución siga siendo destinataria. Los faltantes y la revisión médica pendiente MUST recalcularse.

#### Scenario: Cambia la principal
- **WHEN** se corrige Incendio a Robo
- **THEN** PNP participa como principal con sus sedes elegibles y las sedes de Bomberos quedan sin competencia y no ven el caso en su bandeja

#### Scenario: Institución que sigue como apoyo
- **WHEN** se corrige Robo a Vandalismo
- **THEN** PNP conserva su participación y su responsable, y Serenazgo se incorpora como simultánea

#### Scenario: Sin sede elegible
- **WHEN** la nueva principal no tiene sede elegible en el distrito
- **THEN** queda como faltante `sin_sede_elegible`, el resultado es ENRUTAMIENTO_PENDIENTE y el administrador lo ve en sus pendientes

#### Scenario: Condición desconocida
- **WHEN** se corrige a Accidente de tránsito un incidente sin evaluación médica
- **THEN** PNP es la principal y la revisión médica queda pendiente; no se interpreta como respuesta negativa

#### Scenario: Recuperar la competencia
- **WHEN** una corrección posterior vuelve a hacer elegible una sede que la había perdido
- **THEN** su participación se reactiva con el papel vigente, sin duplicarse

### Requirement: Pérdida de competencia
Una sede que deja de corresponder tras la corrección MUST quedar sin competencia, sin borrarse su participación. MUST perder el acceso operativo (bandeja, resumen, atención, fotos, evaluación, teléfono, mapa operativo y panel) y dejar de recibir avisos del caso. Su historial y sus actuaciones MUST conservarse. En la sección Historial del panel, la sede MUST ver solo las entradas de su institución registradas hasta el retiro.

#### Scenario: Sede de la institución retirada
- **WHEN** Bomberos deja de ser destinatario tras una corrección
- **THEN** sus operadores no ven el caso en la bandeja, el resumen responde el 404 de no participante y el historial conserva sus actuaciones

### Requirement: Asignaciones tras la corrección
La asignación activa de una sede que queda sin participación vigente MUST liberarse en la misma transacción, con entrada `liberar` en el historial. El responsable de una institución que pasa de principal a apoyo MUST conservar su asignación. Si la nueva principal tiene una sola sede con un solo operador activo, MUST aplicarse la asignación automática.

#### Scenario: El responsable pierde la competencia
- **WHEN** el responsable de Bomberos corrige Incendio a Robo
- **THEN** su asignación queda liberada, la respuesta indica que su sede no conserva el acceso y el historial registra la corrección y la liberación

#### Scenario: Nueva principal con operador único
- **WHEN** la nueva principal participa con una sede que tiene un solo operador activo
- **THEN** ese operador queda asignado con actor «sistema» en la misma transacción

### Requirement: Historial y conservación del original
Cada corrección MUST registrar en el historial la categoría anterior y la nueva, el actor, la institución, el instante y el motivo, y MUST registrar la auditoría del enrutamiento (antes y después, origen `reclasificacion`). El envío original MUST conservar la categoría elegida por el ciudadano.

#### Scenario: Original intacto
- **WHEN** se corrige la categoría
- **THEN** los originales del envío conservan la categoría elegida y el historial muestra ambas con el motivo

### Requirement: Avisos a las nuevas sedes
La corrección MUST publicar `EnrutamientoResuelto` con origen `reclasificacion`. Los operadores activos de las sedes recién incorporadas MUST recibir un aviso de incorporación; quienes ya tenían aviso del caso MUST NOT recibir otro. Las sedes sin competencia MUST NOT recibir avisos posteriores del caso. Los avisos MUST NOT incluir el motivo ni datos sanitarios.

#### Scenario: Nueva sede avisada
- **WHEN** la corrección incorpora una sede de Serenazgo
- **THEN** sus operadores activos reciben un aviso de incorporación del caso y los de PNP no reciben otro

### Requirement: Categoría vigente en las vistas
La bandeja, el resumen, el mapa operativo, el panel, la publicación, los avisos y el seguimiento ciudadano MUST mostrar la categoría vigente. Una publicación vigente MUST actualizar su categoría en la misma transacción.

#### Scenario: Incidente publicado
- **WHEN** se corrige la categoría de un incidente con publicación vigente
- **THEN** el mapa público muestra la categoría nueva

#### Scenario: Seguimiento ciudadano
- **WHEN** el autor consulta su incidente después de la corrección
- **THEN** ve la categoría vigente, sin el motivo ni el actor
