# consultas/contactos-emergencia Specification

## Purpose

Permitir que el administrador cree y mantenga los números de contacto de emergencia que muestra la app (por ejemplo, el 105 de la PNP o el teléfono fijo del Serenazgo de un distrito), verificados y con historial, sin tocar los textos públicos (RF25, RF36).

## Requirements

### Requirement: Datos de un contacto de emergencia
Un contacto MUST tener institución (`pnp`, `bomberos`, `samu`, `serenazgo` u `otra`), nombre visible de 3 a 80 caracteres, número de 3 a 15 dígitos con `+` inicial opcional, cobertura (todo el piloto o uno de los cinco distritos), fuente de 3 a 200 caracteres y fecha de verificación no futura. Datos inválidos MUST responder 422 con el campo, sin guardar.

#### Scenario: Contacto general
- **WHEN** el administrador crea «Central PNP», institución `pnp`, número 105, todo el piloto, con fuente y fecha
- **THEN** recibe 201 con el contacto activo

#### Scenario: Sin fuente o con fecha futura
- **WHEN** falta la fuente, el número tiene letras o la fecha de verificación es posterior a hoy
- **THEN** recibe 422 con el campo y no se guarda nada

### Requirement: Gestión sin motivo y con historial
`POST /administrador/contactos` MUST crear un contacto y `PATCH /administrador/contactos/{id}` MUST cambiar sus datos o su estado activo. Ninguna de las dos MUST pedir motivo. Cada creación, edición, desactivación o reactivación MUST registrar la acción, el actor y la fecha. Los contactos MUST NOT borrarse: se desactivan.

#### Scenario: Editar y desactivar
- **WHEN** el administrador corrige el número de un contacto y luego lo desactiva
- **THEN** ambos cambios figuran en el historial con su nombre y fecha, y el contacto sigue existiendo inactivo

#### Scenario: Sin cambios
- **WHEN** se envía un PATCH con los mismos valores
- **THEN** recibe 409 `SIN_CAMBIOS` sin registrar historial

### Requirement: Consulta para el administrador
`GET /administrador/contactos` MUST devolver todos los contactos, activos e inactivos, en el orden de la app, y el historial con acción, nombre del contacto, nombre del actor y fecha, del más reciente al más antiguo.

#### Scenario: Lista completa
- **WHEN** hay un contacto activo y uno inactivo
- **THEN** el administrador recibe ambos con su estado y el historial

### Requirement: Publicación inmediata
Los contactos activos MUST publicarse en `GET /publico/contenido` en cuanto se guardan, sin borrador ni versión: primero los de todo el piloto y luego los de cada distrito en el orden del catálogo, y dentro de cada grupo por institución y nombre. Un contacto inactivo MUST NOT publicarse.

#### Scenario: Visible tras guardar
- **WHEN** el administrador crea un contacto activo
- **THEN** la siguiente consulta del contenido público lo incluye, como máximo 5 minutos después por la caché pública

#### Scenario: Desactivado
- **WHEN** el administrador desactiva un contacto
- **THEN** deja de aparecer en el contenido público

### Requirement: Contactos solo para el administrador
Las rutas `/administrador/contactos` MUST exigir sesión institucional de administrador: sin sesión 401, con otro rol 403 y, en las mutaciones, 403 `FORBIDDEN_ORIGIN` fuera del origen web del panel.

#### Scenario: Operador
- **WHEN** un operador intenta crear un contacto
- **THEN** recibe 403 y no se guarda nada
