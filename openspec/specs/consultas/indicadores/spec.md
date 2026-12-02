# consultas/indicadores Specification

## Purpose

Indicadores agregados e históricos de los incidentes para el panel institucional (RF21, RF27, HU12; documento 11 §9): cifras por ámbito del rol, con periodos fijos y umbral de cinco, sin datos personales ni sanitarios.

## Requirements

### Requirement: Ámbito de los indicadores por rol
`GET /panel/indicadores` MUST calcular, para un operador, solo los incidentes en que participa su sede dentro de su ámbito vigente (el mismo de su bandeja) y, para un administrador, los de toda el área del piloto. Una cuenta sin sede habilitada MUST recibir 403 `SIN_AMBITO`; un ciudadano o una sesión de otro tipo, 403; sin sesión, 401.

#### Scenario: Aislamiento de sedes
- **WHEN** existen incidentes en que no participa la sede del operador
- **THEN** no se cuentan en ninguno de sus indicadores

#### Scenario: Administrador
- **WHEN** un administrador consulta los indicadores
- **THEN** se cuentan los incidentes de toda el área del piloto, sin importar la sede

#### Scenario: Ciudadano
- **WHEN** una sesión ciudadana consulta `GET /panel/indicadores`
- **THEN** recibe 403 sin cifras

### Requirement: Periodo de consulta
El parámetro `periodo` MUST admitir solo 7, 30 o 90 días, con 30 por defecto. El periodo MUST abarcar los incidentes registrados desde el instante actual menos esos días hasta el instante actual. La respuesta MUST incluir el periodo aplicado con sus límites. Cualquier otro valor MUST recibir 422 `VALIDATION_ERROR`.

#### Scenario: Periodo por defecto
- **WHEN** se consulta sin `periodo`
- **THEN** se aplican 30 días y la respuesta lo indica

#### Scenario: Periodo no admitido
- **WHEN** se consulta con `periodo=15`
- **THEN** recibe 422 `VALIDATION_ERROR` sin cifras

### Requirement: Métricas por dimensión
La respuesta MUST incluir el total de incidentes del periodo y su distribución por distrito, por categoría vigente, por día de la semana y por franja de 6 horas (00–06, 06–12, 12–18, 18–24), según la fecha de registro en hora de Lima. Los incidentes sin distrito resuelto MUST agruparse como «Sin distrito resuelto». Cada grupo MUST llevar su nombre legible.

#### Scenario: Día y franja en hora de Lima
- **WHEN** un incidente se registró el lunes a las 03:30 UTC
- **THEN** se cuenta el domingo, en la franja 18–24

#### Scenario: Sin incidentes
- **WHEN** no hay incidentes en el periodo y el ámbito
- **THEN** el total es cero calculado y las dimensiones no tienen grupos, sin datos de ejemplo

### Requirement: Resultados de cierre separados
La respuesta MUST incluir los incidentes del periodo cerrados con resultado ATENDIDO y con resultado DESCARTADO como dos cifras distintas. Un descarte MUST NOT sumarse a los atendidos.

#### Scenario: Descarte
- **WHEN** en el periodo se cierran 6 incidentes como atendidos y 5 como descartados
- **THEN** la respuesta indica 6 atendidos y 5 descartados por separado

### Requirement: Tiempo hasta la asignación
La respuesta MUST incluir el tiempo promedio, en minutos con un decimal, desde el registro hasta la primera asignación de los incidentes del periodo que tienen asignación. Para el operador MUST considerarse la primera asignación de su institución; para el administrador, la primera de cualquier institución. Con menos de cinco incidentes asignados, el valor MUST ser `null`.

#### Scenario: Pocos casos asignados
- **WHEN** solo cuatro incidentes del periodo tienen asignación
- **THEN** el tiempo hasta la asignación es `null` y no se calcula sobre ellos

### Requirement: Umbral de cinco incidentes
Todo grupo y toda cifra con menos de cinco incidentes MUST devolverse como oculto, sin su valor, incluidos el total y los cerrados por resultado. Un valor de cero MUST mostrarse como cero. Si en una dimensión queda un único grupo oculto, MUST ocultarse además el grupo visible de menor valor, para que el oculto no se deduzca restando del total.

#### Scenario: Grupo pequeño
- **WHEN** un distrito tiene 3 incidentes en el periodo
- **THEN** aparece como oculto, sin la cifra 3

#### Scenario: Supresión secundaria
- **WHEN** en la dimensión categoría solo un grupo tiene menos de cinco y el total es visible
- **THEN** también se oculta la categoría visible con menos incidentes

### Requirement: Duplicados vinculados
Un incidente vinculado como duplicado de otro MUST NOT contarse en ningún indicador: el hecho se cuenta una sola vez, en su incidente principal.

#### Scenario: Envíos del mismo hecho
- **WHEN** dos incidentes del periodo se vincularon a un principal que también está en el periodo
- **THEN** se cuenta un solo incidente

### Requirement: Datos excluidos de los indicadores
La respuesta MUST contener solo cifras agregadas y nombres de grupo. MUST NOT incluir identificadores ni referencias de incidentes, descripciones, fotos, teléfonos, identidad de informantes u operadores, códigos de consulta, coordenadas ni datos sanitarios. Los indicadores MUST NOT modificar el orden de la bandeja ni el enrutamiento.

#### Scenario: Contenido de la respuesta
- **WHEN** se inspecciona la respuesta de `GET /panel/indicadores`
- **THEN** solo contiene el periodo, cifras, estados de ocultación y nombres de distrito, categoría, día o franja

### Requirement: Frescura declarada de los indicadores
`GET /panel/indicadores` MAY servir resultados calculados hasta 60 segundos antes para el mismo rol, ámbito y período, y MUST incluir el instante de cálculo. Un período, ámbito o rol distinto MUST NOT reutilizar el resultado. Las reglas de umbral de cinco incidentes y de datos excluidos MUST aplicarse antes de guardar el resultado.

#### Scenario: Mismo período
- **WHEN** el administrador consulta dos veces el mismo período con 20 segundos de diferencia
- **THEN** ambas respuestas tienen el mismo instante de cálculo

#### Scenario: Otro período
- **WHEN** consulta un período distinto
- **THEN** se calcula de nuevo

#### Scenario: Umbral
- **WHEN** una dimensión tiene menos de cinco incidentes
- **THEN** la respuesta guardada y la servida omiten esa cifra igual que sin caché

### Requirement: Cálculo con índice de asignaciones
El cálculo del tiempo hasta la asignación MUST buscar la primera asignación de cada incidente mediante un índice por incidente y MUST NOT recorrer la tabla de asignaciones completa por cada incidente de la ventana.

#### Scenario: Volumen alto
- **WHEN** se calculan los indicadores sobre la base de carga con más de 20.000 incidentes
- **THEN** el plan de ejecución usa el índice por incidente
