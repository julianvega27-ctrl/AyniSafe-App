# Spec Delta

## ADDED Requirements

### Requirement: Accesos rápidos de Inicio fieles al estado
Los accesos rápidos de Inicio MUST describir la función de su destino y MUST NOT declarar «Aún no disponible» un destino operativo.

#### Scenario: Accesos rápidos a destinos operativos
- **WHEN** se abre Inicio con o sin sesión
- **THEN** los accesos a Mapa y Alertas describen su función sin «Aún no disponible» y, al activarlos, abren su destino

## MODIFIED Requirements

### Requirement: Perfil y páginas informativas
Desde la cabecera, la app MUST abrir el perfil con datos personales (nombre editable, correo de solo lectura, teléfono y autorización de compartirlo), preferencias con un acceso a Alertas, privacidad, «Acerca de AyniSafe», desarrolladores y «Cerrar sesión». Las páginas informativas MUST usar el contenido público y reflejar la aprobación de cada sección.

#### Scenario: Contenido del perfil
- **WHEN** el ciudadano abre el perfil
- **THEN** ve sus datos, el correo sin control de edición, el acceso a Alertas en Preferencias sin el aviso «Aún no disponible» y los accesos a las páginas informativas y al cierre de sesión

#### Scenario: Preferencias desde el perfil
- **WHEN** el ciudadano activa el acceso a Alertas desde Preferencias
- **THEN** se cierra el perfil y se abre el destino Alertas con sus preferencias guardadas, sin solicitar permisos

#### Scenario: Desarrolladores y acerca de
- **WHEN** abre «Desarrolladores» o «Acerca de AyniSafe»
- **THEN** ve el contenido publicado o el aviso de que no está disponible, sin textos inventados

#### Scenario: Edición con errores
- **WHEN** el servidor rechaza el nombre o el teléfono, o no hay conexión
- **THEN** el error aparece junto al campo o en un mensaje con texto e icono, el formulario conserva lo escrito y no se afirma que se guardó

### Requirement: Navegación pública sin cuenta
Sin cuenta, la app MUST ofrecer Inicio público, barra Inicio/Reportar/Mapa/Contactos y Drawer con destinos públicos, «Consultar con código» e ingreso a cuenta. Perfil e historial propio MUST requerir sesión válida. El arranque MUST resolver la restauración antes de mostrar datos privados y distinguir error de servicio de ausencia de sesión. El envío y la consulta con código del invitado MUST estar disponibles sin crear una sesión.

#### Scenario: Primera apertura sin sesión guardada
- **WHEN** se abre la app sin sesión
- **THEN** muestra Inicio público con acceso a cuenta, Reportar y Consultar con código operativos, contenido público aprobado, Mapa operativo y Alertas con el aviso de que requiere una cuenta, sin declararla pendiente

#### Scenario: Acceso a cuenta desde la navegación pública
- **WHEN** una persona sin cuenta abre el control de cuenta o solicita un destino privado
- **THEN** puede ir al acceso y registro vigentes, sin consultas de perfil ni historial privado y sin crear una sesión ficticia de invitado

#### Scenario: Contactos sin sesión
- **WHEN** se abre Contactos sin cuenta
- **THEN** se consulta el contenido público, se muestran solo contactos aprobados o su ausencia y no se solicita autenticación para leerlos

#### Scenario: Error durante restauración
- **WHEN** la comprobación de una sesión guardada falla por red o servicio
- **THEN** se ofrece reintentar sin dar por válida la sesión ni exponer datos privados, conservando accesos públicos que no dependen de ella

#### Scenario: Reporte de invitado
- **WHEN** una persona sin cuenta abre Reportar
- **THEN** puede completar y enviar el reporte como invitado sin iniciar sesión
