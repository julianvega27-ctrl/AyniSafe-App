# consultas/informes-sede Specification

## Purpose

Informes PDF por sede que documentan los incidentes cerrados de cada mes (archivados automáticamente) o de una quincena (a demanda). Desde la segunda versión, el informe mensual es la vía de consulta de los incidentes cerrados que salieron del panel.

## Requirements

### Requirement: Generación automática del informe mensual
Al terminar cada mes calendario en hora de Lima, el sistema MUST generar y archivar un informe por cada sede que participó en al menos un incidente cerrado o abierto durante ese mes. MUST existir un solo informe mensual por sede y mes. La generación MUST reintentarse hasta completarse si la API estaba detenida o falla.

#### Scenario: Cierre de mes
- **WHEN** termina noviembre y la sede Bomberos Huamanga participó en incidentes de ese mes
- **THEN** existe un único informe mensual de esa sede para noviembre

#### Scenario: API suspendida al cambiar de mes
- **WHEN** la API arranca el 3 de diciembre sin informe de noviembre para una sede con incidentes
- **THEN** la primera pasada lo genera, con el periodo de noviembre y el instante real de generación

#### Scenario: Sede sin incidentes
- **WHEN** una sede no participó en ningún incidente del mes
- **THEN** no se genera informe para ella

#### Scenario: Ejecuciones concurrentes
- **WHEN** dos pasadas intentan generar el mismo informe a la vez
- **THEN** queda uno solo

### Requirement: Incidentes incluidos en el informe
El informe de una sede y periodo MUST detallar los incidentes en que participa la sede cuyo cierre ocurrió dentro del periodo, y MUST listar aparte los que seguían abiertos al terminar el periodo. Un duplicado vinculado MUST aparecer bajo su incidente principal y no como caso independiente.

#### Scenario: Cerrado en el mes
- **WHEN** un incidente se registró el 28 de octubre y se cerró el 2 de noviembre
- **THEN** figura con su detalle en el informe de noviembre y no en el de octubre

#### Scenario: Abierto al final del mes
- **WHEN** un incidente sigue EN_ATENCION al terminar noviembre
- **THEN** figura en «Siguen abiertos» de noviembre con referencia, categoría, estado y antigüedad, sin su detalle

### Requirement: Contenido de un incidente atendido
Para cada incidente cerrado como ATENDIDO, el informe MUST incluir:
- referencia, categoría vigente y original si se corrigió;
- distrito, punto exacto y referencia de ubicación;
- fechas de registro, primera asignación y cierre;
- prioridad vigente;
- modalidad del informante y su contacto (teléfono, y nombre si tiene cuenta);
- descripción;
- historial operativo con las actuaciones y motivos de la institución de la sede;
- resumen ciudadano;
- participación de SAMU y cantidad de heridos.

#### Scenario: Atendido con evaluación SAMU
- **WHEN** un accidente atendido tuvo evaluación rápida
- **THEN** el informe indica que SAMU participó y la cantidad de heridos, sin las respuestas de la evaluación

### Requirement: Datos excluidos del informe de sede
El informe MUST NOT incluir fotografías ni sus enlaces, la evaluación rápida ni las aclaraciones sanitarias, el código de consulta del invitado, los motivos escritos por otras instituciones ni datos de incidentes en que la sede no participa.

#### Scenario: Incidente con fotos
- **WHEN** un incidente incluido tiene tres fotos
- **THEN** el informe indica «3 fotografías no incluidas» sin imágenes ni enlaces

#### Scenario: Motivos de otra institución
- **WHEN** PNP registró actuaciones con motivo en un incidente que también atendió Serenazgo
- **THEN** el informe de la sede de Serenazgo muestra sus propias actuaciones y omite los motivos de PNP

### Requirement: Contenido mínimo de un descartado
Un incidente cerrado como DESCARTADO MUST figurar solo con referencia, categoría, distrito, fechas de registro y cierre y el resultado DESCARTADO, sin descripción, punto, contacto ni motivo.

#### Scenario: Descarte en el informe
- **WHEN** un incidente de la sede se descartó en noviembre
- **THEN** el informe de noviembre lo lista con los campos mínimos y sin narrativa

### Requirement: Identificación del documento
Cada informe MUST indicar sede, institución, periodo, instante de generación, origen (automático o generado por un operador) y la leyenda «Documento interno con datos personales. No difundir.», en cada página.

#### Scenario: Encabezado
- **WHEN** se abre cualquier página del informe
- **THEN** se leen la sede, el periodo y la leyenda de uso interno

### Requirement: Informe quincenal a demanda
Un operador activo MUST poder generar el informe de su sede para una quincena (días 1–15 o 16–fin de mes) que ya terminó o está en curso. Se aplican las mismas reglas de contenido. El informe MUST descargarse en la respuesta y MUST NOT archivarse. Solo se incluyen los datos que se conservan en ese momento.

#### Scenario: Quincena en curso
- **WHEN** el 10 de diciembre el operador genera la primera quincena de diciembre
- **THEN** recibe el PDF con los cierres hasta el instante de generación, marcado como parcial

#### Scenario: Periodo inválido
- **WHEN** solicita una quincena futura o un periodo que no es quincena
- **THEN** recibe 422 sin documento

### Requirement: División del informe en partes
Un informe con más de 2 000 incidentes MUST dividirse en partes de 2 000 como máximo, en el orden atendidos, descartados y siguen abiertos. Cada parte MUST repetir los datos del periodo y los totales y rotularse «parte k de n». El mensual MUST guardar todas sus partes o ninguna. El quincenal MUST entregar la parte pedida e informar cuántas hay. Con 2 000 o menos, MUST haber una sola parte sin rótulo.

#### Scenario: Mes con 4 500 incidentes
- **WHEN** la pasada genera el informe de una sede con 4 500 incidentes en el mes
- **THEN** guarda tres partes (2 000, 2 000 y 500), y la lista y la descarga muestran cada una con su número

#### Scenario: Duplicados vinculados
- **WHEN** un caso atendido tiene duplicados vinculados
- **THEN** los duplicados van con su principal en la misma parte y no cuentan para el límite

#### Scenario: Parte inexistente
- **WHEN** el operador pide la parte 3 de una quincena cuyo informe tiene una sola parte
- **THEN** recibe 422 con el campo `parte`, sin documento ni entrada de auditoría

### Requirement: Acceso a los informes
El operador MUST poder listar y descargar solo los informes archivados de su sede. El administrador MUST poder listar y descargar los de todas las sedes. Un ciudadano o una solicitud sin sesión MUST recibir 403 o 401. Las respuestas MUST NOT almacenarse en cachés compartidas.

#### Scenario: Informe de otra sede
- **WHEN** un operador pide el informe de otra sede
- **THEN** recibe 404, igual que ante un informe inexistente

#### Scenario: Administrador
- **WHEN** el administrador lista los informes de noviembre
- **THEN** ve los de todas las sedes con sede, periodo e instante de generación

### Requirement: Auditoría de informes
Cada generación (automática o a demanda) y cada descarga MUST registrarse con el actor (o «sistema»), su rol, la sede, el periodo y el instante, sin copiar el contenido del informe. El historial del panel MUST mostrar estas entradas según las reglas de ámbito vigentes.

#### Scenario: Descarga del administrador
- **WHEN** el administrador descarga el informe de una sede
- **THEN** queda una entrada con su cuenta, la sede, el periodo y el instante
