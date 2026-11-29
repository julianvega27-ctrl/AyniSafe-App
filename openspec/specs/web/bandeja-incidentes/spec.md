# web/bandeja-incidentes Specification

## Purpose

Mostrar en el panel web la bandeja de incidentes del operador y los enrutamientos pendientes del administrador con datos reales de la API, la composición de la referencia de DESIGN.md y sin adelantar avisos, acciones de atención ni métricas.

## Requirements

### Requirement: Sección Incidentes del operador
La sección «Incidentes» MUST listar la bandeja recibida de la API en su orden, con referencia, categoría, distrito, estado, papel de la institución, condición médica por confirmar, responsable de su institución y prioridad vigente, mostrando cada etiqueta con texto e icono. MUST ofrecer «Cargar más» cuando haya cursor y «Actualizar» para volver a consultar desde el inicio. MUST NOT reordenar las filas en el cliente.

#### Scenario: Bandeja con incidentes
- **WHEN** un operador abre «Incidentes»
- **THEN** ve las filas en el orden recibido, la más antigua primero, con sus etiquetas textuales

#### Scenario: Actualizar
- **WHEN** el operador pulsa «Actualizar»
- **THEN** se consulta de nuevo la primera página, sin consultas automáticas periódicas

#### Scenario: Bandeja vacía
- **WHEN** la API devuelve una lista vacía
- **THEN** se informa que no hay incidentes asignados a su sede, sin datos de ejemplo

### Requirement: Resumen del incidente en el panel
Al abrir una fila, el panel MUST mostrar el resumen recibido. Las respuestas originales de heridos y atención médica MUST aparecer como informadas por el ciudadano, junto con la condición médica vigente, su origen e instante. MUST ofrecer solo las acciones permitidas que informa la API. Un 404 MUST mostrarse como incidente no disponible, sin distinguir si existe.

#### Scenario: Abrir resumen
- **WHEN** el operador abre una fila
- **THEN** ve el resumen y puede volver a la bandeja conservando su posición

#### Scenario: Incidente fuera de ámbito
- **WHEN** se abre directamente la ruta de un incidente que responde 404
- **THEN** se muestra «Incidente no disponible» sin datos

#### Scenario: Condición precisada
- **WHEN** el resumen trae una condición vigente de origen operador
- **THEN** se ven por separado la respuesta original del ciudadano y la condición vigente con su institución e instante

### Requirement: Bloque de enrutamiento pendiente del administrador
La sección «Inicio» del administrador MUST mostrar los bloques «Enrutamiento pendiente» y «Responsables activos». Desde cada faltante MUST permitir designar una sede de la institución faltante con un motivo obligatorio, y MUST permitir reevaluar el caso. El resto del resumen MUST seguir indicado como no disponible.

#### Scenario: Designar sede
- **WHEN** el administrador elige una sede habilitada, escribe el motivo y confirma
- **THEN** se envía una sola solicitud, se informa el resultado y la lista se actualiza

#### Scenario: Designación rechazada
- **WHEN** la API responde 409
- **THEN** se explica el requisito incumplido con texto e icono, sin presentar la designación como hecha

#### Scenario: Sin pendientes
- **WHEN** no hay enrutamientos pendientes
- **THEN** se informa que no hay casos sin asignar, sin ceros presentados como métricas

### Requirement: Estados de carga, error y sesión
La bandeja, el resumen y el bloque de pendientes MUST mostrar estados de carga, error de red o servicio con «Reintentar» y, ante una respuesta 401, la salida a `/acceso` sin conservar datos. Ante una respuesta 403 MUST indicar que no hay permiso, sin datos.

#### Scenario: Servicio no disponible
- **WHEN** la consulta de la bandeja falla por red
- **THEN** se informa el problema con «Reintentar» y no se muestran filas anteriores como actuales

#### Scenario: Sesión vencida
- **WHEN** la API responde 401
- **THEN** se vuelve a `/acceso` con aviso y no queda contenido privado visible

