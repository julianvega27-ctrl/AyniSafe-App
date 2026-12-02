# Spec Delta

## ADDED Requirements

### Requirement: Frescura declarada de los indicadores
`GET /panel/indicadores` MAY servir resultados calculados hasta 60 segundos antes para el mismo rol, ámbito y período, y MUST incluir el instante de cálculo. Un período, ámbito o rol distinto MUST NOT reutilizar el resultado. Las reglas de umbral de cinco incidentes y de datos excluidos MUST aplicarse antes de guardar el resultado.

#### Scenario: Mismo período
- **WHEN** el administrador consulta dos veces el mismo período con 20 segundos de diferencia
- **THEN** ambas respuestas tienen el mismo instante de cálculo

#### Scenario: Otro período
- **WHEN** consulta un período distinto
- **THEN** se calcula de nuevo

#### Scenario: Umbral
- **WHEN** una dimensión tiene menos de cinco incidentes
- **THEN** la respuesta guardada y la servida omiten esa cifra igual que sin caché

### Requirement: Cálculo con índice de asignaciones
El cálculo del tiempo hasta la asignación MUST buscar la primera asignación de cada incidente mediante un índice por incidente y MUST NOT recorrer la tabla de asignaciones completa por cada incidente de la ventana.

#### Scenario: Volumen alto
- **WHEN** se calculan los indicadores sobre la base de carga con más de 20.000 incidentes
- **THEN** el plan de ejecución usa el índice por incidente
