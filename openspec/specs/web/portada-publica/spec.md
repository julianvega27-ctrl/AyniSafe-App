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
La portada MUST obtener su texto de `GET /publico/contenido` y MUST NOT incluir textos propios de finalidad, funcionamiento, piloto o desarrolladores, ni números de emergencia. Una sección pendiente MUST indicar que aún no está disponible.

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
- **THEN** «Contactos de emergencia» figura como «En esta versión» sin mostrar números en la portada
