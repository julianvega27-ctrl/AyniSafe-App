# alertas/push Specification

## Purpose

Entrega push opcional y recuperable de los avisos mediante FCM, con dispositivos ligados a la sesión y caducidad verificada al entregar (ADR-008, documento 11 §6 y §7).

## Requirements

### Requirement: Dispositivos ligados a la sesión
`POST /dispositivos` MUST registrar el token push del dispositivo del ciudadano autenticado, asociado a la sesión que lo envía; repetirlo MUST NOT duplicar el token. `DELETE /dispositivos` MUST retirar el token indicado del propio usuario. Un token cuya sesión esté revocada o vencida MUST NOT usarse, y la limpieza MUST borrarlo. Un token declarado inválido por el proveedor MUST borrarse.

#### Scenario: Cierre de sesión
- **WHEN** el ciudadano cierra sesión en el dispositivo
- **THEN** su token deja de recibir push aunque el borrado explícito haya fallado

#### Scenario: Token inválido
- **WHEN** FCM responde que el token no está registrado
- **THEN** el token se borra y los demás dispositivos del usuario siguen recibiendo

### Requirement: Entrega push recuperable
Cada aviso creado MUST publicar un evento `AvisoCreado` en la misma transacción que lo crea. El consumidor `alertas.push`, registrado solo si hay un proveedor configurado, MUST:
- enviar título y mensaje del aviso, y como datos solo `avisoId` y `tipo`;
- marcar el resultado en el aviso.

Los fallos transitorios MUST reintentarse con la política del Outbox. MUST omitir el envío si se cumple alguna de estas condiciones:
- el aviso tiene más de 24 h;
- el aviso fue leído;
- es preventivo y su publicación ya no está vigente o el caso se cerró.

Una respuesta incierta puede repetir la entrega; la app MUST deduplicar por `avisoId`. Sin proveedor configurado, los avisos MUST seguir disponibles en la app y en el panel.

#### Scenario: Proveedor no disponible
- **WHEN** FCM falla en tres intentos y luego responde
- **THEN** el push se entrega una vez completado el reintento y el aviso conserva un solo registro

#### Scenario: Suspensión prolongada
- **WHEN** la API reanuda entregas de avisos creados hace más de 24 h
- **THEN** no envía esos push y los marca omitidos

#### Scenario: Sin proveedor
- **WHEN** no hay credenciales FCM configuradas
- **THEN** no se registra el consumidor push, los avisos se consultan en la app y la evidencia registra el push como pendiente

### Requirement: Configuración del proveedor en el despliegue
El proveedor push MUST activarse solo cuando `FCM_PROJECT_ID` y unas credenciales legibles cuyo proyecto coincida estén configurados. Las credenciales MUST leerse de un archivo fuera del repositorio. Si faltan, no se pueden leer o pertenecen a otro proyecto, la API MUST iniciar con el push deshabilitado y MUST registrar un motivo sin rutas completas, tokens ni contenido de credenciales. Los avisos MUST seguir disponibles en la app y en el panel.

#### Scenario: Credenciales ilegibles
- **WHEN** `FCM_PROJECT_ID` está definido pero el archivo de credenciales no existe
- **THEN** la API inicia, no registra el consumidor push y deja constancia de que el push está deshabilitado

#### Scenario: Proyecto distinto
- **WHEN** el proyecto del archivo de credenciales no coincide con `FCM_PROJECT_ID`
- **THEN** el push queda deshabilitado y el motivo no incluye el contenido del archivo

#### Scenario: Configuración válida
- **WHEN** ambas variables son válidas
- **THEN** se registra el consumidor push y el arranque lo indica como activo

### Requirement: Fallo de autenticación del proveedor
Un rechazo de autenticación o permisos del proveedor MUST registrarse sin secretos, MUST dejar el aviso como no entregado sin reintentarlo, porque no es transitorio, y MUST NOT borrar los tokens de los dispositivos.

#### Scenario: Credenciales revocadas
- **WHEN** FCM rechaza las credenciales durante la entrega
- **THEN** el aviso queda marcado como no entregado, los tokens se conservan y el resto de la API sigue operando

### Requirement: Estado verificable de la validación
La documentación de validación MUST distinguir qué se probó con un proveedor doble, qué contra FCM real en local y qué en el despliegue, y MUST NOT declarar «validado» un nivel que no se ejecutó.

#### Scenario: Prueba real no ejecutada
- **WHEN** no existe registro de una entrega contra FCM real
- **THEN** el estado publicado del push es «probado con proveedor doble, sin validar con FCM real»
