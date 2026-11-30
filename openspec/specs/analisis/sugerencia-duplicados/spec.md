# analisis/sugerencia-duplicados Specification

## Purpose

Sugerir al operador competente posibles duplicados de un incidente por categoría, distancia y ventana temporal configurables (RF13, HU09, ADR-001), sin vincular por sí sola ni exponer datos de otros informantes.

## Requirements

### Requirement: Parámetros de duplicados versionados
El sistema MUST evaluar los posibles duplicados con una versión vigente de parámetros: misma categoría, distancia máxima en metros y ventana máxima en minutos entre ocurrencias. Los valores iniciales MUST ser misma categoría, 300 m y 120 min. Cada sugerencia MUST registrar la versión de parámetros con que se generó.

#### Scenario: Valores iniciales
- **WHEN** se aplica la migración sin otra configuración
- **THEN** la versión vigente exige misma categoría, 300 m o menos y 120 min o menos

#### Scenario: Cambio de versión
- **WHEN** se registra una versión nueva con 500 m
- **THEN** las evaluaciones posteriores usan 500 m y las sugerencias ya creadas conservan su versión

### Requirement: Detección de candidatos
Al resolverse el enrutamiento de un incidente abierto y no vinculado, el sistema MUST sugerirlo como posible duplicado de cada otro incidente abierto, no vinculado, de la misma categoría vigente, a la distancia máxima o menos y con ocurrencias separadas por la ventana máxima o menos. La detección MUST ser asíncrona y MUST NOT retrasar el registro.

#### Scenario: Par que cumple
- **WHEN** se registran dos robos a 120 m con 40 min de diferencia
- **THEN** existe una sugerencia pendiente para el par con su distancia y diferencia

#### Scenario: Fuera de parámetros
- **WHEN** dos robos están a 450 m, o a 100 m con 3 h de diferencia, o son de categorías distintas
- **THEN** no se crea sugerencia

#### Scenario: Candidato cerrado o vinculado
- **WHEN** el otro incidente está cerrado o vinculado como duplicado
- **THEN** no se sugiere

### Requirement: Una sugerencia por par
El sistema MUST guardar a lo sumo una sugerencia por par de incidentes, sin importar el orden ni las veces que se evalúe. Un par descartado o confirmado MUST NOT volver a sugerirse.

#### Scenario: Evaluación repetida
- **WHEN** la entrega del evento se repite o el incidente se reevalúa por otra causa
- **THEN** el par conserva una sola sugerencia

#### Scenario: Par descartado
- **WHEN** un par descartado vuelve a cumplir los parámetros
- **THEN** no reaparece como pendiente

### Requirement: Ciclo de vida de la sugerencia
Una sugerencia MUST estar pendiente, descartada, confirmada u obsoleta. La vinculación de uno de los incidentes al otro MUST confirmarla. El cierre o la vinculación de un incidente con otro MUST dejar obsoletas sus demás sugerencias pendientes. Una corrección de categoría MUST dejar obsoletas las pendientes que ya no cumplen y evaluar candidatos con la categoría nueva.

#### Scenario: Confirmación por vinculación
- **WHEN** el responsable vincula A como duplicado de B y existía la sugerencia A–B
- **THEN** la sugerencia queda confirmada

#### Scenario: Cierre
- **WHEN** se cierra A con sugerencias pendientes
- **THEN** esas sugerencias quedan obsoletas y dejan de mostrarse

#### Scenario: Corrección de categoría
- **WHEN** se corrige la categoría de A de robo a incendio
- **THEN** sus sugerencias de robo quedan obsoletas y se sugieren los incendios cercanos que cumplan

### Requirement: Consulta de posibles duplicados
`GET /operador/incidentes/{id}/posibles-duplicados` MUST devolver al operador con participación vigente en el incidente sus sugerencias pendientes cuyo otro incidente también participa su sede. Cada elemento MUST incluir identificador, referencia, categoría, distrito, estado, registro, distancia y diferencia en minutos del otro incidente, y MUST NOT incluir coordenadas, descripción, autor, teléfono, fotos ni evaluación.

