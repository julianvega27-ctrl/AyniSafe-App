# Consolidación 10: conservación por plazos

- **Cambio OpenSpec:** `openspec/changes/consolidacion-conservacion`.
- **Fecha:** 30/11/2026.
- **Cubre:** RF53, HU27 y la evidencia de EQ-17; resuelve el riesgo R10 (Outbox sin límite).
- **Estado:** implementado, verificado con pruebas automáticas con reloj inyectado y con la prueba manual aprobada por el responsable el 01/12/2026.

## Decisiones

Del responsable, el 30/11/2026:

- **12 meses:** borrado total del incidente en todos los módulos, sin conservar una fila anónima.
- **Alcance:** completo, con todos los plazos de la tabla del documento 11 §7.
- **Outbox:** 7 días para los eventos con todas sus entregas procesadas.

Del diseño del cambio (`design.md`), donde el documento 11 no fijaba el detalle:

- **Base de los plazos:** el `cerrado_en` del incidente; un duplicado vinculado usa el de su principal. Si la principal sigue abierta, no vence nada.
- **Descarte a los 30 días:** el envío se **vacía**, no se borra (D5). Es el ancla de las claves foráneas de fotos, evaluación y auditoría. Conserva la categoría, el territorio, la ocurrencia, la recepción y el autor, para que el caso siga en el historial del ciudadano.
- **Marca fija:** `[Eliminado por plazo de conservación]` sustituye los motivos del historial y de las participaciones, y el resumen de cierre del descarte (D6).
- **Orden del expediente:** eventos, Análisis, Alertas, Reportes y Operaciones (D4 y D9). Los eventos van primero, así que ningún consumidor procesa un incidente a medio borrar, y el enrutamiento conserva su contrato de fallar ante un incidente fantasma.
- **Fotos:** el expediente nunca borra la marca de una foto cuyo objeto sigue en el proveedor; espera a que la limpieza persistente la elimine.

## Implementado

| Plazo (desde el cierre) | Qué se elimina | Módulo |
|---|---|---|
| 30 días | Evaluación, sus versiones y las respuestas SAMU del envío. Los accesos se conservan | Reportes |
| 30 días | Instantánea y sugerencias de duplicado | Análisis |
| 30 días, solo DESCARTADO | Descripción, coordenadas, teléfono, código y respuestas del envío; fotos; publicación retirada; motivos y resumen sustituidos por la marca | Reportes y Operaciones |
| 90 días (30 si se descartó) | Fotos: bloqueo inmediato (`eliminacion_pendiente`, motivo `plazo`) y borrado del proveedor con la limpieza persistente | Reportes |
| 12 meses | Todo: eventos, avisos, análisis, envío, solicitud, evaluación, fotos (marcas) y sus accesos, accesos al contacto, historial, asignaciones, participaciones, enrutamiento, publicación e incidente | Todos |
| 12 meses desde cada evento | Accesos a evaluación, fotos y contacto; historiales de categorías, contactos y estado de cuentas (se conserva el último de cada categoría y cuenta) | Reportes, Consultas e Identidad |
| 7 días | Eventos del Outbox con todas sus entregas procesadas | Plataforma |

- **Coordinador** (`src/compartido/conservacion/`): reglas puras de plazos, planificador desde los datos vigentes, tabla `tareas_conservacion` con pasos completados, arriendo de 5 minutos (`FOR UPDATE SKIP LOCKED`) y reintento de 1 minuto a 6 horas, sin abandonar la tarea.
- **Programación:** al arrancar y cada hora (`main.ts`). `CONSERVACION_DESHABILITADA=1` la detiene.
- **Control de casos abiertos:** cada pasada registra `abiertos90`, la cantidad de casos abiertos con más de 90 días, sin cerrarlos.
- **Log `conservacion`:** solo cantidades por plazo y purga, reintentos y nombres de error.
- **Migración** `20261207100000_conservacion`:
  - crea la tabla de tareas;
  - en `envios_incidente`, hace anulables descripción y coordenadas, añade `contenido_eliminado_en` con su CHECK y relaja el CHECK de modalidad para el vaciado;
  - quita la clave `accesos_evaluacion → evaluaciones_incidente`;
  - crea un índice parcial de `cerrado_en`.
