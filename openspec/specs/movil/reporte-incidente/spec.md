# movil/reporte-incidente Specification

## Purpose

Permitir al ciudadano informar un incidente desde la app Android como invitado o con cuenta, con punto obligatorio obtenido con permiso o elegido manualmente, sin perder lo escrito ante fallos y confirmando el éxito solo cuando el servidor lo confirma.

## Requirements

### Requirement: Formulario de reporte
Reportar MUST abrir el formulario en dos pasos. El paso 1, «Nuevo reporte» con el indicador «Paso 1 de 2», MUST mostrar el aviso vigente de que reportar no reemplaza una llamada de emergencia y, en este orden, categoría, descripción, cuándo, si aplica las preguntas de heridos y atención médica y, si SAMU interviene, la evaluación rápida, y terminar en «Continuar». El paso 2, «Ubicación y evidencia» con el indicador «Paso 2 de 2», MUST mostrar la ubicación, las fotos opcionales y el teléfono solo para invitado, y terminar en «Enviar reporte». Categoría MUST iniciar sin selección; solo «Ahora» MUST tener valor inicial. La composición MUST usar los componentes y tokens de DESIGN.md.

#### Scenario: Apertura con cuenta
- **WHEN** un ciudadano con sesión abre Reportar y el asistente no está desactivado
- **THEN** ve el paso 1 de 2 con la burbuja «Reporte IA», sin categoría preseleccionada, con «Ahora» marcado y sin campo de teléfono

#### Scenario: Apertura como invitado
- **WHEN** una persona sin sesión abre Reportar
- **THEN** ve el paso 1 de 2 sin la burbuja del asistente y, en el paso 2, el teléfono obligatorio con la explicación de su uso restringido al personal competente del caso

#### Scenario: Otra emergencia
- **WHEN** se elige Otra emergencia
- **THEN** el campo de descripción se rotula «¿Qué otra emergencia está ocurriendo?» y sigue siendo obligatorio
### Requirement: Preguntas de heridos y atención médica
Las preguntas MUST aparecer solo para las categorías del contrato, incluida Emergencia médica para «¿Hay heridos?», y MUST usar botones de selección única Sí, No y No sé, sin preselección. Cambiar a una categoría sin preguntas MUST excluirlas del envío. Las respuestas MUST conservarse al cambiar de sección del formulario.

#### Scenario: Accidente de tránsito
- **WHEN** se elige Accidente de tránsito
- **THEN** aparecen «¿Hay heridos?» y «¿Se necesita atención médica?» con Sí, No y No sé, sin opción marcada

#### Scenario: Emergencia médica
- **WHEN** se elige Emergencia médica
- **THEN** aparece «¿Hay heridos?» sin opción marcada y no aparece «¿Se necesita atención médica?»

#### Scenario: Enviar sin responder
- **WHEN** se envía una pelea sin responder la pregunta de heridos
- **THEN** el envío no se bloquea y la respuesta queda sin respuesta, no como «No»

#### Scenario: Cambio a categoría sin preguntas
- **WHEN** tras responder se cambia a Robo
- **THEN** las preguntas desaparecen y no se envían

### Requirement: Ubicación con permiso
«Usar mi ubicación» MUST solicitar el permiso solo al pulsarlo y obtener la posición solo si se concede. Si se deniega, el servicio está apagado o se agota el tiempo, MUST explicar el motivo y ofrecer «Elegir punto en mapa» sin perder el formulario. La app MUST NOT obtener ubicación en segundo plano ni al abrir pantallas.

#### Scenario: Permiso concedido
- **WHEN** el usuario pulsa «Usar mi ubicación» y concede el permiso
- **THEN** el punto se marca con origen GPS y se indica su precisión

#### Scenario: Permiso denegado
- **WHEN** el usuario deniega el permiso
- **THEN** ve el motivo y la alternativa de elegir el punto en el mapa, y lo escrito se conserva

