# P8 — Avisos y panel completo

- **Fecha:** 28/11/2026.
- **Cambio:** `avisos-panel`, en la rama `feat/p8-avisos`.
- **Base:** `main` en `8bace8a`, con P7 fusionada (PR #17) y archivada (PR #18). Estado local pendiente de commit.
- **Ambiente local:** Windows 11, Node 24.21.0, PostgreSQL 18.1 (base aislada `*_test`), Flutter 3.47.7.

Este informe registra lo ejecutado. Lo que no figura como ejecutado no está validado.

## Decisiones del responsable (28/11/2026)

Registradas antes de implementar en el documento 11 §6 («Precisiones de P8»), el documento 09 (distribución, paso 4) y RF18, RF19, RF34 y RF50.

| # | Decisión |
|---|---|
| 1 | **Push:** FCM detrás de un puerto. El responsable creará el proyecto Firebase. Mientras no se valide, solo hay avisos en la app y en el panel. |
| 2 | **Hechos que generan aviso.** <ul><li>**Autor con cuenta:** estados y cierre.</li><li>**Operador:** caso nuevo, incorporación, asignación automática, reasignación y liberación.</li><li>**Administrador:** solo designaciones pendientes y tareas de reasignación.</li></ul> **Conflicto con el documento 09:** antes el administrador recibía un aviso por cada reporte; quedó registrado como cambio. |
| 3 | **Cercanía:** ubicación compartida por acción expresa, válida 24 h, con «Borrar». No se actualiza sola. «Mi ubicación» del mapa de P7 sigue siendo local. |
| 4 | **Solo con cuenta:** el invitado no recibe avisos. **Conflicto:** concreta «cada ciudadano» del documento 11 §6, porque sin cuenta no hay identidad. |
| 5 | **Contenido:** <ul><li>**Preventivo:** categoría, distrito y antigüedad, sin coordenadas ni identificador interno.</li><li>**Autor:** referencia, categoría y estado.</li></ul> |
| 6 | **Deduplicación y caducidad:** propuesta aceptada (design.md, decisiones 4 a 6). |
| 7 | **Inicio del administrador:** incluye el tiempo promedio hasta la asignación. |
| 8 | **Historial:** basado en `historial_incidente`. La auditoría de organización queda pendiente. |
| 9 | **Avisos en la app:** se consultan al abrir, al volver a primer plano y al entrar en la pantalla, sin sondeo en segundo plano. |

**Ajustes técnicos al implementar** (design.md, decisión 3):
- el aviso se fecha con el instante del hecho, porque el Outbox no garantiza el orden;
- el aviso al autor lleva la referencia de su caso;
- el preventivo omite los casos reservados;
- sin `hasta`, el historial no tiene límite superior.

## Implementado

| Grupo | Alcance |
|---|---|
| A · Hechos | `conEventosDeHecho` en Operaciones: cada entrada de `historial_incidente` (de la atención y de la publicación) publica `HechoIncidente` en la misma transacción, sin motivo. El procesador despierta tras confirmar. |
| A · Módulo Alertas | <ul><li>`src/modules/alertas` (dominio, aplicación, infraestructura y presentación) y la migración `20261202100000_avisos` (`avisos`, `preferencias_alertas`, `ubicaciones_alerta` y `dispositivos_push`).</li><li>El consumidor `alertas.avisos` usa la clave única `(usuario, clave)` e inserta con `ON CONFLICT DO NOTHING`.</li><li>Puertos hacia Operaciones, Reportes e Identidad compuestos en `composicion.ts`, sin leer tablas ajenas.</li></ul> |
| A · API | `GET /avisos`, `GET /avisos/contador`, `POST /avisos/{id}/lectura` y `POST /avisos/lectura` (Bearer o cookie, con CSRF en el panel). Limpieza de vencidos al arrancar y cada 6 h. |
| A · Panel | Campana del origen operativa: contador, sondeo de 30 s con la pestaña visible y al recuperar el foco, abrir y marcar, marcar todos, región de estado y error sin cero inventado. |
| A · App | Avisos en el Drawer con contador en texto; el aviso de autor abre el detalle de Mis reportes. |
| B | <ul><li>Preferencias (`GET` y `PUT /ciudadano/alertas/preferencias`).</li><li>Preventivo al publicarse: distrito y categoría, sin el autor, uno por usuario e incidente, con caducidad al generar.</li><li>Pantalla Alertas; el preventivo abre el mapa filtrado.</li></ul> |
| C1 | `PUT` y `DELETE /ciudadano/alertas/ubicacion`, haversine en SQL con radio de 1 km configurable (`ALERTAS_RADIO_M`) y limpieza. En la app: compartir, borrar y sugerencia de actualizar. |
| C2 | `GET /panel/resumen` por rol. Web: Inicio del operador (Dashboard del origen) e Inicio del administrador. |
| C3 | `GET /panel/historial` por rol y ámbito, con filtros, cursor y valores internos ocultos. Web: Historial (History del origen) con el alcance declarado. |
| C4 | <ul><li>`ProveedorPush` con `FcmPush` (`firebase-admin` 14.5.1, solo en infraestructura).</li><li>Consumidor `alertas.push` con caducidad (24 h, leído, preventivo vigente).</li><li>`POST` y `DELETE /dispositivos`; tokens ligados a la sesión.</li><li>App: `firebase_core` 5.1.0 y `firebase_messaging` 17.0.1, configurados con `--dart-define`; sin configuración no se inicializan.</li></ul> |

## Verificación ejecutada (una vez, al final)

| Comprobación | Comando | Resultado |
|---|---|---|
| API Jest con cobertura | `npm run test:cobertura` (apps/api) | **87 suites, 1526 pruebas, 0 fallos.** Total: líneas 89,37 %, ramas 90,51 %, funciones 92,18 %. La primera ejecución falló en `usuario-institucional.test.ts`, que aún fijaba las secciones anteriores a P8; se actualizó y se repitió. |
| Cobertura de P8 (líneas / ramas) | mismo informe | Ver el desglose a continuación. |
| OpenAPI | `npm run contrato:validar` | Válido (OpenAPI 3.1.0), versión 0.10.0, 75 operaciones (12 nuevas). |
| Contrato y respuesta real | `contrato.test.ts` | Se ejercita cada estado documentado de las 13 operaciones nuevas, incluido el 503. |
| Arquitectura | `npm run arquitectura:verificar` | 157 archivos, 0 infracciones. |
| Tipos | `npm run typecheck`, `npm run test:tipos` | Sin errores. |
| Web | `npx vitest run`, `npm run lint`, `npm run build`, `npm run verificar:dist` | 16 archivos y 203 pruebas aprobadas; lint, build y dist correctos. |
| Flutter | `flutter test`, `flutter analyze`, `flutter build apk --debug` | 387 pruebas aprobadas; análisis sin problemas; el APK compila con los plugins de Firebase sin configuración. |
| BD de desarrollo | `npm run db:migrar` (apps/api) | Migración `20261202100000_avisos` aplicada en `ayni_safe_dev`. |

Desglose de cobertura de P8 (líneas / ramas):

- `alertas/dominio/avisos.ts`: 100 / 96,3.
- `alertas/dominio/preferencias.ts`: 100 / 100.
- `alertas/aplicacion/generador-avisos.ts`: 100 / 80,2.
- `alertas/aplicacion/entrega-push.ts`: 95,2 / 85,7.
- `alertas/aplicacion/servicios.ts`: 93,9 / 100.
- `alertas/infraestructura/prisma-avisos.adapter.ts`: 100 / 89,1.
- `alertas/infraestructura/fcm-push.ts`: 36,2 / 100. Sin FCM real solo se prueba el caso sin configuración.
- `alertas/presentacion/alertas.routes.ts`: 98,8 / 89,4.
- `operaciones/aplicacion/hechos.ts`: 100 / 93,3.
- `operaciones/infraestructura/prisma-panel.adapter.ts`: 100 / 69,2.
- `consultas/aplicacion/panel.use-case.ts`: 98,7 / 81,1.
- `consultas/presentacion/panel.routes.ts`: 97,4 / 89,3.

## Escenarios de calidad

| EQ | Prueba | Resultado |
|---|---|---|
| EQ-10 Avisos por usuario | `avisos.test.ts`: <ul><li>accidente con heridos, con SAMU principal y PNP de apoyo y dos operadores por sede;</li><li>un aviso por operador activo, con su papel, y ninguno para el suspendido;</li><li>la lectura de uno no cambia el contador del otro.</li></ul> | Aprobado (BD real) |
| EQ-07 Fallos y reintentos | `avisos.test.ts`: un fallo del consumidor queda con su intento y se completa en el reintento. `push.test.ts`: un fallo transitorio del proveedor queda `pendiente`, con 1 intento y `PushTransitorioError`, y se envía al reintentar. | Aprobado (BD real; proveedor doble) |
| EQ-14 Recuperación | <ul><li>Con la API «detenida» para Alertas, el barrido de un procesador nuevo crea los avisos pendientes.</li><li>Volver a dejar pendientes las entregas no duplica avisos.</li></ul> | Aprobado (BD real) |
| EQ-18 Distrito y cercanía | `avisos.test.ts`: <ul><li>si coinciden distrito y cercanía (500 m), sale un solo aviso;</li><li>a 2,2 km o con la ubicación vencida, ninguno;</li><li>borrar elimina la fila y la limpieza borra la vencida.</li></ul> | Aprobado (BD real) |
| Caducidad preventiva | Ocurrido hace 30 h o retirado antes de procesar: sin aviso. Republicar no duplica. Un push de un aviso de más de 24 h queda `omitido`. | Aprobado |
| Privacidad (EQ-04) | <ul><li>Lista cerrada de campos del aviso.</li><li>Sin motivo, resumen, descripción ni teléfono en los avisos.</li><li>El preventivo no lleva el identificador ni la referencia del incidente.</li><li>El push envía solo `avisoId` y `tipo`.</li><li>El historial oculta los identificadores internos y los motivos ajenos.</li></ul> | Aprobado |
| Aislamiento del panel (EQ-09) | `panel.test.ts`: el resumen y el historial del operador excluyen los casos de otra sede. | Aprobado (BD real) |

**Medidas de EQ-07 no ejecutadas:** reflejar la falla en 60 s y recuperar 20 tareas en 5 minutos. Requieren el arnés de P9.

## Ajustes a pruebas anteriores

- **`esquema.test.ts`:** la lista cerrada de tablas incluye las cuatro nuevas.
- **`institucional.test.ts`:** Inicio e Historial del operador y el Historial del administrador pasan a disponibles.
- **Web `panel.test.tsx`:**
  - la campana pendiente se sustituye por pruebas de la campana operativa;
  - la sección pendiente de ejemplo pasa a Indicadores;
  - se añaden pruebas de Inicio e Historial.
- **Web `incidentes.test.tsx`:** la bandeja sigue sin consultas periódicas; el sondeo de 30 s es de la campana.
- **Flutter `navegacion_perfil_test.dart`:** Alertas deja de ser destino pendiente.

**Corrección de un fallo propio detectado por las pruebas:** el mapa abierto con un distrito antes de cargar el catálogo fallaba en el desplegable.

## No verificado o pendiente, sin presentarlo como hecho

- **Push real (C4):** por decisión del responsable (28/11/2026), se implementa y valida después, fuera de P8. Sin proyecto Firebase no se validó el envío, la entrega en el Samsung, las cuotas ni la recuperación con FCM. Para validarlo, el responsable debe aportar:
  - los valores `--dart-define` de la app (`FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_SENDER_ID` y `FIREBASE_PROJECT_ID`);
  - en la API, `FCM_PROJECT_ID` y `GOOGLE_APPLICATION_CREDENTIALS` (ruta local de la cuenta de servicio, fuera del repositorio).
- **Token de la app:** usa `getToken()`, que está obsoleto. El envío por Installation ID de `register()` no se validó con `firebase-admin`.
- **C5:** el aviso al administrador por tareas de reasignación requería un evento de Identidad al desactivar cuentas o sedes. **Resuelto el 01/12/2026 por la consolidación 12** ([evidencia](consolidacion-avisos-identidad.md)).
- **Auditoría de organización** (sedes, coberturas y cuentas): no tenía tabla. **Resuelta el 01/12/2026 por la consolidación 12**: `historial_organizacion` y la sección «Cambios de organización» del Historial.
- **Sugerencia de ubicación vencida:** se muestra al abrir Alertas, no en cada apertura de la app.
- **Eventos `AvisoCreado`:** solo se publican con un proveedor push. La limpieza de eventos procesados del Outbox queda para P9 (conservación).
- **Avisos de seguridad de dependencias:** `npm audit` informaba hallazgos antes del cambio (`effect`, a través de `prisma`); `firebase-admin` aportó dependencias transitivas, que no se analizaron.
- **Lectores de pantalla:** TalkBack y la prueba con personas no se ejecutaron.

## Aceptación manual (28/11/2026)

Prueba del responsable en Android y en el panel, contra la API local:
- **App:** acceso a Avisos y configuración de Alertas; aviso recibido al cambiar el estado de un reporte.
- **Panel:** campana con contador e Historial operativos.

El push real sigue sin validar (falta la configuración de Firebase).

## CI remoto y fusión

- **PR:** [#19](https://github.com/julianvega27-ctrl/AyniSafe-App/pull/19), rama `feat/p8-avisos`.
- **Commits:**
  - reglas y OpenSpec: `74bafe6`;
  - API: `697cf08`;
  - web: `a4bdd04`;
  - móvil: `fe03c4e`;
  - guía UI y evidencia: `00f748c`.

**GitHub Actions del PR, ejecución [46209551517](https://github.com/julianvega27-ctrl/AyniSafe-App/actions/runs/46209551517)** (`pull_request` sobre `00f748c`, 29/11/2026 UTC): aprobada.

| Job | Resultado | Duración |
|---|---|---|
| API (tipos, arquitectura, contrato y Jest con cobertura) | Aprobado | 6 min 35 s |
| Flutter (análisis y pruebas) | Aprobado | 1 min 43 s |
| Web (lint, tipos, compilación y pruebas) | Aprobado | 45 s |
| Escaneo de secretos del repositorio | Aprobado | 6 s |

**Fusión:** el PR #19 se fusionó en `main` como `ae49480dd153b2557c2b4d7c1a9485ee40fc2319`. La ejecución [46210821699](https://github.com/julianvega27-ctrl/AyniSafe-App/actions/runs/46210821699) (`push` a `main`) aprobó sus 4 jobs.