- **Lecturas:**
  - el resumen del operador y el detalle del autor devuelven `descripcion: null` y `contenidoEliminado: true`;
  - las ubicaciones vaciadas se omiten;
  - el invitado recibe el 404 de un código incorrecto;
  - tras el expediente, el operador y el autor reciben el 404 uniforme.
- **Contrato:** OpenAPI 0.16.0 (`contenidoEliminado`; `descripcion` admite null).
- **Web y app:** muestran «Contenido eliminado por plazo de conservación» con los componentes existentes. La app antes rechazaba un detalle sin descripción.
- **Contenido público versión 5** (texto aprobado por el responsable el 30/11/2026): «Conservación y eliminación» describe los plazos aplicados en lugar de «aún no se aplican». La huella de la versión 5 se registró en `test/unidad/contenido-publico.test.ts`.

## Pruebas nuevas o modificadas

- `test/unidad/conservacion-plazos.test.ts` (8): límites de 29, 30, 31, 89 y 90 días; 12 meses menos un minuto y exactos; 29 de febrero; descartado frente a atendido; espera de reintento; longitud de la marca.
- `test/unidad/conservacion-coordinador.test.ts` (5): planificación idempotente, fallo a mitad que solo reintenta los pasos pendientes, espera creciente, log sin identificadores y purga fallida que no detiene las demás.
- `test/integracion/conservacion-tareas.test.ts` (5): idempotencia, dos tomas simultáneas sin repetir tarea, arriendo vencido retomado sin que la toma anterior modifique nada, reprogramación y purga de completadas.
- `test/integracion/conservacion.test.ts` (7):
  - extremo a extremo a los 31 días, 91 días y 12 meses, con ninguna fila del incidente en las 19 tablas y un log sin referencias ni identificadores;
  - la principal espera a su duplicado;
  - el expediente no borra la marca de una foto aún en el proveedor;
  - reaplicación tras una restauración simulada;
  - incidente abierto antiguo y duplicado de una principal abierta;
  - auditoría por antigüedad;
  - Outbox.
- `test/integracion/conservacion-http.test.ts` (3): resumen y detalle antes y después del vaciado, historial del autor, invitado con 404 uniforme, y 404 tras el expediente.
- Listas cerradas actualizadas con `contenidoEliminado` y `tareas_conservacion`: `bandeja.test.ts`, `contratos-enrutamiento.test.ts`, `esquema.test.ts` y `unidad/seguimiento.test.ts`. `limpiarBd` vacía `tareas_conservacion`.
- Web: `test/incidentes.test.tsx`, resumen de un descarte vencido.
- App: `test/conservacion_test.dart` (4): interpretación del detalle vaciado y su pantalla.

## Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| `npm run typecheck` y `npm run test:tipos` (API) | Sin errores |
| `npm run arquitectura:verificar` | 200 archivos, 0 infracciones |
| `npm run contrato:validar` | Contrato válido (OpenAPI 3.1.0) |
| Pruebas nuevas de conservación (API) | 28 de 28 |
| Web: `vitest run test/incidentes.test.tsx` (desde `D:\`), `tsc -b` y ESLint de los archivos tocados | 13 de 13; sin errores |
| App: `flutter test` de conservación y seguimiento; `flutter analyze` | 24 de 24; sin problemas |

## Suite completa de la API

`npm run test:cobertura` (30/11/2026): **109 suites y 1741 pruebas, todas en verde.**

- Cobertura global: líneas y sentencias 90,35 %, ramas 90,63 % y funciones 93,05 %.
- Código nuevo: 100 % de líneas en plazos, tareas Prisma, Outbox y los seis adaptadores de módulo, y 92,5 % en el coordinador (lo no cubierto es el temporizador `programar`).
- Ramas: 70,6 % en el adaptador de Operaciones, porque el cursor de paginación solo se ejercita con más de 500 vencimientos, y 94,7 % en el de Reportes.
- `tareas.ts` aparece con 0 % porque solo declara tipos.

## Base de datos

`EXPLAIN (ANALYZE, BUFFERS)` de la consulta de vencimientos sobre `ayni_safe_dev` (16 incidentes, 2 cerrados): recorrido secuencial de `incidentes` con hash join para la principal; 0,075 ms. La base calculada con `CASE` (cierre propio o de la principal) impide usar el índice parcial `incidentes_cerrado_en`. Con el volumen del piloto no importa. Para volúmenes mayores, habría que reescribir la consulta como unión de incidentes sin principal (por índice) y duplicados. Queda para el informe de BD de la fase de calidad; no se presenta como optimizado.

## Límites declarados

- **Backups:** Neon y Render no se controlan. Los plazos se recalculan en cada pasada, así que lo restaurado vuelve a eliminarse en la siguiente (hasta 1 hora). No hay garantía sobre las copias ni sobre su rotación de 30 días.
- **Ventana de bloqueo:** hasta una hora entre el vencimiento y la pasada, salvo el arranque. Las fotos se bloquean en cuanto la pasada las marca.
- **Fotos sin proveedor:** sin almacén configurado, la limpieza no borra fotos y el expediente de un caso con fotos espera indefinidamente, sin dejar objetos huérfanos.
- **Consumidores nuevos:** no reciben eventos de más de 7 días ya procesados.
- **Sin supervisión del administrador** (decisión 6), sin conservación excepcional y sin detección de datos sanitarios copiados en descripciones.

## Prueba manual

Se hace sobre una **copia** de `ayni_safe_dev`, nunca sobre la base real.

1. Crear la copia: `createdb -h 127.0.0.1 -p 5433 -U ayni -T ayni_safe_dev ayni_safe_conservacion` (con la API detenida, porque una base con conexiones no se puede usar de plantilla).
2. Arrancar la API apuntando a la copia (`DATABASE_URL=…/ayni_safe_conservacion npm run dev`).
3. En la copia, retroceder el cierre de un caso descartado y de uno atendido: `UPDATE incidentes SET cerrado_en = now() - interval '40 days' WHERE referencia IN ('…','…');`.
4. Reiniciar la API; la pasada del arranque los procesa. Comprobar:
   - en el panel, el resumen del descarte muestra «Contenido eliminado por plazo de conservación», sin fotos y con el motivo sustituido por la marca;
   - el atendido conserva su descripción, pero el operador SAMU ya no ve la evaluación;
   - en la app (Mis reportes), el descarte propio muestra el mismo texto;
   - en el log, una línea `"evento":"conservacion"` con cantidades y sin referencias.
5. Borrar la copia al terminar: `dropdb -h 127.0.0.1 -p 5433 -U ayni ayni_safe_conservacion`.

### Resultado (01/12/2026)

`ayni_safe_dev` no tenía ningún caso descartado. En la copia `ayni_safe_conservacion` se prepararon tres casos:

- `INC-SNENS-CKXR2` se cerró como DESCARTADO hace 40 días.
- `INC-0KCGV-QD76K`, ATENDIDO con evaluación SAMU, se retrocedió 40 días.
- `INC-KH7BE-A424K`, sin fotos, se cerró como ATENDIDO hace 13 meses.

La API se levantó con `EVIDENCIAS_ADAPTADOR=deshabilitado`, para no borrar en Cloudinary las fotos que comparte con `ayni_safe_dev`.

- **Responsable:** confirmó en el panel que funcionó.
- **Comprobado en la copia por consulta SQL:**
  - 14 tareas completadas: 4 de análisis, 4 sanitarias, 3 de fotos, 2 de descarte y 1 de expediente.
  - `INC-SNENS-CKXR2` quedó vaciado: sin descripción y con `contenido_eliminado_en`.
  - También se vació el duplicado vinculado `INC-GA0XH-4DJ2A`, porque usa el cierre de su principal. Es el comportamiento previsto.
  - `INC-0KCGV-QD76K` conserva su descripción y ya no tiene evaluación.
  - `INC-KH7BE-A424K` ya no existe.
  - Un arranque posterior registró `"evento":"conservacion"` con todas las cantidades en 0, porque los casos ya estaban procesados. El log no muestra referencias ni identificadores.
- **`ayni_safe_dev`:** sin cambios; `INC-SNENS-CKXR2` sigue en `EN_REVISION`.
- **No comprobado:** la pantalla de la app y el borrado de fotos en Cloudinary.

## No verificado

- El borrado real en Cloudinary por plazo: las pruebas usan el almacén en memoria. El adaptador real ya trata «no existe» como eliminado (P5.2), pero el borrado por plazo no se ejecutó contra Cloudinary.
- El comportamiento con backups reales de Neon.
