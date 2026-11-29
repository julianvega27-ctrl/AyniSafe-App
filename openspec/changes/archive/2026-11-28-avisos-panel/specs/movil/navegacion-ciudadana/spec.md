# Spec Delta

## MODIFIED Requirements

### Requirement: Navegación principal autenticada
Con sesión verificada, la app MUST mostrar Inicio, Reportar, Mapa y Contactos en barra inferior, perfil en cabecera y Drawer con Avisos (con el contador de no leídos), Alertas, información y Mis reportes. MUST conservar estado al cambiar destinos, selección con texto e icono y objetivos de al menos 48. El retroceso desde otro destino MUST volver a Inicio. Sin sesión verificada MUST NOT mostrar datos privados ni la pila autenticada; la navegación pública usa su variante separada.

#### Scenario: Estructura tras iniciar sesión
- **WHEN** un ciudadano inicia sesión o se restaura su sesión
- **THEN** ve Inicio con la barra de cuatro destinos y el acceso al perfil en la cabecera

#### Scenario: Retroceso
- **WHEN** el usuario está en Mapa y usa el retroceso del sistema
- **THEN** vuelve a Inicio y no sale de la app

#### Scenario: Sin sesión
- **WHEN** la sesión no está verificada, vence, se revoca o se cierra
- **THEN** no se muestra el shell autenticado ni su historial de navegación

#### Scenario: Destinos trasladados al Drawer
- **WHEN** el ciudadano abre el menú de navegación con sesión válida
- **THEN** encuentra Avisos con su contador, Mis reportes y Alertas, además de los destinos públicos y la información, sin duplicar estados de selección ni perder acceso al perfil

### Requirement: Destinos no construidos
Reportar, Mis reportes, Mapa, Avisos y Alertas son destinos operativos según sus capacidades; Mapa sigue `movil/mapa-publico` y Avisos y Alertas siguen `movil/avisos-alertas`. Un destino futuro MUST indicar que aún no está disponible con texto e icono, sin datos de ejemplo ni solicitudes de permiso.

#### Scenario: Destino pendiente
- **WHEN** el usuario abre un destino futuro sin capacidad implementada
- **THEN** ve un estado «aún no disponible» comprensible, sin datos simulados ni solicitudes de permiso

#### Scenario: Alertas operativa
- **WHEN** el ciudadano con sesión abre Alertas
- **THEN** ve sus preferencias guardadas sin que se pida ningún permiso al abrir

#### Scenario: Mapa operativo
- **WHEN** el usuario abre Mapa desde la barra inferior
- **THEN** ve el mapa público de publicaciones vigentes sin solicitud de permisos

#### Scenario: Reportar desde la barra
- **WHEN** el usuario abre Reportar desde la navegación inferior
- **THEN** ve el formulario de reporte operativo, con o sin sesión, sin solicitar permisos hasta que pulse «Usar mi ubicación»
