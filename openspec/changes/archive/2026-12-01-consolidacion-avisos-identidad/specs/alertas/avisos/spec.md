## MODIFIED Requirements

### Requirement: Destinatarios por rol
Alertas MUST resolver los destinatarios con los datos vigentes al procesar el hecho:
- autor con cuenta, si su seguimiento está activado:
  - transiciones de estado, incluido el cierre con resultado;
  - vinculación de su incidente como duplicado;
- operadores activos de las sedes operativas que participan:
  - caso nuevo cuando el enrutamiento incorpora su institución;
  - el mensaje distingue la incorporación posterior (designación, reevaluación o condición médica);
- operador concreto:
  - asignación automática a su nombre;
  - reasignación a su nombre;
  - liberación o reasignación del caso que tenía;
- administradores activos:
  - enrutamiento pendiente de designación;
  - reasignación pendiente: al procesar `OperadorSuspendido` o `SedeDeshabilitada` (Identidad), un aviso por cada asignación activa de un incidente abierto del operador o la sede afectados que siga requiriendo reasignación, con la clave `reasig:<asignación>`.

El invitado MUST NOT recibir avisos. Un mismo usuario MUST recibir un solo aviso por hecho aunque participe por varias vías. El aviso de reasignación pendiente MUST NOT incluir el nombre del operador ni la sede.

#### Scenario: Accidente con heridos (EQ-10)
- **WHEN** el enrutamiento incorpora SAMU como principal y PNP como apoyo en un distrito con dos operadores en cada sede
- **THEN** cada uno de los cuatro operadores tiene un aviso, el de SAMU indica papel principal y el de PNP apoyo

#### Scenario: Cambio de estado al autor
- **WHEN** el responsable de la principal pasa a EN_ATENCION un incidente de un ciudadano con cuenta
- **THEN** el autor recibe un aviso con la referencia, la categoría y «En atención»

#### Scenario: Seguimiento desactivado o invitado
- **WHEN** el autor desactivó el seguimiento o envió como invitado
- **THEN** no se crea aviso de autor para ese hecho

#### Scenario: Designación pendiente
- **WHEN** el enrutamiento queda pendiente por falta de distrito o sede
- **THEN** cada administrador activo recibe un aviso con la referencia y el motivo de la designación pendiente

#### Scenario: Reasignación
- **WHEN** el administrador reasigna un caso de un operador a otro
- **THEN** el nuevo responsable recibe «Caso asignado» y el anterior «Caso reasignado», sin el motivo escrito por el administrador

#### Scenario: Operador responsable suspendido (C5)
- **WHEN** se suspende un operador responsable de dos casos abiertos
- **THEN** cada administrador activo recibe dos avisos «Reasignación pendiente», uno por caso, con la referencia y la categoría

#### Scenario: Sede deshabilitada y entrega repetida
- **WHEN** se deshabilita la sede de ese operador y el consumidor procesa los eventos dos veces
- **THEN** cada administrador conserva un solo aviso por asignación

#### Scenario: Reactivado antes de procesar
- **WHEN** el operador se reactiva antes de que se procese `OperadorSuspendido`
- **THEN** no se crea aviso de reasignación
