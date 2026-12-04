# Proposal

## Why

Un operador activo que olvida su contraseña no tiene forma de recuperarla: la recuperación pública es solo ciudadana, el reenvío de invitación solo aplica a cuentas pendientes y suspender y reactivar conserva la contraseña. La pantalla de acceso le indica que acuda a un administrador, pero este no tiene ninguna acción para ayudarle.

## What Changes

- El administrador autenticado puede enviar a un **operador activo** un enlace de un solo uso para restablecer su contraseña, indicando un motivo de 10 a 500 caracteres.
- El administrador nunca ve ni escribe la contraseña ni el enlace. La contraseña vigente y las sesiones abiertas siguen valiendo hasta que se use el enlace.
- El operador elige la contraseña nueva en una página web (`/restablecer`); al hacerlo se cierran todas sus sesiones y no se inicia sesión.
- Suspender un operador invalida también sus enlaces de restablecimiento sin usar.
- El envío queda en la auditoría de organización con su motivo, visible solo para el administrador.
- La pantalla de acceso explica que el administrador puede enviar ese enlace.

Fuera de alcance: recuperación pública para cuentas institucionales, restablecimiento de administradores (sigue `admin:reiniciar` por terminal), cambios en la recuperación ciudadana y en la app móvil, y verificar el envío de correo en producción.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `identidad/organizacion-institucional`: nuevo restablecimiento iniciado por el administrador; la suspensión invalida esos enlaces; la auditoría registra la acción y su motivo.
- `identidad/recuperacion-activacion-cuenta`: el cambio de contraseña por enlace de recuperación admite también a un operador activo cuyo enlace pidió un administrador.
- `web/administracion-organizacion`: la sección «Operadores» ofrece la acción para operadores activos.
- `web/panel-institucional`: página `/restablecer`, texto de ayuda del acceso y motivo en «Cambios de organización».

## Impact

- API (`apps/api`): módulo Identidad (organización, tokens de cuenta, cola y redacción de correo), una ruta nueva, `openapi.yaml` y una migración sobre `historial_organizacion`.
- Web (`apps/web`): sección de organización, página nueva, historial, pantalla de acceso y cliente de API.
- Operación: depende del envío de correo, no verificado todavía desde Render.
- Sin dependencias nuevas.
