# operaciones/consulta-reglas Specification

## Purpose

Mostrar al administrador, sin permitir su edición, la matriz de enrutamiento y la tabla de prioridad vigentes con su versión, para que pueda explicar a quién llega cada categoría y qué prioridad propone (RF24, documento 11 §4).

## Requirements

### Requirement: Consulta de la matriz de enrutamiento vigente
`GET /administrador/reglas/enrutamiento` MUST devolver al administrador la versión de la matriz vigente y, por cada una de las 16 categorías, su institución principal, las instituciones simultáneas, si SAMU se añade condicionado a heridos y si aplica la regla de accidentes. MUST ser la misma regla que usa el enrutamiento.

#### Scenario: Matriz completa
- **WHEN** un administrador consulta la matriz
- **THEN** recibe la versión `matriz-09-v1` y 16 filas, una por categoría, con su principal y sus instituciones adicionales

#### Scenario: Coherencia con el enrutamiento
- **WHEN** se compara cada fila con la resolución de destinatarios de su categoría
- **THEN** la principal y las simultáneas coinciden

### Requirement: Consulta de la tabla de prioridad vigente
La misma respuesta MUST incluir la versión de la tabla de prioridad vigente y la prioridad inicial propuesta para cada categoría (Normal, Alta o Urgente).

#### Scenario: Prioridad por categoría
- **WHEN** un administrador consulta las reglas
- **THEN** recibe la versión `prioridad-categoria-v1` y la prioridad de las 16 categorías, por ejemplo Urgente para «Incendio»

### Requirement: Reglas sin edición y solo para el administrador
La ruta MUST aceptar solo lectura y responder 405 con cabecera `Allow` a cualquier otro método. MUST exigir sesión institucional de administrador: sin sesión 401 y con otro rol 403. La respuesta MUST NOT contener datos de incidentes.

#### Scenario: Intento de edición
- **WHEN** se envía PUT, PATCH, POST o DELETE a la ruta
- **THEN** se responde 405 sin cambios

#### Scenario: Operador
- **WHEN** un operador consulta la matriz
- **THEN** recibe 403
