# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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