#### Scenario: Sin solicitud implícita
- **WHEN** se abre la app, Inicio o el formulario sin pulsar «Usar mi ubicación»
- **THEN** no se solicita el permiso de ubicación

### Requirement: Selección manual del punto
«Elegir punto en mapa» MUST permitir marcar y confirmar un punto sin permiso de ubicación. Si el mapa base no carga, MUST mostrar los límites distritales del catálogo para poder elegir igual, o indicar que no es posible y conservar el formulario. Un distrito elegido MUST NOT reemplazar el punto. La atribución del mapa base MUST ser visible.

#### Scenario: Punto manual confirmado
- **WHEN** el usuario marca un punto en el mapa y lo confirma
- **THEN** el formulario muestra el punto con origen manual

#### Scenario: Mapa base no disponible
- **WHEN** las teselas no cargan
- **THEN** se dibujan los límites distritales para elegir el punto, o se informa la imposibilidad sin perder lo escrito

#### Scenario: Sin punto
- **WHEN** se intenta enviar sin punto confirmado
- **THEN** no se envía, se explica el requisito junto a la ubicación y el formulario se conserva

### Requirement: Validación y errores del servidor
La app MUST validar campos obligatorios antes de enviar y mostrar los errores del servidor junto al campo correspondiente con texto e icono. MUST conservar lo escrito ante cualquier error.

#### Scenario: Error de campo del servidor
- **WHEN** el servidor rechaza el teléfono o la descripción
- **THEN** el error aparece junto a ese campo y el resto del formulario se conserva

### Requirement: Reintento con resultado incierto
Cada intento de reporte MUST usar una clave de idempotencia generada al iniciar el envío y reutilizada en reintentos del mismo contenido. Ante pérdida de conexión, tiempo agotado o error 5xx, la app MUST indicar que no sabe si se registró y ofrecer reintentar sin duplicar. Editar el contenido MUST generar una clave nueva. MUST confirmar éxito solo con respuesta 200 o 201 del servidor.

#### Scenario: Conexión perdida al enviar
- **WHEN** se pierde la conexión tras pulsar Enviar
- **THEN** la app indica resultado incierto, conserva el formulario y al reintentar usa la misma clave

#### Scenario: Reintento exitoso
- **WHEN** el reintento recibe 200 con un incidente ya registrado
- **THEN** se muestra el mismo comprobante, sin duplicar el reporte

#### Scenario: Edición tras fallo
- **WHEN** el usuario modifica la descripción después de un fallo
- **THEN** el siguiente envío usa una clave nueva

#### Scenario: Límite de frecuencia
- **WHEN** el servidor responde 429
- **THEN** la app indica cuándo reintentar y conserva el formulario

### Requirement: Comprobante en la app
Tras la confirmación, la app MUST mostrar referencia, estado, recepción y distrito o pendiente. Para el invitado MUST mostrar el código secreto una vez, explicar que es la única forma de consultar el seguimiento y guardarlo junto a la referencia en el almacenamiento seguro del dispositivo. MUST NOT mostrar el código en notificaciones ni registros.

#### Scenario: Comprobante del invitado
- **WHEN** un invitado recibe la confirmación
- **THEN** ve referencia y código con la advertencia de conservarlo, y ambos quedan guardados en el almacenamiento seguro

#### Scenario: Comprobante con cuenta
- **WHEN** un ciudadano con cuenta recibe la confirmación
- **THEN** ve la referencia y el acceso a «Mis reportes», sin código secreto

### Requirement: Accesibilidad del formulario
El formulario, el selector de punto y el comprobante MUST tener etiquetas persistentes, objetivos de al menos 48, errores con texto e icono, operación con lector de pantalla y texto al 200 % sin recortes que impidan completar el envío.

#### Scenario: Recorrido accesible
- **WHEN** se completa un reporte con lector de pantalla y texto al 200 %
- **THEN** todos los campos, opciones y acciones son identificables y operables

