# Spec Delta

## ADDED Requirements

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