### Requirement: Fidelidad y accesibilidad de la bandeja
La bandeja y el bloque de pendientes MUST reutilizar los componentes y tokens del panel según la referencia de DESIGN.md, sin colores, radios ni tipografías locales. MUST ser operables con teclado, con foco visible y nombres accesibles, y legibles en pantallas estrechas sin desplazamiento horizontal de la página.

#### Scenario: Teclado y pantalla estrecha
- **WHEN** se recorre la bandeja con teclado en un viewport estrecho
- **THEN** todas las filas y acciones son alcanzables con foco visible y la página no se desplaza horizontalmente

### Requirement: Precisar condición médica
En el resumen de un incidente con evaluación y no cerrado, el operador MUST poder abrir «Precisar condición médica» con heridos y atención médica (si aplica) en botones Sí, No y No sé, la cantidad con accesos rápidos y +/−, y un motivo obligatorio de 10 a 500 caracteres. MUST enviar una sola solicitud con los campos cambiados, informar el resultado y recargar el resumen. Si la precisión activa a SAMU, MUST indicarlo.

#### Scenario: PNP activa SAMU
- **WHEN** un operador PNP precisa heridos Sí con motivo en un accidente con revisión pendiente
- **THEN** se informa que SAMU fue incorporado y el resumen muestra la condición vigente y las instituciones actualizadas

#### Scenario: Motivo insuficiente
- **WHEN** el motivo tiene menos de 10 caracteres
- **THEN** el formulario muestra el error junto al campo y no envía la solicitud

### Requirement: Evaluación para el operador SAMU
Cuando el resumen indica acceso al detalle sanitario, el panel MUST mostrar la sección «Evaluación rápida» con la versión vigente, su instante, las respuestas sin respuesta como tales y el historial con origen, institución, instante, campos modificados y motivo. MUST ofrecer «Registrar aclaración» con todos los campos de la evaluación y motivo. A otras instituciones MUST NOT mostrarse esta sección ni la acción.

#### Scenario: Operador SAMU
- **WHEN** un operador SAMU abre un incidente en que participa
- **THEN** ve la evaluación vigente, su historial y «Registrar aclaración»

#### Scenario: Operador PNP
- **WHEN** un operador PNP abre el mismo incidente
- **THEN** no ve observaciones de la persona principal, motivos ni «Registrar aclaración»

#### Scenario: Evaluación no disponible
- **WHEN** la consulta de la evaluación falla o responde 404
- **THEN** la sección indica que no está disponible, sin ocultar el resto del resumen

### Requirement: Accesibilidad de la evaluación en el panel
Los grupos de respuestas MUST ser grupos de opciones con nombre, operables con teclado y con la opción marcada anunciada; el historial MUST leerse como lista ordenada; los errores MUST asociarse a su campo con texto. MUST reutilizar componentes y tokens de DESIGN.md sin estilos locales nuevos.

#### Scenario: Recorrido con teclado
- **WHEN** se precisa la condición médica solo con teclado
- **THEN** cada grupo, el motivo y el envío son alcanzables y su estado se anuncia

### Requirement: Fotografías en el resumen del incidente
Cuando el resumen informa fotos disponibles, el panel MUST mostrar la sección «Fotografías» con cada imagen obtenida mediante la sesión institucional y su instante. MUST permitir ampliarlas. MUST NOT guardar las imágenes en almacenamiento del navegador ni exponer URLs del proveedor. Sin fotos, la sección MUST indicar que el ciudadano no adjuntó fotografías.

#### Scenario: Incidente con fotos
- **WHEN** un operador participante abre un incidente con dos fotos
- **THEN** ve la sección «Fotografías» con las dos imágenes y su instante

#### Scenario: Sin fotos
- **WHEN** el incidente no tiene fotos disponibles
- **THEN** la sección indica que no se adjuntaron fotografías

#### Scenario: Foto no disponible
- **WHEN** la obtención de una foto responde 404 o 503
- **THEN** su lugar indica que no está disponible, sin ocultar el resto del resumen

