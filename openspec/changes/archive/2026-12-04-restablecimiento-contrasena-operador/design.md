# Design

## Context

Identidad ya tiene tokens de un solo uso (`tokens_cuenta`), cola de correos (`envios_correo`), consumo atómico que revoca sesiones y auditoría de organización. El reenvío de invitación (`ReenviarInvitacionUseCase`) es el patrón a seguir. La solicitud pública `/auth/recuperaciones` solo encola para ciudadanos activos.

## Goals / Non-Goals

**Goals:** dar salida al operador activo sin abrir rutas públicas institucionales y sin que el administrador conozca la contraseña.

**Non-Goals:** recuperación autoservicio en la web, restablecer administradores, cambios en móvil.

## Decisions

1. **Reutilizar el propósito `recuperacion`** (token de 30 min, envío reintentable 15 min). El consumo y el procesador de envíos admiten ciudadano u operador activos. La separación se mantiene en el origen: la ruta pública sigue encolando solo ciudadanos; a un operador solo le encola la ruta de administrador. Alternativa descartada: un propósito nuevo, que exige migrar el enum y duplicar consulta, consumo y rutas sin cambiar ninguna garantía.
2. **Ruta** `POST /administrador/organizacion/operadores/{id}/restablecimiento` con `{ "motivo" }`: 202 `{"estado":"restablecimiento_encolado"}`; 400 motivo inválido o campos de más; 404 operador inexistente; 409 `RESTABLECIMIENTO_NO_APLICABLE` si no está activo. Exige sesión de administrador y `Origin`, como las demás mutaciones.
3. **Una transacción**: bloquear al operador, invalidar sus tokens de recuperación sin usar, encolar el envío y auditar. El token se genera al enviar. Si ya hay un envío en cola no se duplica; ese envío generará el enlace.
4. **Consumo** por la ruta existente `POST /auth/contrasena/restablecer`, con su límite por IP. Invalida los demás tokens de la cuenta y revoca todas las sesiones (ya implementado).
5. **Correo**: para un operador, enlace `WEB_PUBLIC_URL/restablecer#t=<token>`, que dice que un administrador lo envió y no incluye el motivo.
6. **Motivo**: columna `motivo` nula en `historial_organizacion`, obligatoria por CHECK para la acción nueva `restablecimiento_enviado` y ausente en las demás. Misma regla de longitud que la gestión de cuentas. La vista del historial lo devuelve solo en esa acción.
7. **Web**: `/restablecer` comparte la lógica de `/activar` (token en el fragmento, solo en memoria) mediante un componente común con textos por propósito. La acción del panel usa `DialogoMotivo`. Sin estilos nuevos.

## Risks / Trade-offs

- El enlace vale 30 minutos: si vence, el administrador envía otro.
- Quien controle el correo del operador puede usar el enlace; solo existe cuando un administrador lo pidió y vence pronto. El administrador debe confirmar la identidad por un canal conocido antes de enviarlo.
- Sin correo operativo no hay restablecimiento; no declararlo disponible en producción hasta verificar el envío desde Render.
- Un operador bloqueado por intentos fallidos sigue sujeto a esa espera tras cambiar la contraseña.

## Migration Plan

Migración aditiva (columna y CHECK de acciones ampliado). Aplicarla también a `ayni_safe_dev` antes de la prueba manual. Desplegar API antes que web. Revertir el código no requiere revertir la migración.
