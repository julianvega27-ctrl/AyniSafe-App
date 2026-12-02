# Spec Delta

## ADDED Requirements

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
