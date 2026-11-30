# Spec Delta

## MODIFIED Requirements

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

### Requirement: Contenido público disponible en la app sin sesión
La app MUST mostrar privacidad y contactos de emergencia desde el acceso sin sesión usando esa fuente. MUST distinguir carga, error de conexión o servicio con acción «Reintentar», contenido vacío y sección pendiente, sin afirmar que existen contactos. Los contactos MUST mostrarse agrupados: primero los de todo el piloto y luego cada distrito. Cada contacto MUST mostrar nombre, institución y número, y un botón «Llamar al <número>» que abra el marcador con el número sin iniciar la llamada ni solicitar permisos de llamada.

#### Scenario: Acceso sin sesión
- **WHEN** una persona sin sesión abre Privacidad o Contactos desde el acceso
- **THEN** ve el contenido aprobado o el aviso de que no está disponible, y no se solicita iniciar sesión

#### Scenario: Error de conexión
- **WHEN** el contenido no puede obtenerse
- **THEN** la app muestra el problema con texto e icono y «Reintentar», sin mostrar contenido supuesto

#### Scenario: Llamada al marcador
- **WHEN** existe un contacto de prueba con número y el usuario pulsa «Llamar al <número>»
- **THEN** se abre el marcador con el número cargado y no se inicia ninguna llamada ni se pide permiso de llamada

#### Scenario: Contactos agrupados
- **WHEN** hay un contacto de todo el piloto y otro de Carmen Alto
- **THEN** la app muestra primero el grupo «Todo el piloto» y después el grupo «Carmen Alto», cada uno con su contacto
