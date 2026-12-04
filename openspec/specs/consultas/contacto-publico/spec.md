# contacto-publico Specification

## Purpose

Recibir mensajes de contacto de visitantes de la web pública y entregarlos por correo al responsable, limitando el abuso y sin conservar sus datos.

## Requirements

### Requirement: Envío de un mensaje de contacto
La API MUST aceptar sin sesión `POST /publico/contacto` con nombre (2–100), correo válido (máx. 254) y mensaje (10–2000), enviar un correo de texto plano al destinatario configurado y responder 202 solo si el envío fue aceptado.

#### Scenario: Mensaje válido
- **WHEN** llega un mensaje válido
- **THEN** se envía un correo con nombre, correo y mensaje al destinatario configurado y se responde 202

#### Scenario: Datos inválidos
- **WHEN** falta un campo, excede su límite, trae campos no admitidos o saltos de línea en nombre o correo
- **THEN** responde 422 indicando los campos y no envía nada

### Requirement: Destinatario fijado por el servidor
El destinatario y el asunto MUST fijarse en el servidor. El visitante MUST NOT poder elegir destinatarios ni cabeceras.

#### Scenario: Intento de redirigir
- **WHEN** la petición incluye un campo `para`
- **THEN** se rechaza con 422

### Requirement: Límites de abuso
La API MUST limitar a 3 mensajes por hora y origen y a 50 por día en total, respondiendo 429 con `Retry-After`. Un campo trampa rellenado MUST recibir 202 sin enviar correo.

#### Scenario: Exceso por origen
- **WHEN** un mismo origen envía un cuarto mensaje en una hora
- **THEN** recibe 429 con `Retry-After` y no se envía

#### Scenario: Envío automatizado
- **WHEN** el campo trampa llega con texto
- **THEN** responde 202 y no se envía correo

### Requirement: Fallo declarado
Sin destinatario configurado o si el envío falla, la API MUST responder 503 con el formato de error vigente.

#### Scenario: Proveedor caído
- **WHEN** el envío de correo falla
- **THEN** responde 503 y no declara el mensaje como recibido

### Requirement: Privacidad del mensaje
La API MUST NOT guardar nombre, correo, mensaje ni IP en claro en la base de datos ni en los registros.

#### Scenario: Revisión de registros
- **WHEN** se procesa o falla un envío
- **THEN** los registros contienen solo el evento y su resultado
