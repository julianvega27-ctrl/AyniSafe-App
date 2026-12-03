# Proposal

## Why

El push está implementado detrás de un puerto (`ProveedorPush`, adaptador FCM) y probado solo con un proveedor doble; nunca se entregó una notificación con Firebase Cloud Messaging real. La exposición del Sprint 2 declaró esa limitación y el responsable aplazó la validación (01/12/2026). Antes de desplegar hay que comprobar que el adaptador funciona con credenciales reales, en Android y en Render, y que su fallo no afecta a la API.

## What Changes

- **Configuración real de FCM:** proyecto Firebase con la app Android `pe.edu.unsch.ayni_safe`, los cuatro `--dart-define` de la app (`FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_SENDER_ID`, `FIREBASE_PROJECT_ID`) y, en la API, `FCM_PROJECT_ID` con `GOOGLE_APPLICATION_CREDENTIALS` apuntando a un archivo secreto fuera del repositorio.
- **Arranque tolerante:** credenciales ausentes, ilegibles o de otro proyecto no impiden iniciar la API; el push queda deshabilitado, se registra el motivo sin secretos y los avisos siguen disponibles en la app y el panel.
- **Documentación de despliegue:** pasos para Render (Secret File) y para pruebas locales en el mismo Wi-Fi, en `apps/api/README.md`.
- **Validación con evidencia honesta:** prueba manual en un dispositivo Android real (token registrado, push recibido con la app en segundo plano y cerrada, token inválido borrado, sin proveedor) y registro de lo verificado y de lo no verificado en `docs/validacion/validacion-push-real.md`.
- Sin cambios en el contenido del push: título, mensaje y solo `avisoId` y `tipo`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `alertas/push`: configuración del proveedor en el despliegue, fallo de autenticación y estado verificable de la validación.

## Impact

- API: `apps/api/src/modules/alertas/infraestructura/fcm-push.ts`, `apps/api/src/main.ts`, `apps/api/src/config/entorno.ts` y `apps/api/README.md`.
- Móvil: solo configuración de compilación (`--dart-define`) y, si se detecta un fallo, `apps/mobile/lib/datos/push.dart`.
- Fuera del repositorio: proyecto Firebase y secretos en Render. Dependencia: el responsable crea el proyecto y entrega el archivo de credenciales.
- **No se declarará «push validado»** hasta registrar la prueba con FCM real; hasta entonces el estado es «probado con proveedor doble».
