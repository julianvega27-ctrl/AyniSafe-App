## ADDED Requirements

### Requirement: Limpieza de eventos procesados
Un evento MUST eliminarse, con sus entregas, cuando tenga más de 7 días y todas sus entregas estén procesadas desde hace más de 7 días. Un evento con entregas pendientes, en proceso o fallidas MUST NOT eliminarse por antigüedad. La limpieza MUST correr por lotes al arrancar y periódicamente. Un consumidor registrado más tarde MUST NOT recibir eventos ya eliminados.

#### Scenario: Evento procesado antiguo
- **WHEN** un evento tiene 8 días y todas sus entregas se procesaron hace 8 días
- **THEN** la limpieza elimina el evento y sus entregas

#### Scenario: Entrega fallida
- **WHEN** un evento de hace 30 días tiene una entrega fallida
- **THEN** el evento y todas sus entregas se conservan

#### Scenario: Evento reciente
- **WHEN** un evento tiene 2 días y todas sus entregas están procesadas
- **THEN** se conserva

### Requirement: Eventos de un expediente eliminado
Al eliminarse el expediente de un incidente MUST eliminarse primero los eventos de ese incidente y sus entregas, en cualquier estado, y después sus datos. Así, ningún consumidor MUST procesar un evento de un incidente cuyos datos ya se eliminaron.

#### Scenario: Expediente con entrega fallida
- **WHEN** vence el expediente de un incidente con un evento de entrega fallida
- **THEN** el evento y su entrega dejan de existir

#### Scenario: Entrega pendiente al vencer el expediente
- **WHEN** vence el expediente de un incidente que aún tiene una entrega pendiente
- **THEN** la entrega se elimina antes que los datos del incidente y no llega a procesarse sin ellos
