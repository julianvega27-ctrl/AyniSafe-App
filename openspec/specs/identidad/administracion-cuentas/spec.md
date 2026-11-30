# identidad/administracion-cuentas Specification

## Purpose

Permitir que el administrador suspenda o reactive cuentas ciudadanas con motivo e invite a otros administradores, sin listar ni editar datos personales ajenos (RF01, RF22).

## Requirements

### Requirement: Búsqueda de una cuenta ciudadana por correo exacto
`GET /administrador/cuentas?correo=` MUST devolver al administrador la cuenta ciudadana cuyo correo normalizado coincide exactamente, con identificador, nombre, correo, estado, fecha de alta y su historial de cambios de estado. MUST NOT devolver teléfono, autorización de teléfono, reportes ni sesiones. MUST NOT existir un listado de cuentas ciudadanas.

#### Scenario: Correo existente
- **WHEN** un administrador busca `Ana@Correo.pe ` y existe la cuenta ciudadana `ana@correo.pe`
- **THEN** recibe 200 con esa cuenta, sin teléfono ni reportes

#### Scenario: Correo inexistente o de otro rol
- **WHEN** el correo no existe o pertenece a un operador o administrador
- **THEN** recibe 404 con el mismo mensaje en ambos casos

#### Scenario: Búsqueda parcial
- **WHEN** se busca con una parte del correo o sin el parámetro
- **THEN** recibe 422 y no se devuelve ninguna cuenta

### Requirement: Suspensión y reactivación auditadas
`PATCH /administrador/cuentas/{id}` MUST cambiar el estado de una cuenta ciudadana a `suspendido` o `activo` con un motivo de 10 a 500 caracteres. Cada cambio MUST registrar estado anterior, estado nuevo, motivo, actor y fecha. Suspender MUST revocar todas las sesiones de la cuenta. Los reportes de la cuenta MUST conservarse sin cambios.

#### Scenario: Suspender
- **WHEN** un administrador suspende una cuenta activa con motivo
- **THEN** recibe 200, sus sesiones quedan revocadas, su siguiente consulta autenticada recibe 401 y el cambio figura en el historial

#### Scenario: Reactivar
- **WHEN** reactiva una cuenta suspendida con motivo
- **THEN** la persona puede volver a iniciar sesión con su contraseña

#### Scenario: Estado sin cambio
- **WHEN** se pide suspender una cuenta ya suspendida
- **THEN** recibe 409 sin registrar historial

#### Scenario: Cuenta no ciudadana
- **WHEN** el identificador corresponde a un operador o administrador
- **THEN** recibe 404 sin cambios

### Requirement: Invitación de administradores
`POST /administrador/administradores` MUST permitir a un administrador activo invitar a otro con nombre y correo. MUST crear la cuenta con rol administrador en estado pendiente de activación y encolar el correo de activación en la misma transacción, como en la invitación de operadores. Si el correo ya está registrado MUST responder 409 sin revelar rol ni estado de esa cuenta, y MUST NOT modificarla.

#### Scenario: Invitación válida
- **WHEN** un administrador invita a `nuevo@muni.gob.pe`
- **THEN** recibe 202, existe una cuenta de administrador pendiente de activación y se encola su correo de activación

#### Scenario: Correo ya registrado
- **WHEN** el correo pertenece a un ciudadano
- **THEN** recibe 409 con un mensaje genérico y la cuenta del ciudadano no cambia

#### Scenario: Activación
- **WHEN** la persona invitada define su contraseña con el enlace
- **THEN** puede iniciar sesión en el panel del administrador

### Requirement: Cuentas solo para el administrador
Las rutas `/administrador/cuentas` y `/administrador/administradores` MUST exigir sesión institucional de administrador: sin sesión 401 y con otro rol 403.

#### Scenario: Operador
- **WHEN** un operador busca una cuenta por correo
- **THEN** recibe 403