### Requirement: Bloque de evaluación rápida para SAMU
El bloque «Evaluación rápida para SAMU» MUST aparecer cuando las respuestas hacen intervenir a SAMU según el contrato, y ocultarse cuando dejan de hacerlo, conservando lo marcado sin enviarlo. MUST indicar que describe a una sola persona principal y que puede enviarse con información pendiente. Signos de vida, conciencia y sangrado MUST usar botones de selección única con «No sé» visible y distinto de «No», sin preselección.

#### Scenario: Pelea con heridos
- **WHEN** en una pelea se marca heridos Sí
- **THEN** aparece el bloque con la cantidad y las tres observaciones sin opción marcada

#### Scenario: Ocultar y recuperar
- **WHEN** se cambia heridos a No y luego otra vez a Sí
- **THEN** el bloque se oculta sin enviar sus datos y reaparece con lo marcado antes

#### Scenario: Enviar con información pendiente
- **WHEN** se envía una emergencia médica sin responder el bloque
- **THEN** el envío no se bloquea y las respuestas quedan sin respuesta

### Requirement: Cantidad de heridos sin teclado
Con heridos Sí, la cantidad MUST ofrecerse con botones 1, 2, 3, 4, 5, «Otra cantidad» y «No sé», sin preselección. «Otra cantidad» MUST mostrar controles − y + desde 6 hasta 999 sin abrir el teclado. Sin respuesta, la cantidad MUST enviarse como desconocida, nunca como cero.

#### Scenario: Cantidad exacta mayor que cinco
- **WHEN** se elige «Otra cantidad» y se pulsa + dos veces
- **THEN** la cantidad es 8 y no se abrió el teclado

#### Scenario: Límite inferior de otra cantidad
- **WHEN** la otra cantidad es 6 y se pulsa −
- **THEN** sigue siendo 6 y el control − está deshabilitado

### Requirement: Fotos opcionales en el formulario
La sección «Fotos (opcional)» MUST ofrecer cámara y galería, admitir hasta 3 fotos y mostrar cada una con miniatura y opción para quitarla. MUST comprimir en el dispositivo y convertir a JPEG cuando el formato de origen no sea admitido. Una foto de más de 5 MB tras comprimir MUST rechazarse localmente con texto e icono. Negar el permiso de cámara o de galería MUST NOT impedir enviar.

#### Scenario: Tres fotos elegidas
- **WHEN** el usuario elige tres fotos
- **THEN** ve tres miniaturas y las acciones de cámara y galería dejan de estar disponibles hasta que quite una

#### Scenario: Permiso denegado
- **WHEN** el usuario niega el permiso de cámara
- **THEN** ve una explicación y puede usar la galería o enviar sin fotos

#### Scenario: Foto demasiado grande
- **WHEN** una foto supera 5 MB después de comprimirla
- **THEN** se rechaza junto a la sección con texto e icono, sin perder el resto del formulario

### Requirement: Carga de fotos tras el comprobante
Tras el registro, la app MUST subir cada foto elegida con la sesión o con el permiso de carga del invitado, usando una clave de idempotencia por foto reutilizada en reintentos. MUST mostrar el resultado de cada foto. Una carga fallida MUST ofrecer reintentar o continuar sin esa foto, y MUST NOT presentar el reporte como no registrado.

#### Scenario: Carga correcta
- **WHEN** el registro se confirma y las tres fotos se suben
- **THEN** el comprobante indica que las tres fotos se adjuntaron

#### Scenario: Fallo de una foto
- **WHEN** una foto responde 503 o se pierde la conexión
- **THEN** la app indica que el reporte está registrado, que esa foto no se adjuntó, y ofrece reintentar con la misma clave o continuar sin ella

#### Scenario: Foto rechazada por el servidor
- **WHEN** el servidor responde 413 o 422 a una foto
- **THEN** la app explica el motivo con texto e icono y no la reintenta automáticamente

