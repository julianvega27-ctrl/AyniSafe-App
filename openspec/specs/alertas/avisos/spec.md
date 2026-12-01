# alertas/avisos Specification

## Purpose

Avisos persistentes por usuario y hecho, creados desde el Outbox sin duplicados ni pérdidas, con destinatarios por rol, contenido sin datos privados, lectura por usuario y vencimiento a 90 días (documento 11 §6 y §7, RF19, RF34, EQ-07, EQ-10, EQ-14).

## Requirements

### Requirement: Aviso persistente por usuario y hecho
Alertas MUST crear los avisos desde las entregas del Outbox (consumidor `alertas.avisos`), nunca en la transacción del hecho. Cada aviso MUST pertenecer a un único usuario y tener una clave de deduplicación única por usuario. Repetir la entrega de un evento, reiniciar la API o procesar en paralelo MUST NOT crear un segundo aviso para el mismo usuario y hecho. Si la creación falla, la entrega MUST reintentarse según la política del Outbox y quedar recuperable al agotar intentos (EQ-07).

#### Scenario: Entrega repetida
- **WHEN** el consumidor procesa dos veces el mismo `HechoIncidente`
- **THEN** cada destinatario conserva un solo aviso de ese hecho

#### Scenario: Reinicio antes de procesar
- **WHEN** la API se detiene tras confirmar un hecho y antes de crear sus avisos, y luego arranca
- **THEN** el barrido de arranque crea los avisos pendientes sin pérdida ni duplicados (EQ-14)

#### Scenario: Fallo transitorio
- **WHEN** la base de datos rechaza la creación de avisos en un intento
- **THEN** la entrega queda pendiente con su intento y causa registrados, y se completa en el siguiente intento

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

### Requirement: Contenido sin datos privados
El título y el mensaje del aviso MUST construirse con plantillas a partir de valores enumerados: etiqueta de estado o resultado, nombre de categoría, nombre de distrito, nombre de institución y referencia pública. MUST NOT incluir descripción, motivos, resumen ciudadano, teléfono, código secreto, datos sanitarios, nombres o correos de otras personas ni coordenadas. La carga del evento MUST cumplir la validación vigente del Outbox, sin texto libre.

#### Scenario: Cierre descartado
- **WHEN** se cierra como DESCARTADO un incidente con motivo y resumen ciudadano
- **THEN** el aviso del autor dice «Cerrado · Descartado» con la referencia y la categoría, y no incluye el motivo ni el resumen

#### Scenario: Lista cerrada de campos
- **WHEN** se consulta `GET /avisos`
- **THEN** cada elemento tiene solo `id`, `tipo`, `titulo`, `mensaje`, `creadoEn`, `leido` y, según el tipo, `incidenteId` y `referencia` (solo el autor, de su propio caso) o `distritoId`

### Requirement: Lectura por usuario y contador
`GET /avisos` MUST listar solo los avisos vigentes del usuario autenticado, del más reciente al más antiguo, con un límite y un filtro de no leídos. `GET /avisos/contador` MUST devolver los no leídos. `POST /avisos/{id}/lectura` MUST marcar como leído solo un aviso propio: un aviso ajeno o inexistente es el mismo 404. `POST /avisos/lectura` MUST marcar todos los propios. Marcar como leído MUST NOT modificar la lectura de otros usuarios ni registrar recepción o atención del caso (RF39). Las rutas MUST exigir sesión; las del panel, CSRF en las mutaciones.

#### Scenario: Lectura independiente
- **WHEN** dos operadores tienen el aviso del mismo caso y uno lo lee
- **THEN** el contador del otro no cambia

#### Scenario: Aviso ajeno
- **WHEN** un usuario intenta marcar el aviso de otro
- **THEN** recibe 404 y el aviso conserva su estado

#### Scenario: Sin sesión
- **WHEN** se consulta `GET /avisos` sin sesión
- **THEN** recibe 401

### Requirement: Vencimiento a 90 días
Cada aviso MUST fecharse con el instante del hecho que lo origina (el Outbox no garantiza el orden de procesamiento) y vencer a los 90 días (documento 11 §7). La API MUST dejar de servir los vencidos aunque su borrado físico esté pendiente, y una limpieza por lotes al arrancar y periódica mientras la API está activa MUST borrarlos.

#### Scenario: Aviso vencido
- **WHEN** el reloj supera los 90 días desde la creación
- **THEN** el aviso no aparece en la lista ni en el contador y la limpieza lo borra
