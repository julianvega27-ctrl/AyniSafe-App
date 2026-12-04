## MODIFIED Requirements

### Requirement: Cambio de contraseña por recuperación
La API MUST cambiar la contraseña con un token de recuperación vigente, de una cuenta ciudadana activa o de un operador activo, y una contraseña nueva conforme a la política de Spec 01 (15 a 128 puntos de código, sin recorte ni normalización) y responder 204. En la misma operación MUST invalidar los demás tokens de la cuenta y revocar todas sus sesiones. MUST NOT iniciar sesión, devolver token de sesión ni marcar el correo como verificado.

#### Scenario: Cambio correcto
- **WHEN** un ciudadano con dos sesiones activas consume un token vigente con una contraseña válida
- **THEN** se responde 204 y la contraseña anterior deja de autenticar mientras la nueva sí autentica
- **AND** ambas sesiones previas reciben 401 en su siguiente consulta y no se entrega sesión nueva

#### Scenario: Contraseña no admitida
- **WHEN** la contraseña nueva tiene 14 o 129 puntos de código o falta
- **THEN** se responde 400 con error del campo contraseña y el token sigue vigente y sin usar

#### Scenario: Propósito cruzado
- **WHEN** un token de activación se envía al cambio de contraseña por recuperación, o al revés
- **THEN** se responde 404 TOKEN_INVALID y no se modifica ninguna cuenta

#### Scenario: Cuenta suspendida tras la emisión
- **WHEN** la cuenta fue suspendida después de emitir el token y este se consume
- **THEN** no cambia la contraseña, no se concede acceso y la respuesta no distingue la causa de un token inválido

#### Scenario: Operador con enlace del administrador
- **WHEN** un operador activo consume el enlace que le envió un administrador con una contraseña válida
- **THEN** se responde 204, solo la contraseña nueva autentica en el acceso institucional y sus sesiones previas quedan revocadas

#### Scenario: La solicitud pública no alcanza a operadores
- **WHEN** se solicita la recuperación pública con el correo de un operador activo
- **THEN** se responde el 202 uniforme sin crear envío ni token
