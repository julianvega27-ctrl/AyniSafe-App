# Spec Delta

## MODIFIED Requirements

### Requirement: Autorización revocable para compartir el teléfono
La cuenta MUST registrar si el ciudadano autoriza compartir su teléfono, con la fecha de la autorización. La autorización MUST ser falsa por defecto, MUST requerir un teléfono registrado, MUST poder revocarse sin borrar el número, MUST revocarse al borrar el teléfono y MUST revocarse al cambiar el número salvo que la misma solicitud la otorgue de nuevo. Con autorización vigente, solo MUST verlo el responsable de la principal de sus incidentes abiertos; MUST NOT publicarse ni notificarse.

#### Scenario: Otorgar y revocar
- **WHEN** el ciudadano con teléfono registrado activa y luego desactiva la autorización
- **THEN** el perfil refleja cada estado y, tras revocar, el teléfono permanece registrado

#### Scenario: Autorización sin teléfono
- **WHEN** se solicita `compartirTelefono` verdadero sin teléfono registrado ni enviado
- **THEN** la API responde 400 y no registra la autorización

#### Scenario: Borrar o cambiar el teléfono
- **WHEN** el ciudadano borra su teléfono, o lo cambia por otro número sin otorgar la autorización en la misma solicitud
- **THEN** la autorización queda revocada

#### Scenario: Revocación inmediata
- **WHEN** el ciudadano revoca la autorización después de reportar
- **THEN** la siguiente consulta del responsable a su contacto ya no recibe el número

#### Scenario: Aviso honesto
- **WHEN** la app muestra la autorización o el teléfono en el perfil
- **THEN** informa que, si autoriza, solo lo verá el responsable de la institución principal de sus reportes abiertos, que no se publica y que puede revocarlo
