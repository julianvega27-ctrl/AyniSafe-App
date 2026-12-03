# Design

## Context

`crearProveedorFcm(env)` devuelve `null` sin `FCM_PROJECT_ID`; con él inicializa `firebase-admin` con `applicationDefault()`. Esa llamada es perezosa: un archivo de credenciales ausente o corrupto falla en el primer envío, no al arrancar, y el adaptador lo trata como transitorio (reintenta). El consumidor `alertas.push` solo se registra si hay proveedor. La app móvil lee la configuración de Firebase por `--dart-define` (`push.dart`).

## Goals / Non-Goals

**Goals:**
- Que un fallo de configuración se detecte y se registre claramente, sin tumbar la API.
- Validar la entrega real y dejar el procedimiento reproducible.

**Non-Goals:**
- iOS, canales de notificación nuevos, cambio del contenido del mensaje o de la política de reintentos.
- Automatizar la prueba con FCM real en CI (exige dispositivo y secretos).

## Decisions

1. **Comprobación al arrancar, no bloqueante.** Con `FCM_PROJECT_ID` definido se comprueba que `GOOGLE_APPLICATION_CREDENTIALS` apunta a un archivo legible cuyo `project_id` coincide. Si falla, el push se deshabilita y se registra el motivo (sin ruta completa ni contenido). Alternativa descartada: abortar el arranque, porque un push caído no debe impedir reportar incidentes.
2. **Credenciales como archivo secreto**, no JSON en una variable. En Render, Secret File; en local, una ruta fuera del repositorio. La variable con el JSON se filtra con más facilidad a registros y volcados.
3. **Errores de autenticación del proveedor no son transitorios.** Se registran y el aviso queda fallido tras el límite de intentos del Outbox ya existente, sin borrar tokens (el token no tiene la culpa).
4. **La evidencia distingue tres niveles:** probado con doble (existente), contra FCM en local y en Render. Cada uno se declara solo si se ejecutó.

## Risks / Trade-offs

- Cuota y estado de FCM no son controlables: la prueba manual puede fallar por causas ajenas al código; se registra tal cual.
- El token de un dispositivo de prueba puede caducar entre pruebas: se vuelve a registrar.
- Leer el archivo al arrancar añade un acceso a disco despreciable.
