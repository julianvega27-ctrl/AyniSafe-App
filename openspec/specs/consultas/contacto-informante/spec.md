# consultas/contacto-informante Specification

## Purpose

Entregar el teléfono de contacto de quien informó un incidente solo al responsable asignado de la institución principal mientras el caso está abierto, con cada entrega auditada y sin exponerlo en ninguna otra vista.

## Requirements

### Requirement: Teléfono para el responsable de la principal
`GET /operador/incidentes/{id}/contacto` MUST devolver la modalidad del envío y el teléfono solo al operador que es responsable activo de la institución principal, cuya sede participa dentro de su ámbito vigente, si el incidente está abierto y no está vinculado como duplicado. Invitado: su teléfono de contacto. Con cuenta: el teléfono del perfil solo si su titular tiene la autorización vigente.

#### Scenario: Invitado
- **WHEN** el responsable de la principal de un incidente abierto de invitado consulta el contacto
- **THEN** recibe 200 con modalidad invitado y el teléfono de contacto del envío

#### Scenario: Cuenta con autorización
- **WHEN** el autor con cuenta autorizó compartir su teléfono y el responsable consulta el contacto
- **THEN** recibe 200 con modalidad cuenta y el teléfono vigente del perfil

#### Scenario: Cuenta sin autorización
- **WHEN** el autor con cuenta no tiene teléfono o no autorizó compartirlo, o lo revocó después de reportar
- **THEN** recibe 200 con modalidad cuenta, teléfono nulo y motivo `no_compartido`, sin distinguir si existe un número

### Requirement: Restricción a quien no es responsable de la principal
Un operador participante que no es el responsable activo de la principal, o cuyo incidente está cerrado o vinculado como duplicado, MUST recibir 403 `CONTACTO_RESTRINGIDO` con un motivo (`no_responsable`, `cerrado` o `vinculado`) y sin teléfono. Un operador no participante o fuera de ámbito, o un identificador inexistente o malformado, MUST recibir el mismo 404 de la bandeja. Un administrador o un ciudadano MUST recibir 403.

#### Scenario: Institución de apoyo
- **WHEN** el responsable de una institución simultánea consulta el contacto
- **THEN** recibe 403 `CONTACTO_RESTRINGIDO` con motivo `no_responsable`

#### Scenario: Otro operador de la principal
- **WHEN** un operador de la sede principal sin la asignación activa consulta el contacto
- **THEN** recibe 403 `CONTACTO_RESTRINGIDO` con motivo `no_responsable`

#### Scenario: Incidente cerrado
- **WHEN** el responsable consulta el contacto de un incidente CERRADO
- **THEN** recibe 403 `CONTACTO_RESTRINGIDO` con motivo `cerrado`

#### Scenario: Duplicado vinculado
- **WHEN** el responsable del principal consulta el contacto de un duplicado vinculado, o el de su propio incidente si está vinculado a otro
- **THEN** recibe 403 `CONTACTO_RESTRINGIDO` con motivo `vinculado`

#### Scenario: Ajeno o inexistente
- **WHEN** un operador de una institución no participante consulta el contacto por URL directa
- **THEN** recibe el mismo 404 que para un identificador inexistente

#### Scenario: Administrador
- **WHEN** un administrador consulta el contacto de cualquier incidente
- **THEN** recibe 403 sin teléfono

### Requirement: Auditoría de cada entrega
Cada respuesta que entrega un número MUST registrar incidente, operador, modalidad e instante en la misma operación. El registro MUST NOT contener el número. Una respuesta sin número (`no_compartido`) o rechazada MUST NOT registrar una entrega.

#### Scenario: Entrega auditada
- **WHEN** el responsable consulta dos veces el contacto de un invitado
- **THEN** quedan dos registros con incidente, operador, modalidad invitado e instante, y ninguno contiene el número

#### Scenario: Sin número no hay registro de entrega
- **WHEN** la respuesta es `no_compartido` o un rechazo 403 o 404
- **THEN** no se registra ninguna entrega

### Requirement: Teléfono fuera de las demás vistas
El teléfono MUST seguir excluido de la bandeja, del resumen, del mapa operativo y del público, de los avisos y del push, del historial, de los logs y de los mensajes de error. La respuesta del contacto MUST usar `Cache-Control: no-store`.

#### Scenario: Resumen y logs
- **WHEN** el responsable consulta el resumen y luego el contacto de un invitado con un teléfono identificable
- **THEN** el resumen no contiene el número y ningún registro del servidor lo contiene
