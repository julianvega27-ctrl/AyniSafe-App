# Spec Delta

## ADDED Requirements

### Requirement: Hechos del caso como eventos
Cada entrada del historial del incidente, ya sea de la atención o de la publicación, MUST publicar en la misma transacción un evento `HechoIncidente`. La carga MUST tener solo:
- `incidenteId`;
- `accion`;
- `institucion`;
- `actorTipo`;
- `valorAnterior` y `valorNuevo` (enumerados o identificadores).

MUST NOT llevar el motivo. Si la transacción se revierte, MUST NOT quedar ni la entrada ni el evento.

#### Scenario: Transición con evento
- **WHEN** el responsable pasa un incidente a EN_ATENCION
- **THEN** existen la entrada del historial y un `HechoIncidente` con `accion=transicion` y `valorNuevo=EN_ATENCION`

#### Scenario: Reversión
- **WHEN** falla la escritura del historial en un cierre
- **THEN** no quedan el cierre, la entrada ni el evento

#### Scenario: Motivo fuera del evento
- **WHEN** se cierra con motivo
- **THEN** la carga del evento no contiene el motivo
