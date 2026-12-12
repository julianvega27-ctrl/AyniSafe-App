# Spec Delta

## ADDED Requirements

### Requirement: Categoría sugerida con el expediente
La categoría sugerida por el asistente MUST conservarse como la categoría del incidente: se mantiene tras el descarte a los 30 días, porque no es narrativa ni dato personal, y MUST eliminarse con el expediente a los 12 meses del cierre. MUST NOT conservarse en agregados que permitan identificar un incidente.

#### Scenario: Descarte vencido
- **WHEN** pasan 30 días desde el cierre como DESCARTADO de un incidente con categoría sugerida
- **THEN** su envío pierde descripción, coordenadas, teléfono y código, y conserva la categoría y la categoría sugerida

#### Scenario: Expediente vencido
- **WHEN** pasan 12 meses desde el cierre
- **THEN** la categoría sugerida desaparece con el envío y la medición ya no cuenta ese incidente
