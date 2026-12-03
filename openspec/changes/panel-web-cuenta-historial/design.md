# Design

## Context

Existen `POST /auth/institucional/sesiones`, `GET` y `DELETE /auth/institucional/sesion` (cookie de sesión, mismo origen) y los tokens de cuenta con propósitos de recuperación y activación (huella unidireccional, un solo uso, vencimiento). `GET/PATCH /perfil` pertenecen al ciudadano y no sirven a cuentas institucionales. El correo (`correoNormalizado`) es la identidad única. Las cuentas institucionales se activan por invitación, así que su dueño ya demostró controlar el correo. La web usa `MarcoInstitucional` con `MenuCuenta`; el Historial consume `GET /panel/historial`. DESIGN.md autoriza solo ajustes de distribución, jerarquía y errores como tarjeta.

## Goals / Non-Goals

**Goals:**
- Perfil institucional con cambio de contraseña y de correo verificado.
- Reutilizar tokens, correo y límites de intentos existentes.
- Historial y acceso más claros sin alterar privacidad ni estilo.

**Non-Goals:**
- Inicio de sesión sin contraseña, segundo factor, recuperación pública de cuentas institucionales.
- Verificación de correo del ciudadano.
- Exportar el historial, nuevos datos en el historial o nuevos roles.
- Cambios de paleta, fuentes, radios o navegación.

## Decisions

1. **Correo verificado como dato de la cuenta.** Columna `correo_verificado_en` (nula = no verificado), rellenada para cuentas institucionales activas con su fecha de activación. Alternativa descartada: marcar verificadas a todas sin fecha, porque no deja evidencia.
2. **Cambio de correo en dos pasos.** `POST` de solicitud con la contraseña actual crea un token de propósito `cambio_correo` asociado al correo nuevo (tabla de cambios pendientes con el correo normalizado; un pendiente por usuario) y envía el enlace **solo al correo nuevo**. La confirmación aplica el cambio, marca verificado, invalida el token y registra el evento. Hasta entonces el correo vigente no cambia. Un aviso informativo se envía al correo anterior. Alternativa descartada: cambiar de inmediato y verificar después, porque permitiría perder el acceso con un correo erróneo.
3. **Respuesta uniforme.** Solicitar un correo ya usado devuelve el mismo 202 que uno libre y no envía correo (sin enumeración de cuentas); la colisión se resuelve de forma segura al confirmar con la restricción única.
4. **Cambio de contraseña autenticado.** Exige la contraseña actual, aplica la política existente, revoca las demás sesiones de la cuenta y conserva la actual. Reutiliza la limitación de intentos institucional.
5. **Perfil con ruta propia** `/panel/perfil` para ambos roles, enlazado desde el menú de cuenta (que sigue mostrando solo datos autorizados). La ruta como experiencia no sustituye el control de la API.
6. **Acceso y activación:** mismos componentes (`Campo`, `Mensaje`, `Boton`); los errores de formulario siguen en línea; los errores de acciones del panel (por ejemplo, cambio de contraseña rechazado) siguen la regla «errores como tarjeta» solo si no ocurren dentro de un diálogo.
7. **Historial:** los atajos de período calculan `desde` y `hasta` en el cliente y respetan el máximo de 31 días; la agrupación por día se hace en el cliente con la zona horaria del navegador. No se cambian los filtros ni los campos del contrato; si algún contrato debe ampliarse se declara en la especificación.

## Risks / Trade-offs

- Enviar el enlace al correo nuevo depende del adaptador de correo: un fallo de envío deja el cambio pendiente; se informa y se permite solicitarlo de nuevo con el límite de frecuencia.
- La revocación de sesiones al cambiar la contraseña cierra otras pestañas del propio usuario: es el comportamiento esperado y se avisa.
- Una migración que rellena `correo_verificado_en` toca todas las cuentas institucionales; se prueba sobre una copia.
- Las mejoras del Historial son de presentación: mejoran la lectura, pero la evidencia es renderizada (390 px, 200 % de texto, teclado), no una prueba automática de calidad visual.
