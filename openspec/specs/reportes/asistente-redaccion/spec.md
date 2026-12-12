# reportes/asistente-redaccion Specification

## Purpose

Sugerir al ciudadano con cuenta una categoría del catálogo y una descripción ordenada a partir de un texto libre, mediante un proveedor de IA externo. La sugerencia es una propuesta que el ciudadano revisa: nunca registra un incidente ni promete ayuda.

## Requirements

### Requirement: Solo ciudadanos con cuenta
La API MUST atender la solicitud de sugerencia solo con una sesión ciudadana válida. Sin sesión MUST responder 401. Con una cuenta institucional MUST responder 403. En ningún caso MUST llamar al proveedor.

#### Scenario: Invitado
- **WHEN** se solicita una sugerencia sin sesión
- **THEN** se responde 401 y no se contacta al proveedor

#### Scenario: Cuenta institucional
- **WHEN** un operador o un administrador solicita una sugerencia
- **THEN** se responde 403 y no se contacta al proveedor

### Requirement: Texto libre como única entrada
El cuerpo MUST contener solo el campo `texto`, de 5 a 1500 caracteres sin contar los espacios de los extremos. Un campo adicional o un texto fuera de ese rango MUST responder 400 sin llamar al proveedor.

#### Scenario: Campo adicional
- **WHEN** el cuerpo incluye ubicación, teléfono, categoría o cualquier campo distinto de `texto`
- **THEN** se responde 400 y no se contacta al proveedor

#### Scenario: Texto demasiado corto
- **WHEN** el texto tiene menos de 5 caracteres útiles
- **THEN** se responde 400 indicando el campo

### Requirement: Datos enviados al proveedor
Al proveedor MUST llegar solo el texto libre, las instrucciones fijas del sistema y la lista de categorías activas (identificador y nombre). MUST NOT llegar ubicación, teléfono, correo, nombre, identificador de cuenta, fotos, dirección de red ni cabeceras del cliente.

#### Scenario: Contenido de la petición al proveedor
- **WHEN** un ciudadano con perfil completo y teléfono autorizado solicita una sugerencia
- **THEN** la petición al proveedor contiene su texto y el catálogo, y ningún dato de su cuenta o dispositivo

### Requirement: Salida validada contra el catálogo y los límites
La respuesta del proveedor MUST validarse contra un esquema. La categoría MUST ser una de las activas en ese momento. La descripción MUST tener de 5 a 1000 caracteres. La indicación de peligro inmediato MUST ser booleana. Si algo no cumple, la API MUST responder 200 sin sugerencia.

#### Scenario: Categoría inexistente o inactiva
- **WHEN** el proveedor propone una categoría que no existe o está inactiva
- **THEN** se responde 200 con `sugerencia: null`

#### Scenario: Descripción fuera de límites
- **WHEN** el proveedor devuelve una descripción vacía o de más de 1000 caracteres
- **THEN** se responde 200 con `sugerencia: null`

#### Scenario: Respuesta que no es JSON válido
- **WHEN** el proveedor devuelve texto que no cumple el esquema
- **THEN** se responde 200 con `sugerencia: null`

#### Scenario: Sugerencia válida
- **WHEN** el proveedor devuelve una categoría activa, una descripción de 5 a 1000 caracteres y la indicación booleana
- **THEN** se responde 200 con `sugerencia` que contiene `categoriaId`, `descripcion` y `peligroInmediato`

### Requirement: Sin mensajes libres del modelo
La respuesta de la API MUST contener solo la categoría, la descripción y la indicación de peligro inmediato. MUST NOT incluir mensajes, saludos ni explicaciones redactados por el modelo. Los textos que ve el ciudadano los fija la app.

#### Scenario: Modelo que agrega un mensaje
- **WHEN** el proveedor devuelve, además de los campos del esquema, un texto como «Ya avisé a la policía»
- **THEN** la respuesta de la API no lo incluye, o responde `sugerencia: null` si el esquema no se cumple

### Requirement: Espera máxima
La API MUST abandonar la llamada al proveedor a los 8 segundos, valor configurable. Al vencer el plazo MUST responder 503 con el código `ASISTENTE_NO_DISPONIBLE`.

#### Scenario: Proveedor lento
- **WHEN** el proveedor no responde en 8 segundos
- **THEN** la API responde 503 `ASISTENTE_NO_DISPONIBLE` sin esperar más

### Requirement: Asistente desactivado sin clave
Si la API no tiene la clave del proveedor configurada, MUST responder 503 con el código `ASISTENTE_DESACTIVADO` a toda solicitud autenticada, sin intentar ninguna llamada. El arranque de la API MUST NOT fallar por la falta de clave.

#### Scenario: Despliegue sin clave
- **WHEN** la API arranca sin la clave del proveedor y un ciudadano solicita una sugerencia
- **THEN** la API arranca con normalidad y responde 503 `ASISTENTE_DESACTIVADO`

### Requirement: Fallos del proveedor
Un error de red, de autenticación, de cuota o un error interno del proveedor MUST responder 503 `ASISTENTE_NO_DISPONIBLE`. La respuesta MUST NOT incluir el mensaje del proveedor.

#### Scenario: Cuota agotada
- **WHEN** el proveedor rechaza la llamada por cuota agotada
- **THEN** la API responde 503 `ASISTENTE_NO_DISPONIBLE` y el registro de incidentes sigue funcionando

### Requirement: Límite de solicitudes por cuenta
Cada cuenta ciudadana MUST tener un límite de solicitudes de sugerencia en una ventana configurable, con el limitador persistente existente. Valor inicial: 20 por hora. Al superarlo MUST responder 429 con `Retry-After`, sin llamar al proveedor.

#### Scenario: Límite superado
- **WHEN** una cuenta pide la sugerencia número 21 dentro de una hora
- **THEN** se responde 429 con `Retry-After` y no se contacta al proveedor

### Requirement: El texto no se conserva
La API MUST NOT guardar el texto libre ni la descripción sugerida en la base de datos, en caché ni en archivos. Los logs y los errores MUST registrar solo el resultado (sugerencia, sin sugerencia, no disponible, desactivado o límite), la duración y el nombre del error. MUST NOT registrar el texto, la respuesta del modelo ni la cuenta.

#### Scenario: Fallo con texto sensible
- **WHEN** falla una solicitud cuyo texto contiene un nombre y un teléfono
- **THEN** ningún log, tabla ni respuesta de error contiene ese texto ni la salida del modelo

#### Scenario: Solicitud correcta
- **WHEN** se responde una sugerencia válida
- **THEN** la base de datos no tiene filas nuevas con el texto ni con la descripción sugerida

### Requirement: Indicación de peligro inmediato
La sugerencia MUST indicar con `peligroInmediato` si el texto describe un posible riesgo para la vida o la integridad en curso. Esa indicación MUST NOT cambiar la prioridad, el enrutamiento ni los destinatarios del incidente, y no se guarda.

#### Scenario: Texto grave
- **WHEN** el texto describe a una persona inconsciente que sangra en la vía
- **THEN** la sugerencia trae `peligroInmediato: true` y ningún dato del incidente cambia por ello

### Requirement: Contrato documentado de la sugerencia
El endpoint `POST /incidentes/sugerencia` MUST figurar en `openapi.yaml` con sus respuestas 200 (con sugerencia y sin ella), 400, 401, 403, 415, 429 y 503 (ambos códigos). Las pruebas de contrato MUST cubrirlo.

#### Scenario: Validación del contrato
- **WHEN** se ejecutan las pruebas de contrato
- **THEN** cada respuesta del endpoint coincide con su esquema en `openapi.yaml`
