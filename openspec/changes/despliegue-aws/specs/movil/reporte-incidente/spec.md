# Spec Delta

## MODIFIED Requirements

### Requirement: Burbuja «Reporte IA» y pantalla del asistente
Con sesión ciudadana y el asistente no desactivado, el paso 1 MUST mostrar la burbuja flotante «Reporte IA». La burbuja MUST NOT aparecer en el paso 2, para el invitado ni con el asistente desactivado. Al pulsarla MUST abrir la pantalla «Asistente IA para reportar» con una descripción breve, un campo de texto con contador y el botón «Analizar con IA», y una línea que diga que el texto se envía a un servicio de IA externo, que no se guarda en AyniSafe y que no se incluyan nombres, teléfonos ni datos de salud. El campo MUST admitir el dictado del teclado del sistema, sin permisos ni paquetes de voz propios de la app. «Analizar con IA» MUST pedir la sugerencia solo al pulsarlo, con 5 a 1500 caracteres útiles. La pantalla MUST NOT mostrar un momento sugerido.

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
- **THEN** se lee, junto al botón, que el texto se envía a un servicio de IA externo para ordenarlo, que AyniSafe no lo guarda y que no se incluyan nombres, teléfonos ni datos de salud
