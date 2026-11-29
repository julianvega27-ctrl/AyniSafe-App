# Spec Delta

## ADDED Requirements

### Requirement: Propuesta al corregir la categoría
Al corregir la categoría, una prioridad con origen `propuesta` (o sin origen) MUST recalcularse con la tabla vigente para la categoría nueva, con su versión, o quedar SIN_EVALUAR si la configuración no es válida. Una prioridad con origen `revisada` MUST NOT cambiar.

#### Scenario: Propuesta recalculada
- **WHEN** se corrige Vandalismo (NORMAL propuesta) a Incendio
- **THEN** la prioridad es URGENTE con origen propuesta

#### Scenario: Revisión conservada
- **WHEN** se corrige la categoría de un incidente cuya prioridad fue revisada a ALTA
- **THEN** la prioridad sigue ALTA con origen revisada
