# consultas/archivo-panel Specification

## Purpose

Salida de los incidentes cerrados del panel del operador una vez documentados en el informe mensual de su sede, y restitución excepcional por el administrador. Es una regla de visibilidad: no cambia el estado del incidente ni su conservación.

## Requirements

### Requirement: Archivo tras el informe mensual
Un incidente cerrado MUST quedar archivado para una sede en cuanto exista el informe mensual archivado de esa sede que lo detalla. Mientras ese informe no exista, el incidente MUST seguir visible en el panel de la sede. Un incidente abierto MUST NOT archivarse.

#### Scenario: Informe pendiente
- **WHEN** el 1 de diciembre aún no se generó el informe de noviembre de la sede
- **THEN** los incidentes cerrados en noviembre siguen visibles para esa sede

#### Scenario: Informe generado
- **WHEN** se genera el informe de noviembre de la sede
- **THEN** los incidentes cerrados en noviembre dejan de verse en su panel

#### Scenario: Sedes con informes en distinto momento
- **WHEN** un incidente cerrado en noviembre tiene participación de dos sedes y solo una tiene ya su informe
- **THEN** se archiva solo para esa sede

### Requirement: Efecto del archivo para el operador
Para la sede que lo archivó, el incidente MUST NOT aparecer en la bandeja, en los recientes del inicio ni en el mapa operativo. Su resumen, contacto, fotos y evaluación MUST responder 404 `INCIDENTE_ARCHIVADO`. Los indicadores y el historial MUST seguir contándolo y mostrándolo según sus reglas.

#### Scenario: Consulta directa
- **WHEN** un operador abre por URL el resumen de un incidente archivado de su sede
- **THEN** recibe 404 `INCIDENTE_ARCHIVADO` y la web le indica que se consulta en el informe mensual

#### Scenario: Seguimiento ciudadano
- **WHEN** el autor consulta un incidente archivado
- **THEN** recibe su seguimiento como antes del archivo

### Requirement: Restitución por el administrador
El administrador MUST poder restituir un incidente archivado al panel de una sede participante, con un motivo de 10 a 500 caracteres. La restitución MUST durar 30 días, MUST poder retirarse antes con motivo y MUST registrarse en el historial. No concede al administrador permisos de atención ni cambia el estado del incidente.

#### Scenario: Restitución
- **WHEN** el administrador restituye un incidente a la sede SAMU con motivo
- **THEN** el incidente vuelve a la bandeja de esa sede con la marca «Restituido hasta» y queda la entrada en el historial

#### Scenario: Fin de la restitución
- **WHEN** pasan 30 días desde la restitución
- **THEN** el incidente vuelve a quedar archivado para esa sede

#### Scenario: Sede no participante
- **WHEN** el administrador intenta restituir a una sede que no participó
- **THEN** recibe 422 sin cambios
