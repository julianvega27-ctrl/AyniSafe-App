# Spec Delta

## ADDED Requirements

### Requirement: Perfil institucional en la web
La web MUST ofrecer `/panel/perfil` a operadores y administradores, enlazado desde el menú de cuenta, con: nombre, correo y su estado de verificación, rol, institución y sede; edición del nombre; cambio de contraseña (actual, nueva, confirmación); y cambio de correo con la contraseña actual. Tras pedir el cambio de correo MUST informar que se envió un enlace a la dirección nueva y que el correo vigente no cambia hasta confirmarlo. Los errores de campo MUST mostrarse en línea y los de una acción rechazada, como tarjeta con «Aceptar». La pantalla MUST ser operable con teclado y en 390 px.

#### Scenario: Cambio de nombre
- **WHEN** el usuario guarda un nombre válido
- **THEN** el menú de cuenta muestra el nombre nuevo sin recargar

#### Scenario: Cambio de contraseña rechazado
- **WHEN** la contraseña actual es incorrecta
- **THEN** una tarjeta indica que no se pudo cambiar y no revela más detalle, y el foco vuelve al control que la originó

#### Scenario: Cambio de correo pendiente
- **WHEN** el usuario solicita un correo nuevo
- **THEN** ve que hay un cambio pendiente, el correo vigente sigue visible y puede volver a solicitarlo

### Requirement: Confirmación del correo en la web
La web MUST ofrecer una pantalla para confirmar el enlace de cambio de correo, que MUST mostrar los estados de enlace válido, vencido o ya usado, confirmación en curso y confirmación correcta o fallida, sin mostrar el token en la interfaz.

#### Scenario: Enlace vencido
- **WHEN** se abre un enlace vencido
- **THEN** se informa que venció y se indica cómo pedir otro desde el perfil

### Requirement: Ayudas de acceso y activación
La pantalla de acceso MUST mover el foco al primer campo con error, expresar la espera por demasiados intentos en lenguaje claro y explicar que las cuentas se crean por invitación y que no hay recuperación pública. La pantalla de activación MUST mostrar la política de contraseña antes de enviar y, ante un enlace vencido, indicar que debe pedirse una invitación nueva a un administrador. Estas ayudas MUST NOT cambiar las reglas vigentes de acceso y activación (sin guardar secretos, sin diferenciar la causa de credenciales incorrectas).

#### Scenario: Error de campo
- **WHEN** se envía el formulario de acceso con el correo vacío
- **THEN** el campo muestra su error y recibe el foco

#### Scenario: Activación con enlace vencido
- **WHEN** se abre un enlace de activación vencido
- **THEN** se informa que venció y se indica que debe pedirse una invitación nueva a un administrador

## MODIFIED Requirements

### Requirement: Inicio e Historial del panel
El Inicio del operador y el del administrador MUST mostrar las cifras de `GET /panel/resumen` con la composición del Dashboard del origen (accesos rápidos, tarjetas de métricas y recientes), indicando período y ámbito. El Historial MUST reproducir la composición de History del origen con filtros de período (con atajos de 24 horas, 7 y 31 días), acción, institución y distrito, un resumen de los filtros activos, línea de tiempo agrupada por día con la hora local y paginación, mostrando solo lo que devuelve `GET /panel/historial`, sin identificadores internos. Ambas vistas MUST mostrar estados de carga, error con reintento y vacío.

#### Scenario: Inicio del operador
- **WHEN** el operador abre Inicio
- **THEN** ve los casos sin tomar, los suyos, los conteos por estado, los cerrados en 7 días y los recientes con enlace a la bandeja

#### Scenario: Historial filtrado
- **WHEN** el administrador filtra por acción «Reasignar»
- **THEN** ve solo esas entradas con la referencia y el tipo de actor, sin identificadores internos

#### Scenario: Atajo de período
- **WHEN** el usuario elige «Últimas 24 horas»
- **THEN** el período se aplica sin exceder los 31 días y el resumen de filtros lo refleja

#### Scenario: Lista en su propia tarjeta
- **WHEN** hay más entradas de las que caben
- **THEN** la lista se desplaza dentro de su tarjeta, operable con teclado, y la página no crece

#### Scenario: Clasificación
- **WHEN** el usuario elige agrupar por distrito, operador o actor, institución o acción (en organización: operador, sede, institución o acción)
- **THEN** las entradas de la página se muestran en grupos con su conteo, sin añadir datos al contrato

#### Scenario: Agrupación por día
- **WHEN** hay entradas de dos días
- **THEN** aparecen en dos grupos con su fecha, del más reciente al más antiguo
