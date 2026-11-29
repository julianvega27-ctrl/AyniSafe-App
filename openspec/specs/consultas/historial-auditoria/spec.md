# consultas/historial-auditoria Specification

## Purpose

Historial de acciones sobre incidentes por rol y ámbito, sin identificadores internos, motivos ajenos ni datos sanitarios (RF17, EQ-05, EQ-09).

## Requirements

### Requirement: Historial por rol y ámbito
`GET /panel/historial` MUST listar las entradas de `historial_incidente` del más reciente al más antiguo, paginadas por cursor, con filtros de período (máximo 31 días; por defecto los últimos 7), acción, institución y distrito. El operador MUST ver solo las entradas de incidentes en que participa su sede dentro de su ámbito vigente. El administrador MUST ver el área piloto. Cada entrada MUST incluir:
- acción;
- institución;
- tipo de actor (operador, administrador o sistema);
- referencia del incidente;
- distrito;
- valores enumerados anterior y nuevo cuando no son identificadores internos;
- instante.

El nombre del actor MUST mostrarse solo si pertenece a la misma institución que quien consulta o si consulta el administrador. El motivo MUST mostrarse solo a la institución que lo escribió y nunca al administrador cuando lo escribió un operador. MUST NOT incluir datos sanitarios, descripciones ni teléfonos.

#### Scenario: Operador sin acceso a otro caso
- **WHEN** un operador filtra por un distrito con incidentes de otra sede
- **THEN** solo ve entradas de los casos de su sede

#### Scenario: Período inválido
- **WHEN** solicita un período mayor a 31 días o con el inicio posterior al fin
- **THEN** recibe 422

#### Scenario: Valores internos ocultos
- **WHEN** la entrada es una reasignación
- **THEN** no muestra los identificadores de los operadores en los valores

### Requirement: Auditoría de organización pendiente
Los cambios de sedes, coberturas y cuentas no tienen hoy tabla de auditoría. El historial MUST indicar que solo cubre acciones sobre incidentes, sin presentarse como auditoría completa.

#### Scenario: Aviso de alcance
- **WHEN** el administrador abre Historial
- **THEN** ve que cubre las acciones sobre incidentes y que la auditoría de organización está pendiente
