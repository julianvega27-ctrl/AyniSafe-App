## ADDED Requirements

### Requirement: Eliminación de fotos por plazo
A los 90 días del cierre del incidente, o a los 30 días si se cerró como DESCARTADO, sus fotos MUST pasar a eliminación con el motivo `plazo`. Desde ese momento MUST dejar de ofrecerse en cualquier lectura, y la limpieza persistente MUST borrarlas del proveedor. La fila MUST quedar como marca sin contenido hasta que se elimine el expediente. Si el proveedor ya no tiene el objeto, la eliminación MUST darse por completada.

#### Scenario: Fotos vencidas
- **WHEN** pasan 90 días desde el cierre de un incidente atendido con dos fotos disponibles
- **THEN** las dos dejan de aparecer en el resumen del operador y en el detalle del autor, y la limpieza las borra del proveedor

#### Scenario: Fotos de un descarte
- **WHEN** pasan 30 días desde el cierre como DESCARTADO de un incidente con fotos
- **THEN** sus fotos pasan a eliminación con el motivo `plazo`

#### Scenario: Objeto ya inexistente en el proveedor
- **WHEN** la limpieza elimina una foto cuyo objeto ya no está en el proveedor
- **THEN** la marca queda como eliminada sin reintentos

#### Scenario: Marca eliminada con el expediente
- **WHEN** vence el expediente de un incidente con marcas de fotos eliminadas
- **THEN** las marcas y sus accesos dejan de existir
