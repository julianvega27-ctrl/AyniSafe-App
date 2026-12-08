# consultas/incidentes-administrador Specification

## Purpose

Lista filtrable de incidentes para el administrador, con metadatos no sensibles de todo incidente conservado, para supervisar la operación del piloto sin acceder al contenido del reporte.

## Requirements

### Requirement: Lista de incidentes del administrador
`GET /panel/admin/incidentes` MUST listar, solo para el administrador, los incidentes conservados del área piloto, incluidos los archivados del panel de las sedes, del más reciente al más antiguo por instante de registro, con cursor opaco de hasta 50 filas. Un operador o un ciudadano MUST recibir 403 y una solicitud sin sesión, 401.

#### Scenario: Operador
- **WHEN** un operador consulta la lista
- **THEN** recibe 403 sin filas

#### Scenario: Incidente archivado
- **WHEN** un incidente cerrado ya salió del panel de su sede
- **THEN** sigue apareciendo en la lista del administrador mientras se conserve su expediente

### Requirement: Filtros de la lista
La lista MUST admitir un rango de fechas de registro de hasta 366 días y filtros por distrito, categoría, institución principal, sede participante, estado, resultado de cierre y prioridad vigente, combinables y aplicados en el backend. Un valor no admitido o un rango invertido MUST responder 422.

#### Scenario: Atendidos de un distrito
- **WHEN** filtra resultado ATENDIDO y distrito Carmen Alto entre el 1 de enero y el 30 de junio
- **THEN** recibe solo los incidentes que cumplen los tres criterios

#### Scenario: Rango excesivo
- **WHEN** pide un rango de 400 días
- **THEN** recibe 422 sin filas

### Requirement: Campos de la fila
Cada fila MUST incluir referencia, categoría vigente, distrito, institución principal, sedes participantes, estado, resultado si está cerrado, prioridad vigente con su origen, instantes de registro, primera asignación y cierre, indicación de duplicado vinculado e indicación de archivado.

#### Scenario: Incidente sin asignación
- **WHEN** un incidente no tiene asignación
- **THEN** su fila indica la primera asignación como ausente, sin inventar un valor

### Requirement: Datos excluidos de la lista
La lista MUST NOT incluir descripción, coordenadas, referencia de ubicación, teléfono, identidad del autor, código de consulta, fotos, datos sanitarios, motivos ni nombres de operadores.

#### Scenario: Inspección de la respuesta
- **WHEN** se inspecciona una fila
- **THEN** contiene solo los campos permitidos
