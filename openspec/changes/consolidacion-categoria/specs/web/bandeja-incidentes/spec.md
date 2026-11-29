# Spec Delta

## ADDED Requirements

### Requirement: Corregir categoría en el control del caso
El control del caso MUST ofrecer «Corregir categoría» solo cuando la API la incluye entre las acciones permitidas: responsable de la principal, incidente abierto y no vinculado. El diálogo MUST mostrar la categoría vigente, un selector con las categorías activas sin la vigente, el efecto de la corrección y el motivo, y MUST enviar una sola solicitud.

#### Scenario: Corrección aceptada
- **WHEN** el responsable elige otra categoría, escribe el motivo y guarda
- **THEN** ve un aviso con la categoría nueva y el resumen se actualiza con la categoría, la prioridad y el historial

#### Scenario: Pierde el acceso
- **WHEN** la respuesta indica que su sede no conserva el acceso
- **THEN** vuelve a la bandeja con un aviso que lo explica, sin mostrar el resumen anterior

#### Scenario: Otros operadores
- **WHEN** abre el resumen un operador de apoyo u otro operador de la principal, o el caso está cerrado o vinculado
- **THEN** la acción no aparece

#### Scenario: Errores
- **WHEN** la API responde 400, 403 o 409
- **THEN** el diálogo muestra el mensaje con texto e icono, conserva lo escrito y no cambia el resumen

### Requirement: Corrección en el historial del resumen
El historial del resumen MUST mostrar cada corrección con los nombres de la categoría anterior y la nueva, la institución, el instante y el motivo.

#### Scenario: Historial
- **WHEN** el responsable corrige Robo a Asalto
- **THEN** el historial muestra «Categoría: Robo → Asalto» con el motivo

### Requirement: Accesibilidad de la corrección de categoría
El diálogo MUST reutilizar los componentes y tokens de DESIGN.md (formulario, grupo de opciones o selector y mensajes), sin colores, radios ni tipografías locales. MUST poder completarse con teclado, devolver el foco al control del caso al cerrar y anunciar el resultado en la región de estado.

#### Scenario: Con teclado
- **WHEN** el responsable abre el diálogo, elige la categoría y envía con el teclado
- **THEN** el resultado se anuncia y el foco vuelve al control del caso
