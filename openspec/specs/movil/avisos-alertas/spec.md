# movil/avisos-alertas Specification

## Purpose

Pantallas Avisos y Alertas de la app ciudadana: contador, lectura de avisos, preferencias, ubicación compartida por acción expresa y push opcional (RF18, RF19, RF50).

## Requirements

### Requirement: Pantalla Avisos
Con sesión ciudadana, el Drawer MUST ofrecer «Avisos» con el número de no leídos (texto, no solo color). La app MUST consultar el contador al abrirse, al volver a primer plano y al entrar en la pantalla, sin sondeo en segundo plano. La pantalla MUST:
- listar los avisos con título, mensaje y antigüedad, distinguiendo los no leídos;
- marcar como leído al abrir;
- llevar el aviso de autor al detalle de Mis reportes;
- llevar el preventivo al mapa público filtrado por su distrito;
- ofrecer «Marcar todos como leídos».

MUST mostrar los estados vacío y de error con reintento, sin avisos de ejemplo.

#### Scenario: Abrir aviso de autor
- **WHEN** el ciudadano toca un aviso de cambio de estado
- **THEN** el aviso queda leído, el contador baja y se abre el detalle de su reporte

#### Scenario: Abrir aviso preventivo
- **WHEN** toca un aviso preventivo
- **THEN** se abre el mapa público con el filtro de su distrito

#### Scenario: Sin conexión
- **WHEN** la consulta falla
- **THEN** ve un error con «Reintentar» y el contador no muestra un valor inventado

### Requirement: Pantalla Alertas
Con sesión ciudadana, «Alertas» MUST mostrar y guardar las preferencias:
- interruptor general;
- distritos;
- categorías;
- cercanía;
- seguimiento de mis reportes.

Con la cercanía activada MUST ofrecer «Compartir mi ubicación para alertas»:
- pide el permiso solo al pulsarlo y envía una única lectura;
- informa cuándo se actualizó y cuándo vence;
- incluye «Borrar».

Si la cercanía está activa y la ubicación venció, MUST sugerir actualizarla al abrir la pantalla, sin hacerlo sola. Rechazar el permiso de ubicación o de notificaciones MUST NOT impedir reportar ni consultar avisos. Sin sesión, Alertas MUST explicar que requiere cuenta.

#### Scenario: Compartir ubicación
- **WHEN** el ciudadano activa la cercanía y pulsa «Compartir mi ubicación para alertas»
- **THEN** la app pide el permiso, envía una sola lectura y muestra «Actualizada hace un momento · vence en 24 h»

#### Scenario: Permiso denegado
- **WHEN** deniega el permiso de ubicación
- **THEN** ve una explicación y sus distritos siguen activos

#### Scenario: Invitado
- **WHEN** abre Alertas sin sesión
- **THEN** ve que las alertas requieren cuenta y el acceso a iniciar sesión, sin solicitar permisos

### Requirement: Push en la app
Si la app se compila con la configuración de Firebase (`--dart-define`), tras iniciar sesión MUST pedir el permiso de notificaciones una vez, registrar el token en `POST /dispositivos` y retirarlo al cerrar sesión. Una notificación recibida MUST refrescar el contador y, al tocarla, abrir Avisos. Los avisos repetidos con el mismo `avisoId` MUST mostrarse una vez. Sin esa configuración, la app MUST funcionar sin push.

#### Scenario: Compilación sin Firebase
- **WHEN** la app se compila sin las variables de Firebase
- **THEN** no pide permiso de notificaciones y los avisos se consultan en la pantalla
