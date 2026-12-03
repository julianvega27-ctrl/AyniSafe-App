# Spec Delta

## ADDED Requirements

### Requirement: Perfil y verificación en la sesión institucional
Ambos roles institucionales MUST poder consultar y gestionar su propio perfil (identidad, contraseña y correo) sin acceder a datos de otras cuentas. La respuesta de la sesión institucional MUST incluir el indicador de verificación del correo del titular, sin exponer tokens ni huellas. Esta capacidad MUST NOT alterar los permisos por rol de las demás rutas ni habilitar recuperación pública para cuentas institucionales.

#### Scenario: Sesión con verificación
- **WHEN** se consulta la sesión institucional
- **THEN** la respuesta indica si el correo está verificado

#### Scenario: Rol incorrecto
- **WHEN** un operador solicita una sección exclusiva del administrador
- **THEN** la API responde 403 como hasta ahora

#### Scenario: Recuperación pública
- **WHEN** se solicita recuperación para el correo de un operador o administrador
- **THEN** se mantiene el 202 uniforme sin enviar correo
