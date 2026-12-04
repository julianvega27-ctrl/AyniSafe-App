# Spec Delta

## ADDED Requirements

### Requirement: Composición de la página de inicio
La portada MUST presentar, en este orden: cabecera, hero, «¿Por qué usar AyniSafe?», «¿Cómo funciona?», «Panel web para operadores», «Contáctanos» y pie, según el mockup registrado en DESIGN.md. La navegación Inicio, Cómo funciona, Beneficios y Contacto MUST llevar a su sección.

#### Scenario: Visita completa
- **WHEN** una persona sin sesión abre la raíz
- **THEN** ve las secciones en ese orden, con cuatro beneficios y tres pasos numerados

#### Scenario: Navegación por la cabecera
- **WHEN** activa «Beneficios» con teclado
- **THEN** la página se desplaza a esa sección

### Requirement: Textos propios de la portada
La portada MUST usar los textos del mockup salvo las frases que afirmen despacho inmediato, movilización de entidades o trabajo conjunto con instituciones, que MUST reemplazarse por las acordadas en design.md. La portada MUST mostrarse completa sin depender de la API.

#### Scenario: API no disponible
- **WHEN** la API no responde
- **THEN** la portada se muestra completa y sin errores de carga

#### Scenario: Sin promesas de despacho
- **WHEN** se lee el texto de la portada
- **THEN** no afirma que el reporte llegue de inmediato, que las entidades se movilicen ni que exista trabajo conjunto con instituciones

### Requirement: Aviso de emergencia
La portada MUST mostrar bajo las acciones del hero la línea «AyniSafe no reemplaza al 105, 106 ni 116. En una emergencia, llama», con cada número como enlace telefónico.

#### Scenario: Llamada desde el teléfono
- **WHEN** una persona activa «105»
- **THEN** se abre un enlace `tel:105`

### Requirement: Descarga de la APK
«Descargar app» y «Descargar la app» MUST llevar a la APK publicada en GitHub Releases mediante un enlace configurado al compilar. Sin enlace configurado MUST declarar «Aún no disponible» con texto e icono y MUST NOT navegar. La portada MUST NOT mostrar insignias de Google Play ni de App Store.

#### Scenario: Enlace configurado
- **WHEN** la web se compila con el enlace de la APK
- **THEN** ambas acciones apuntan a él y se indica que es una APK para Android

#### Scenario: Sin enlace
- **WHEN** la web se compila sin ese enlace
- **THEN** las acciones figuran como «Aún no disponible» y no tienen destino

### Requirement: Acceso al panel desde la portada
«Panel Operador», «Ir al panel operador» y «Conocer el panel» MUST llevar a `/acceso` sin sesión y a `/panel` con sesión institucional vigente.

#### Scenario: Con sesión
- **WHEN** un operador con sesión activa «Ir al panel operador»
- **THEN** llega a su panel sin repetir credenciales

### Requirement: Formulario de contacto en la portada
«Contáctanos» MUST ofrecer nombre completo, correo y mensaje con etiquetas persistentes, e informar junto al botón que los datos solo se usan para responder y enlazan a `/privacidad`. MUST mostrar envío en curso, éxito confirmado, errores por campo, límite alcanzado y fallo, conservando lo escrito ante errores.

#### Scenario: Envío correcto
- **WHEN** una persona envía datos válidos y la API los acepta
- **THEN** ve la confirmación y el formulario queda vacío

#### Scenario: Fallo de envío
- **WHEN** la red o el servicio fallan
- **THEN** se explica el problema, se conserva lo escrito y no se presenta como enviado

#### Scenario: Campo inválido
- **WHEN** envía un correo mal escrito
- **THEN** el error aparece junto al campo y recibe el foco

### Requirement: Datos de contacto publicados
La portada MUST mostrar el correo de contacto con enlace `mailto:`, el teléfono +51 989 755 849 con enlace `tel:` y «Ayacucho, Perú». MUST NOT mostrar redes sociales sin una cuenta real.

#### Scenario: Contacto directo
- **WHEN** se recorre la sección de contacto
- **THEN** correo y teléfono son enlaces con nombre accesible y no hay iconos de redes

