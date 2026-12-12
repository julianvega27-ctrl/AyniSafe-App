# plataforma/conservacion-datos Specification

## Purpose

Conservación limitada de los datos del piloto (RF53, HU27, EQ-17; documento 11 §7): plazos por tipo de dato contados desde el cierre, bloqueo al vencer y eliminación por lotes recuperable ante fallos, que cada módulo aplica sobre sus propios datos.

## Requirements

### Requirement: Base de los plazos
Los plazos de un incidente MUST contarse desde su instante de cierre. Un duplicado vinculado MUST usar el cierre de su principal; mientras la principal siga abierta, MUST NOT vencer ningún plazo del duplicado. Un incidente abierto MUST NOT perder datos por conservación, sin importar su antigüedad. Añadir reportes o vincular duplicados MUST NOT reiniciar el reloj.

#### Scenario: Incidente abierto antiguo
- **WHEN** un incidente sigue abierto 200 días después de registrarse
- **THEN** conserva todo su contenido

#### Scenario: Duplicado de una principal abierta
- **WHEN** un duplicado vinculado se registró hace un año y su principal sigue abierta
- **THEN** ningún plazo del duplicado vence

#### Scenario: Duplicado de una principal cerrada
- **WHEN** la principal se cerró hace 31 días
- **THEN** los plazos de 30 días vencen también para sus duplicados vinculados

### Requirement: Datos sanitarios a los 30 días
A los 30 días del cierre MUST eliminarse la evaluación rápida del incidente con todas sus versiones, junto con las respuestas originales de heridos y atención médica del envío. Desde ese momento, el detalle sanitario MUST responder como ante un incidente sin evaluación. El registro de accesos a la evaluación MUST conservarse hasta su propio plazo, sin contenido.

#### Scenario: Vencimiento sanitario
- **WHEN** pasan 30 días desde el cierre de un accidente con evaluación
- **THEN** la evaluación, sus versiones y las respuestas SAMU del envío dejan de existir y el operador SAMU recibe 404 en el detalle sanitario

#### Scenario: Auditoría conservada
- **WHEN** se elimina la evaluación de un incidente con lecturas registradas
- **THEN** los registros de acceso siguen existiendo, sin respuestas ni motivos

### Requirement: Reportes descartados a los 30 días
A los 30 días del cierre con resultado DESCARTADO MUST eliminarse la descripción, las coordenadas, el teléfono, la huella del código y las respuestas del envío, sus fotos y su publicación retirada. Los motivos del historial MUST sustituirse por una marca fija. MUST conservarse el incidente, sus estados, el evento de la decisión y el vínculo con la cuenta autora hasta el expediente.

#### Scenario: Descarte vencido
- **WHEN** pasan 30 días desde que un incidente se cerró como DESCARTADO
- **THEN** su envío queda sin descripción, coordenadas, teléfono ni código, sus fotos pasan a eliminación y el historial conserva las acciones con el motivo reemplazado por la marca

#### Scenario: Atendido no afectado
- **WHEN** pasan 30 días desde que un incidente se cerró como ATENDIDO
- **THEN** su descripción y su ubicación se conservan

### Requirement: Expediente a los 12 meses
A los 12 meses del cierre MUST eliminarse todo dato del incidente en todos los módulos: incidente, envío, idempotencia, historial, asignaciones, participaciones, enrutamiento y sus cambios, publicación, marcas de fotos con sus accesos, permisos, accesos al contacto y a la evaluación, avisos, datos de análisis y eventos. MUST NOT conservarse una fila anónima del incidente.

#### Scenario: Expediente vencido
- **WHEN** pasan 12 meses desde el cierre de un incidente
- **THEN** ninguna tabla conserva filas con su identificador y su referencia deja de resolverse

#### Scenario: Seguimiento tras el expediente
- **WHEN** el autor o un invitado consultan un incidente cuyo expediente se eliminó
- **THEN** reciben la misma respuesta que ante un incidente inexistente

### Requirement: Análisis olvida los incidentes cerrados
A los 30 días del cierre, Análisis MUST eliminar su instantánea del incidente y las sugerencias de duplicado en que participa, sin afectar las vinculaciones confirmadas por Operaciones.

#### Scenario: Sugerencias de un caso cerrado
- **WHEN** pasan 30 días desde el cierre de un incidente con sugerencias pendientes o resueltas
- **THEN** sus sugerencias y su instantánea dejan de existir y la vinculación confirmada se conserva en Operaciones

### Requirement: Cada módulo elimina sus propios datos
La eliminación de un plazo MUST ejecutarse mediante los contratos públicos de cada módulo dueño de los datos. Ningún módulo MUST borrar tablas de otro. El orden MUST respetar las referencias: primero los datos que dependen del incidente y, al final, el incidente.

#### Scenario: Verificación de límites
- **WHEN** se ejecuta la verificación de arquitectura con la conservación implementada
- **THEN** informa cero infracciones de dependencias entre módulos

### Requirement: Tareas persistidas y recuperables
Cada plazo vencido de un incidente MUST registrarse como una tarea persistida con los pasos completados. Una tarea MUST tomarse por un solo proceso a la vez, con un arriendo que caduca si el proceso cae. Un paso fallido MUST reintentarse con espera creciente sin repetir los pasos completados. Repetir un paso MUST NOT producir efectos adicionales.