### Requirement: Accesibilidad de las fotografías en el panel
Cada imagen MUST tener un texto alternativo «Fotografía N enviada por el ciudadano», ampliarse y cerrarse con teclado, con el foco devuelto al origen, y MUST reutilizar los componentes y tokens de DESIGN.md sin estilos locales nuevos.

#### Scenario: Ampliar con teclado
- **WHEN** el operador amplía una foto con Enter y la cierra con Escape
- **THEN** la vista ampliada se anuncia con su nombre y el foco vuelve a la miniatura

### Requirement: Acciones de atención en el resumen
El resumen MUST mostrar el recorrido de los cuatro estados con el actual marcado con texto, una sola acción principal según el estado y las acciones permitidas («Tomar el caso», «Iniciar atención» o «Cerrar como atendido») con una frase sobre su efecto, y «Descartar» como acción secundaria. Verificación, prioridad y duplicado MUST agruparse en un «Control del caso» plegable.

#### Scenario: Asumir y revisar
- **WHEN** el operador de la principal pulsa «Tomar el caso» en un incidente REGISTRADO
- **THEN** el resumen se actualiza como EN_REVISION con él como responsable

#### Scenario: Una acción principal
- **WHEN** el responsable de la principal abre un incidente EN_REVISION
- **THEN** la única acción principal visible es «Iniciar atención» y el control del caso está plegado

#### Scenario: Conflicto al asumir
- **WHEN** la API responde 409 porque otro operador asumió
- **THEN** se informa que otro operador de su institución es responsable y se recarga el resumen

### Requirement: Responsables activos del administrador
El bloque «Responsables activos» MUST listar las asignaciones recibidas con referencia, estado, institución, sede y responsable, destacar con texto e icono las pendientes de reasignación y permitir liberar o reasignar con motivo obligatorio a un operador elegible.

#### Scenario: Reasignar
- **WHEN** el administrador elige otro operador, escribe el motivo y confirma
- **THEN** se envía una sola solicitud y la lista muestra al nuevo responsable

### Requirement: Filtros de responsable en la bandeja web
La sección «Incidentes» MUST ofrecer los filtros «Sin tomar», «Mis casos» y «Todos» como control segmentado accesible, consultando la API con el filtro elegido y conservando el orden recibido.

#### Scenario: Cambiar a Mis casos
- **WHEN** el operador elige «Mis casos»
- **THEN** se consulta la primera página con `responsable=mios` y la tabla conserva el orden de llegada

### Requirement: Formularios de atención con una sola solicitud
Los formularios de cierre, descarte, verificación, prioridad y vínculo MUST exigir motivo y, al cerrar, resumen ciudadano con su vista previa; MUST enviar una sola solicitud y explicar un 409 sin presentar la acción como hecha.

#### Scenario: Conflicto al cerrar
- **WHEN** la API responde 409 ESTADO_CAMBIADO al cerrar
- **THEN** se explica que el estado cambió y se recarga el resumen sin mostrar el caso como cerrado

### Requirement: Publicación en el control del caso
El control del caso MUST incluir un bloque «Publicación» con el estado (no publicado, publicado hasta una fecha, retirado y su causa), la vista previa de lo que se verá en el mapa público (categoría, distrito, ubicación exacta, estado y antigüedad, o «solo en conteos» si es reservado) y las acciones que la API permite: «Publicar en el mapa», «Retirar» con motivo y «Reservar» o «Quitar reserva» con motivo. Cada acción MUST enviar una sola solicitud y recargar el resumen.

#### Scenario: Publicar
- **WHEN** el responsable de un incidente verificado pulsa «Publicar en el mapa» y confirma
- **THEN** el bloque muestra «Publicado hasta» con la fecha de vencimiento

#### Scenario: No publicable
- **WHEN** el incidente no está verificado
- **THEN** el bloque explica que se publicará al verificarlo y no ofrece «Publicar»

