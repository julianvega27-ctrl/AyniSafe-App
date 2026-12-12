# Spec Delta

## ADDED Requirements

### Requirement: Logo propio en el bloque de reporte de Inicio
En el bloque «¿Necesitas reportar?» de Inicio, el símbolo propio de AyniSafe MUST ocupar el lugar del icono genérico de escudo con cruz, a la izquierda del título y del texto, dentro de un contenedor blanco que lo haga legible sobre el fondo oscuro. El símbolo MUST ser decorativo para el lector de pantalla, porque el título ya está escrito.

#### Scenario: Inicio con el logo
- **WHEN** un ciudadano abre Inicio
- **THEN** ve el símbolo de AyniSafe junto a «¿Necesitas reportar?» y no el icono de escudo con cruz

#### Scenario: Lector de pantalla
- **WHEN** se recorre el bloque con TalkBack
- **THEN** el símbolo no se anuncia y se anuncian el título, el texto y «Reportar un incidente»

### Requirement: Perfil como «Mi cuenta» con avatar de iniciales
El perfil MUST titularse «Mi cuenta» con el subtítulo «Gestiona tus datos, preferencias y privacidad.». Su tarjeta de usuario MUST mostrar un avatar con las iniciales del nombre, el nombre, el correo y la insignia «Cuenta registrada». El avatar MUST derivarse del nombre del perfil, MUST NOT requerir imagen, cámara, galería ni datos nuevos, y MUST ser decorativo para el lector de pantalla. Las secciones MUST llamarse «Mis datos», «Preferencias» e «Información», y cada opción MUST llevar una descripción breve bajo su título. Los textos de negocio, los permisos y las acciones del perfil MUST seguir como antes.

#### Scenario: Iniciales del avatar
- **WHEN** el perfil carga el nombre «Anthony Vega»
- **THEN** el avatar muestra «AV» y la tarjeta muestra el nombre, el correo y «Cuenta registrada»

#### Scenario: Nombre de una sola palabra o vacío
- **WHEN** el nombre tiene una palabra o no está disponible
- **THEN** el avatar muestra una inicial o un icono de persona, sin texto inventado

#### Scenario: Descripciones de las opciones
- **WHEN** el ciudadano ve Preferencias e Información
- **THEN** cada opción muestra su título y una descripción breve, y sigue abriendo el mismo destino

### Requirement: Editar datos en tarjetas
«Editar datos» MUST mostrar el correo como un aviso informativo corto, «Tu correo no se puede cambiar desde aquí.», sin control de edición. La autorización de compartir el teléfono MUST presentarse en su propia tarjeta titulada «Compartir mi teléfono», con su interruptor y el texto de negocio vigente sin cambios. Los errores de campo y de guardado MUST seguir mostrándose con texto e icono.

#### Scenario: Correo como aviso
- **WHEN** el ciudadano abre Editar datos
- **THEN** ve «Tu correo no se puede cambiar desde aquí.» y ningún campo editable de correo

#### Scenario: Teléfono compartido
- **WHEN** el ciudadano ve la tarjeta «Compartir mi teléfono»
- **THEN** el texto sobre quién lo ve y cómo revocarlo es el vigente y el interruptor conserva su comportamiento

### Requirement: Pantalla Contactos de emergencia
Contactos MUST abrir con un encabezado con icono, «Contactos de emergencia» y «Llama rápidamente al servicio que necesites.». MUST mostrar una tarjeta de alerta «¿Estás en una emergencia?» que diga «Llama al servicio correspondiente» sin ningún número escrito en el texto. Los contactos aprobados MUST mostrarse en tarjetas con el nombre, la institución, el número en una etiqueta y el botón «Llamar», agrupados como antes por cobertura. Al pie MUST figurar que AyniSafe no despacha emergencias. Sin contactos aprobados MUST mostrarse solo el aviso vigente, sin tarjetas ni números. La pantalla MUST NOT mostrar «Mi institución» ni «Guía de emergencias».

#### Scenario: Con contactos aprobados
- **WHEN** hay contactos aprobados y el usuario abre Contactos
- **THEN** ve la alerta, una tarjeta por contacto con nombre, institución, número y «Llamar», y el aviso de que AyniSafe no despacha emergencias

#### Scenario: Sin contactos aprobados
- **WHEN** el catálogo está pendiente o vacío
- **THEN** ve el aviso de que los contactos aún no están disponibles y ningún número

#### Scenario: Llamar
- **WHEN** pulsa «Llamar» en un contacto
- **THEN** se abre el marcador con el número cargado, sin iniciar la llamada ni pedir permiso, y su nombre accesible dice «Llamar a <nombre>, número <número>»

#### Scenario: Alerta sin número
- **WHEN** se muestra la tarjeta «¿Estás en una emergencia?»
- **THEN** su texto no contiene ningún número de teléfono

### Requirement: Conoce AyniSafe en tarjetas
«Conoce AyniSafe» MUST mostrar un banner con el símbolo propio y «AyniSafe» escrito, sobre una imagen decorativa de paisaje, sin lema. Después MUST mostrar, desde el contenido público aprobado, las tarjetas «Finalidad» y «¿Cómo funciona?» con sus cuatro pasos, «¿A quién se dirige?», «¿Qué verás en el mapa?», una tarjeta «Importante» con sus viñetas y los enlaces «Privacidad» y «Desarrolladores». Si el contenido estructurado no está disponible o no está aprobado, MUST mostrar «Finalidad» y «Cómo funciona» con los textos anteriores, sin tarjetas vacías. La imagen y los iconos MUST ser decorativos para el lector de pantalla.

#### Scenario: Contenido versión 9
- **WHEN** la API entrega el contenido versión 9 aprobado
- **THEN** la pantalla muestra el banner y las tarjetas con sus textos, y los enlaces abren Privacidad y Desarrolladores

#### Scenario: Contenido anterior
- **WHEN** la API entrega solo `finalidad` y `funcionamiento`
- **THEN** la pantalla muestra esos dos textos en sus tarjetas y no muestra pasos ni viñetas vacías

#### Scenario: Sin conexión
- **WHEN** el contenido no puede obtenerse
- **THEN** la pantalla muestra el error con «Reintentar» y ningún texto supuesto
