# contenido-publico Specification

## Purpose

Servir sin sesión el contenido público de AyniSafe (finalidad, funcionamiento, desarrolladores, privacidad y contactos de emergencia) desde una fuente versionada que reutilizan la app y la web, declarando qué está aprobado y qué no.

## Requirements

### Requirement: Contenido público sin sesión
La API MUST exponer `GET /publico/contenido` sin exigir sesión, con una versión del contenido, su fecha de actualización y las secciones de aplicación (finalidad y funcionamiento), alcance del piloto, desarrolladores, privacidad y contactos de emergencia. La respuesta MUST contener únicamente información pública y MUST NOT variar por usuario. La ruta MUST aceptar solo lectura.

#### Scenario: Lectura anónima
- **WHEN** una persona sin sesión consulta el contenido público
- **THEN** recibe 200 con la versión, la fecha y todas las secciones, incluido el alcance del piloto

#### Scenario: Sin datos privados
- **WHEN** se consulta con o sin sesión
- **THEN** el cuerpo es el mismo y no contiene datos de cuentas ni credenciales

### Requirement: Aprobación explícita por sección
Cada sección de texto MUST declarar su estado de aprobación (`aprobado` o `pendiente`) y MUST publicar su texto solo cuando esté aprobado. El sistema MUST NOT publicar números de emergencia, instituciones ni textos no aprobados. Los contactos MUST ser los activos que gestiona el administrador, cada uno con institución, nombre, número, cobertura, fuente y fecha de verificación. Sin contactos activos, `contactos` MUST figurar como pendiente con la lista vacía; con alguno, como aprobado.

#### Scenario: Contactos sin aprobar
- **WHEN** el administrador no ha creado ningún contacto activo
- **THEN** `contactos.items` es una lista vacía con estado pendiente y ninguna sección contiene números inventados

#### Scenario: Sección pendiente
- **WHEN** una sección figura como pendiente
- **THEN** se entrega su estado sin texto y los clientes muestran que aún no está disponible

#### Scenario: Contacto incompleto
- **WHEN** se intenta guardar un contacto sin fuente o fecha de verificación
- **THEN** la validación falla y el contacto no se publica

#### Scenario: Contactos publicados
- **WHEN** el administrador crea un contacto activo completo
- **THEN** `contactos` figura como aprobado y `items` lo incluye con su nombre, institución, número, cobertura, `distritoId`, fuente y fecha de verificación

### Requirement: Fuente versionada y reutilizable
El contenido MUST provenir de una fuente única versionada en el repositorio, validada contra su esquema al arrancar y en pruebas. Un cambio de contenido MUST incrementar la versión. La respuesta MUST permitir caché pública breve y MUST NOT usar `no-store`. La estructura MUST ser independiente del cliente para que la web la reutilice.

#### Scenario: Fuente inválida
- **WHEN** la fuente no cumple el esquema o repite una versión con contenido distinto
- **THEN** las pruebas fallan y el arranque con esa fuente se rechaza

#### Scenario: Reutilización por la web
- **WHEN** otro cliente consume el endpoint
- **THEN** obtiene la misma estructura que la app sin transformaciones específicas de Flutter

### Requirement: Contenido público disponible en la app sin sesión
La app MUST mostrar privacidad y contactos de emergencia desde el acceso sin sesión usando esa fuente. MUST distinguir carga, error de conexión o servicio con acción «Reintentar», contenido vacío y sección pendiente, sin afirmar que existen contactos. Los contactos MUST mostrarse agrupados: primero los de todo el piloto y luego cada distrito. Cada contacto MUST mostrar nombre, institución y número, y un botón «Llamar» cuyo nombre accesible diga «Llamar a <nombre>, número <número>» y que abra el marcador con el número sin iniciar la llamada ni solicitar permisos de llamada.

#### Scenario: Acceso sin sesión
- **WHEN** una persona sin sesión abre Privacidad o Contactos desde el acceso
- **THEN** ve el contenido aprobado o el aviso de que no está disponible, y no se solicita iniciar sesión

#### Scenario: Error de conexión
- **WHEN** el contenido no puede obtenerse
- **THEN** la app muestra el problema con texto e icono y «Reintentar», sin mostrar contenido supuesto

#### Scenario: Llamada al marcador
- **WHEN** existe un contacto de prueba con número y el usuario pulsa «Llamar»
- **THEN** se abre el marcador con el número cargado y no se inicia ninguna llamada ni se pide permiso de llamada

#### Scenario: Contactos agrupados
- **WHEN** hay un contacto de todo el piloto y otro de Carmen Alto
- **THEN** la app muestra primero el grupo «Todo el piloto» y después el grupo «Carmen Alto», cada uno con su contacto
### Requirement: Alcance del piloto con aprobación explícita
La fuente MUST incluir una sección `piloto` con el mismo mecanismo de aprobación que las demás. Mientras no esté aprobada MUST figurar como pendiente y sin texto, y la versión del contenido MUST incrementarse al incorporarla.

#### Scenario: Sección pendiente
- **WHEN** se consulta el contenido con la fuente actual
- **THEN** `piloto` figura como pendiente sin texto y la versión es posterior a la anterior

#### Scenario: Clientes existentes
- **WHEN** la app móvil consume la respuesta con la nueva sección
- **THEN** sigue mostrando sus páginas sin errores y no presenta la sección nueva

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

### Requirement: Contenido estructurado de «Conoce AyniSafe»
La sección de aplicación del contenido público MUST ofrecer, además de `finalidad` y `funcionamiento`, el contenido estructurado de «Conoce AyniSafe»: los cuatro pasos de uso (título y descripción), el texto de «¿A quién se dirige?», el de «¿Qué verás en el mapa?», las viñetas de «Importante» y las descripciones de los enlaces a Privacidad y Desarrolladores. El contenido nuevo MUST incrementar la versión, MUST validarse contra el esquema y MUST aprobarse explícitamente con el mismo mecanismo de las demás secciones. `funcionamiento` MUST conservarse para la web y para las versiones anteriores de la app. Los textos MUST derivarse del contenido ya aprobado y MUST NOT afirmar participación confirmada de instituciones ni atención garantizada.

#### Scenario: Contenido aprobado
- **WHEN** un cliente consulta `GET /publico/contenido` con el contenido estructurado aprobado
- **THEN** recibe la nueva versión con los pasos, el destinatario, el mapa, las viñetas y los textos de los enlaces, y también `funcionamiento`

#### Scenario: Contenido sin aprobar
- **WHEN** el contenido estructurado no está aprobado
- **THEN** la sección figura sin esos campos y la app usa `finalidad` y `funcionamiento`

#### Scenario: Cliente anterior
- **WHEN** una versión anterior de la app o la web consulta el contenido nuevo
- **THEN** sigue leyendo `finalidad` y `funcionamiento` sin errores

#### Scenario: Fuente inválida
- **WHEN** la fuente tiene viñetas vacías o repite una versión con contenido distinto
- **THEN** las pruebas fallan y el arranque con esa fuente se rechaza
