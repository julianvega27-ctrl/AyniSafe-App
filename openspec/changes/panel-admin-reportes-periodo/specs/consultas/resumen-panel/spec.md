# Spec Delta

## ADDED Requirements

### Requirement: Inicio del operador sin incidentes archivados
La lista de incidentes recientes del inicio del operador MUST excluir los archivados para su sede sin restitución vigente. Los conteos de cerrados en los últimos 7 días MUST seguir incluyéndolos, porque son cifras y no dan acceso al caso.

#### Scenario: Cierre reciente ya archivado
- **WHEN** un incidente se cerró el 30 de noviembre y el 2 de diciembre ya existe el informe de noviembre
- **THEN** cuenta en los cerrados de 7 días, pero no aparece en los recientes
