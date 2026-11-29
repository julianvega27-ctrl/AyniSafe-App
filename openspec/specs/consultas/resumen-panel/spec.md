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
