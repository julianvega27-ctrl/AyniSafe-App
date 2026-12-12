# Spec Delta

## ADDED Requirements

### Requirement: Logo propio en las pantallas de acceso
Todas las pantallas de acceso de la app (inicio de sesión, registro, recuperar contraseña y nueva contraseña) MUST mostrar el símbolo propio de AyniSafe con «AyniSafe» escrito como texto a su lado, sobre el título de la pantalla, desde un único componente compartido. El símbolo MUST ser decorativo para el lector de pantalla. MUST NOT añadirse fondos, ondas ni variantes de color por pantalla.

#### Scenario: Pantallas de acceso
- **WHEN** se abre cualquiera de las cuatro pantallas de acceso
- **THEN** muestra el símbolo y «AyniSafe» sobre el título, con la misma composición

#### Scenario: Pantalla estrecha y texto ampliado
- **WHEN** se abre una pantalla de acceso en un teléfono estrecho con texto al 200 %
- **THEN** el símbolo y el nombre no recortan el título ni los campos

### Requirement: Iconos por servicio y por estado con la paleta existente
Los iconos de servicio de los contactos y los estados de los reportes MUST usar solo colores ya definidos en DESIGN.md y MUST acompañarse siempre de texto. Los iconos de servicio MUST decidirse por palabras clave del nombre de la institución (policía, bomberos, atención médica, defensa civil) y usar un icono de teléfono si ninguna coincide. MUST ser iconos genéricos, nunca logos oficiales. El rojo de error MUST NOT representar un estado de reporte. El rol «icono por servicio» y los colores de estado MUST registrarse en DESIGN.md antes de implementarse, y su contraste MUST verificarse.

#### Scenario: Servicio sin coincidencia
- **WHEN** el nombre de la institución no contiene ninguna palabra clave
- **THEN** la tarjeta muestra el icono de teléfono

#### Scenario: Estado de reporte
- **WHEN** un reporte está en atención
- **THEN** su etiqueta usa el icono y el texto del estado con un tono de la paleta distinto del rojo de error

### Requirement: Registro previo de lo que excede los ajustes del Sprint 2
Lo que excede la sección «Ajustes de UI/UX del Sprint 2» de DESIGN.md (formulario de reporte en dos pasos, burbuja del asistente, iconos por servicio y por estado, contenido versión 9 y el banner con paisaje) MUST registrarse en DESIGN.md y, para flujos, en `docs/05-diseno-ui/guia-ui.md` antes de implementarse. El registro MUST distinguir lo acordado de lo implementado y verificado. Las capturas de referencia MUST NOT presentarse como evidencia de implementación.

#### Scenario: Antes de implementar
- **WHEN** se va a implementar un ajuste que excede la sección vigente
- **THEN** su registro en DESIGN.md existe y nombra el ajuste, su alcance y lo que queda fuera

#### Scenario: Declaración final
- **WHEN** se cierra el cambio
- **THEN** el informe declara qué se implementó, qué se verificó en dispositivo y qué quedó sin verificar
