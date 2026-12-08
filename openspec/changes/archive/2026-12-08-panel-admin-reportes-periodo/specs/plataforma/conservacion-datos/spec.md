# Spec Delta

## ADDED Requirements

### Requirement: Informes de sede a los 12 meses
Un informe mensual archivado MUST eliminarse a los 12 meses del inicio de su periodo, de modo que no sobreviva a los expedientes de los incidentes que detalla. Después de eliminarlo, su consulta MUST responder como ante un informe inexistente. Los registros de generación y descarga MUST conservarse sin contenido hasta 12 meses después de cada evento, como la demás auditoría.

#### Scenario: Informe vencido
- **WHEN** pasan 12 meses desde el 1 de noviembre de 2026
- **THEN** el informe de noviembre de 2026 de cada sede deja de existir y su descarga responde 404

#### Scenario: Expediente posterior al informe
- **WHEN** un incidente se cerró el 30 de noviembre de 2026
- **THEN** el informe que lo detalla vence el 1 de noviembre de 2027, antes que su expediente

### Requirement: Restituciones sin efecto sobre los plazos
Archivar o restituir un incidente MUST NOT modificar ni reiniciar ningún plazo de conservación. Un incidente restituido cuyo expediente vence MUST eliminarse igual que cualquier otro.

#### Scenario: Restitución cerca del vencimiento
- **WHEN** se restituye un incidente cuyo expediente vence en 5 días
- **THEN** a los 5 días se elimina y deja de verse en la bandeja
