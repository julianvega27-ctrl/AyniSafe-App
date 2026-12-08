# Spec Delta

## MODIFIED Requirements

### Requirement: Periodo de consulta
El parámetro `periodo` MUST admitir 7, 30 o 90 días, con 30 por defecto, y abarcar los incidentes registrados desde el instante actual menos esos días hasta el instante actual, salvo que se envíe un rango libre. La respuesta MUST incluir el periodo aplicado con sus límites. Cualquier otro valor de `periodo` MUST recibir 422 `VALIDATION_ERROR`.

#### Scenario: Periodo por defecto
- **WHEN** se consulta sin `periodo` ni rango
- **THEN** se aplican 30 días y la respuesta lo indica

#### Scenario: Periodo no admitido
- **WHEN** se consulta con `periodo=15`
- **THEN** recibe 422 `VALIDATION_ERROR` sin cifras

### Requirement: Umbral de cinco incidentes
Para un operador, todo grupo y toda cifra con menos de cinco incidentes MUST devolverse como oculto, sin su valor, incluidos el total y los cerrados por resultado. Un valor de cero MUST mostrarse como cero. Si en una dimensión queda un único grupo oculto, MUST ocultarse además el grupo visible de menor valor, para que el oculto no se deduzca restando del total. Para el administrador, las cifras MUST devolverse completas, porque su lista de incidentes ya expone esos metadatos.

#### Scenario: Grupo pequeño
- **WHEN** un distrito tiene 3 incidentes en el periodo y consulta un operador
- **THEN** aparece como oculto, sin la cifra 3

#### Scenario: Supresión secundaria
- **WHEN** un operador consulta y, en la dimensión categoría, solo un grupo tiene menos de cinco y el total es visible
- **THEN** también se oculta la categoría visible con menos incidentes

#### Scenario: Administrador sin umbral
- **WHEN** el administrador consulta y un distrito tiene 3 incidentes
- **THEN** recibe la cifra 3

## ADDED Requirements

### Requirement: Filtros de los indicadores
`GET /panel/indicadores` MUST admitir filtros combinables por distrito, categoría, estado, resultado de cierre y prioridad vigente. Solo para el administrador, también por institución principal y sede participante. Un filtro de sede o institución enviado por un operador MUST responder 403. Los filtros MUST aplicarse en el backend y MUST NOT ampliar el ámbito del rol.

#### Scenario: Solo atendidos
- **WHEN** el administrador filtra por resultado ATENDIDO
- **THEN** todas las cifras se calculan solo sobre incidentes cerrados como atendidos

#### Scenario: Operador filtra por sede
- **WHEN** un operador envía un filtro de sede
- **THEN** recibe 403 sin cifras

### Requirement: Métricas ampliadas
Además de las métricas existentes, la respuesta MUST incluir la distribución por prioridad vigente, una serie por día (o por semana si el rango supera 90 días), el tiempo hasta el cierre (promedio y mediana), los abiertos con más de 90 días desde su registro, los duplicados vinculados y los incidentes con prioridad corregida por una persona. Los tiempos con menos de cinco casos MUST ser `null`.

#### Scenario: Tiempo hasta el cierre
- **WHEN** en el periodo se cerraron 8 incidentes
- **THEN** la respuesta incluye el promedio y la mediana en minutos con un decimal

#### Scenario: Serie semanal
- **WHEN** el rango es de 180 días
- **THEN** la serie agrupa por semana con sus límites

### Requirement: Comparación con el periodo anterior
Para el administrador, la respuesta MUST incluir `enRevision` (incidentes del periodo que siguen en revisión) y `comparacion`: total, atendidos y en revisión del periodo anterior de igual duración, inmediatamente antes del inicio del periodo y con los mismos filtros, cada uno con la cifra anterior y la variación porcentual entera. La variación MUST ser `null` si la cifra anterior es cero. (Decisión del 07/12/2026.)

#### Scenario: Variación frente a los últimos 7 días anteriores
- **WHEN** el administrador consulta 7 días con 18 incidentes y los 7 días anteriores tuvieron 16
- **THEN** `comparacion.total` es `{ anterior: 16, porcentaje: 13 }`

#### Scenario: Sin base para comparar
- **WHEN** el periodo anterior no tuvo incidentes en revisión
- **THEN** `comparacion.enRevision.porcentaje` es `null`

### Requirement: En revisión para el operador
Para el operador, `enRevision` MUST aplicar el umbral de cinco y la respuesta MUST NOT incluir `comparacion`.

#### Scenario: Operador sin comparación
- **WHEN** un operador consulta sus indicadores
- **THEN** la respuesta no trae `comparacion`

### Requirement: Distribución por institución y sede
Para el administrador, la respuesta MUST incluir además la distribución por institución principal y por sede participante. Para el operador MUST NOT incluirse.

#### Scenario: Administrador
- **WHEN** el administrador consulta los indicadores
- **THEN** recibe las cifras por institución y por sede

#### Scenario: Operador
- **WHEN** un operador consulta los indicadores
- **THEN** la respuesta no contiene distribuciones por institución ni por sede

### Requirement: Rango libre de fechas
`GET /panel/indicadores` MUST admitir un rango `desde`–`hasta` en fechas de Lima, ambos inclusive, de hasta 366 días, en lugar de `periodo`. Un rango invertido, mayor de 366 días o combinado con `periodo` MUST recibir 422 `VALIDATION_ERROR`. La respuesta MUST indicar que las cifras se limitan a los datos conservados.

#### Scenario: Rango libre
- **WHEN** el administrador consulta `desde=2026-01-01&hasta=2026-06-30`
- **THEN** se cuentan los incidentes registrados entre el 1 de enero a las 00:00 y el 30 de junio a las 23:59:59 de Lima, y la respuesta indica esos límites

#### Scenario: Rango excesivo
- **WHEN** se consulta un rango de 400 días
- **THEN** recibe 422 `VALIDATION_ERROR` sin cifras

#### Scenario: Datos ya eliminados
- **WHEN** el rango incluye meses cuyos expedientes ya se eliminaron por conservación
- **THEN** esos incidentes no se cuentan y la respuesta indica que las cifras se limitan a los datos conservados

### Requirement: Exportación de indicadores a PDF
El administrador MUST poder exportar a PDF los indicadores calculados con el periodo y los filtros aplicados, con la fecha de generación, los filtros y las mismas cifras que la respuesta. El documento MUST NOT incluir datos excluidos de los indicadores ni filas de incidentes, MUST NOT archivarse y su exportación MUST registrarse en el historial. Un operador MUST recibir 403.

#### Scenario: Exportación filtrada
- **WHEN** el administrador exporta el primer semestre filtrado por Bomberos
- **THEN** recibe un PDF con esos filtros indicados y las cifras de la consulta equivalente

#### Scenario: Operador
- **WHEN** un operador solicita la exportación
- **THEN** recibe 403 sin documento
