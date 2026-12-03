# perfil-institucional Specification

## Purpose

TBD - created by archiving change panel-web-cuenta-historial. Update Purpose after archive.

## Requirements

### Requirement: Perfil del propio usuario institucional
`GET /institucional/perfil` MUST devolver, para el operador o administrador autenticado, su nombre, correo, indicador y fecha de verificación del correo, rol y, si es operador, institución y sede. No MUST existir ruta con identificador. `PATCH /institucional/perfil` MUST admitir solo el nombre y rechazar cualquier otro campo, incluido rol, correo y estado.

#### Scenario: Consulta del propio perfil
- **WHEN** un operador autenticado consulta su perfil
- **THEN** recibe solo sus datos y su sede

#### Scenario: Sesión ciudadana o ausente
- **WHEN** se consulta el perfil sin sesión institucional o con una sesión ciudadana
- **THEN** se responde 401 o 403 sin datos

#### Scenario: Campos no permitidos
- **WHEN** el PATCH incluye rol, correo o estado
- **THEN** se responde 400 y no cambia nada

### Requirement: Cambio de contraseña autenticado
`POST /institucional/perfil/contrasena` MUST exigir la contraseña actual y una nueva que cumpla la política vigente. Si es correcta MUST guardar la nueva, revocar las demás sesiones de la cuenta y conservar la actual. Una contraseña actual incorrecta MUST responder con un error sin indicar más detalle y MUST contar para la limitación de intentos institucional.

#### Scenario: Cambio correcto
- **WHEN** el titular envía la contraseña actual y una nueva válida
- **THEN** la contraseña cambia y las demás sesiones quedan revocadas

#### Scenario: Contraseña actual incorrecta
- **WHEN** la contraseña actual es incorrecta
- **THEN** no cambia nada y el intento cuenta para el límite

### Requirement: Cambio de correo verificado
`POST /institucional/perfil/correo` MUST exigir la contraseña actual y un correo nuevo válido. MUST responder 202 con el mismo cuerpo exista o no una cuenta con ese correo. Solo si el correo nuevo está libre MUST enviar a esa dirección un enlace de un solo uso que vence a las 24 horas, e informar de la solicitud al correo anterior. El correo vigente MUST NOT cambiar hasta confirmar el enlace. Un nuevo pedido MUST invalidar el anterior pendiente. Al confirmar, el sistema MUST aplicar el cambio, marcar el correo como verificado con su fecha, invalidar el enlace y mantener la sesión. Si el correo ya fue tomado, la confirmación MUST fallar sin cambiar nada.

#### Scenario: Solicitud
- **WHEN** el titular pide cambiar su correo con la contraseña correcta
- **THEN** se responde 202, se envía el enlace al correo nuevo y el correo vigente sigue igual

#### Scenario: Correo ya registrado
- **WHEN** el correo nuevo ya pertenece a otra cuenta
- **THEN** la respuesta es idéntica y no se envía ningún correo

#### Scenario: Confirmación
- **WHEN** se abre el enlace vigente
- **THEN** el correo cambia, queda verificado y el enlace no puede reutilizarse

#### Scenario: Enlace vencido o usado
- **WHEN** se abre un enlace vencido, invalidado o ya usado
- **THEN** se rechaza sin cambiar el correo

### Requirement: Correo verificado de las cuentas institucionales
Toda cuenta institucional activa MUST tener la fecha de verificación de su correo: las existentes, la de su activación; las nuevas, la de su activación por invitación. El correo MUST NOT exigir verificación adicional para iniciar sesión, y la verificación MUST NOT exigirse a ciudadanos.

#### Scenario: Cuenta existente
- **WHEN** se aplica la migración a una cuenta institucional ya activa
- **THEN** su correo figura verificado con la fecha de activación

#### Scenario: Invitación aceptada
- **WHEN** un operador activa su cuenta con el enlace de la invitación
- **THEN** su correo queda verificado

### Requirement: Privacidad del perfil
Las respuestas y los registros MUST NOT incluir contraseñas, huellas, tokens ni el correo pendiente de otro usuario. Los correos enviados MUST NOT incluir la contraseña ni datos sanitarios.

#### Scenario: Inspección de registros
- **WHEN** se revisan los registros tras un cambio de contraseña y de correo
- **THEN** no aparecen contraseñas, tokens ni enlaces completos
