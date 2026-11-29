# Consolidación 3: teléfono de contacto para el responsable de la principal

- **Fecha:** 29/11/2026.
- **Cambio:** `consolidacion-telefono-contacto` (cambio 3 del plan de [revisión de consolidación](../revision-consolidacion.md), prioridad A).
- **Rama:** `feat/consolidacion-telefono`. La especificación está en el commit `39a9b91`; la implementación está **pendiente de commit**.
- **Ambiente:** Windows 11, Node 24.21.0, PostgreSQL local aislado (`*_test` para pruebas y `ayni_safe_dev` para la prueba manual) y Flutter 3.47.7.

Este informe registra lo ejecutado. Lo que no figura como ejecutado no está validado.

## Decisiones

| # | Decisión | Fuente |
|---|---|---|
| 1 | El responsable asignado de la institución principal ve el teléfono del invitado y, si su titular lo autorizó, el de la cuenta. Cada consulta queda auditada y nadie más lo ve. | Responsable, 29/11/2026 (documento 11 §1, RF51) |
| 2 | Solo mientras el incidente está abierto. | Responsable, 29/11/2026 |
| 3 | Solo el teléfono del propio incidente; nunca el de un duplicado vinculado. | Responsable, 29/11/2026 |
| 5 | **Ajustes pedidos por el responsable.** El teléfono va como fila de los datos principales del incidente, no en una tarjeta aparte. Se muestra enmascarado, con un control solo de icono (ojo abierto o tachado), como una contraseña, que no se desplaza al cambiar el valor. | Responsable, 29/11/2026 (spec delta y `design.md`, decisión 6, actualizadas) |
| 4 | Consultas autoriza con los datos de la fila; Reportes entrega y audita; Identidad responde el teléfono autorizado. El teléfono de la cuenta se lee en cada consulta, así que la revocación surte efecto de inmediato. | `design.md`, decisiones 1 a 3 |

## Implementado

| Grupo | Alcance |
|---|---|
| 1. Identidad y Reportes | <ul><li>`TelefonoAutorizadoUseCase` y `telefonoAutorizado` en la fachada de Identidad: devuelve `null` si la cuenta no es ciudadana y activa, no tiene teléfono o no tiene la autorización vigente.</li><li>Migración aditiva `20261203100000_accesos_contacto`, sin columna para el número.</li><li>Reportes: `LecturaContacto`, `ContactoRepositorio` y `PrismaContactoAdapter`. La entrega se audita **antes** de devolver el número; si la auditoría falla, no sale ningún número.</li></ul> |
| 2. Consultas y contrato | <ul><li>`BandejaInstitucional.contacto` comprueba, en orden, vínculo, cierre y responsable de la principal; responde 403 `CONTACTO_RESTRINGIDO` con su motivo, o el mismo 404 de la bandeja.</li><li>Ruta `GET /operador/incidentes/{id}/contacto` con `no-store`; otros métodos responden 405.</li><li>Conexión en `composicion.ts`, usada también por el arnés de pruebas.</li><li>OpenAPI 0.11.0: operación `consultarContactoInformante` y esquemas `ContactoInformante` y `ContactoRestringido`.</li></ul> |
| 3. Panel web | <ul><li>Fila `FilaTelefonoInformante` dentro de la lista `.kv` de la tarjeta principal del resumen, visible solo con `puedeVerContacto`.</li><li>Número enmascarado; control solo de icono (variante central `boton--enlace`, área de 48 × 48, `aria-pressed`, nombre accesible «Mostrar/Ocultar teléfono del informante» y `title`), con los iconos `ojo` y `ojo-tachado` añadidos al componente central de iconos.</li><li>CSS nuevo: `.kv-accion` y el tamaño, el anclaje y la alineación del control, solo de disposición; además, sin fondo al pulsar (token `--color-enlace`).</li><li>Cliente: `contactoInformante` y el `motivo` de los errores.</li><li>El número vive solo en el estado del componente y se descarta al ocultarlo.</li></ul> |
| 4. App | El Perfil y la edición del perfil explican que, si se autoriza, solo lo verá el responsable de la institución principal de los reportes abiertos. Desaparece «no se comparte con ninguna institución». |
| 5. Contenido y guía | <ul><li>Contenido público v4: «Tu teléfono» y «Quién ve tu reporte».</li><li>Guía UI: regla del teléfono y fila del bloque en el resumen.</li><li>Se corrige el comentario de `dominio/usuario.ts`.</li></ul> |

