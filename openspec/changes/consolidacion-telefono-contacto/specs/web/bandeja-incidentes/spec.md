# Spec Delta

## ADDED Requirements

### Requirement: Teléfono de contacto en el resumen
El resumen MUST mostrar el bloque «Teléfono de contacto» con la acción «Ver teléfono» solo cuando la API informa que el operador es el responsable de la principal de un incidente abierto y no vinculado. Cada pulsación MUST consultar la API y avisar que la consulta queda registrada. El número MUST NOT guardarse en almacenamiento del navegador ni en la URL, y MUST dejar de mostrarse al salir del resumen.

#### Scenario: Responsable de la principal
- **WHEN** el responsable de la principal de un incidente abierto pulsa «Ver teléfono»
- **THEN** ve el número con la modalidad (invitado o cuenta) y el aviso de que la consulta quedó registrada

#### Scenario: Teléfono no compartido
- **WHEN** la API responde que el autor con cuenta no compartió su teléfono
- **THEN** el bloque indica que el informante no autorizó compartirlo, sin número

#### Scenario: Otros operadores
- **WHEN** abre el resumen un operador de apoyo, otro operador de la principal, o el incidente está cerrado o vinculado
- **THEN** no se muestra la acción «Ver teléfono» ni se consulta el contacto

#### Scenario: Rechazo o fallo
- **WHEN** la consulta responde 403, 404 o 503
- **THEN** el bloque muestra un mensaje con texto e icono, sin número y sin ocultar el resto del resumen

### Requirement: Accesibilidad del teléfono de contacto
La acción MUST ser un botón alcanzable con teclado, de al menos 48 de alto. El resultado MUST anunciarse en una región de estado y MUST reutilizar los componentes y tokens de DESIGN.md sin estilos locales nuevos.

#### Scenario: Con teclado
- **WHEN** el responsable activa «Ver teléfono» con Enter
- **THEN** el número o el mensaje se anuncian en la región de estado sin mover el foco fuera del bloque
