## ADDED Requirements

### Requirement: Resumen con contenido eliminado por plazo
Cuando la conservación vació el contenido del envío, el resumen del operador MUST devolver los campos de la fila y el historial operativo, e indicar que el contenido se eliminó por plazo de conservación. MUST NOT devolver error ni valores inventados en lugar de la descripción, la ocurrencia, las respuestas o las fotos.

#### Scenario: Resumen de un descarte vencido
- **WHEN** el operador consulta el resumen de un incidente descartado hace 40 días
- **THEN** recibe la referencia, el estado, el resultado y el historial con los motivos reemplazados por la marca, la indicación de contenido eliminado y ninguna foto

#### Scenario: Expediente eliminado
- **WHEN** el operador consulta un incidente cuyo expediente se eliminó
- **THEN** recibe el mismo 404 que ante un identificador inexistente y el incidente no aparece en la bandeja