#### Scenario: Ambos visibles
- **WHEN** la sede del operador participa en A y en B y existe la sugerencia pendiente A–B
- **THEN** la consulta de A devuelve B con su distancia y diferencia

#### Scenario: Otro incidente no visible
- **WHEN** la sede del operador participa en A pero no en B
- **THEN** la consulta de A no menciona B

#### Scenario: Incidente no visible
- **WHEN** el operador consulta un incidente en el que su sede no participa
- **THEN** recibe el mismo 404 que ante un incidente inexistente

### Requirement: Descarte auditado
El responsable activo de la institución principal de un incidente abierto y no vinculado MUST poder descartar una sugerencia pendiente de ese incidente con motivo de 10 a 500 caracteres. El descarte MUST registrar actor, instante y motivo, y MUST NOT cambiar el estado, el historial ni la vinculación del incidente.

#### Scenario: Descartar
- **WHEN** el responsable descarta la sugerencia A–B con motivo
- **THEN** la sugerencia queda descartada con actor, instante y motivo y deja de mostrarse en A y en B

#### Scenario: Sin ser responsable
- **WHEN** un operador que no es el responsable de la principal intenta descartar
- **THEN** recibe 403 y la sugerencia sigue pendiente

#### Scenario: Sugerencia ya resuelta
- **WHEN** se intenta descartar una sugerencia confirmada, descartada u obsoleta
- **THEN** recibe 409 `SUGERENCIA_NO_PENDIENTE`

### Requirement: La sugerencia no vincula
Ninguna sugerencia MUST vincular, cerrar, priorizar ni cambiar el enrutamiento de un incidente. La vinculación MUST hacerse por la operación de vinculación existente, con sus reglas de autorización, ciclos y privacidad.

#### Scenario: Sugerencia pendiente
- **WHEN** existe una sugerencia pendiente A–B
- **THEN** A y B conservan su estado, su enrutamiento y su seguimiento sin cambios

### Requirement: Límites del módulo Análisis
El módulo Análisis MUST leer y escribir solo sus propias tablas y MUST obtener los datos de otros módulos por sus interfaces públicas conectadas en la composición. Sus coordenadas internas MUST NOT salir del módulo.

#### Scenario: Verificación de arquitectura
- **WHEN** se ejecuta `arquitectura:verificar`
- **THEN** reporta el módulo `analisis` sin infracciones

### Requirement: Edición de los parámetros de duplicados por el administrador
`PUT /administrador/reglas/duplicados` MUST permitir a un administrador registrar una versión nueva con distancia entera de 100 a 1.000 m, ventana entera de 30 a 360 min y motivo de 10 a 500 caracteres, guardando actor y fecha. «Misma categoría» MUST mantenerse activa y no editarse. Fuera de rango o sin cambios MUST responder 422 sin crear versión. Sin sesión 401; otro rol 403.

#### Scenario: Cambio válido
- **WHEN** un administrador registra 500 m y 90 min con motivo
- **THEN** recibe 200, la versión nueva queda vigente y las evaluaciones posteriores la usan

#### Scenario: Fuera de límites
- **WHEN** se envían 2.000 m o 10 min
- **THEN** recibe 422 y la versión vigente no cambia

#### Scenario: Intento de desactivar misma categoría
- **WHEN** el cuerpo incluye `mismaCategoria: false`
- **THEN** recibe 422 sin crear versión

#### Scenario: Operador
- **WHEN** un operador intenta el cambio
- **THEN** recibe 403

### Requirement: Consulta de los parámetros de duplicados y su historial
`GET /administrador/reglas/duplicados` MUST devolver al administrador la versión vigente, los límites admitidos y el historial de versiones con fecha, valores, motivo y nombre del actor, del más reciente al más antiguo. MUST NOT incluir sugerencias ni datos de incidentes.

#### Scenario: Historial
- **WHEN** existen la versión inicial y un cambio
- **THEN** el administrador recibe ambas versiones en orden descendente con sus valores y motivo
