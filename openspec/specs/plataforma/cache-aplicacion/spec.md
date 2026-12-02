# plataforma/cache-aplicacion Specification

## Purpose

Cache de servidor del resumen del administrador y de los indicadores detrás de un puerto, con adaptadores Redis y en memoria, aislamiento por rol y ámbito, degradación sin errores visibles y registro de aciertos y fallos (cambio cache-resumen-indice, 02/12/2026).

## Requirements

### Requirement: Caché de aplicación detrás de un puerto
La API MUST ofrecer una caché de servidor accesible solo por un puerto, con adaptadores intercambiables: Redis, activado por una URL configurada, y memoria en proceso como valor por defecto. Los casos de uso MUST NOT depender de un adaptador concreto. La configuración inválida MUST impedir el arranque con un mensaje que no incluya la URL ni sus credenciales.

#### Scenario: Sin Redis configurado
- **WHEN** no hay URL de Redis
- **THEN** la API usa la caché en memoria y funciona igual

#### Scenario: Redis configurado
- **WHEN** hay una URL válida y el servicio responde
- **THEN** las entradas se guardan en Redis con su vencimiento

### Requirement: Aislamiento y contenido de las entradas
Cada entrada MUST tener una clave que incluya el rol y el ámbito de quien consulta, y un vencimiento. Una entrada MUST NOT servirse a un rol, sede o ámbito distinto del que la originó. Las entradas MUST NOT contener datos sanitarios, teléfonos, correos ni descripciones, y las claves MUST NOT contener datos personales.

#### Scenario: Dos sedes
- **WHEN** dos operadores de sedes distintas piden el resumen
- **THEN** cada uno recibe las cifras de su sede y ninguna entrada se comparte

#### Scenario: Operador y administrador
- **WHEN** el administrador pide el resumen tras un operador
- **THEN** recibe las cifras del área piloto, no las de la sede del operador

### Requirement: Degradación sin errores visibles
Si la caché falla o no responde en el plazo configurado, la API MUST calcular la respuesta directamente, MUST registrar el fallo sin secretos y MUST NOT devolver un error por esa causa.

#### Scenario: Redis caído
- **WHEN** Redis no responde durante una consulta del resumen
- **THEN** la respuesta se calcula desde la base de datos con el mismo contenido y la API registra el fallo

### Requirement: Una sola ejecución por clave
Mientras una entrada se calcula, las consultas concurrentes de la misma clave MUST esperar ese resultado en lugar de repetir el cálculo.

#### Scenario: Consultas simultáneas
- **WHEN** veinte sesiones piden el mismo resumen con la caché vacía
- **THEN** la consulta a la base de datos se ejecuta una vez y todas reciben el mismo resultado

### Requirement: Observabilidad de aciertos y fallos
La API MUST registrar, de forma estructurada, aciertos, fallos y errores de caché por tipo de entrada, sin claves completas.

#### Scenario: Registro de un acierto
- **WHEN** una consulta se sirve desde la caché
- **THEN** el registro indica el tipo de entrada y el resultado «acierto»
