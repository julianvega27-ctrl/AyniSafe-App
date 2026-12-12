# navegacion-ciudadana Specification

## Purpose

Definir la navegación de la app ciudadana tras iniciar sesión, con perfil desde la cabecera, y mostrar con honestidad los destinos que aún no existen.

## Requirements

### Requirement: Navegación principal autenticada
Con sesión verificada, la app MUST mostrar Inicio, Reportar, Mapa y Contactos en barra inferior, perfil en cabecera y Drawer con Avisos (con el contador de no leídos), Alertas, información y Mis reportes. MUST conservar estado al cambiar destinos, selección con texto e icono y objetivos de al menos 48. El retroceso desde otro destino MUST volver a Inicio. Sin sesión verificada MUST NOT mostrar datos privados ni la pila autenticada; la navegación pública usa su variante separada.

#### Scenario: Estructura tras iniciar sesión
- **WHEN** un ciudadano inicia sesión o se restaura su sesión
- **THEN** ve Inicio con la barra de cuatro destinos y el acceso al perfil en la cabecera

#### Scenario: Retroceso
- **WHEN** el usuario está en Mapa y usa el retroceso del sistema
- **THEN** vuelve a Inicio y no sale de la app

#### Scenario: Sin sesión
- **WHEN** la sesión no está verificada, vence, se revoca o se cierra
- **THEN** no se muestra el shell autenticado ni su historial de navegación

#### Scenario: Destinos trasladados al Drawer
- **WHEN** el ciudadano abre el menú de navegación con sesión válida
- **THEN** encuentra Avisos con su contador, Mis reportes y Alertas, además de los destinos públicos y la información, sin duplicar estados de selección ni perder acceso al perfil

### Requirement: Inicio con reporte operativo
Inicio MUST presentar «Reportar un incidente» como acción principal operable que abre el formulario de reporte. Con sesión MUST mostrar hasta tres de los últimos reportes propios obtenidos del servidor, o su estado vacío o de error; sin sesión MUST ofrecer «Consultar con código». MUST mostrar los contactos de emergencia publicados, MUST NOT listar reportes ficticios ni números no aprobados y el saludo MUST usar el nombre del perfil.

#### Scenario: Inicio con reportes propios
- **WHEN** un ciudadano con incidentes registrados abre Inicio
- **THEN** ve la acción principal habilitada, sus últimos reportes del servidor y los contactos aprobados o el aviso de que no hay contactos aprobados

#### Scenario: Acción operable
- **WHEN** el usuario activa «Reportar un incidente»
- **THEN** se abre el formulario de reporte sin solicitar permisos

#### Scenario: Inicio sin reportes o con error
- **WHEN** el ciudadano no tiene reportes o la consulta falla
- **THEN** ve un estado vacío o un error con reintento, sin datos de ejemplo

### Requirement: Destinos no construidos
Reportar, Mis reportes, Mapa, Avisos y Alertas son destinos operativos según sus capacidades; Mapa sigue `movil/mapa-publico` y Avisos y Alertas siguen `movil/avisos-alertas`. Un destino futuro MUST indicar que aún no está disponible con texto e icono, sin datos de ejemplo ni solicitudes de permiso.

#### Scenario: Destino pendiente
- **WHEN** el usuario abre un destino futuro sin capacidad implementada
- **THEN** ve un estado «aún no disponible» comprensible, sin datos simulados ni solicitudes de permiso

#### Scenario: Alertas operativa
- **WHEN** el ciudadano con sesión abre Alertas
- **THEN** ve sus preferencias guardadas sin que se pida ningún permiso al abrir

#### Scenario: Mapa operativo
- **WHEN** el usuario abre Mapa desde la barra inferior
- **THEN** ve el mapa público de publicaciones vigentes sin solicitud de permisos

#### Scenario: Reportar desde la barra
- **WHEN** el usuario abre Reportar desde la navegación inferior
- **THEN** ve el formulario de reporte operativo, con o sin sesión, sin solicitar permisos hasta que pulse «Usar mi ubicación»

### Requirement: Perfil y páginas informativas
Desde la cabecera, la app MUST abrir el perfil con datos personales (nombre editable, correo de solo lectura, teléfono y autorización de compartirlo), preferencias con un acceso a Alertas, privacidad, «Acerca de AyniSafe», desarrolladores y «Cerrar sesión». Las páginas informativas MUST usar el contenido público y reflejar la aprobación de cada sección.

#### Scenario: Contenido del perfil
- **WHEN** el ciudadano abre el perfil
- **THEN** ve sus datos, el correo sin control de edición, el acceso a Alertas en Preferencias sin el aviso «Aún no disponible» y los accesos a las páginas informativas y al cierre de sesión

#### Scenario: Preferencias desde el perfil
- **WHEN** el ciudadano activa el acceso a Alertas desde Preferencias
- **THEN** se cierra el perfil y se abre el destino Alertas con sus preferencias guardadas, sin solicitar permisos