## Pruebas nuevas o modificadas

| Prueba | Qué fija |
|---|---|
| `apps/api/test/integracion/contacto.test.ts` (8 nuevas, PostgreSQL) | <ul><li>`telefonoAutorizado`: autorizada; sin autorización; sin teléfono; suspendida; operador; inexistente; revocación posterior.</li><li>Invitado: 200, `no-store`, dos entregas con dos registros sin el número.</li><li>Cuenta autorizada y, tras revocar, `no_compartido` sin nuevo registro.</li><li>Otro operador de la principal y la institución de apoyo: 403 `no_responsable`, sin registros.</li><li>Cerrado: 403 `cerrado`.</li><li>Duplicado vinculado: 403 `vinculado`, sin el número del duplicado; el principal sigue dando el suyo.</li><li>No participante, inexistente y malformado: el mismo 404. Administrador y ciudadano: 403. Sin sesión: 401. POST: 405.</li><li>El número no aparece en la bandeja, el resumen ni los logs capturados.</li></ul> |
| `apps/api/test/unidad/lectura-contacto.test.ts` (5 nuevas) | Invitado, cuenta autorizada, cuenta sin autorización (sin registro), fallo de la auditoría (sin número) y envío inexistente. |
| `apps/api/test/integracion/contrato.test.ts` (1 nueva) | Cada estado documentado de la operación nueva: 200, 400, 401, 403 `FORBIDDEN`, 403 `CONTACTO_RESTRINGIDO`, 404 y 503 (provocado con un trigger que hace fallar la auditoría; la respuesta no contiene el número). |
| `apps/api/test/integracion/esquema.test.ts` | Tabla en la lista cerrada; columnas exactas, sin una para el número; índice; CHECK de `modalidad` (23514); FK (23503). |
| `apps/api/test/unidad/contenido-publico.test.ts` | Huella de la versión 4. |
| `apps/web/test/contacto.test.tsx` (8 nuevas) | <ul><li>La fila está en la tarjeta principal (`dt` de la lista de datos) y empieza enmascarada, sin consultar.</li><li>Mostrar consulta y muestra el número, la modalidad y «consulta registrada», con `aria-pressed`.</li><li>Ocultar descarta el número; volver a mostrar hace otra consulta.</li><li>Nada en el almacenamiento del navegador ni en la URL.</li><li>`no_compartido`.</li><li>Sin fila ni consulta para el apoyo, otro operador, un caso cerrado o un duplicado vinculado.</li><li>403 y 503 con mensaje, sin número y sin ocultar el resumen.</li><li>Teclado: el foco queda en el control y el número se anuncia en `aria-live`; axe sin infracciones.</li></ul> |
| `apps/mobile/test/navegacion_perfil_test.dart` (2 modificadas) | El Perfil y la edición muestran el nuevo texto; no queda «no se comparte con ninguna institución». |

## Verificación ejecutada