#### Scenario: Permiso del invitado vencido
- **WHEN** el invitado reintenta una foto después del plazo de carga
- **THEN** la app indica que ya no puede adjuntarse y conserva el comprobante

### Requirement: Permiso de carga en el dispositivo
El permiso de carga del invitado MUST guardarse solo en el almacenamiento seguro, junto al comprobante, y eliminarse al completar o abandonar las cargas o al vencer. MUST NOT mostrarse en pantalla, notificaciones ni registros.

#### Scenario: Cargas terminadas
- **WHEN** todas las fotos del invitado se adjuntaron o se descartaron
- **THEN** el permiso de carga ya no está en el almacenamiento del dispositivo

### Requirement: Accesibilidad de las fotos
Las acciones de cámara, galería, quitar y reintentar MUST tener nombres accesibles y objetivos de al menos 48. Cada miniatura MUST anunciarse como «Foto N de M». El estado de cada carga MUST comunicarse con texto e icono.

#### Scenario: Lector de pantalla
- **WHEN** se recorren las fotos con lector de pantalla
- **THEN** se anuncian su posición, la acción de quitar y el estado de carga de cada una

### Requirement: Tarjeta de sugerencia con «Aplicar»
Una sugerencia válida MUST mostrarse en la pantalla del asistente, en una tarjeta titulada «Sugerencia de la IA», con la categoría sugerida por su nombre, la descripción sugerida y el aviso «Puedes editar antes de enviar.». La tarjeta MUST ofrecer «Usar sugerencia» y «Editar». «Editar» MUST permitir modificar la descripción sugerida dentro de la tarjeta antes de usarla. «Usar sugerencia» MUST rellenar solo la categoría y la descripción del formulario y volver al paso 1. MUST NOT enviar el reporte ni cambiar la ubicación, las fotos, las preguntas ni el teléfono.

#### Scenario: Aplicar sobre un formulario vacío
- **WHEN** el ciudadano pulsa «Usar sugerencia» sin haber elegido categoría ni escrito descripción
- **THEN** vuelve al paso 1 con la categoría y la descripción rellenas y editables, y el reporte no se envía

#### Scenario: Aplicar sobre datos ya escritos
- **WHEN** pulsa «Usar sugerencia» con una descripción distinta ya escrita, o con respuestas de heridos que la nueva categoría descartaría
- **THEN** un diálogo pide confirmar el reemplazo y, si cancela, nada cambia

#### Scenario: Editar antes de usar
- **WHEN** pulsa «Editar», cambia la descripción sugerida y pulsa «Usar sugerencia»
- **THEN** el formulario recibe la descripción tal como la dejó

#### Scenario: Revisión posterior
- **WHEN** después de usar la sugerencia cambia la categoría o edita la descripción
- **THEN** el formulario acepta los cambios y envía lo que el ciudadano dejó
### Requirement: El asistente nunca bloquea el envío
Pedir, esperar, recibir o no recibir una sugerencia MUST NOT impedir completar ni enviar el formulario. El ciudadano MUST poder cerrar la pantalla del asistente en cualquier momento y volver al formulario con lo que ya había escrito. Mientras se espera MUST mostrarse un indicador de carga en el botón «Analizar con IA». La app MUST abandonar la espera a los 12 segundos.

#### Scenario: Envío mientras se espera
- **WHEN** el ciudadano cierra la pantalla del asistente con la sugerencia pendiente, completa el formulario y pulsa «Enviar reporte»
- **THEN** el reporte se envía con lo que hay en el formulario y la sugerencia que llegue después se descarta

#### Scenario: Sin red
- **WHEN** pide una sugerencia sin conexión
- **THEN** ve «No pudimos ordenar tu texto ahora. Completa el formulario; tu texto sigue aquí.» y conserva su texto