#### Scenario: Desarrolladores y acerca de
- **WHEN** abre «Desarrolladores» o «Acerca de AyniSafe»
- **THEN** ve el contenido publicado o el aviso de que no está disponible, sin textos inventados

#### Scenario: Edición con errores
- **WHEN** el servidor rechaza el nombre o el teléfono, o no hay conexión
- **THEN** el error aparece junto al campo o en un mensaje con texto e icono, el formulario conserva lo escrito y no se afirma que se guardó

### Requirement: Accesibilidad de la navegación y el perfil
La navegación, el perfil y las páginas informativas MUST cumplir la guía: etiquetas persistentes, texto base de 16, botones de al menos 48, errores con texto e icono y operación al 200 %.

#### Scenario: Accesibilidad
- **WHEN** se recorre la navegación y el perfil con lector de pantalla, teclado y texto al 200 % en Android
- **THEN** todos los destinos, campos y acciones son identificables y operables sin recortes que impidan completar el flujo

### Requirement: Salida y límites de permisos
Cerrar sesión desde el perfil MUST seguir la política de Spec 01 y volver a Inicio público con la pila privada vacía. La navegación MUST NOT pedir ubicación, notificaciones ni DNI ni agregar permisos Android distintos de los declarados; la ubicación solo la solicita «Usar mi ubicación» del formulario de reporte. Cambiar la apariencia o abrir la navegación sin cuenta MUST NOT reutilizar datos de una sesión anterior.

#### Scenario: Cierre de sesión desde el perfil
- **WHEN** el ciudadano cierra sesión
- **THEN** vuelve a Inicio público, el retroceso no muestra pantallas privadas y los datos de perfil e historial se descartan de la memoria

#### Scenario: Permisos
- **WHEN** se inspecciona el manifiesto fusionado
- **THEN** solo existen los permisos `INTERNET`, `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION`, la consulta de intención `tel` y ningún permiso de ubicación en segundo plano

#### Scenario: Revocación o sesión vencida
- **WHEN** una respuesta confirma que la sesión ya no es válida
- **THEN** se descartan datos y navegación privados y se muestra el aviso correspondiente sin interpretar un fallo de red como cierre confirmado

### Requirement: Navegación pública sin cuenta
Sin cuenta, la app MUST ofrecer Inicio público, barra Inicio/Reportar/Mapa/Contactos y Drawer con destinos públicos, «Consultar con código» e ingreso a cuenta. Perfil e historial propio MUST requerir sesión válida. El arranque MUST resolver la restauración antes de mostrar datos privados y distinguir error de servicio de ausencia de sesión. El envío y la consulta con código del invitado MUST estar disponibles sin crear una sesión.

#### Scenario: Primera apertura sin sesión guardada
- **WHEN** se abre la app sin sesión
- **THEN** muestra Inicio público con acceso a cuenta, Reportar y Consultar con código operativos, contenido público aprobado, Mapa operativo y Alertas con el aviso de que requiere una cuenta, sin declararla pendiente

#### Scenario: Acceso a cuenta desde la navegación pública
- **WHEN** una persona sin cuenta abre el control de cuenta o solicita un destino privado
- **THEN** puede ir al acceso y registro vigentes, sin consultas de perfil ni historial privado y sin crear una sesión ficticia de invitado

#### Scenario: Contactos sin sesión
- **WHEN** se abre Contactos sin cuenta
- **THEN** se consulta el contenido público, se muestran solo contactos aprobados o su ausencia y no se solicita autenticación para leerlos

#### Scenario: Error durante restauración
- **WHEN** la comprobación de una sesión guardada falla por red o servicio
- **THEN** se ofrece reintentar sin dar por válida la sesión ni exponer datos privados, conservando accesos públicos que no dependen de ella

#### Scenario: Reporte de invitado
- **WHEN** una persona sin cuenta abre Reportar
- **THEN** puede completar y enviar el reporte como invitado sin iniciar sesión

### Requirement: Consultas guardadas del invitado en el dispositivo
Las consultas de invitado guardadas (referencia y código) MUST permanecer en el almacenamiento seguro del dispositivo, separadas de los datos de la cuenta. Cerrar sesión MUST NOT borrarlas ni asociarlas a la cuenta, y MUST NOT enviarse al servidor salvo para consultar su seguimiento.

#### Scenario: Cierre de sesión con consultas guardadas
- **WHEN** un ciudadano con consultas de invitado guardadas inicia y luego cierra sesión
- **THEN** las consultas siguen disponibles en «Consultar con código» y no aparecen en Mis reportes

### Requirement: Accesos rápidos de Inicio fieles al estado
Los accesos rápidos de Inicio MUST describir la función de su destino y MUST NOT declarar «Aún no disponible» un destino operativo.

#### Scenario: Accesos rápidos a destinos operativos
- **WHEN** se abre Inicio con o sin sesión
- **THEN** los accesos a Mapa y Alertas describen su función sin «Aún no disponible» y, al activarlos, abren su destino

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
