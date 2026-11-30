# alertas/parametros-alertas Specification

## Purpose

Mantener como configuración versionada y auditada el radio de cercanía y la antigüedad máxima para alertar, para que el administrador los ajuste dentro de límites aprobados sin cambiar código ni variables de entorno (RF24, documento 11 §6).

## Requirements

### Requirement: Parámetros de alertas versionados
El sistema MUST guardar el radio de cercanía en metros y la antigüedad máxima para alertar en horas como versiones con fecha de vigencia, motivo y actor. La versión vigente MUST ser la más reciente. La versión inicial MUST ser 1.000 m y 24 h, sin actor y con motivo de valor inicial. Las versiones MUST NOT editarse ni borrarse.

#### Scenario: Valores iniciales
- **WHEN** se aplica la migración sobre una base sin versiones de parámetros de alertas
- **THEN** la versión vigente tiene radio 1.000 m y antigüedad 24 h

#### Scenario: Versión nueva
- **WHEN** se registra una versión con radio 2.000 m
- **THEN** pasa a ser la vigente y la anterior se conserva sin cambios en el historial

### Requirement: Edición por el administrador dentro de límites
`PUT /administrador/reglas/alertas` MUST aceptar solo a un administrador con sesión institucional activa. MUST exigir radio entero de 100 a 10.000 m, antigüedad entera de 1 a 24 h y motivo de 10 a 500 caracteres. Fuera de rango MUST responder 422 sin crear versión. Si los valores son iguales a los vigentes MUST responder 422 sin crear versión.

#### Scenario: Cambio válido
- **WHEN** un administrador envía radio 1.500, antigüedad 12 y un motivo válido
- **THEN** recibe 200 con la versión nueva, que queda vigente con su motivo, actor y fecha

#### Scenario: Fuera de límites
- **WHEN** se envía antigüedad 48 o radio 50
- **THEN** recibe 422 y la versión vigente no cambia

#### Scenario: Sin motivo
- **WHEN** se envía un cambio sin motivo o con menos de 10 caracteres
- **THEN** recibe 422 y no se crea versión

#### Scenario: Rol no autorizado
- **WHEN** un operador o un ciudadano intenta el cambio
- **THEN** recibe 403 sin cambios; sin sesión recibe 401

### Requirement: Consulta de los parámetros y su historial
`GET /administrador/reglas/alertas` MUST devolver al administrador la versión vigente, los límites admitidos y el historial de versiones con fecha, valores, motivo y nombre del actor, del más reciente al más antiguo. MUST NOT incluir datos de ciudadanos ni ubicaciones.

#### Scenario: Historial
- **WHEN** existen la versión inicial y dos cambios
- **THEN** el administrador recibe la vigente, los límites y las tres versiones en orden descendente

#### Scenario: Sin acceso para otros roles
- **WHEN** un operador consulta los parámetros
- **THEN** recibe 403
