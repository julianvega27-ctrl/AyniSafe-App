# Spec Delta

## ADDED Requirements

### Requirement: Guía de uso con aprobación explícita
La fuente MUST incluir una sección `guia` con su propio estado de aprobación. Aprobada, MUST contener un aviso de emergencia, exactamente cuatro pasos con título y texto no vacíos, y una nota del piloto. Pendiente, MUST figurar sin texto. La versión del contenido MUST incrementarse al incorporarla o al cambiar su texto. `app.finalidad` y `app.funcionamiento` MUST conservarse para los clientes existentes.

#### Scenario: Guía aprobada
- **WHEN** el responsable aprueba los textos de la guía y se publica la versión 6
- **THEN** `guia` figura como aprobada con el aviso, cuatro pasos y la nota del piloto

#### Scenario: Guía pendiente
- **WHEN** los textos de la guía no están aprobados
- **THEN** `guia` figura como pendiente, sin aviso, pasos ni nota

#### Scenario: Guía inválida
- **WHEN** la fuente declara `guia` aprobada con tres pasos, un paso sin texto o sin aviso
- **THEN** las pruebas fallan y el arranque con esa fuente se rechaza

#### Scenario: App móvil con la sección nueva
- **WHEN** la app móvil consume la respuesta con `guia`
- **THEN** sigue mostrando «Cómo funciona» desde `app.funcionamiento` sin errores

## MODIFIED Requirements

### Requirement: Contenido público disponible en la web sin sesión
La portada web MUST mostrar finalidad, funcionamiento, alcance del piloto, desarrolladores, la guía de uso y los contactos de emergencia publicados desde `GET /publico/contenido` sin iniciar sesión, usando la estructura sin transformaciones específicas de un cliente. MUST distinguir carga, error de conexión o servicio con «Reintentar» y sección pendiente, sin mostrar texto supuesto ni números que no provengan de los contactos publicados.

#### Scenario: Contenido aprobado
- **WHEN** una persona sin sesión abre la portada
- **THEN** ve cada sección aprobada y, para las pendientes, el aviso de que aún no está disponible

#### Scenario: Error de conexión
- **WHEN** el contenido no puede obtenerse
- **THEN** la portada muestra el problema con texto e icono y «Reintentar», sin contenido supuesto

#### Scenario: Contactos publicados en la web
- **WHEN** el contenido publica contactos activos
- **THEN** la portada muestra únicamente esos contactos, con la institución, el nombre y el número que entrega la API
