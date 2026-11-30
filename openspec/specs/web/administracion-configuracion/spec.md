# web/administracion-configuracion Specification

## Purpose

Dar al administrador, en el panel web, las secciones «Categorías», «Reglas», «Contactos» y «Cuentas» con los componentes y tokens existentes, sin conceder permisos que la API no otorga.

## Requirements

### Requirement: Sección Categorías
La sección MUST listar las 16 categorías en su orden con nombre y estado («Activa» o «Inactiva», con texto además de color) y una acción «Desactivar» o «Activar» por fila. La acción MUST abrir un diálogo que pide el motivo y confirma. Tras confirmar, la fila MUST reflejar el estado devuelto por la API. La sección MUST mostrar el historial de cambios con fecha, categoría, estado, motivo y actor.

#### Scenario: Desactivar con motivo
- **WHEN** el administrador desactiva «Vandalismo» con un motivo válido
- **THEN** la fila muestra «Inactiva» y el cambio aparece en el historial

#### Scenario: Última activa
- **WHEN** la API rechaza la desactivación de la última categoría activa
- **THEN** el diálogo muestra el mensaje de la API y la fila no cambia

### Requirement: Sección Reglas
La sección MUST mostrar, sin controles de edición, la matriz de enrutamiento y la tabla de prioridad con sus versiones. MUST mostrar los parámetros de alertas y de duplicados vigentes con sus límites, un formulario por grupo de parámetros que pide motivo, y el historial de versiones de cada grupo. La prioridad MUST mostrarse con texto e icono además de color.

#### Scenario: Consulta de la matriz
- **WHEN** el administrador abre Reglas
- **THEN** ve las 16 categorías con su institución principal, sus instituciones adicionales y su prioridad, sin botones para editarlas

#### Scenario: Valor fuera de límites
- **WHEN** escribe una antigüedad de 48 h
- **THEN** el campo indica el rango admitido (1 a 24 h) y no se envía hasta corregirlo; si la API responde 422, se muestra su mensaje junto al campo

### Requirement: Sección Contactos
La sección MUST listar los contactos de emergencia, activos e inactivos, agrupados como en la app, con nombre, institución, número, cobertura, fuente, fecha de verificación y estado en texto. MUST permitir crear un contacto, editarlo y desactivarlo o reactivarlo **sin pedir motivo**, con los errores de la API junto a cada campo. MUST mostrar el historial con acción, contacto, actor y fecha. MUST NOT ofrecer la edición de los textos públicos.

#### Scenario: Crear un contacto
- **WHEN** el administrador completa «Central PNP», PNP, 105, todo el piloto, fuente y fecha y pulsa «Guardar contacto»
- **THEN** el contacto aparece en el grupo «Todo el piloto» como activo, sin que se pida un motivo

#### Scenario: Error de validación
- **WHEN** la API responde 422 porque falta la fecha de verificación
- **THEN** el mensaje aparece junto a ese campo y se conserva lo escrito

#### Scenario: Desactivar
- **WHEN** el administrador desactiva un contacto
- **THEN** la tarjeta muestra «Inactivo» y el cambio aparece en el historial

### Requirement: Sección Cuentas
La sección MUST ofrecer una búsqueda por correo exacto de una cuenta ciudadana y mostrar su nombre, correo, estado y historial, con la acción «Suspender» o «Reactivar» con motivo. MUST ofrecer un formulario «Invitar administrador» con nombre y correo. MUST NOT mostrar un listado de ciudadanos ni campos para editar sus datos.

#### Scenario: Cuenta no encontrada
- **WHEN** la búsqueda recibe 404
- **THEN** la web indica «No hay una cuenta ciudadana con ese correo» sin más detalle

#### Scenario: Invitar administrador
- **WHEN** el administrador envía un nombre y un correo nuevo
- **THEN** la web confirma que se envió la invitación; si el correo ya existe, muestra el mensaje genérico de la API

### Requirement: Estados, accesibilidad y autorización
Cada sección MUST mostrar estados de carga, error con «Reintentar» y sesión vencida. Los diálogos de motivo (categorías, reglas y cuentas) MUST poder usarse con teclado, devolver el foco al control que los abrió y anunciar los errores. Las secciones MUST funcionar a 320 px de ancho y con zoom de 200 %. Lo que se muestra MUST depender de la respuesta de la API; un 403 MUST mostrar «No tienes permiso».

#### Scenario: Teclado
- **WHEN** el administrador abre el diálogo de motivo con Enter, lo completa y lo cierra con Escape
- **THEN** el foco vuelve al botón que lo abrió y no se envía nada

#### Scenario: Sesión vencida
- **WHEN** una acción recibe 401
- **THEN** la web lleva a `/acceso` sin conservar datos privados en pantalla
