## ADDED Requirements

### Requirement: Restablecimiento de contraseña en la web
La web MUST ofrecer `/restablecer` para el enlace que envía un administrador: leer el token del fragmento, quitarlo de la barra de direcciones y del historial, consultar su estado y permitir elegir una contraseña de 15 a 128 caracteres. Tras el éxito MUST llevar a `/acceso` sin iniciar sesión. Un enlace usado, vencido, inválido o de otro propósito MUST explicarse sin pedir contraseña e indicar que se pida uno nuevo a un administrador. El token y la contraseña MUST NOT guardarse fuera de la memoria del formulario.

#### Scenario: Restablecimiento correcto
- **WHEN** un operador abre su enlace y elige una contraseña válida
- **THEN** se informa que la contraseña cambió y que sus sesiones se cerraron, y se le lleva a `/acceso`

#### Scenario: Enlace vencido
- **WHEN** abre un enlace vencido
- **THEN** se informa que venció y que debe pedir otro a un administrador, sin formulario de contraseña

#### Scenario: Token fuera de la URL
- **WHEN** la página carga el token
- **THEN** el fragmento desaparece de la dirección visible y del historial

## MODIFIED Requirements

### Requirement: Cambios de organización en el Historial
Para el administrador, el Historial MUST añadir la sección «Cambios de organización» con lo que devuelve `GET /administrador/organizacion/historial`: acción, sede u operador, campos cambiados, quién actuó y cuándo, y el motivo cuando la entrada lo tenga. MUST tener su propio periodo, línea de tiempo, paginación y estados de carga, error con reintento, periodo inválido y vacío, con los componentes del panel y sin estilos nuevos. El aviso de alcance MUST dejar de declarar la auditoría de organización como pendiente. El operador MUST NOT ver esta sección.

#### Scenario: Cambios de organización
- **WHEN** el administrador abre Historial
- **THEN** ve la sección «Cambios de organización» con sus entradas y ya no ve el aviso de auditoría pendiente

#### Scenario: Operador sin la sección
- **WHEN** el operador abre Historial
- **THEN** no ve «Cambios de organización»

### Requirement: Ayudas de acceso y activación
La pantalla de acceso MUST mover el foco al primer campo con error, expresar la espera por demasiados intentos en lenguaje claro y explicar que las cuentas se crean por invitación y que no hay recuperación pública: quien olvidó su contraseña debe pedir a un administrador que le envíe un enlace para restablecerla. La pantalla de activación MUST mostrar la política de contraseña antes de enviar y, ante un enlace vencido, indicar que debe pedirse una invitación nueva a un administrador. Estas ayudas MUST NOT cambiar las reglas vigentes de acceso y activación (sin guardar secretos, sin diferenciar la causa de credenciales incorrectas).

#### Scenario: Error de campo
- **WHEN** se envía el formulario de acceso con el correo vacío
- **THEN** el campo muestra su error y recibe el foco

#### Scenario: Activación con enlace vencido
- **WHEN** se abre un enlace de activación vencido
- **THEN** se informa que venció y se indica que debe pedirse una invitación nueva a un administrador
