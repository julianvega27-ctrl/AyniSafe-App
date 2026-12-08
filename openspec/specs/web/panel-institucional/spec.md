# panel-institucional Specification

## Purpose

Definir el acceso institucional, la activación de cuentas invitadas y el shell por rol de la web: restauración de sesión, estados de error accesibles y guards de ruta que solo orientan, porque la autorización vive en la API.

## Requirements

### Requirement: Pantalla de acceso institucional
La web MUST ofrecer `/acceso` con correo, contraseña con control Mostrar/Ocultar, pegado permitido, compatibilidad con gestores de contraseñas y la acción «Ingresar». Los errores de formato MUST mostrarse junto al campo y las credenciales incorrectas con un mensaje general. MUST distinguir 429 (espera), 403 (solicitud no admitida), red caída y servicio no disponible con texto e icono y «Reintentar», sin afirmar un éxito no confirmado y sin permitir envíos simultáneos. La contraseña MUST descartarse de la memoria al abandonar la pantalla y nunca guardarse en almacenamiento del navegador.

#### Scenario: Ingreso correcto
- **WHEN** un administrador activo ingresa credenciales correctas
- **THEN** se establece la sesión y la web lo lleva a su panel

#### Scenario: Credenciales incorrectas o cuenta no admitida
- **WHEN** se envían credenciales incorrectas o de un ciudadano
- **THEN** se muestra el mismo mensaje general sin indicar la causa

#### Scenario: Demasiados intentos
- **WHEN** la API responde 429
- **THEN** se explica la espera con texto e icono y el envío no se repite solo

#### Scenario: Sin conexión
- **WHEN** no hay red o la API no responde
- **THEN** se informa el problema y se ofrece «Reintentar» sin indicar que la sesión se inició

#### Scenario: Sin persistencia de secretos
- **WHEN** se inspeccionan localStorage, sessionStorage e IndexedDB tras un ingreso
- **THEN** no contienen contraseña, token ni identificadores de sesión

### Requirement: Activación de cuenta en la web
La web MUST ofrecer `/activar` para leer el token del fragmento de la URL, quitarlo de la barra de direcciones y del historial, consultar su estado y permitir elegir contraseña de 15 a 128 caracteres con espacios y pegado permitidos. MUST mostrar el resultado de éxito que lleva a `/acceso` sin iniciar sesión, y los estados de enlace usado, vencido o inválido sin pedir contraseña. El token y la contraseña MUST NOT guardarse fuera de la memoria del formulario ni enviarse a terceros.

#### Scenario: Activación correcta
- **WHEN** un administrador invitado abre su enlace y elige una contraseña válida
- **THEN** se informa que la cuenta quedó activa, no se inicia sesión y se le lleva a `/acceso`

#### Scenario: Enlace usado, vencido o inválido
- **WHEN** el token está usado, vencido o es inválido
- **THEN** se explica con texto e icono sin pedir contraseña

#### Scenario: Token fuera de la URL
- **WHEN** la pantalla carga el token
- **THEN** el fragmento se elimina de la dirección visible y del historial y no se envía en registros de acceso ni en la cabecera Referer

### Requirement: Restauración de sesión y estado de la web
Al cargar o refrescar el navegador, la web MUST consultar la sesión al servidor antes de mostrar contenido del panel y MUST mostrar un estado de carga. Una respuesta 401 MUST llevar a `/acceso` con un aviso de sesión no válida o vencida, sin conservar datos del panel. La web MUST NOT decidir permisos solo con datos guardados en el navegador.

#### Scenario: Refrescar con sesión
- **WHEN** se recarga la web con sesión vigente
- **THEN** se restaura el panel del rol correspondiente tras consultar la sesión

#### Scenario: Sesión vencida
- **WHEN** la consulta responde 401
- **THEN** se vuelve a `/acceso` con aviso y no queda contenido privado visible

#### Scenario: Servicio no disponible al restaurar
- **WHEN** la consulta falla por red o servicio
- **THEN** no se asume sesión válida ni inválida y se ofrece «Reintentar»

### Requirement: Shell por rol
El panel MUST mostrar las secciones de su rol recibidas de la API según la guía UI: operador con Inicio, Incidentes, Mapa, Indicadores e Historial; administrador con Inicio, Instituciones y sedes, Operadores, Coberturas, Categorías, Reglas, Contactos, Cuentas, Indicadores e Historial. MUST mostrar cuenta y cierre de sesión en cabecera. Un destino no disponible según la API MUST indicar «Aún no disponible» con texto e icono, sin datos de ejemplo.

#### Scenario: Sección disponible
- **WHEN** la API marca disponible una sección del administrador o del operador
- **THEN** la web abre su contenido operativo en lugar del aviso pendiente