| Comprobación | Comando | Resultado |
|---|---|---|
| Pruebas puntuales | `npm run test:integracion -- contacto.test`, `-- contrato.test` y `-- esquema.test`; `npm run test:unidad -- lectura-contacto` y `-- contenido-publico` | 8/8, 18/18, 38/38, 5/5 y 9/9 aprobadas |
| API: tipos, arquitectura y contrato | `npm run typecheck`, `npm run test:tipos`, `npm run arquitectura:verificar` y `npm run contrato:validar` | Sin errores. Arquitectura: 160 archivos y 0 infracciones. Contrato válido (OpenAPI 3.1.0, versión 0.11.0). |
| Web | `npx vitest run`, `npm run lint`, `npm run typecheck`, `npm run build` y `npm run verificar:dist` | 17 archivos y **215 pruebas** aprobadas (207 antes, más 8 nuevas), repetido tras el ajuste de ubicación. Lint, tipos, compilación y artefacto correctos. |
| Flutter | `flutter analyze` y `flutter test` | Sin problemas; **390 pruebas** aprobadas (las 2 modificadas incluidas). |
| BD de desarrollo | `npm run db:migrar` | `20261203100000_accesos_contacto` aplicada en `ayni_safe_dev`. |
| API, suite completa | `npm run test:cobertura` | Ver la sección siguiente. |

## Suite completa de la API

`npm run test:cobertura` (apps/api, PostgreSQL local aislado), ejecutado una vez al final:

- **89 suites y 1541 pruebas aprobadas, 0 fallos**, en 426,7 s. Antes del cambio eran 87 y 1526: se añaden 2 suites y 15 pruebas.
- **Cobertura total:**
  - líneas y sentencias: 89,35 %;
  - ramas: 90,54 %;
  - funciones: 92,12 %.
- **Archivos del cambio (líneas / ramas):**
  - `reportes/aplicacion/lectura-contacto.ts`: 100 / 91,7;
  - `reportes/infraestructura/prisma-contacto.adapter.ts`: 100 / 91,7;
  - `identidad/aplicacion/perfil.use-case.ts`: 100 / 91,3;
  - `consultas/aplicacion/bandeja.use-case.ts`: 100 / 89,4;
  - `reportes/aplicacion/puertos/contacto.port.ts`: 0, porque solo contiene tipos.

## Comprobación visual del control (29/11/2026)

**Pedido del responsable:** el botón no debe moverse al mostrar u ocultar el número.

**Implementación:**
- el control, solo de icono, va primero en su fila con un área fija de 48 × 48, anclado arriba y alineado con la columna de valores;
- el valor queda a su derecha, en una columna `minmax(0, 1fr)`.

**Medición:** Vite local, la API interceptada con Playwright y Chrome sin interfaz. Se midió el control en tres estados: enmascarado, número visible y error 503.

| Viewport | Posición y tamaño del control | Resultado |
|---|---|---|
| 1440 × 900 | x=453, y=568, 48 × 48 en los tres estados; el icono queda alineado con los demás valores | Fijo |
| 390 × 844 | x=81, 48 × 48 en los tres estados, a la misma distancia de su etiqueta | Fijo respecto del contenido; el cambio de 3 px en y absoluta se debe a que Playwright desplazó la página al hacer clic |

- **Iteraciones:**
  - el botón con texto iba después del valor y se desplazaba;
  - a 390 px bajaba 12 px al mostrar el número, porque la fila crecía y se centraba;
  - después se pasó a un control solo de icono, como pidió el responsable.

  Las mediciones de esta tabla corresponden a la versión final.
- **Script y capturas:** quedaron en el directorio temporal de la sesión y no se versionaron.

## Aceptación manual (29/11/2026)

El responsable recorrió la tarea 6.4 contra la API local y la marcó como completada. Revisó tres puntos:
- en el panel, el teléfono como responsable de la principal;
- en el panel, la ausencia del control como operador de apoyo;
- en Android, el texto del perfil.

Antes había pedido tres ajustes, ya aplicados: la fila en los datos principales, el control fijo y el control solo de icono. Los detalles de dispositivo y de navegador no constan en este informe.

## No verificado o pendiente, sin presentarlo como hecho

- **Render de la fila:** además de la aceptación manual, se midió con Chrome sin interfaz y la API interceptada (ver «Comprobación visual»).
- **Conservación de la auditoría:** la eliminación por plazo de `accesos_contacto` (12 meses, documento 11 §7) corresponde al cambio 10.
- **Commit, PR y CI:** no realizados.
