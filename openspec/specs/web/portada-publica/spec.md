# portada-publica Specification

## Purpose

Ofrecer una portada web pública, accesible sin sesión y separada del panel, que presenta finalidad, funcionamiento, alcance del piloto y desarrolladores desde el contenido versionado y da acceso visible al ingreso institucional.

## Requirements

### Requirement: Portada pública sin sesión
La web MUST ofrecer en su ruta raíz una portada pública, accesible sin sesión y separada de las rutas protegidas del panel, con finalidad, funcionamiento, alcance del piloto, desarrolladores y un acceso institucional visible. La portada MUST NOT ofrecer registro de operadores ni de administradores, ni una versión ciudadana completa para el navegador.

#### Scenario: Visita anónima
- **WHEN** una persona sin sesión abre la raíz de la web
- **THEN** ve las secciones de la portada y el acceso institucional sin ser redirigida ni solicitada una credencial

#### Scenario: Acceso institucional visible
- **WHEN** se recorre la portada con teclado
- **THEN** el acceso institucional es alcanzable, tiene un nombre accesible y lleva a `/acceso`

#### Scenario: Sin autorregistro
- **WHEN** se inspeccionan la portada y sus rutas
- **THEN** no existe formulario ni enlace de registro de operadores, administradores o ciudadanos

#### Scenario: Persona con sesión en la portada
- **WHEN** una persona con sesión institucional abre la portada
- **THEN** la portada sigue siendo pública y el acceso conduce a su panel sin repetir credenciales

### Requirement: Contenido de la portada desde la fuente pública
La portada MUST obtener su texto de `GET /publico/contenido` y MUST NOT incluir textos propios de finalidad, funcionamiento, guía de uso, piloto o desarrolladores, ni números de emergencia que no provengan de los contactos publicados. Una sección pendiente MUST indicar que aún no está disponible.

#### Scenario: Sección pendiente
- **WHEN** el alcance del piloto figura como pendiente
- **THEN** la portada muestra «aún no disponible» con texto e icono y no un texto de reemplazo

#### Scenario: Fallo de la API
- **WHEN** la lectura del contenido falla por red o servicio
- **THEN** se muestra el problema y «Reintentar» sin presentar un éxito no confirmado

### Requirement: Accesibilidad y diseño de la portada
La portada MUST seguir la referencia y tipografía web elegidas en DESIGN.md, con fuentes locales, foco visible, estados con texto e icono, jerarquía de encabezados y texto ampliable al 200 % sin pérdida de contenido. MUST conservar texto base de 16 px y acciones de al menos 48 px de alto. Las combinaciones usadas MUST cumplir WCAG AA; una diferencia necesaria respecto del origen MUST registrarse antes de aceptar fidelidad.

#### Scenario: Texto ampliado
- **WHEN** se amplía el texto al 200 % en un ancho de móvil
- **THEN** todo el contenido y las acciones siguen siendo operables sin desplazamiento horizontal

#### Scenario: Contraste
- **WHEN** se ejecutan las comprobaciones de contraste de los pares de color usados
- **THEN** cada par cumple 4,5:1 para texto normal

#### Scenario: Lector de pantalla
- **WHEN** se navega con un lector de pantalla
- **THEN** los encabezados, regiones y estados de carga o error se anuncian con nombres comprensibles

#### Scenario: Apariencia y fuentes de referencia
- **WHEN** se carga la portada con sus recursos y contenido publicado
- **THEN** se reproduce la composición de la portada origen con las familias elegidas cargadas localmente y las secciones reales de AyniSafe, sin copiar afirmaciones operativas del donante

### Requirement: Estado de la plataforma fiel a las capacidades implementadas
La portada MUST mostrar «Estado de la plataforma» como disponibles las capacidades implementadas: cuenta y perfil ciudadano, reporte desde la app, seguimiento de reportes, mapa en la app, alertas y avisos en la app, y acceso institucional y panel. MUST NOT declarar «Aún no disponible» una capacidad existente. «Contactos de emergencia» MUST figurar disponible solo si el contenido publica al menos un contacto.

#### Scenario: Capacidades implementadas
- **WHEN** una persona abre la portada con el contenido cargado
- **THEN** el estado lista como «En esta versión» el reporte, el seguimiento, el mapa, las alertas y avisos, la cuenta y el panel, cada uno con texto e icono

#### Scenario: Sin contactos publicados
- **WHEN** el contenido público tiene `contactos.items` vacío
- **THEN** «Contactos de emergencia» figura como «Aún no disponible», con texto e icono

#### Scenario: Contenido sin cargar
- **WHEN** el contenido público está cargando o su lectura falló
- **THEN** el estado muestra las demás capacidades y omite «Contactos de emergencia», sin declararlo disponible ni no disponible

#### Scenario: Con contactos publicados
- **WHEN** el contenido público publica al menos un contacto
- **THEN** «Contactos de emergencia» figura como «En esta versión» y los números solo aparecen en la franja de emergencia

### Requirement: Franja de emergencia en la portada
La portada MUST mostrar, después de la presentación principal, una franja con el aviso de emergencia de `guia` cuando esté aprobada y los contactos publicados de cobertura «Todo el piloto», cada uno con institución, nombre, número y un enlace para llamar. Sin contactos de esa cobertura MUST mostrar solo el aviso. Sin aviso aprobado ni contactos MUST NOT mostrar la franja. MUST NOT mostrar números que no estén publicados.

#### Scenario: Aviso y contactos
- **WHEN** `guia` está aprobada y hay contactos publicados de todo el piloto
- **THEN** la franja muestra el aviso y, por cada contacto, su institución, nombre y número con un enlace `tel:` cuyo nombre accesible incluye el número

#### Scenario: Solo contactos de distrito
- **WHEN** los contactos publicados tienen solo cobertura de distrito
- **THEN** la franja muestra el aviso sin números

#### Scenario: Sin guía ni contactos
- **WHEN** `guia` está pendiente y no hay contactos publicados
- **THEN** la portada no muestra la franja ni números

#### Scenario: Guía pendiente con contactos
- **WHEN** `guia` está pendiente y hay contactos publicados de todo el piloto
- **THEN** la franja muestra los contactos sin un aviso de reemplazo

### Requirement: «Cómo funciona» en pasos
Con `guia` aprobada, la portada MUST mostrar «Cómo funciona» como cuatro pasos numerados, con el título y el texto de cada paso, y la nota del piloto al final. Con `guia` pendiente, MUST mostrar el párrafo `app.funcionamiento` aprobado o, si tampoco está aprobado, que aún no está disponible. Los pasos MUST leerse en orden con lector de pantalla.

#### Scenario: Pasos aprobados
- **WHEN** el contenido publica `guia` aprobada
- **THEN** la portada muestra los cuatro pasos en una lista ordenada y la nota del piloto, sin el párrafo de funcionamiento

#### Scenario: Guía pendiente
- **WHEN** `guia` figura como pendiente
- **THEN** la portada muestra el párrafo de funcionamiento aprobado