#### Scenario: Panel del administrador
- **WHEN** un administrador entra a su panel
- **THEN** ve «Inicio» con el resumen del área y el bloque de enrutamiento pendiente; «Instituciones y sedes», «Operadores», «Coberturas», «Categorías», «Reglas», «Contactos», «Cuentas», «Indicadores» e «Historial» operativas; y su nombre y rol en la cabecera

#### Scenario: Panel del operador
- **WHEN** un operador entra a su panel
- **THEN** ve «Inicio» con el resumen de su sede, «Incidentes» con su bandeja, «Mapa» con el mapa operativo, «Indicadores» e «Historial» operativas

#### Scenario: Rol ajeno
- **WHEN** un operador navega a la ruta del panel del administrador
- **THEN** la web no muestra sus secciones y la API devuelve 403 a sus consultas

#### Scenario: Cierre de sesión
- **WHEN** la persona pulsa «Cerrar sesión»
- **THEN** la sesión se revoca, la web vuelve a la portada o a `/acceso` y el botón Atrás no reabre contenido privado

#### Scenario: Sección no operativa
- **WHEN** la API marca una sección como no disponible
- **THEN** se abre su explicación pendiente sin consultar servicios futuros ni presentar ceros como métricas reales

### Requirement: Rutas protegidas como experiencia, no como control
Los guards de ruta de la web MUST usarse solo para guiar la navegación. La autorización MUST depender exclusivamente de las respuestas de la API, de modo que manipular el estado del navegador no conceda acceso a datos.

#### Scenario: Manipulación del cliente
- **WHEN** se altera el estado del cliente para aparentar otro rol
- **THEN** las consultas del panel siguen respondiendo 401 o 403 y no se obtienen datos

