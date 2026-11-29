# Spec Delta

## ADDED Requirements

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
