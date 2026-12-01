## REMOVED Requirements

### Requirement: Auditoría de organización pendiente
**Reason**: La consolidación 12 crea la auditoría de organización en Identidad (`historial_organizacion`) y su consulta `GET /administrador/organizacion/historial`.
**Migration**: El historial de incidentes sigue en `GET /panel/historial`. Los cambios de sedes, coberturas y operadores se consultan en la ruta de Identidad (spec `identidad/organizacion-institucional`), y el panel los muestra en la sección «Cambios de organización» del Historial del administrador.
