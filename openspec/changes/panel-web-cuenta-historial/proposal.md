# Proposal

## Why

En el panel web institucional el Historial es poco legible (filtros sueltos, línea de tiempo sin agrupar), el acceso es un formulario mínimo y no existe un perfil: el menú de cuenta solo muestra nombre, correo y cierre de sesión. Un operador o administrador no puede ver su propia cuenta, cambiar su contraseña ni cambiar su correo, y el sistema no distingue un correo verificado de uno no verificado. El responsable pidió (01/12/2026) mejorar el Historial de ambos roles, el acceso y el perfil, y añadir verificación del correo electrónico.

## What Changes

- **Verificación de correo institucional.** Las cuentas de operador y administrador tienen un estado «correo verificado». La activación por invitación ya demuestra el control del correo: las cuentas activas existentes se marcan verificadas con su fecha de activación. Un cambio de correo no se aplica hasta que el titular confirma un enlace de un solo uso enviado al correo nuevo.
- **Perfil institucional en el panel** (`/panel/perfil`), para ambos roles: nombre, correo y su estado de verificación, rol, institución y sede, cambio de nombre, cambio de contraseña (con la actual) y cambio de correo con verificación. La API ofrece `GET` y `PATCH` del perfil institucional, cambio de contraseña y solicitud y confirmación de cambio de correo.
- **Acceso y activación mejorados** (solo distribución, jerarquía y mensajes dentro de «Ajustes de UI/UX del Sprint 2»): foco en el primer error, tiempo de espera legible, ayuda sobre cuentas por invitación, indicaciones de contraseña y estado de enlace de activación más claros. La contraseña sigue sin guardarse en el navegador.
- **Historial del administrador y del operador:** atajos de período (últimas 24 h, 7 días, 31 días) y resumen de filtros activos, agrupación de la línea de tiempo por día con instante local, texto legible por acción, paginación con conteo de la página, y mejor presentación en 390 px. No se añaden datos: las reglas de privacidad de `consultas/historial-auditoria` se mantienen.
- **Sin recuperación pública para cuentas institucionales:** se mantiene la regla vigente (202 uniforme sin correo). El cambio de contraseña desde el perfil exige estar autenticado.
- La verificación de correo no se exige a ciudadanos (la regla de `recuperacion-activacion-cuenta` no cambia).

## Capabilities

### New Capabilities

- `identidad/perfil-institucional`: perfil, cambio de contraseña y de correo con verificación para operadores y administradores.

### Modified Capabilities

- `identidad/acceso-institucional`: perfil y verificación del correo en la sesión institucional.
- `web/panel-institucional`: ayudas de acceso y activación, perfil y confirmación de correo en la web, menú de cuenta con enlace al perfil e Historial.

## Impact

- API: módulo de identidad (casos de uso, rutas, puertos), migración Prisma (verificación y correo pendiente, propósito de token), plantillas de correo, OpenAPI, pruebas Jest.
- Web: `Acceso.tsx`, `Activar.tsx`, `MarcoInstitucional.tsx` (menú de cuenta), nueva página de perfil, `HistorialPanel.tsx`, `HistorialOrganizacion.tsx`, `DESIGN.md` (registro de ajustes).
- Dependencias: ninguna nueva. El envío usa el adaptador de correo existente (Gmail API o SMTP).
- Supuestos a confirmar con el responsable: (a) la verificación aplica solo a cuentas institucionales; (b) el cambio de correo no revoca otras sesiones; (c) las mejoras del Historial son las listadas y no incluyen exportación.
