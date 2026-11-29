# Spec Delta

## ADDED Requirements

### Requirement: Teléfono del informante en los datos del incidente
Los datos principales del resumen MUST incluir la fila «Teléfono del informante» solo cuando la API informa que el operador es el responsable de la principal de un incidente abierto y no vinculado. El número MUST aparecer enmascarado, con un control solo de icono (ojo abierto o tachado) como el de una contraseña. Mostrar MUST consultar la API (consulta auditada); ocultar MUST descartar el número. MUST NOT guardarlo en el navegador ni en la URL.

#### Scenario: Responsable de la principal
- **WHEN** el responsable de la principal de un incidente abierto pulsa «Mostrar» en la fila
- **THEN** ve el número con la modalidad (invitado o cuenta) y la indicación de que la consulta quedó registrada, dentro de los datos del incidente

#### Scenario: Control fijo
- **WHEN** el valor cambia entre enmascarado, número visible y aviso
- **THEN** el control conserva su posición y su tamaño en la fila

#### Scenario: Ocultar y volver a mostrar
- **WHEN** pulsa «Ocultar» y luego «Mostrar» de nuevo
- **THEN** el número se enmascara y se descarta, y volver a mostrarlo hace una nueva consulta

#### Scenario: Teléfono no compartido
- **WHEN** la API responde que el autor con cuenta no compartió su teléfono
- **THEN** la fila indica que no autorizó compartirlo, sin número

#### Scenario: Otros operadores
- **WHEN** abre el resumen un operador de apoyo, otro operador de la principal, o el incidente está cerrado o vinculado
- **THEN** la fila no aparece y no se consulta el contacto

#### Scenario: Rechazo o fallo
- **WHEN** la consulta responde 403, 404 o 503
- **THEN** la fila muestra un mensaje con texto e icono, sin número y sin ocultar el resto del resumen

### Requirement: Accesibilidad del teléfono del informante
El control MUST ser un botón solo de icono, con nombre accesible «Mostrar/Ocultar teléfono del informante», alcanzable con teclado, con área de al menos 48 × 48 y `aria-pressed`. El resultado MUST anunciarse en una región de estado. MUST reutilizar los componentes y tokens de DESIGN.md sin colores, radios ni tipografías locales.

#### Scenario: Con teclado
- **WHEN** el responsable activa «Mostrar» con Enter
- **THEN** el número se anuncia en la región de estado y el foco permanece en el control, que pasa a «Ocultar teléfono del informante»
