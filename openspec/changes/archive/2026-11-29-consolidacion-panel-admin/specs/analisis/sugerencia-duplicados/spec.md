# Spec Delta

## ADDED Requirements

### Requirement: Edición de los parámetros de duplicados por el administrador
`PUT /administrador/reglas/duplicados` MUST permitir a un administrador registrar una versión nueva con distancia entera de 100 a 1.000 m, ventana entera de 30 a 360 min y motivo de 10 a 500 caracteres, guardando actor y fecha. «Misma categoría» MUST mantenerse activa y no editarse. Fuera de rango o sin cambios MUST responder 422 sin crear versión. Sin sesión 401; otro rol 403.

#### Scenario: Cambio válido
- **WHEN** un administrador registra 500 m y 90 min con motivo
- **THEN** recibe 200, la versión nueva queda vigente y las evaluaciones posteriores la usan

#### Scenario: Fuera de límites
- **WHEN** se envían 2.000 m o 10 min
- **THEN** recibe 422 y la versión vigente no cambia

#### Scenario: Intento de desactivar misma categoría
- **WHEN** el cuerpo incluye `mismaCategoria: false`
- **THEN** recibe 422 sin crear versión

#### Scenario: Operador
- **WHEN** un operador intenta el cambio
- **THEN** recibe 403

### Requirement: Consulta de los parámetros de duplicados y su historial
`GET /administrador/reglas/duplicados` MUST devolver al administrador la versión vigente, los límites admitidos y el historial de versiones con fecha, valores, motivo y nombre del actor, del más reciente al más antiguo. MUST NOT incluir sugerencias ni datos de incidentes.

#### Scenario: Historial
- **WHEN** existen la versión inicial y un cambio
- **THEN** el administrador recibe ambas versiones en orden descendente con sus valores y motivo
