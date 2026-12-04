# Tasks

## 1. Datos y API

- [x] 1.1 Migración: columna `motivo` en `historial_organizacion`, acción `restablecimiento_enviado` y CHECK de motivo; actualizar `schema.prisma`.
- [x] 1.2 Dominio y caso de uso: validar motivo, exigir operador activo, invalidar enlaces, encolar y auditar en una transacción.
- [x] 1.3 Ruta `POST /administrador/organizacion/operadores/{id}/restablecimiento` y composición en Identidad.
- [x] 1.4 Consumo y procesador de envíos: admitir operador activo con propósito `recuperacion`, sin cambiar la solicitud pública.
- [x] 1.5 Correo institucional con enlace `/restablecer` de la web, sin el motivo.
- [x] 1.6 Suspender invalida enlaces de restablecimiento; el historial devuelve `motivo`.
- [x] 1.7 `openapi.yaml` y `README.md` de la API.

## 2. Web

- [x] 2.1 Cliente de API y acción «Restablecer contraseña» con `DialogoMotivo` para operadores activos.
- [x] 2.2 Página `/restablecer` compartiendo la lógica de `/activar`.
- [x] 2.3 Historial (etiqueta y motivo) y texto de ayuda de `/acceso`.

## 3. Verificación

- [x] 3.1 Pruebas Jest de la API para cada escenario (permisos, estados, motivo, repetición, suspensión, consumo, solicitud pública intacta, auditoría, contrato).
- [x] 3.2 Pruebas web de la acción, la página, el historial y el acceso.
- [x] 3.3 Lint, typecheck, pruebas y build; aplicar la migración a `ayni_safe_dev`.
- [x] 3.4 Documentar lo verificado y lo pendiente (prueba manual de extremo a extremo y envío desde Render).

## Resultado de la verificación (03/12/2026, local)

- API: 117 suites; 1848 pruebas pasan y 2 se omiten (corrida completa). Tipos, arquitectura, contrato y build correctos.
- Web: 325 pruebas pasan con `--maxWorkers=4`; con el paralelismo por defecto, 6 pruebas de otras pantallas excedieron el tiempo de espera (distintas entre corridas). Lint, tipos, build y `verificar:dist` correctos.
- `/restablecer` revisada renderizada a 360 px solo en el estado sin código.
- Migración aplicada a `ayni_safe_dev`.
- Prueba manual local (04/12/2026): el responsable confirma que, con `EMAIL_ADAPTER=gmail-api`, los correos llegan y funcionan.
- Pendiente: verificación del envío desde Render.