#### Scenario: Tiempo agotado
- **WHEN** la API no responde en 12 segundos
- **THEN** ve el mismo aviso, conserva su texto y puede reintentar o volver al formulario

#### Scenario: Sin sugerencia
- **WHEN** la API responde `sugerencia: null` o 503 `ASISTENTE_NO_DISPONIBLE`
- **THEN** ve un aviso informativo de que no hay sugerencia esta vez, sin tarjeta, y puede reintentar o volver al formulario
### Requirement: Asistente desactivado
Si la API responde 503 `ASISTENTE_DESACTIVADO`, la app MUST ocultar la burbuja «Reporte IA» mientras siga abierta, volver al formulario y mostrar una vez un aviso informativo de que el asistente no está disponible. MUST conservar en la descripción, si estaba vacía, lo que el ciudadano había escrito en el asistente.

#### Scenario: API sin clave
- **WHEN** la primera solicitud recibe 503 `ASISTENTE_DESACTIVADO`
- **THEN** la burbuja desaparece, el texto escrito pasa a la descripción si estaba vacía, se muestra el aviso una vez y no vuelve a pedirse sugerencia en esa sesión de la app
### Requirement: Límite y sesión en el asistente
Un 429 MUST mostrar cuándo se podrá volver a pedir, con el texto de espera existente. Un 401 MUST seguir el tratamiento de sesión inválida del formulario. En ambos casos MUST conservarse el texto y el formulario.

#### Scenario: Límite alcanzado
- **WHEN** la API responde 429 con `Retry-After`
- **THEN** el ciudadano ve en cuánto tiempo puede volver a pedir una sugerencia y el formulario sigue operable

### Requirement: Contactos verificados en el caso grave
Si la sugerencia trae `peligroInmediato: true`, la tarjeta MUST destacar arriba los contactos de emergencia aprobados del catálogo, cada uno con el botón «Llamar» cuyo nombre accesible diga «Llamar al <número>», y el aviso de que AyniSafe no despacha ayuda. Sin contactos aprobados MUST mostrar el aviso vigente de contactos no disponibles. MUST NOT mostrar números que no estén en el catálogo verificado.

#### Scenario: Grave con contactos aprobados
- **WHEN** la sugerencia indica peligro inmediato y hay contactos aprobados
- **THEN** la tarjeta muestra esos contactos con su número y «Llamar», y el texto «AyniSafe no despacha emergencias…», y llamar abre el marcador sin iniciar la llamada

#### Scenario: Grave sin contactos aprobados
- **WHEN** la sugerencia indica peligro inmediato y no hay contactos aprobados
- **THEN** la tarjeta muestra el aviso de que los contactos aún no están disponibles, sin ningún número

#### Scenario: Sin promesa de ayuda
- **WHEN** se muestra cualquier sugerencia
- **THEN** ningún texto de la tarjeta afirma ni sugiere que se envió o se enviará ayuda
### Requirement: Categoría sugerida en el envío
Si el ciudadano aplicó una sugerencia, el envío MUST incluir `categoriaSugerida` con la categoría de la última sugerencia aplicada, aunque después cambiara la categoría. Sin sugerencia aplicada MUST omitirse. «Hacer otro reporte» MUST olvidarla.

#### Scenario: Categoría cambiada tras aplicar
- **WHEN** aplica una sugerencia de Robo, la cambia a Asalto y envía
- **THEN** el envío lleva `categoriaId` `asalto` y `categoriaSugerida` `robo`

#### Scenario: Sin aplicar
- **WHEN** recibe una sugerencia pero no la aplica y envía
- **THEN** el envío no incluye `categoriaSugerida`

### Requirement: Accesibilidad del asistente
La burbuja, la pantalla del asistente, su campo, su botón, la tarjeta y sus avisos MUST tener etiquetas persistentes, objetivos de al menos 48 y avisos anunciados por el lector de pantalla. La burbuja MUST tener la etiqueta visible «Reporte IA» y MUST NOT tapar el botón «Continuar» ni ningún campo con texto al 200 %. Con texto al 200 % MUST NOT haber recortes. Los estados MUST NOT depender solo del color.