#### Scenario: Aviso al verificar
- **WHEN** el responsable abre el diálogo de verificación
- **THEN** se le explica que marcarlo verificado lo publica en el mapa ciudadano con su ubicación exacta

#### Scenario: Retirar
- **WHEN** un operador de la principal retira con motivo
- **THEN** el bloque muestra «Retirado» con la causa y la acción de republicar solo si la API la permite

#### Scenario: Error de publicación
- **WHEN** la API responde 409 con un código de publicación
- **THEN** se muestra su explicación en texto y se recarga el resumen

### Requirement: Teléfono del informante en los datos del incidente
Los datos principales del resumen MUST incluir la fila «Teléfono del informante» solo cuando la API informa que el operador es el responsable de la principal de un incidente abierto y no vinculado. El número MUST aparecer enmascarado, con un control solo de icono (ojo abierto o tachado) como el de una contraseña. Mostrar MUST consultar la API (consulta auditada); ocultar MUST descartar el número. MUST NOT guardarlo en el navegador ni en la URL.

#### Scenario: Responsable de la principal
- **WHEN** el responsable de la principal de un incidente abierto pulsa «Mostrar» en la fila
- **THEN** ve el número con la modalidad (invitado o cuenta) y la indicación de que la consulta quedó registrada, dentro de los datos del incidente

#### Scenario: Control fijo
- **WHEN** el valor cambia entre enmascarado, número visible y aviso
- **THEN** el control conserva su posición y su tamaño en la fila

#### Scenario: Ocultar y volver a mostrar
- **WHEN** pulsa «Ocultar» y luego «Mostrar» de nuevo
- **THEN** el número se enmascara y se descarta, y volver a mostrarlo hace una nueva consulta

#### Scenario: Teléfono no compartido
- **WHEN** la API responde que el autor con cuenta no compartió su teléfono
- **THEN** la fila indica que no autorizó compartirlo, sin número

#### Scenario: Otros operadores
- **WHEN** abre el resumen un operador de apoyo, otro operador de la principal, o el incidente está cerrado o vinculado
- **THEN** la fila no aparece y no se consulta el contacto

#### Scenario: Rechazo o fallo
- **WHEN** la consulta responde 403, 404 o 503
- **THEN** la fila muestra un mensaje con texto e icono, sin número y sin ocultar el resto del resumen

### Requirement: Accesibilidad del teléfono del informante
El control MUST ser un botón solo de icono, con nombre accesible «Mostrar/Ocultar teléfono del informante», alcanzable con teclado, con área de al menos 48 × 48 y `aria-pressed`. El resultado MUST anunciarse en una región de estado. MUST reutilizar los componentes y tokens de DESIGN.md sin colores, radios ni tipografías locales.

#### Scenario: Con teclado
- **WHEN** el responsable activa «Mostrar» con Enter
- **THEN** el número se anuncia en la región de estado y el foco permanece en el control, que pasa a «Ocultar teléfono del informante»

### Requirement: Corregir categoría en el control del caso
El control del caso MUST ofrecer «Corregir categoría» solo cuando la API la incluye entre las acciones permitidas: responsable de la principal, incidente abierto y no vinculado. El diálogo MUST mostrar la categoría vigente, un selector con las categorías activas sin la vigente, el efecto de la corrección y el motivo, y MUST enviar una sola solicitud.

#### Scenario: Corrección aceptada
- **WHEN** el responsable elige otra categoría, escribe el motivo y guarda
- **THEN** ve un aviso con la categoría nueva y el resumen se actualiza con la categoría, la prioridad y el historial

#### Scenario: Pierde el acceso
- **WHEN** la respuesta indica que su sede no conserva el acceso
- **THEN** vuelve a la bandeja con un aviso que lo explica, sin mostrar el resumen anterior

#### Scenario: Otros operadores
- **WHEN** abre el resumen un operador de apoyo u otro operador de la principal, o el caso está cerrado o vinculado
- **THEN** la acción no aparece

