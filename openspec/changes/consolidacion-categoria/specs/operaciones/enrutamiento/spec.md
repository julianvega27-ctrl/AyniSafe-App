# Spec Delta

## ADDED Requirements

### Requirement: Participación sin competencia
Una participación MUST poder quedar sin competencia con instante y causa del retiro, sin borrarse. Todas las lecturas de acceso (bandeja, resumen, atención, fotos, evaluación, teléfono, mapa operativo, panel, institución responsable del seguimiento y destinatarios de avisos) MUST considerar solo las participaciones vigentes. El retiro MUST NOT borrar actuaciones, asignaciones históricas ni historial.

#### Scenario: Sede retirada
- **WHEN** una participación queda sin competencia
- **THEN** la sede no ve el incidente en su bandeja, el resumen responde el 404 de no participante y la fila sigue guardada con su retiro

### Requirement: Auditoría de la corrección de categoría
`cambios_enrutamiento` MUST admitir el origen `reclasificacion`, con actor operador, sin versión de evaluación y con los destinatarios antes y después. El origen `condicion_medica` MUST seguir exigiendo versión de evaluación.

#### Scenario: Auditoría de la corrección
- **WHEN** una corrección cambia los destinatarios
- **THEN** existe una fila de auditoría con origen `reclasificacion`, el operador y los destinatarios antes y después, sin datos sanitarios
