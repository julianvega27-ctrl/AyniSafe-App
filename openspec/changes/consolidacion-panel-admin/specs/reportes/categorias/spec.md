# Spec Delta

## MODIFIED Requirements

### Requirement: Catálogo sin edición libre
Esta capacidad MUST NOT exponer rutas para crear, renombrar ni borrar categorías. Las categorías MUST poder marcarse inactivas sin borrar filas referenciadas, y solo mediante la activación auditada del administrador.

#### Scenario: Intento de crear o borrar
- **WHEN** se envía POST, PUT, PATCH o DELETE a la ruta del catálogo
- **THEN** se responde 405 con cabecera Allow sin cambios

#### Scenario: Categoría referenciada
- **WHEN** se intenta borrar en la BD una categoría usada por una competencia
- **THEN** la restricción de integridad lo impide

## ADDED Requirements

### Requirement: Activación y desactivación auditadas
`PATCH /administrador/categorias/{id}` MUST permitir a un administrador cambiar `activa` de una categoría con un motivo de 10 a 500 caracteres. Cada cambio MUST registrar categoría, estado nuevo, motivo, actor y fecha. MUST responder 409 si el estado pedido es el actual o si se desactivaría la última categoría activa, y 404 si la categoría no existe. Sin sesión 401; otro rol 403.

#### Scenario: Desactivar
- **WHEN** un administrador desactiva `vandalismo` con motivo
- **THEN** recibe 200, el catálogo público la devuelve con `activa: false` y el cambio queda en el historial

#### Scenario: Última activa
- **WHEN** se intenta desactivar la única categoría activa
- **THEN** recibe 409 y la categoría sigue activa

#### Scenario: Operador
- **WHEN** un operador intenta desactivar una categoría
- **THEN** recibe 403 sin cambios

### Requirement: Efecto de una categoría inactiva
Una categoría inactiva MUST NOT aceptarse en reportes nuevos ni como destino de una corrección de categoría. Los incidentes, competencias, preferencias de alertas, sugerencias e indicadores que ya la referencian MUST conservarse sin cambios. Reactivarla MUST restablecer su uso.

#### Scenario: Reporte con categoría inactiva
- **WHEN** un ciudadano envía un reporte con una categoría desactivada
- **THEN** recibe 400 `VALIDATION_ERROR` en `categoriaId` (el contrato vigente del registro) y no se crea el incidente

#### Scenario: Incidente previo
- **WHEN** se desactiva la categoría de un incidente abierto
- **THEN** el incidente conserva su categoría, su enrutamiento y su prioridad

### Requirement: Historial de categorías para el administrador
`GET /administrador/categorias` MUST devolver al administrador el catálogo con su estado y el historial de cambios con fecha, categoría, estado, motivo y nombre del actor, del más reciente al más antiguo.

#### Scenario: Historial
- **WHEN** se desactivó y luego se reactivó `vandalismo`
- **THEN** el historial muestra ambos cambios en orden descendente con su motivo
