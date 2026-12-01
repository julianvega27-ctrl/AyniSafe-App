## ADDED Requirements

### Requirement: Eventos al retirar la disponibilidad de atención
Identidad MUST publicar, en la misma transacción del cambio:
- `OperadorSuspendido` (versión 1, agregado: el operador, carga `{ sedeId }`) cuando un operador pasa de `activo` o `pendiente_activacion` a `suspendido`;
- `SedeDeshabilitada` (versión 1, agregado: la sede, carga `{ institucion, causa }`, con `causa` igual a `deshabilitada` o `suspendida`) cuando una sede pasa de habilitada para atención a no habilitada, por deshabilitarla o por suspenderla.

MUST NOT publicarlos si el estado no cambia ni si la transacción se revierte. La carga MUST contener solo identificadores y enumerados, sin nombres, correos ni teléfonos.

#### Scenario: Suspender un operador activo
- **WHEN** el administrador suspende un operador activo
- **THEN** queda un evento `OperadorSuspendido` de ese operador con su sede

#### Scenario: Suspensión rechazada
- **WHEN** la suspensión se rechaza con 409 ULTIMO_OPERADOR_ACTIVO
- **THEN** no queda ningún evento

#### Scenario: Deshabilitar una sede ya deshabilitada
- **WHEN** se deshabilita una sede que no estaba habilitada para atención
- **THEN** no se publica `SedeDeshabilitada`

#### Scenario: Suspender una sede habilitada
- **WHEN** el administrador suspende (`activa: false`) una sede habilitada
- **THEN** queda un evento `SedeDeshabilitada` con causa `suspendida`

### Requirement: Auditoría de cambios de organización
Identidad MUST registrar en `historial_organizacion`, en la misma transacción del cambio, cada mutación confirmada de organización: actualizar institución; crear o actualizar sede; reemplazar cobertura o competencias; habilitar o deshabilitar sede; agregar, suspender o reactivar operador; y reenviar invitación. Cada entrada MUST guardar la acción, la institución, la sede o el operador afectados según corresponda, los nombres de los campos cambiados (sin sus valores), el administrador que actuó y el instante. Habilitar, deshabilitar, suspender y reactivar MUST registrarse solo si el estado cambió. Una mutación rechazada MUST NOT dejar entrada. Las entradas MUST NOT editarse; se eliminan solo por la conservación (12 meses).

#### Scenario: Edición de sede
- **WHEN** el administrador cambia el nombre y el contacto de una sede
- **THEN** queda una entrada `sede_actualizada` con los campos `nombre` y `contacto`, sin el contacto anterior ni el nuevo

#### Scenario: Alta rechazada
- **WHEN** el alta de una sede falla por correo de operador repetido
- **THEN** no queda entrada de auditoría

### Requirement: Consulta de la auditoría de organización
`GET /administrador/organizacion/historial` MUST listar, solo para el administrador, las entradas de la auditoría de organización de la más reciente a la más antigua, con periodo `desde`/`hasta` (por defecto los últimos 7 días, máximo 31) y paginación por cursor de 50 entradas. Cada entrada MUST incluir solo `id`, `accion`, `instante`, `campos`, `institucion`, `sede` (`id` y `nombre`) o nulo, `operador` (`nombre`) o nulo y `actorNombre`. MUST NOT incluir correos, teléfonos, direcciones ni valores de los campos. Un periodo inválido MUST responder 422; un operador o un ciudadano, 403.

#### Scenario: Operador sin acceso
- **WHEN** un operador consulta la auditoría de organización
- **THEN** recibe 403

#### Scenario: Periodo inválido
- **WHEN** el administrador pide un periodo de 40 días
- **THEN** recibe 422