#### Scenario: Sugerencia con lector de pantalla
- **WHEN** llega una sugerencia con TalkBack activo
- **THEN** se anuncia la tarjeta y su título, y «Usar sugerencia» y «Editar» son identificables y operables

#### Scenario: Burbuja con texto ampliado
- **WHEN** se abre el paso 1 con texto al 200 % en un teléfono estrecho
- **THEN** la burbuja es operable y no impide ver ni pulsar «Continuar» ni los campos

### Requirement: Formulario en dos pasos
«Continuar» MUST validar los campos del paso 1 y, si hay errores, mostrarlos junto a cada campo con texto e icono sin cambiar de paso. Con el paso 1 válido MUST abrir el paso 2. El ciudadano MUST poder volver al paso 1 y MUST conservarse todo lo escrito, elegido y confirmado en ambos pasos. El envío MUST ocurrir solo desde el paso 2. Si el servidor rechaza un campo del paso 1, la app MUST volver al paso 1 y mostrar el error junto a ese campo. El indicador de paso MUST expresar el estado con texto.

#### Scenario: Continuar con datos incompletos
- **WHEN** pulsa «Continuar» sin categoría o sin descripción
- **THEN** ve el error junto a cada campo con texto e icono y permanece en el paso 1

#### Scenario: Volver conserva los datos
- **WHEN** completa el paso 1, avanza, confirma el punto, vuelve al paso 1 y avanza otra vez
- **THEN** la categoría, la descripción, el momento, las respuestas y el punto confirmado siguen como los dejó

#### Scenario: Envío desde el paso 2
- **WHEN** pulsa «Enviar reporte» en el paso 2 con todo válido
- **THEN** el reporte se envía con la misma carga que antes de dividir el formulario y se muestra el comprobante

#### Scenario: Error de un campo del paso 1
- **WHEN** el servidor rechaza la descripción al enviar
- **THEN** la app vuelve al paso 1 y muestra el error junto a la descripción, sin perder el resto

### Requirement: Burbuja «Reporte IA» y pantalla del asistente
Con sesión ciudadana y el asistente no desactivado, el paso 1 MUST mostrar la burbuja flotante «Reporte IA». La burbuja MUST NOT aparecer en el paso 2, para el invitado ni con el asistente desactivado. Al pulsarla MUST abrir la pantalla «Asistente IA para reportar» con una descripción breve, un campo de texto con contador y el botón «Analizar con IA», y una línea que diga que el texto se envía a un servicio de IA externo y no se guarda en AyniSafe. El campo MUST admitir el dictado del teclado del sistema, sin permisos ni paquetes de voz propios de la app. «Analizar con IA» MUST pedir la sugerencia solo al pulsarlo, con 5 a 1500 caracteres útiles. La pantalla MUST NOT mostrar un momento sugerido.

#### Scenario: Burbuja solo en el paso 1
- **WHEN** un ciudadano con cuenta pasa del paso 1 al paso 2
- **THEN** la burbuja deja de mostrarse y reaparece al volver al paso 1

#### Scenario: Escribir sin pulsar
- **WHEN** el ciudadano escribe en el asistente y no pulsa «Analizar con IA»
- **THEN** la app no envía el texto a ningún servicio

#### Scenario: Texto corto
- **WHEN** pulsa «Analizar con IA» con menos de 5 caracteres útiles
- **THEN** ve un error de campo con texto e icono y no se hace ninguna solicitud

#### Scenario: Aviso de envío externo
- **WHEN** se muestra la pantalla del asistente
- **THEN** se lee, junto al botón, que el texto se envía a un servicio de IA externo para ordenarlo y que AyniSafe no lo guarda
