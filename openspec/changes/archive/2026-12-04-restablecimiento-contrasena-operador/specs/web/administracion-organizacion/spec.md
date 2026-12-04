## MODIFIED Requirements

### Requirement: Gestión de operadores de la sede
La sección «Operadores» MUST listar los operadores por sede con su estado (pendiente de activación, activo o suspendido) y permitir agregar operador, reenviar invitación a pendientes, enviar a los activos un enlace para restablecer la contraseña (con motivo y confirmación), suspender y reactivar.

#### Scenario: Suspensión rechazada
- **WHEN** la API rechaza suspender al último operador activo de una sede habilitada
- **THEN** se muestra el motivo devuelto y el operador sigue activo en la lista

#### Scenario: Reenvío de invitación
- **WHEN** el administrador reenvía la invitación de un pendiente
- **THEN** se confirma el reenvío sin mostrar el enlace ni el token

#### Scenario: Restablecimiento de un operador activo
- **WHEN** el administrador elige «Restablecer contraseña», escribe el motivo y confirma
- **THEN** se confirma el envío sin mostrar enlace, token ni contraseña, y se advierte que la contraseña actual vale hasta usar el enlace

#### Scenario: Operador no activo
- **WHEN** el operador está pendiente o suspendido
- **THEN** la acción de restablecer no se ofrece