#### Scenario: Errores
- **WHEN** la API responde 400, 403 o 409
- **THEN** el diálogo muestra el mensaje con texto e icono, conserva lo escrito y no cambia el resumen

### Requirement: Corrección en el historial del resumen
El historial del resumen MUST mostrar cada corrección con los nombres de la categoría anterior y la nueva, la institución, el instante y el motivo.

#### Scenario: Historial
- **WHEN** el responsable corrige Robo a Asalto
- **THEN** el historial muestra «Categoría: Robo → Asalto» con el motivo

### Requirement: Accesibilidad de la corrección de categoría
El diálogo MUST reutilizar los componentes y tokens de DESIGN.md (formulario, grupo de opciones o selector y mensajes), sin colores, radios ni tipografías locales. MUST poder completarse con teclado, devolver el foco al control del caso al cerrar y anunciar el resultado en la región de estado.

#### Scenario: Con teclado
- **WHEN** el responsable abre el diálogo, elige la categoría y envía con el teclado
- **THEN** el resultado se anuncia y el foco vuelve al control del caso

### Requirement: Posibles duplicados en el resumen
El resumen del incidente MUST mostrar un bloque «Posibles duplicados» con las sugerencias pendientes que entrega la API: referencia enlazada al otro caso, categoría, distrito, estado, registro, distancia y diferencia de tiempo. Sin sugerencias, el bloque MUST indicarlo sin ocupar el control del caso. Un fallo de esta consulta MUST NOT impedir ver ni atender el resumen.

#### Scenario: Con sugerencias
- **WHEN** la API devuelve una sugerencia para el incidente
- **THEN** el bloque muestra la referencia del otro caso con «a 120 m · 40 min de diferencia» y un enlace a su resumen

#### Scenario: Sin sugerencias
- **WHEN** la API devuelve una lista vacía
- **THEN** el bloque indica «Sin posibles duplicados»

#### Scenario: Error de la consulta
- **WHEN** la consulta de posibles duplicados falla
- **THEN** el bloque muestra un mensaje de error con reintento y el resto del resumen sigue disponible

### Requirement: Acciones sobre una sugerencia
Cuando la API incluye «vincular» entre las acciones permitidas del incidente, cada sugerencia MUST ofrecer «Vincular a este caso», que abre el diálogo de vinculación existente con la referencia completada, y «No es el mismo hecho», que abre un diálogo con motivo y envía una sola solicitud de descarte. En otro caso, la sugerencia MUST mostrarse sin acciones.

#### Scenario: Vincular desde la sugerencia
- **WHEN** el responsable elige «Vincular a este caso» y confirma con motivo
- **THEN** se usa la vinculación existente y, tras el éxito, el resumen muestra el incidente vinculado y la sugerencia desaparece

#### Scenario: Descartar
- **WHEN** el responsable elige «No es el mismo hecho», escribe el motivo y confirma
- **THEN** ve un aviso de descarte y la sugerencia desaparece del bloque

#### Scenario: Operador sin la acción
- **WHEN** abre el resumen un operador de apoyo, o el caso está cerrado o vinculado
- **THEN** ve las sugerencias sin «Vincular a este caso» ni «No es el mismo hecho»

#### Scenario: Errores del descarte
- **WHEN** la API responde 400, 403 o 409
- **THEN** el diálogo muestra el mensaje con texto e icono, conserva el motivo y no cambia el bloque

### Requirement: Accesibilidad de los posibles duplicados
El bloque y su diálogo MUST reutilizar los componentes y tokens de DESIGN.md, sin colores, radios ni tipografías locales. MUST poder recorrerse y usarse con teclado, devolver el foco a la sugerencia o al bloque al cerrar el diálogo y anunciar el resultado en la región de estado.

#### Scenario: Con teclado
- **WHEN** el responsable descarta una sugerencia usando solo el teclado
- **THEN** el resultado se anuncia y el foco queda en el bloque «Posibles duplicados»
