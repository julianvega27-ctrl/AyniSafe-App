# Consolidación 1: estado real de la portada, la app y el contenido público

- **Fecha:** 29/11/2026.
- **Cambio:** `consolidacion-estado-real` (cambio 1 del plan de [revisión de consolidación](../revision-consolidacion.md), prioridad A).
- **Rama:** `docs/diagnostico-consolidacion`. Estado local **pendiente de commit**.
- **Ambiente:** Windows 11, Node 24.21.0, PostgreSQL local aislado (base `*_test`) y Flutter 3.47.7.

Este informe registra lo ejecutado. Lo que no figura como ejecutado no está validado.

## Decisiones

| # | Decisión | Fuente |
|---|---|---|
| 1 | Alinear los textos de estado con las capacidades existentes y redactar nuevos textos de funcionamiento y privacidad para revisión. | Responsable, 29/11/2026 (decisiones 1 y 8 del diagnóstico) |
| 2 | **Aprobación de los textos del contenido v3.** El responsable pidió «aplica los cambios» sin modificar los borradores de `design.md`; se tomó como aprobación sin cambios. Si quiere ajustar algún texto, basta con una versión 4. | Responsable, 29/11/2026 |
| 3 | En la portada, el estado es una lista fija de capacidades de código. Los contactos se derivan del contenido cargado y se omiten mientras carga o si la lectura falla. | `design.md`, decisión 1 |
| 4 | El Perfil abre Alertas mediante un callback del shell, que cierra el Perfil y navega al destino, en lugar de apilar la pantalla. | `design.md`, decisión 2 |

## Implementado

| Grupo | Alcance |
|---|---|
| 1. Contenido v3 | <ul><li>`contenido-publico.json` pasa a la versión 3, con fecha 2026-11-29.</li><li>Nuevo `app.funcionamiento`.</li><li>Privacidad: secciones nuevas «Lo que guardamos de un reporte», «Quién ve tu reporte», «Mapa público» y «Alertas y ubicación»; «Lo que no pedimos» modificada.</li><li>Sin cambios: finalidad, desarrolladores, `piloto` (pendiente), `contactos` (pendiente y vacío), «Tu teléfono», «Tu correo» y «Conservación».</li><li>Huella de la versión 3 registrada en `test/unidad/contenido-publico.test.ts`.</li></ul> |
| 2. Portada web | <ul><li>`Portada.tsx` declara como «En esta versión» seis capacidades: cuenta y perfil, reporte desde la app, seguimiento, mapa en la app, alertas y avisos en la app, y acceso institucional y panel.</li><li>«Contactos de emergencia» se deriva de `contactos.items`.</li><li>El tipo `ContenidoPublico` de la web incorpora `contactos` (opcional, sin números).</li></ul> |
| 3. App | <ul><li>Inicio: «Ver el mapa — Incidentes publicados» y «Ver alertas — Elige qué alertas recibir».</li><li>Perfil: Preferencias ofrece el acceso «Alertas» mediante `alAbrirAlertas`, implementado en el shell.</li><li>Se elimina `componentes/destino_pendiente.dart`, que no tenía usos.</li></ul> |
| 4. Guía UI | `guia-ui.md`, filas de Inicio, de «Mapa, Mis reportes, Alertas» y de Perfil. El resto de la guía corresponde al cambio 2. |

No cambiaron el esquema de BD, los endpoints ni `openapi.yaml`.

## Pruebas nuevas o modificadas

| Prueba | Qué fija |
|---|---|
| `apps/web/test/portada.test.tsx`, «estado de la plataforma» (4 nuevas) | <ul><li>Lista exacta de las seis capacidades con «En esta versión» e icono.</li><li>Contactos «Aún no disponible» si no hay contactos publicados; es la única fila no disponible.</li><li>Contactos disponibles con un contacto, sin mostrar su número.</li><li>Fila de contactos omitida durante la carga y tras un fallo de red.</li></ul> |
| `apps/mobile/test/navegacion_perfil_test.dart` (3 nuevas, 1 modificada) | <ul><li>Accesos rápidos de Inicio con y sin sesión: sin «Aún no disponible», y Mapa y Alertas abren su destino (sin sesión, Alertas explica que requiere cuenta).</li><li>Perfil → Alertas: cierra el perfil, consulta las preferencias una vez, no comparte la ubicación y el retroceso vuelve a Inicio.</li><li>La prueba del Perfil ya no exige «aquí podrás elegir qué alertas recibir»: exige el acceso «Alertas» y la ausencia de «Aún no disponible».</li></ul> |
| `apps/api/test/unidad/contenido-publico.test.ts` | Huella de la versión 3. Las demás aserciones siguen sin cambios: esquema válido, contactos vacíos, sin números de emergencia y piloto pendiente. |
| `apps/web/test/api-falsa.tsx` | El contenido de prueba incluye `contactos` pendiente y vacío, como la API. |

## Verificación ejecutada

| Comprobación | Comando | Resultado |
|---|---|---|
| Contenido (unidad) | `npm run test:unidad -- contenido-publico` (apps/api) | 9/9 aprobadas |
| Contenido (integración) | `npm run test:integracion -- contenido-publico` | 6/6 aprobadas (PostgreSQL local; el clúster se recuperó primero de un apagado no ordenado) |
| Web | `npx vitest run`, `npm run lint`, `npm run typecheck`, `npm run build` y `npm run verificar:dist` | 16 archivos y **207 pruebas** aprobadas (203 antes, más 4 nuevas). Lint, tipos, compilación y artefacto correctos. |
| Flutter | `flutter analyze` y `flutter test` | Análisis sin problemas; **390 pruebas** aprobadas (387 antes, más 3 nuevas). |
| API, contrato y tipos | `npm run contrato:validar` y `npm run typecheck` | Contrato válido (OpenAPI 3.1.0) y sin cambios en `openapi.yaml`. Tipos sin errores. |
| API, suite completa | `npm run test:cobertura` | Ver «Suite completa de la API». |

## Suite completa de la API

`npm run test:cobertura` (apps/api, PostgreSQL local aislado), ejecutado una vez al final:

- **87 suites y 1526 pruebas aprobadas, 0 fallos**, en 465,8 s;
- cobertura total: 89,37 % de líneas y sentencias, 90,51 % de ramas y 92,18 % de funciones.

Las cifras coinciden con las de P8. El cambio solo sustituye la huella del contenido; no añade pruebas de la API ni código cubierto.

## No verificado o pendiente, sin presentarlo como hecho

- **Prueba manual del responsable (tarea 5.4):** marcada como completada por el responsable antes de fusionar el PR #21 (portada en escritorio y a 390 px; Inicio y Perfil → Alertas en Android). Los detalles de dispositivo y de navegador no constan en este informe.
- **E2E real de la web (`e2e/local.mjs`).** No se ejecutó. Su búsqueda confirma que no comprueba el bloque de estado.
- **Textos con caducidad conocida.** «Tu teléfono» y «Quién ve tu reporte» cambian con el cambio 3 (teléfono visible al responsable), «Conservación» con el cambio 10 y la frase sobre push con el cambio 13. Cada uno debe subir la versión del contenido.
- **Commit, PR y CI:** no realizados.
