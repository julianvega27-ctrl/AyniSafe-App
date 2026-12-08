# Spec Delta

## ADDED Requirements

### Requirement: Bandeja sin incidentes archivados
La bandeja del operador MUST excluir los incidentes archivados para su sede, salvo los restituidos por el administrador con restitución vigente, que MUST indicar «Restituido hasta» con su fecha. La exclusión MUST aplicarse en el backend sin alterar el orden FIFO ni la paginación por cursor.

#### Scenario: Cerrados del mes anterior
- **WHEN** existe el informe de noviembre de la sede y el operador consulta su bandeja en diciembre
- **THEN** no recibe los incidentes cerrados en noviembre

#### Scenario: Incidente restituido
- **WHEN** el administrador restituyó un incidente archivado a la sede
- **THEN** aparece en su posición FIFO con la fecha de fin de la restitución

#### Scenario: Paginación estable
- **WHEN** se archivan incidentes mientras el operador recorre páginas con el cursor
- **THEN** no se repiten incidentes ni se omiten los que siguen visibles
