# Spec Delta

## ADDED Requirements

### Requirement: Categoría sugerida por el asistente
El envío con cuenta MUST admitir el campo opcional `categoriaSugerida`, que debe ser una categoría existente del catálogo. En un envío de invitado MUST responder 400. El valor se guarda con el envío solo para medir la precisión del asistente. MUST NOT cambiar la categoría, la prioridad, el enrutamiento ni los destinatarios del incidente.

#### Scenario: Envío con sugerencia aplicada
- **WHEN** un ciudadano con cuenta envía `categoriaId` `asalto` y `categoriaSugerida` `robo`
- **THEN** el incidente se registra con categoría Asalto, prioridad y enrutamiento de Asalto, y el envío conserva `robo` como categoría sugerida

#### Scenario: Categoría sugerida inexistente
- **WHEN** `categoriaSugerida` no corresponde a ninguna categoría del catálogo
- **THEN** se responde 400 indicando el campo y no se crea incidente

#### Scenario: Invitado con categoría sugerida
- **WHEN** un envío sin sesión incluye `categoriaSugerida`
- **THEN** se responde 400 y no se crea incidente

#### Scenario: Idempotencia
- **WHEN** se reintenta con la misma clave un envío que difiere solo en `categoriaSugerida`
- **THEN** se responde 409 por conflicto de idempotencia, como con cualquier otro campo

### Requirement: Categoría sugerida no visible
`categoriaSugerida` MUST NOT figurar en el comprobante, el seguimiento ciudadano, la consulta con código, la bandeja, el detalle del operador, la lista del administrador, los informes de sede ni las vistas públicas. Solo MUST leerse en la medición agregada de precisión, que no devuelve referencias ni datos de incidentes individuales.

#### Scenario: Detalle del operador
- **WHEN** el responsable abre el detalle de un incidente enviado con categoría sugerida
- **THEN** la respuesta no contiene la categoría sugerida

#### Scenario: Medición agregada
- **WHEN** se ejecuta la medición de precisión
- **THEN** devuelve solo cantidades y porcentajes por categoría, sin referencias, fechas ni identificadores
