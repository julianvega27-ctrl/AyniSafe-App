# Spec Delta

## ADDED Requirements

### Requirement: Salvaguarda de producción con habilitación explícita
Con `NODE_ENV=production`, la API MUST ignorar la clave del proveedor y responder 503 `ASISTENTE_DESACTIVADO`, salvo que una variable de habilitación de demostración tenga exactamente el valor acordado en ADR-012 (opción E). El arranque MUST registrar si el asistente quedó activo, desactivado o habilitado por la opción E, sin la clave.

#### Scenario: Producción sin habilitación
- **WHEN** la API arranca en producción con clave y sin la variable de habilitación
- **THEN** el asistente queda desactivado y una solicitud recibe 503 `ASISTENTE_DESACTIVADO`

#### Scenario: Producción con habilitación de demostración
- **WHEN** la API arranca en producción con clave, modelo y la variable de habilitación con el valor acordado
- **THEN** el asistente atiende solicitudes y el arranque registra la habilitación por la opción E

#### Scenario: Valor de habilitación distinto
- **WHEN** la variable de habilitación tiene cualquier otro valor
- **THEN** la API se comporta como sin habilitación

### Requirement: Sin costo del proveedor
La clave del asistente en el entorno desplegado MUST pertenecer a un proyecto del proveedor sin facturación activa, de modo que agotar la cuota produzca 503 `ASISTENTE_NO_DISPONIBLE` y nunca un cargo.

#### Scenario: Cuota diaria agotada durante la exposición
- **WHEN** el proveedor rechaza por cuota
- **THEN** la API responde 503 `ASISTENTE_NO_DISPONIBLE`, el formulario sigue operable y no se genera ningún cobro
