# Validación del push con FCM

Estado actual: **entrega validada contra FCM real en local, en un dispositivo Android; sin validar en el despliegue (Render)**.

Cambio: [`validacion-push-real`](../../openspec/changes/archive/2026-12-03-validacion-push-real) (archivado), PR #34. Solo se anotan nombres de variables, nunca valores.

## Niveles de la especificación

| Nivel | Estado |
|---|---|
| Con proveedor doble | Ejecutado el 03/12/2026 |
| Contra FCM real en local, con dispositivo | Ejecutado el 03/12/2026: entrega con la app abierta, en segundo plano y cerrada, y borrado del token tras desinstalar |
| En el despliegue (Render) | **Pendiente:** no se ejecutó |

## Prueba en dispositivo, 03/12/2026

Entorno: API y panel en la PC de desarrollo con base local; Samsung SM-A346M, Android 16, app de depuración compilada con `FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_SENDER_ID` y `FIREBASE_PROJECT_ID`; API con `FCM_PROJECT_ID` y `GOOGLE_APPLICATION_CREDENTIALS`. La app llegó a la API local por `adb reverse` (USB). La ejecutó el responsable; las horas (UTC-5) salen de la base local y del registro del dispositivo.

| Caso | Cambio de estado | Recepción en el dispositivo | Observado |
|---|---|---|---|
| Registro del token | — | — | Permiso aceptado a las 03:03:18; fila `android` en `dispositivos_push` ligada al ciudadano |
| App abierta | 03:05:42, a «En revisión» | 03:05:43 | Aviso `enviado`; la app recibió el mensaje. Sin notificación del sistema, como corresponde en primer plano |
| App cerrada (quitada de recientes) | 03:20:59, a «En atención» | 03:21:00, el sistema levantó el proceso | Aviso `enviado`; la app se abrió a las 03:21:06 desde la notificación |
| Segundo plano | 03:22:19, cierre «Atendido» | 03:22:19 | Aviso `enviado`; la app volvió al frente a las 03:22:23 desde la notificación |

El responsable dio la prueba por revisada. El registro del dispositivo muestra que la app se abrió tras cada notificación, pero no qué pantalla mostró, y no se anotó por separado. Tampoco se anotó el cambio del contador con la app abierta (cubierto por pruebas de widget).

**Token inválido (4.2):** la app se desinstaló a las 03:36:26 sin cerrar sesión y a las 03:36:48 el operador asumió un reporte nuevo del mismo ciudadano. El aviso quedó `sin_dispositivo` y la fila del token desapareció de `dispositivos_push`. La entrega se procesó en el primer intento, sin error. No se registró el código devuelto por FCM; se infiere el rechazo porque el token seguía registrado, no hubo cierre de sesión y la API solo lo borra en ese caso o en la limpieza de sesiones no vigentes.

**App sin los `--dart-define` (3.1):** instalada de cero a las 03:40:02 en el mismo dispositivo. Firebase registró que no había opciones por defecto, sin errores de Flutter; el ciudadano inició sesión (sesión creada a las 03:40:37), el permiso `POST_NOTIFICATIONS` quedó sin conceder ni marcar por el usuario y no se registró ningún token. El responsable informó que los avisos se ven solo en Avisos. El registro del token **con** los `--dart-define` es el de la tabla anterior.

La verificación, la publicación y el cambio de prioridad del mismo caso no generaron aviso al autor, conforme a la especificación `alertas/avisos`. Una primera prueba en segundo plano pareció fallar por haber usado un cambio de prioridad.

## Comprobaciones previas, 03/12/2026 (PC de desarrollo, Windows)

| Comprobación | Resultado |
|---|---|
| Pruebas unitarias de la API, incluidas las de configuración y clasificación de errores con el SDK sustituido | 49 suites, 1045 pruebas correctas |
| Integración `push.test.ts` contra PostgreSQL local, con proveedor doble | 5 correctas, incluido el rechazo de credenciales: aviso `fallido`, token conservado, sin reintento |
| `typecheck`, `test:tipos`, `arquitectura:verificar` | Sin errores |
| `flutter analyze` y `flutter test` | Sin hallazgos; 396 pruebas correctas |
| APK de depuración sin y con los `--dart-define` | Compila en ambos casos (no se ejecutó en un dispositivo) |
| Arranque de la API sin `FCM_PROJECT_ID`, con archivo ausente, JSON inválido y cuenta de otro proyecto | Inicia y responde HTTP; `push_deshabilitado` con `sin_configurar`, `credenciales_ilegibles`, `credenciales_invalidas` y `proyecto_distinto` |
| Arranque de la API con la configuración real | `push_fcm` |
| Sonda contra FCM real en modo de prueba (`dryRun`, sin envío) con token inventado | La cuenta de servicio autentica; FCM responde `messaging/invalid-argument` para el token |
| Misma sonda con una clave inventada | `app/invalid-credential` con `invalid_grant` |

La sonda comprueba autenticación y códigos de error. No es una entrega y no valida el push.

## Correcciones surgidas al preparar la validación

- Los fallos de red y de cuota llegan como `app/network-error`, `app/network-timeout` o `messaging/message-rate-exceeded` y no estaban clasificados como transitorios: el aviso quedaba fallido sin reintento.
- Tocar la notificación con la app cerrada no abría Avisos: `push.dart` no leía el mensaje inicial.
- El script de carga desactivaba el push con `unset`, pero `dotenv` volvía a cargar las variables desde `.env`.

## Pendiente

- Entrega desde Render con Secret File (4.4): no ejecutada.