### Requirement: Cabeceras y despliegue seguro de la web
La web servida MUST enviar una política de seguridad de contenido que impida scripts y estilos de terceros, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` y una política de referrer que no filtre fragmentos. Las llamadas a la API MUST usar rutas relativas del mismo origen.

#### Scenario: Cabeceras de la web
- **WHEN** se solicita la portada
- **THEN** la respuesta incluye la política de contenido, la protección contra incrustación y `nosniff`

#### Scenario: Sin orígenes cruzados
- **WHEN** se inspeccionan las llamadas de red de la web
- **THEN** todas usan el origen propio

### Requirement: Marco institucional de referencia
El panel MUST reproducir la barra lateral, cabecera, área de trabajo y sus variantes responsive de la referencia fijada en DESIGN.md. La navegación activa MUST ser identificable y operable con teclado y en pantallas estrechas. La reproducción MUST conservar las rutas públicas y protegidas vigentes de AyniSafe.

#### Scenario: Escritorio y pantalla estrecha
- **WHEN** se abre cada panel con sesión válida en un viewport de escritorio o estrecho
- **THEN** su marco sigue la variante efectiva del origen y todos los destinos autorizados siguen siendo alcanzables con foco visible y nombre accesible

#### Scenario: Recarga de ruta protegida
- **WHEN** se recarga o abre directamente una ruta del panel
- **THEN** se comprueba la sesión antes de mostrar identidad o contenido privado, sin destello de un rol ajeno

### Requirement: Cuenta y campana con disponibilidad honesta
La cabecera MUST usar la composición de cuenta y campana del origen. El menú de cuenta MUST ofrecer identidad autorizada y cierre de sesión. La campana MUST:
- mostrar el número de avisos no leídos del usuario;
- consultarlo al cargar, cada 30 s mientras la pestaña está visible (pausa al ocultarse) y al recuperar el foco;
- abrir la lista de no leídos con título, mensaje y fecha;
- al abrir un aviso, marcarlo como leído y navegar al caso si es del operador y tiene incidente;
- ofrecer «Actualizar» y «Marcar todos como leídos»;
- anunciar un aviso nuevo con una región de estado.

Ante un error MUST mostrar un mensaje sin inventar cero avisos. Leer un aviso MUST NOT presentarse como recepción o atención del caso.

#### Scenario: Cuenta accesible
- **WHEN** se abre y cierra el menú de cuenta con teclado
- **THEN** el foco se gestiona de forma operable, se muestran solo datos autorizados y el cierre de sesión conserva su comportamiento vigente

#### Scenario: Campana pendiente
- **WHEN** la campana aún no recibió la primera respuesta de la API de avisos
- **THEN** no afirma que hay cero avisos ni muestra un contador hasta tener datos reales

#### Scenario: Aviso nuevo
- **WHEN** llega un aviso entre dos consultas
- **THEN** el contador aumenta y una región de estado lo anuncia

#### Scenario: Abrir aviso
- **WHEN** el operador abre un aviso de caso nuevo
- **THEN** el aviso desaparece de los no leídos y se abre el resumen del incidente

#### Scenario: Error de consulta
- **WHEN** la API no responde
- **THEN** la campana muestra «No se pudieron actualizar los avisos» y no muestra un contador falso

### Requirement: Inicio e Historial del panel
El Inicio del operador y el del administrador MUST mostrar las cifras de `GET /panel/resumen` con la composición del Dashboard del origen (accesos rápidos, tarjetas de métricas y recientes), indicando período y ámbito. El Historial MUST reproducir la composición de History del origen con filtros de período (con atajos de 24 horas, 7 y 31 días), acción, institución y distrito, un resumen de los filtros activos, línea de tiempo agrupada por día con la hora local y paginación, mostrando solo lo que devuelve `GET /panel/historial`, sin identificadores internos. Ambas vistas MUST mostrar estados de carga, error con reintento y vacío.

#### Scenario: Inicio del operador
- **WHEN** el operador abre Inicio
- **THEN** ve los casos sin tomar, los suyos, los conteos por estado, los cerrados en 7 días y los recientes con enlace a la bandeja

#### Scenario: Historial filtrado
- **WHEN** el administrador filtra por acción «Reasignar»
- **THEN** ve solo esas entradas con la referencia y el tipo de actor, sin identificadores internos

#### Scenario: Atajo de período
- **WHEN** el usuario elige «Últimas 24 horas»
- **THEN** el período se aplica sin exceder los 31 días y el resumen de filtros lo refleja

#### Scenario: Lista en su propia tarjeta
- **WHEN** hay más entradas de las que caben
- **THEN** la lista se desplaza dentro de su tarjeta, operable con teclado, y la página no crece

#### Scenario: Clasificación
- **WHEN** el usuario elige agrupar por distrito, operador o actor, institución o acción (en organización: operador, sede, institución o acción)
- **THEN** las entradas de la página se muestran en grupos con su conteo, sin añadir datos al contrato

#### Scenario: Agrupación por día
- **WHEN** hay entradas de dos días
- **THEN** aparecen en dos grupos con su fecha, del más reciente al más antiguo

### Requirement: Sección Indicadores
La sección «Indicadores» MUST consultar `GET /panel/indicadores` y mostrar el ámbito («tu sede» o «el área del piloto»), periodo de 7, 30 o 90 días (30 por defecto) o rango personalizado, los filtros del rol, el total, atendidos y descartados por separado, los tiempos y las distribuciones, legibles sin desplazamiento horizontal en pantallas estrechas. MUST reutilizar componentes y tokens del panel, sin colores locales.

#### Scenario: Cambio de periodo
- **WHEN** la persona elige «Últimos 7 días»
- **THEN** la web vuelve a consultar con `periodo=7` y muestra el periodo aplicado que devuelve la API

#### Scenario: Rango personalizado
- **WHEN** el administrador elige del 1 de enero al 30 de junio
- **THEN** la web consulta con `desde` y `hasta` y muestra los límites devueltos por la API

#### Scenario: Rango rechazado
- **WHEN** la API responde 422 por un rango mayor de 366 días
- **THEN** la web explica el límite junto al selector, sin mostrar cifras anteriores como si fueran del nuevo rango

#### Scenario: Grupo oculto
- **WHEN** la API devuelve un grupo o una cifra oculta
- **THEN** la web muestra «Menos de 5» en lugar de la cifra y explica que se ocultan los grupos pequeños para proteger a las personas

#### Scenario: Tiempo sin datos suficientes
- **WHEN** un tiempo es `null`
- **THEN** la web muestra «Sin datos suficientes» en lugar de un número

#### Scenario: Sin incidentes en el periodo
- **WHEN** el total es cero
- **THEN** la web indica que no hay incidentes en el periodo y no muestra gráficos vacíos ni cifras de ejemplo

#### Scenario: Error de consulta
- **WHEN** la consulta falla por red o servicio
- **THEN** la web muestra el error con «Reintentar» y no presenta ceros como datos reales

#### Scenario: Teclado
- **WHEN** la persona usa solo el teclado
- **THEN** puede elegir periodo, rango y filtros con foco visible, y cada cifra queda asociada a su grupo en la tabla equivalente

### Requirement: Cambios de organización en el Historial
Para el administrador, el Historial MUST añadir la sección «Cambios de organización» con lo que devuelve `GET /administrador/organizacion/historial`: acción, sede u operador, campos cambiados, quién actuó y cuándo, y el motivo cuando la entrada lo tenga. MUST tener su propio periodo, línea de tiempo, paginación y estados de carga, error con reintento, periodo inválido y vacío, con los componentes del panel y sin estilos nuevos. El aviso de alcance MUST dejar de declarar la auditoría de organización como pendiente. El operador MUST NOT ver esta sección.

#### Scenario: Cambios de organización
- **WHEN** el administrador abre Historial
- **THEN** ve la sección «Cambios de organización» con sus entradas y ya no ve el aviso de auditoría pendiente

#### Scenario: Operador sin la sección
- **WHEN** el operador abre Historial
- **THEN** no ve «Cambios de organización»

### Requirement: Perfil institucional en la web
La web MUST ofrecer `/panel/perfil` a operadores y administradores, enlazado desde el menú de cuenta, con: nombre, correo y su estado de verificación, rol, institución y sede; edición del nombre; cambio de contraseña (actual, nueva, confirmación); y cambio de correo con la contraseña actual. Tras pedir el cambio de correo MUST informar que se envió un enlace a la dirección nueva y que el correo vigente no cambia hasta confirmarlo. Los errores de campo MUST mostrarse en línea y los de una acción rechazada, como tarjeta con «Aceptar». La pantalla MUST ser operable con teclado y en 390 px.

#### Scenario: Cambio de nombre
- **WHEN** el usuario guarda un nombre válido
- **THEN** el menú de cuenta muestra el nombre nuevo sin recargar

#### Scenario: Cambio de contraseña rechazado
- **WHEN** la contraseña actual es incorrecta
- **THEN** una tarjeta indica que no se pudo cambiar y no revela más detalle, y el foco vuelve al control que la originó

#### Scenario: Cambio de correo pendiente
- **WHEN** el usuario solicita un correo nuevo
- **THEN** ve que hay un cambio pendiente, el correo vigente sigue visible y puede volver a solicitarlo

### Requirement: Confirmación del correo en la web
La web MUST ofrecer una pantalla para confirmar el enlace de cambio de correo, que MUST mostrar los estados de enlace válido, vencido o ya usado, confirmación en curso y confirmación correcta o fallida, sin mostrar el token en la interfaz.

#### Scenario: Enlace vencido
- **WHEN** se abre un enlace vencido
- **THEN** se informa que venció y se indica cómo pedir otro desde el perfil

### Requirement: Ayudas de acceso y activación
La pantalla de acceso MUST mover el foco al primer campo con error, expresar la espera por demasiados intentos en lenguaje claro y explicar que las cuentas se crean por invitación y que no hay recuperación pública: quien olvidó su contraseña debe pedir a un administrador que le envíe un enlace para restablecerla. La pantalla de activación MUST mostrar la política de contraseña antes de enviar y, ante un enlace vencido, indicar que debe pedirse una invitación nueva a un administrador. Estas ayudas MUST NOT cambiar las reglas vigentes de acceso y activación (sin guardar secretos, sin diferenciar la causa de credenciales incorrectas).

#### Scenario: Error de campo
- **WHEN** se envía el formulario de acceso con el correo vacío
- **THEN** el campo muestra su error y recibe el foco

#### Scenario: Activación con enlace vencido
- **WHEN** se abre un enlace de activación vencido
- **THEN** se informa que venció y se indica que debe pedirse una invitación nueva a un administrador

### Requirement: Restablecimiento de contraseña en la web
La web MUST ofrecer `/restablecer` para el enlace que envía un administrador: leer el token del fragmento, quitarlo de la barra de direcciones y del historial, consultar su estado y permitir elegir una contraseña de 15 a 128 caracteres. Tras el éxito MUST llevar a `/acceso` sin iniciar sesión. Un enlace usado, vencido, inválido o de otro propósito MUST explicarse sin pedir contraseña e indicar que se pida uno nuevo a un administrador. El token y la contraseña MUST NOT guardarse fuera de la memoria del formulario.

#### Scenario: Restablecimiento correcto
- **WHEN** un operador abre su enlace y elige una contraseña válida
- **THEN** se informa que la contraseña cambió y que sus sesiones se cerraron, y se le lleva a `/acceso`

#### Scenario: Enlace vencido
- **WHEN** abre un enlace vencido
- **THEN** se informa que venció y que debe pedir otro a un administrador, sin formulario de contraseña

#### Scenario: Token fuera de la URL
- **WHEN** la página carga el token
- **THEN** el fragmento desaparece de la dirección visible y del historial

### Requirement: Gráficos de los indicadores
Las distribuciones y la serie temporal de la sección Indicadores MUST mostrarse como gráficos de la función visual registrada en DESIGN.md, siempre acompañados de su tabla equivalente.

#### Scenario: Tabla equivalente
- **WHEN** se muestra el gráfico de distribución por distrito
- **THEN** la misma información está disponible como tabla accesible por teclado y lector de pantalla

### Requirement: Exportación desde Indicadores
Para el administrador, la sección Indicadores MUST ofrecer «Exportar PDF» con el periodo y los filtros vigentes.

#### Scenario: Exportación
- **WHEN** el administrador pulsa «Exportar PDF»
- **THEN** la web descarga el documento con los filtros vigentes e indica el progreso y el error si falla