#### Scenario: Fallo a mitad de una tarea
- **WHEN** falla el paso de Operaciones después de completar el de Reportes
- **THEN** la tarea conserva el paso completado, programa un reintento y al reintentar solo ejecuta los pasos pendientes

#### Scenario: Proceso interrumpido
- **WHEN** la API termina mientras procesa una tarea
- **THEN** al vencer el arriendo la tarea vuelve a tomarse y termina sin duplicar efectos

#### Scenario: Dos procesos a la vez
- **WHEN** dos procesos buscan tareas vencidas al mismo tiempo
- **THEN** cada tarea la toma uno solo

### Requirement: Ejecución automática
La detección de vencimientos y la ejecución de tareas MUST correr al arrancar la API y al menos cada hora mientras esté activa, por lotes acotados. Un fallo de una pasada MUST registrarse sin detener la API ni las demás limpiezas.

#### Scenario: Arranque con vencimientos acumulados
- **WHEN** la API arranca con incidentes cuyos plazos vencieron mientras estaba detenida
- **THEN** la primera pasada crea sus tareas y las procesa por lotes

#### Scenario: Base de datos no disponible
- **WHEN** la base de datos falla durante una pasada
- **THEN** se registra el fallo sin datos personales y la siguiente pasada vuelve a intentarlo

### Requirement: Reaplicación tras una restauración
Los vencimientos MUST recalcularse en cada pasada a partir de los datos vigentes, sin depender solo de las tareas registradas. Así, los datos vencidos que reaparezcan por una restauración MUST volver a eliminarse en la siguiente pasada.

#### Scenario: Datos restaurados
- **WHEN** se restaura una copia que contiene un envío descartado hace 40 días cuyo contenido ya se había vaciado
- **THEN** la siguiente pasada vuelve a vaciarlo

### Requirement: Auditoría por antigüedad
Los registros de acceso a la evaluación, a las fotos y al teléfono de contacto, y los historiales de categorías, contactos y estado de cuentas, MUST eliminarse a los 12 meses de cada evento, por lotes. MUST conservarse el registro más reciente de cada categoría y de cada cuenta, porque explica su estado vigente.

#### Scenario: Acceso antiguo
- **WHEN** un acceso a una foto cumple 12 meses
- **THEN** la limpieza lo elimina aunque el incidente siga abierto

#### Scenario: Último cambio de una cuenta
- **WHEN** la única suspensión registrada de una cuenta cumple 12 meses
- **THEN** se conserva porque explica el estado vigente de la cuenta

### Requirement: Control de casos abiertos
Cada pasada MUST registrar cuántos incidentes siguen abiertos más de 90 días después de su registro, sin identificadores ni contenido, para la revisión mensual. La conservación MUST NOT cerrar ni modificar esos incidentes.

#### Scenario: Caso abierto prolongado
- **WHEN** hay incidentes abiertos con más de 90 días
- **THEN** el log de la pasada informa su cantidad y los incidentes no cambian

### Requirement: Registros técnicos sin datos personales
Los logs de la conservación MUST informar solo cantidades por plazo y paso, resultados y nombres de error. MUST NOT incluir referencias, descripciones, coordenadas, teléfonos, identificadores de proveedor ni datos sanitarios.

#### Scenario: Pasada con eliminaciones
- **WHEN** una pasada elimina datos de varios incidentes
- **THEN** el log muestra cantidades por plazo y ningún identificador ni contenido

### Requirement: Informes de sede a los 12 meses
Un informe mensual archivado MUST eliminarse a los 12 meses del inicio de su periodo, de modo que no sobreviva a los expedientes de los incidentes que detalla. Después de eliminarlo, su consulta MUST responder como ante un informe inexistente. Los registros de generación y descarga MUST conservarse sin contenido hasta 12 meses después de cada evento, como la demás auditoría.

#### Scenario: Informe vencido
- **WHEN** pasan 12 meses desde el 1 de noviembre de 2026
- **THEN** el informe de noviembre de 2026 de cada sede deja de existir y su descarga responde 404

#### Scenario: Expediente posterior al informe
- **WHEN** un incidente se cerró el 30 de noviembre de 2026
- **THEN** el informe que lo detalla vence el 1 de noviembre de 2027, antes que su expediente

### Requirement: Restituciones sin efecto sobre los plazos
Archivar o restituir un incidente MUST NOT modificar ni reiniciar ningún plazo de conservación. Un incidente restituido cuyo expediente vence MUST eliminarse igual que cualquier otro.

#### Scenario: Restitución cerca del vencimiento
- **WHEN** se restituye un incidente cuyo expediente vence en 5 días
- **THEN** a los 5 días se elimina y deja de verse en la bandeja

### Requirement: Categoría sugerida con el expediente
La categoría sugerida por el asistente MUST conservarse como la categoría del incidente: se mantiene tras el descarte a los 30 días, porque no es narrativa ni dato personal, y MUST eliminarse con el expediente a los 12 meses del cierre. MUST NOT conservarse en agregados que permitan identificar un incidente.

#### Scenario: Descarte vencido
- **WHEN** pasan 30 días desde el cierre como DESCARTADO de un incidente con categoría sugerida
- **THEN** su envío pierde descripción, coordenadas, teléfono y código, y conserva la categoría y la categoría sugerida

#### Scenario: Expediente vencido
- **WHEN** pasan 12 meses desde el cierre
- **THEN** la categoría sugerida desaparece con el envío y la medición ya no cuenta ese incidente
