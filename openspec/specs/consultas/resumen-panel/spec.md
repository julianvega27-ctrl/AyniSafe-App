# consultas/resumen-panel Specification

## Purpose

Inicio del panel institucional con cifras calculadas en el ámbito de cada rol, sin datos de ejemplo ni información restringida (RF34, precisión de 23/11/2026 del panel).

## Requirements

### Requirement: Inicio del operador
`GET /panel/resumen` para un operador MUST calcular, sobre los incidentes en que participa su sede dentro de su ámbito vigente:
- casos abiertos sin responsable de su institución;
- casos abiertos asignados a él;
- conteo por estado abierto (REGISTRADO, EN_REVISION, EN_ATENCION);
- cerrados en los últimos 7 días, separados en ATENDIDO y DESCARTADO;
- los 6 incidentes más recientes con referencia, categoría, estado y prioridad.

MUST NOT incluir descripción, teléfono, código, datos sanitarios ni incidentes ajenos a su sede.

#### Scenario: Sede sin casos
- **WHEN** la sede no participa en ningún incidente
- **THEN** los conteos son cero calculados y la lista de recientes está vacía, sin datos de ejemplo

#### Scenario: Aislamiento
- **WHEN** existen incidentes de otra sede o institución
- **THEN** no aparecen en los conteos ni en la lista

### Requirement: Inicio del administrador
`GET /panel/resumen` para un administrador MUST calcular sobre el área piloto:
- enrutamientos pendientes de designación;
- asignaciones activas que requieren reasignación;
- sedes operativas y operadores activos;
- conteo por estado de los incidentes abiertos;
- cerrados en 7 días por resultado;
- tiempo promedio en minutos desde el registro hasta la primera asignación de los incidentes registrados en los últimos 7 días, o `null` si no hay asignaciones.

MUST NOT incluir datos sanitarios, descripciones ni teléfonos.

#### Scenario: Promedio sin datos
- **WHEN** ningún incidente del período tiene asignación
- **THEN** el promedio es `null` y la web muestra «Sin datos»

#### Scenario: Rol ajeno
- **WHEN** un ciudadano o una solicitud sin sesión consulta el resumen
- **THEN** recibe 401 o 403

### Requirement: Frescura declarada del resumen
`GET /panel/resumen` MUST incluir el instante de cálculo de las cifras. El resumen del administrador MAY servirse con cifras calculadas hasta 30 segundos antes. El resumen del operador MUST calcularse en cada consulta y sus casos «míos» MUST reflejar al operador que consulta. Las cifras MUST corresponder al rol y al ámbito de quien consulta. La bandeja MUST seguir consultándose en tiempo real, sin esa antigüedad.

#### Scenario: Cifras recientes
- **WHEN** el administrador consulta dos veces con 10 segundos de diferencia
- **THEN** ambas devuelven el mismo instante de cálculo

#### Scenario: Cifras vencidas
- **WHEN** pasan más de 30 segundos desde el cálculo del resumen del administrador
- **THEN** la siguiente consulta recalcula y devuelve un instante nuevo

#### Scenario: Cifras propias
- **WHEN** dos operadores de la misma sede consultan el resumen
- **THEN** cada uno ve sus propios casos «míos», calculados en esa consulta

### Requirement: Tiempo de respuesta del resumen con volumen alto
Con el índice de asignaciones aplicado, el cálculo del resumen del administrador sobre el volumen del informe de base de datos MUST completarse sin barrer la tabla de asignaciones por incidente. El plan de ejecución MUST usar el índice de asignaciones por incidente.

#### Scenario: Plan de ejecución
- **WHEN** se analiza el plan del resumen del administrador sobre la base de carga
- **THEN** la búsqueda de la primera asignación usa el índice y no un recorrido secuencial por incidente

### Requirement: Inicio del operador sin incidentes archivados
La lista de incidentes recientes del inicio del operador MUST excluir los archivados para su sede sin restitución vigente. Los conteos de cerrados en los últimos 7 días MUST seguir incluyéndolos, porque son cifras y no dan acceso al caso.

#### Scenario: Cierre reciente ya archivado
- **WHEN** un incidente se cerró el 30 de noviembre y el 2 de diciembre ya existe el informe de noviembre
- **THEN** cuenta en los cerrados de 7 días, pero no aparece en los recientes
