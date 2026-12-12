# Spec Delta

## MODIFIED Requirements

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

### Requirement: Accesibilidad del asistente
La burbuja, la pantalla del asistente, su campo, su botón, la tarjeta y sus avisos MUST tener etiquetas persistentes, objetivos de al menos 48 y avisos anunciados por el lector de pantalla. La burbuja MUST tener la etiqueta visible «Reporte IA» y MUST NOT tapar el botón «Continuar» ni ningún campo con texto al 200 %. Con texto al 200 % MUST NOT haber recortes. Los estados MUST NOT depender solo del color.

#### Scenario: Sugerencia con lector de pantalla
- **WHEN** llega una sugerencia con TalkBack activo
- **THEN** se anuncia la tarjeta y su título, y «Usar sugerencia» y «Editar» son identificables y operables

#### Scenario: Burbuja con texto ampliado
- **WHEN** se abre el paso 1 con texto al 200 % en un teléfono estrecho
- **THEN** la burbuja es operable y no impide ver ni pulsar «Continuar» ni los campos

## REMOVED Requirements

### Requirement: Recuadro del asistente de redacción
**Reason**: el responsable eligió el 12/12/2026 sustituir el recuadro dentro del formulario por una burbuja flotante y una pantalla propia del asistente.
**Migration**: el comportamiento de entrada de texto pasa al requisito «Burbuja «Reporte IA» y pantalla del asistente».

## ADDED Requirements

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
