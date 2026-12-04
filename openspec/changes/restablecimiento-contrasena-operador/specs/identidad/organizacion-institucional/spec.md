## ADDED Requirements

### Requirement: Restablecimiento de contraseña iniciado por el administrador
`POST /administrador/organizacion/operadores/{id}/restablecimiento` MUST permitir solo al administrador autenticado, desde el origen web, enviar a un operador activo un enlace de un solo uso para restablecer su contraseña, con un motivo de 10 a 500 caracteres. MUST invalidar sus enlaces de restablecimiento sin usar, encolar el correo y auditar en una sola transacción, y responder 202. MUST NOT cambiar la contraseña ni cerrar sesiones en ese momento, ni devolver token, enlace o contraseña. El correo MUST llevar un enlace a la web y MUST NOT incluir el motivo.

#### Scenario: Operador activo
- **WHEN** el administrador pide el restablecimiento de un operador activo con un motivo válido
- **THEN** se responde 202 sin token ni enlace, se encola el correo y queda auditado
- **AND** la contraseña vigente sigue autenticando y sus sesiones siguen abiertas

#### Scenario: Cuenta no activa
- **WHEN** se pide para un operador pendiente de activación o suspendido
- **THEN** se responde 409 RESTABLECIMIENTO_NO_APLICABLE sin correo ni auditoría

#### Scenario: Motivo inválido
- **WHEN** el motivo falta, tiene menos de 10 o más de 500 caracteres, o hay campos de más
- **THEN** se responde 400 sin cambios

#### Scenario: Identificador ajeno
- **WHEN** el identificador no corresponde a un operador
- **THEN** se responde 404 sin cambios

#### Scenario: Sin permiso
- **WHEN** la pide un operador, alguien sin sesión o una solicitud sin el origen web
- **THEN** se rechaza con 403, 401 o 403 respectivamente y sin cambios

#### Scenario: Envío repetido
- **WHEN** se vuelve a pedir después de enviado el primer correo
- **THEN** el enlace anterior deja de servir y se encola uno nuevo

## MODIFIED Requirements

### Requirement: Suspensión y reactivación sin borrar historial
El administrador MUST poder suspender y reactivar sedes y operadores. Suspender un operador MUST revocar sus sesiones y sus enlaces de activación y de restablecimiento sin usar. Suspender una sede MUST deshabilitarla para atención. Ninguna acción MUST borrar filas.

#### Scenario: Suspender operador con sesión
- **WHEN** el administrador suspende un operador que tiene una sesión abierta
- **THEN** la siguiente solicitud de ese operador recibe 401 y su inicio de sesión responde el 401 uniforme

#### Scenario: Último operador activo de una sede habilitada
- **WHEN** se suspende el único operador activo de una sede habilitada para atención
- **THEN** se rechaza con 409 ULTIMO_OPERADOR_ACTIVO hasta deshabilitar la sede o activar otro operador

#### Scenario: Reactivar
- **WHEN** se reactiva un operador suspendido que ya había activado su cuenta
- **THEN** puede volver a iniciar sesión con su contraseña sin crear otra cuenta

#### Scenario: Suspender un operador pendiente de activación
- **WHEN** se suspende un operador que aún no activó su cuenta y luego se reactiva
- **THEN** el enlace recibido deja de servir en ambos momentos y la cuenta vuelve a pendiente hasta reenviar la invitación

#### Scenario: Suspender con un restablecimiento sin usar
- **WHEN** se suspende y reactiva a un operador que tenía un enlace de restablecimiento vigente
- **THEN** ese enlace ya no cambia la contraseña

### Requirement: Auditoría de cambios de organización
Identidad MUST registrar en `historial_organizacion`, en la misma transacción del cambio, cada mutación confirmada de organización: actualizar institución; crear o actualizar sede; reemplazar cobertura o competencias; habilitar o deshabilitar sede; agregar, suspender o reactivar operador; reenviar invitación; y enviar un restablecimiento de contraseña. Cada entrada MUST guardar la acción, la institución, la sede o el operador afectados según corresponda, los nombres de los campos cambiados (sin sus valores), el administrador que actuó y el instante; la de restablecimiento MUST guardar además el motivo, y ninguna otra MUST tenerlo. Habilitar, deshabilitar, suspender y reactivar MUST registrarse solo si el estado cambió. Una mutación rechazada MUST NOT dejar entrada. Las entradas MUST NOT editarse; se eliminan solo por la conservación (12 meses).

#### Scenario: Edición de sede
- **WHEN** el administrador cambia el nombre y el contacto de una sede
- **THEN** queda una entrada `sede_actualizada` con los campos `nombre` y `contacto`, sin el contacto anterior ni el nuevo

#### Scenario: Alta rechazada
- **WHEN** el alta de una sede falla por correo de operador repetido
- **THEN** no queda entrada de auditoría

#### Scenario: Restablecimiento
- **WHEN** el administrador envía un restablecimiento a un operador
- **THEN** queda una entrada `restablecimiento_enviado` con el operador, el motivo, el actor y el instante

### Requirement: Consulta de la auditoría de organización
`GET /administrador/organizacion/historial` MUST listar, solo para el administrador, las entradas de la auditoría de organización de la más reciente a la más antigua, con periodo `desde`/`hasta` (por defecto los últimos 7 días, máximo 31) y paginación por cursor de 50 entradas. Cada entrada MUST incluir solo `id`, `accion`, `instante`, `campos`, `institucion`, `sede` (`id` y `nombre`) o nulo, `operador` (`nombre`) o nulo, `actorNombre` y `motivo` (texto en los restablecimientos, nulo en el resto). MUST NOT incluir correos, teléfonos, direcciones ni valores de los campos. Un periodo inválido MUST responder 422; un operador o un ciudadano, 403.

#### Scenario: Operador sin acceso
- **WHEN** un operador consulta la auditoría de organización
- **THEN** recibe 403

#### Scenario: Periodo inválido
- **WHEN** el administrador pide un periodo de 40 días
- **THEN** recibe 422