### Requirement: Páginas de privacidad y de términos
La web MUST ofrecer `/privacidad` y `/terminos`, sin sesión, con las secciones aprobadas del contenido público y su fecha de actualización, y enlazarlas desde el pie. Un documento no publicado MUST declararse «Aún no disponible».

#### Scenario: Lectura de privacidad
- **WHEN** abre «Política de privacidad»
- **THEN** ve las secciones publicadas, incluida la del formulario de contacto

#### Scenario: Lectura de términos
- **WHEN** abre «Términos y condiciones»
- **THEN** ve sus secciones, incluida la que declara que AyniSafe no es un servicio de emergencia

#### Scenario: Fallo al leer
- **WHEN** la API no responde en una de las dos páginas
- **THEN** se muestra el problema y «Reintentar»

## MODIFIED Requirements

### Requirement: Portada pública sin sesión
La web MUST ofrecer en su ruta raíz una portada pública, accesible sin sesión y separada de las rutas protegidas del panel, que presente el producto, la descarga de la app, el contacto y un acceso institucional visible. La portada MUST NOT ofrecer registro de operadores ni de administradores, ni una versión ciudadana completa para el navegador.

#### Scenario: Visita anónima
- **WHEN** una persona sin sesión abre la raíz de la web
- **THEN** ve las secciones de la portada y el acceso institucional sin ser redirigida ni solicitada una credencial

#### Scenario: Acceso institucional visible
- **WHEN** se recorre la portada con teclado
- **THEN** el acceso al panel es alcanzable, tiene un nombre accesible y lleva a `/acceso`

#### Scenario: Sin autorregistro
- **WHEN** se inspeccionan la portada y sus rutas
- **THEN** no existe formulario ni enlace de registro de operadores, administradores o ciudadanos

#### Scenario: Persona con sesión en la portada
- **WHEN** una persona con sesión institucional abre la portada
- **THEN** la portada sigue siendo pública y el acceso conduce a su panel sin repetir credenciales

### Requirement: Accesibilidad y diseño de la portada
La portada MUST seguir el mockup registrado en DESIGN.md, con fuentes e imágenes locales, foco visible, estados con texto e icono, jerarquía de encabezados, texto alternativo y texto ampliable al 200 % sin pérdida de contenido. MUST conservar texto base de 16 px y acciones de al menos 48 px de alto. Las combinaciones usadas MUST cumplir WCAG AA; una diferencia necesaria respecto del mockup MUST registrarse.

#### Scenario: Texto ampliado
- **WHEN** se amplía el texto al 200 % en un ancho de móvil
- **THEN** todo el contenido y las acciones siguen siendo operables sin desplazamiento horizontal

#### Scenario: Contraste
- **WHEN** se ejecutan las comprobaciones de contraste de los pares de color usados
- **THEN** cada par cumple 4,5:1 para texto normal

#### Scenario: Lector de pantalla
- **WHEN** se navega con un lector de pantalla
- **THEN** los encabezados, regiones y estados de envío o error se anuncian con nombres comprensibles

#### Scenario: Apariencia y fuentes de referencia
- **WHEN** se carga la portada con sus recursos
- **THEN** se reproduce la composición del mockup con las familias elegidas cargadas localmente

#### Scenario: Pantalla estrecha
- **WHEN** se abre la portada a 360 px de ancho
- **THEN** las secciones se apilan en una columna y la navegación sigue disponible

## REMOVED Requirements

### Requirement: Contenido de la portada desde la fuente pública
**Reason**: El responsable eligió el 04/12/2026 los textos del mockup, escritos en la web.
**Migration**: Ver «Textos propios de la portada». `GET /publico/contenido` se mantiene para la app y `/privacidad`.

### Requirement: Estado de la plataforma fiel a las capacidades implementadas
**Reason**: La sección no forma parte del mockup («solo lo del mockup»).
**Migration**: El estado por requisito sigue en `docs/revision-consolidacion.md`.

### Requirement: Franja de emergencia en la portada
**Reason**: La sección no forma parte del mockup.
**Migration**: Ver «Aviso de emergencia»; los contactos publicados siguen en la app.

### Requirement: «Cómo funciona» en pasos
**Reason**: Los cuatro pasos del contenido público se sustituyen por los tres del mockup.
**Migration**: Ver «Composición de la página de inicio».
