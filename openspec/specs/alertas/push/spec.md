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
