# Spec Delta

## ADDED Requirements

### Requirement: Posibles duplicados en el resumen
El resumen del incidente MUST mostrar un bloque «Posibles duplicados» con las sugerencias pendientes que entrega la API: referencia enlazada al otro caso, categoría, distrito, estado, registro, distancia y diferencia de tiempo. Sin sugerencias, el bloque MUST indicarlo sin ocupar el control del caso. Un fallo de esta consulta MUST NOT impedir ver ni atender el resumen.

#### Scenario: Con sugerencias
- **WHEN** la API devuelve una sugerencia para el incidente
- **THEN** el bloque muestra la referencia del otro caso con «a 120 m · 40 min de diferencia» y un enlace a su resumen

#### Scenario: Sin sugerencias
- **WHEN** la API devuelve una lista vacía
- **THEN** el bloque indica «Sin posibles duplicados»

#### Scenario: Error de la consulta
- **WHEN** la consulta de posibles duplicados falla
- **THEN** el bloque muestra un mensaje de error con reintento y el resto del resumen sigue disponible

### Requirement: Acciones sobre una sugerencia
Cuando la API incluye «vincular» entre las acciones permitidas del incidente, cada sugerencia MUST ofrecer «Vincular a este caso», que abre el diálogo de vinculación existente con la referencia completada, y «No es el mismo hecho», que abre un diálogo con motivo y envía una sola solicitud de descarte. En otro caso, la sugerencia MUST mostrarse sin acciones.

#### Scenario: Vincular desde la sugerencia
- **WHEN** el responsable elige «Vincular a este caso» y confirma con motivo
- **THEN** se usa la vinculación existente y, tras el éxito, el resumen muestra el incidente vinculado y la sugerencia desaparece

#### Scenario: Descartar
- **WHEN** el responsable elige «No es el mismo hecho», escribe el motivo y confirma
- **THEN** ve un aviso de descarte y la sugerencia desaparece del bloque

#### Scenario: Operador sin la acción
- **WHEN** abre el resumen un operador de apoyo, o el caso está cerrado o vinculado
- **THEN** ve las sugerencias sin «Vincular a este caso» ni «No es el mismo hecho»

#### Scenario: Errores del descarte
- **WHEN** la API responde 400, 403 o 409
- **THEN** el diálogo muestra el mensaje con texto e icono, conserva el motivo y no cambia el bloque

### Requirement: Accesibilidad de los posibles duplicados
El bloque y su diálogo MUST reutilizar los componentes y tokens de DESIGN.md, sin colores, radios ni tipografías locales. MUST poder recorrerse y usarse con teclado, devolver el foco a la sugerencia o al bloque al cerrar el diálogo y anunciar el resultado en la región de estado.

#### Scenario: Con teclado
- **WHEN** el responsable descarta una sugerencia usando solo el teclado
- **THEN** el resultado se anuncia y el foco queda en el bloque «Posibles duplicados»
