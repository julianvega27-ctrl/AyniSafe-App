# Spec Delta

## MODIFIED Requirements

### Requirement: Pantalla Alertas
Con sesión ciudadana, «Alertas» MUST mostrar y guardar las preferencias:
- interruptor general;
- distritos;
- categorías;
- cercanía;
- seguimiento de mis reportes.

Con la cercanía activada MUST ofrecer compartir la ubicación para alertas:
- sin ubicación vigente, «Compartir mi ubicación para alertas»; con una vigente, «Actualizar mi ubicación»;
- pide el permiso solo al pulsarlo y envía una única lectura;
- informa cuándo se actualizó y cuándo vence;
- incluye la acción de borrarla, rotulada «Borrar ubicación» sin ubicación vigente y «Dejar de compartir» con una vigente, con el mismo efecto.

Si la cercanía está activa y la ubicación venció, MUST sugerir actualizarla al abrir la pantalla, sin hacerlo sola. Rechazar el permiso de ubicación o de notificaciones MUST NOT impedir reportar ni consultar avisos. Sin sesión, Alertas MUST explicar que requiere cuenta.

#### Scenario: Compartir ubicación
- **WHEN** el ciudadano activa la cercanía y pulsa «Compartir mi ubicación para alertas»
- **THEN** la app pide el permiso, envía una sola lectura y muestra «Actualizada hace un momento · vence en 24 h»

#### Scenario: Ubicación vigente
- **WHEN** hay una ubicación vigente
- **THEN** la pantalla ofrece «Actualizar mi ubicación» y «Dejar de compartir», y esta última borra la ubicación como antes

#### Scenario: Permiso denegado
- **WHEN** deniega el permiso de ubicación
- **THEN** ve una explicación y sus distritos siguen activos

#### Scenario: Invitado
- **WHEN** abre Alertas sin sesión
- **THEN** ve que las alertas requieren cuenta y el acceso a iniciar sesión, sin solicitar permisos

## ADDED Requirements

### Requirement: Avisos con filtro y agrupación
«Avisos» MUST mostrar un encabezado con icono, el filtro «Todos (n)» y «Sin leer (n)» con contadores calculados de los avisos cargados, y «Marcar todo como leído» junto al filtro cuando haya avisos sin leer. La lista MUST agruparse en «Hoy» y «Anteriores» según la fecha de creación. Cada tarjeta MUST mostrar un icono de campana, el título, el mensaje, la referencia si la trae, la antigüedad y, si no está leído, un punto y el texto «Sin leer». Los avisos preventivos MUST conservar su icono de advertencia. La tarjeta MUST NOT mostrar estado ni categoría del incidente, porque el aviso no los trae, y el color de la campana MUST NOT depender de un estado.

#### Scenario: Filtrar sin leer
- **WHEN** el ciudadano elige «Sin leer»
- **THEN** la lista muestra solo los avisos no leídos y el contador coincide con ellos

#### Scenario: Agrupación por fecha
- **WHEN** hay avisos de hoy y de días anteriores
- **THEN** los de hoy aparecen bajo «Hoy» y el resto bajo «Anteriores», cada grupo con su encabezado

#### Scenario: Sin leer no depende del color
- **WHEN** un aviso no está leído
- **THEN** muestra el punto y el texto «Sin leer», y el lector de pantalla lo anuncia como sin leer

### Requirement: Alertas en tarjetas con selección rápida
«Alertas» MUST mostrar una franja con «Distritos: n», «Categorías: n» y el estado de la cercanía. «Avisos de mis reportes» y «Recibir alertas preventivas» MUST presentarse en tarjetas con icono, título, descripción vigente e interruptor. Distritos y Categorías MUST estar en tarjetas con icono, fichas con marca de verificación cuando están elegidas y las acciones «Seleccionar todo» y «Limpiar», que solo cambian la selección en pantalla. La cercanía MUST estar en una tarjeta con su interruptor, la franja «Ubicación compartida vigente» con su vencimiento y el radio de 1 km, y la nota de que la ubicación no se actualiza automáticamente. El pie MUST ofrecer «Guardar preferencias» y «Restablecer cambios», que vuelve a las preferencias guardadas sin llamar a la API. La barra de navegación MUST NOT cambiar.

#### Scenario: Seleccionar todo y limpiar
- **WHEN** el ciudadano pulsa «Seleccionar todo» en Categorías y luego «Limpiar»
- **THEN** la selección cambia en pantalla sin llamar a la API y, si guarda con una lista vacía, se aplica la validación vigente

#### Scenario: Restablecer cambios
- **WHEN** cambia varias preferencias sin guardar y pulsa «Restablecer cambios»
- **THEN** la pantalla vuelve a las preferencias guardadas y no se envía nada

#### Scenario: Resumen
- **WHEN** hay 5 distritos y 13 categorías elegidos y la cercanía activa
- **THEN** la franja muestra «Distritos: 5», «Categorías: 13» y la cercanía activada
