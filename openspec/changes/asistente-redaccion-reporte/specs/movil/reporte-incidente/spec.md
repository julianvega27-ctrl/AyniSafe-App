# Spec Delta

## MODIFIED Requirements

### Requirement: Formulario de reporte
Reportar MUST abrir el formulario en el orden categoría, descripción, cuándo, ubicación, si aplica preguntas de heridos y atención médica, si SAMU interviene la evaluación rápida, fotos opcionales y el teléfono solo para invitado. Categoría MUST iniciar sin selección; solo «Ahora» MUST tener valor inicial. La composición MUST reproducir el formulario del origen con los componentes y tokens de DESIGN.md.

#### Scenario: Apertura con cuenta
- **WHEN** un ciudadano con sesión abre Reportar
- **THEN** ve el recuadro «Cuéntanos qué pasa con tus palabras» y debajo el formulario sin campo de teléfono, sin categoría preseleccionada, con «Ahora» marcado y la sección de fotos vacía

#### Scenario: Apertura como invitado
- **WHEN** una persona sin sesión abre Reportar
- **THEN** ve el formulario sin el recuadro del asistente, con el teléfono obligatorio y la explicación de su uso restringido al personal competente del caso

#### Scenario: Otra emergencia
- **WHEN** se elige Otra emergencia
- **THEN** el campo de descripción se rotula «¿Qué otra emergencia está ocurriendo?» y sigue siendo obligatorio

## ADDED Requirements

### Requirement: Recuadro del asistente de redacción
El recuadro MUST tener un campo de texto con la etiqueta «Cuéntanos qué pasa con tus palabras». El campo MUST admitir el dictado del teclado del sistema, sin permisos ni paquetes de voz propios de la app. Tendrá un botón «Ordenar mi reporte» y una línea que diga que el texto se envía a un servicio de IA externo y no se guarda en AyniSafe. El botón MUST pedir la sugerencia solo al pulsarlo.

#### Scenario: Posición del recuadro
- **WHEN** un ciudadano con cuenta abre Reportar y el asistente no está desactivado
- **THEN** el recuadro aparece debajo de la introducción y antes de la categoría

#### Scenario: Escribir sin pulsar
- **WHEN** el ciudadano escribe en el recuadro y no pulsa «Ordenar mi reporte»
- **THEN** la app no envía el texto a ningún servicio

#### Scenario: Texto corto
- **WHEN** pulsa «Ordenar mi reporte» con menos de 5 caracteres
- **THEN** ve un error de campo con texto e icono y no se hace ninguna solicitud

#### Scenario: Aviso de envío externo
- **WHEN** se muestra el recuadro
- **THEN** se lee, junto al botón, que el texto se envía a un servicio de IA externo para ordenarlo y que AyniSafe no lo guarda

### Requirement: Tarjeta de sugerencia con «Aplicar»
Una sugerencia válida MUST mostrarse en una tarjeta titulada «Sugerencia: revísala antes de enviar», con la categoría por su nombre, la descripción y la acción «Aplicar». Aplicar MUST rellenar solo la categoría y la descripción. MUST NOT enviar el reporte ni cambiar la ubicación, las fotos, las preguntas ni el teléfono.

#### Scenario: Aplicar sobre un formulario vacío
- **WHEN** el ciudadano pulsa «Aplicar» sin haber elegido categoría ni escrito descripción
- **THEN** la categoría y la descripción quedan rellenas y editables, y el reporte no se envía

#### Scenario: Aplicar sobre datos ya escritos
- **WHEN** pulsa «Aplicar» con una descripción distinta ya escrita, o con respuestas de heridos que la nueva categoría descartaría
- **THEN** un diálogo pide confirmar el reemplazo y, si cancela, nada cambia

#### Scenario: Revisión posterior
- **WHEN** después de aplicar cambia la categoría o edita la descripción
- **THEN** el formulario acepta los cambios y envía lo que el ciudadano dejó

### Requirement: El asistente nunca bloquea el envío
Pedir, esperar, recibir o no recibir una sugerencia MUST NOT impedir completar ni enviar el formulario. Mientras se espera MUST mostrarse un indicador de carga en el botón «Ordenar mi reporte», con el resto del formulario operable. La app MUST abandonar la espera a los 12 segundos.

#### Scenario: Envío mientras se espera
- **WHEN** el ciudadano completa el formulario y pulsa «Enviar reporte» mientras la sugerencia sigue pendiente
- **THEN** el reporte se envía con lo que hay en el formulario y la sugerencia que llegue después se descarta

#### Scenario: Sin red
- **WHEN** pide una sugerencia sin conexión
- **THEN** ve «No pudimos ordenar tu texto ahora. Completa el formulario; tu texto sigue aquí.» y el formulario sigue igual

#### Scenario: Tiempo agotado
- **WHEN** la API no responde en 12 segundos
- **THEN** ve el mismo aviso, conserva su texto y puede reintentar o seguir con el formulario

#### Scenario: Sin sugerencia
- **WHEN** la API responde `sugerencia: null` o 503 `ASISTENTE_NO_DISPONIBLE`
- **THEN** ve un aviso informativo de que no hay sugerencia esta vez, sin tarjeta, y el formulario sigue igual

### Requirement: Asistente desactivado
Si la API responde 503 `ASISTENTE_DESACTIVADO`, la app MUST ocultar el recuadro mientras siga abierta. MUST mostrar una vez un aviso informativo de que el asistente no está disponible y MUST conservar en la descripción vacía lo que el ciudadano había escrito en el recuadro.

#### Scenario: API sin clave
- **WHEN** la primera solicitud recibe 503 `ASISTENTE_DESACTIVADO`
- **THEN** el recuadro desaparece, el texto escrito pasa a la descripción si estaba vacía y no vuelve a pedirse sugerencia en esa sesión de la app

### Requirement: Límite y sesión en el asistente
Un 429 MUST mostrar cuándo se podrá volver a pedir, con el texto de espera existente. Un 401 MUST seguir el tratamiento de sesión inválida del formulario. En ambos casos MUST conservarse el texto y el formulario.

#### Scenario: Límite alcanzado
- **WHEN** la API responde 429 con `Retry-After`
- **THEN** el ciudadano ve en cuánto tiempo puede volver a pedir una sugerencia y el formulario sigue operable

### Requirement: Contactos verificados en el caso grave
Si la sugerencia trae `peligroInmediato: true`, la tarjeta MUST destacar arriba los contactos de emergencia aprobados del catálogo, cada uno con «Llamar al <número>», y el aviso de que AyniSafe no despacha ayuda. Sin contactos aprobados MUST mostrar el aviso vigente de contactos no disponibles. MUST NOT mostrar números que no estén en el catálogo verificado.

#### Scenario: Grave con contactos aprobados
- **WHEN** la sugerencia indica peligro inmediato y hay contactos aprobados
- **THEN** la tarjeta muestra esos contactos con «Llamar al <número>» y el texto «AyniSafe no despacha emergencias…», y llamar abre el marcador sin iniciar la llamada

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
El recuadro, el botón, la tarjeta y sus avisos MUST tener etiquetas persistentes, objetivos de al menos 48 y avisos anunciados por el lector de pantalla. Con texto al 200 % MUST NOT haber recortes. Los estados MUST NOT depender solo del color.

#### Scenario: Sugerencia con lector de pantalla
- **WHEN** llega una sugerencia con TalkBack activo
- **THEN** se anuncia la tarjeta y su título, y «Aplicar» es identificable y operable
