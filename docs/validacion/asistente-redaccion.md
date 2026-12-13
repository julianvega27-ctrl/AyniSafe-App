# Asistente de redacción del reporte

- **Cambio:** [asistente-redaccion-reporte](../../openspec/changes/asistente-redaccion-reporte) (en curso, sin archivar).
- **Fecha:** 08/12/2026.
- **Requisitos:** RF62 y HU31 ([requisitos funcionales](../01-analisis-del-sistema/03-requisitos-funcionales.md)); EQ-22 ([escenarios de calidad](../01-analisis-del-sistema/08-escenarios-atributos-calidad.md)).
- **Decisión:** ADR-012, opción D: Gemini con la clave gratuita de Google AI Studio, solo en local y con datos ficticios. En producción la clave se ignora y el asistente queda desactivado.
- **Actualización del 13/12/2026:** la opción E de ADR-012 (cambio `despliegue-aws`) habilita el asistente en el despliegue de AWS de la entrega final mediante `ASISTENTE_HABILITACION_PRODUCCION=ADR-012-opcion-E`. `config-asistente.test.ts` pasa de 7 a 11 pruebas (habilitación exacta, otros valores, fuera de producción y modelo obligatorio), todas aprobadas. Lo demás de este informe describe el estado del 08/12/2026.

Este informe separa lo implementado y probado de lo que falta ejecutar. Ninguna cifra de esta página proviene de una meta. Lo que no se midió figura como «sin medir».

## 1. Qué se verificó con pruebas automáticas

Todas las pruebas de la API usan el adaptador falso o un servidor HTTP local que imita al proveedor. Ninguna llama a Gemini ni necesita la clave.

| Alcance | Pruebas | Resultado (08/12/2026) |
|---|---|---|
| Validación de la entrada (`texto`, 5 a 1500) y de la salida del modelo (categoría activa, descripción de 5 a 1000, booleano, sin campos extra); caso de uso con tiempo agotado, cuota, adaptador nulo y límite | `apps/api/test/unidad/sugerencia.test.ts` | 37 de 37 aprobadas |
| Configuración: arranque sin clave, salvaguarda de producción (clave ignorada y 503 `ASISTENTE_DESACTIVADO`), clave ausente de los logs | `apps/api/test/unidad/config-asistente.test.ts` | 7 de 7 aprobadas |
| Adaptador de Gemini contra un servidor local: 200, partes unidas, sin candidatos, texto no JSON, 429, 401, 403, 500, 503, 400, cuerpo inválido, tiempo agotado y sin conexión; la clave va en cabecera y ningún error conserva el texto | `apps/api/test/unidad/gemini-asistente.test.ts` | 13 de 13 aprobadas |
| Integridad del conjunto de evaluación: catálogo igual al de la base, 48 textos, 3 por categoría, sin teléfonos ni correos | `apps/api/test/unidad/conjunto-asistente.test.ts` | 3 de 3 aprobadas |
| Ruta `POST /incidentes/sugerencia`: 200 con y sin sugerencia, 400, 401, 403, 413, 415, 429 con `Retry-After` del limitador persistente, los dos 503; sin rastro del texto centinela en logs ni en la base; el registro sigue funcionando | `apps/api/test/integracion/sugerencia.test.ts` | 10 de 10 aprobadas |
| `categoriaSugerida` en el envío: se guarda sin cambiar categoría, prioridad ni enrutamiento; 400 para invitado o valor inexistente; 409 de idempotencia; ausente del seguimiento, la bandeja, el detalle del operador y la lista del administrador; medición agregada sin referencias, ids ni fechas | `apps/api/test/integracion/categoria-sugerida.test.ts` | 9 de 9 aprobadas |
| Conservación: la categoría sugerida sigue con el envío a los 31 días y desaparece con el expediente | `apps/api/test/integracion/conservacion.test.ts` | Aprobadas |
| Contrato OpenAPI 0.22.0: cada estado documentado de la sugerencia y `categoriaSugerida` en el registro | `apps/api/test/integracion/contrato.test.ts`, `npm run contrato:validar` | 23 de 23 aprobadas; contrato válido |
| Texto de privacidad: sección «Asistente de redacción» (inactivo en la versión pública), contenido versión 8 que leen la app y la página `/privacidad` | `apps/api/test/unidad/contenido-publico.test.ts` | 12 de 12 aprobadas; huella registrada |
| Móvil, repositorio: 200 con y sin sugerencia, 429, 401, los dos 503, sin red y espera máxima de 12 s | `apps/mobile/test/asistente_datos_test.dart` | 5 de 5 aprobadas |
| Móvil, controlador: aplicar sobre vacío, confirmación, categoría cambiada después de aplicar, envío mientras se espera, sin sugerencia, sin red, límite, texto corto, desactivado, 401, invitado y «Hacer otro reporte» | `apps/mobile/test/asistente_controlador_test.dart` | 11 de 11 aprobadas |
| Móvil, pantalla: invitado sin recuadro, posición y aviso de envío externo, error de texto corto, aplicar, confirmar o cancelar el reemplazo, sin red, desactivado, caso grave sin contactos, ausencia de promesas de ayuda; app completa con contactos aprobados y «Llamar» que abre el marcador | `apps/mobile/test/asistente_pantalla_test.dart` | 11 de 11 aprobadas |
| Móvil, accesibilidad: título como encabezado anunciado, «Aplicar» identificable, objetivos de 48 y texto al 200 % a 360 px sin desbordes | `apps/mobile/test/asistente_pantalla_test.dart` | Incluida arriba |
| Suite móvil completa y análisis estático | `flutter test`, `flutter analyze` | 423 de 423 aprobadas; sin problemas |
| Arquitectura y tipos de la API | `npm run arquitectura:verificar`, `npm run test:tipos`, `npm run typecheck` | 0 infracciones; sin errores de tipos |
| Suite Jest completa con cobertura | `npm run test:cobertura` (apps/api) | 2021 de 2025 aprobadas, 2 omitidas, 2 fallidas. Una era de este cambio (`envio-incidente.test.ts` no esperaba `categoriaSugerida: null`); se corrigió y su suite pasa. La otra ya fallaba en el commit base `400992b` y no es de este cambio: `repositorio.test.ts` rechaza el texto `pull_request_target`, que aparece en un comentario de `.github/workflows/ci.yml`. Cobertura: 90,82 % de sentencias y líneas, 90,43 % de ramas y 93,16 % de funciones |

Las pruebas móviles usan una API falsa. No sustituyen la revisión visual en un teléfono ni TalkBack, que quedan para el responsable (sección 4).

## 2. Evaluación con el proveedor real (EQ-22)

**Sin medir.** Requiere la clave del responsable en `apps/api/.env` (`ASISTENTE_API_KEY` y `ASISTENTE_MODELO`), que no se versiona.

- **Conjunto:** `apps/api/test/fixtures/asistente/conjunto-evaluacion.json`, 48 textos ficticios etiquetados por el equipo: 3 por categoría: 21 claros, 12 graves y 15 ambiguos.
- **Comando** (desde `apps/api`): `npm run asistente:evaluar -- ../../docs/validacion/asistente-redaccion-ejecucion.md`. Hace una solicitud cada 7 s (`ASISTENTE_EVAL_PAUSA_MS`) para respetar el límite por minuto del nivel gratuito, así que tarda unos 6 minutos. No usa la base de datos y se niega a ejecutarse con `NODE_ENV=production`.
- **Qué mide:** el porcentaje de sugerencias cuya categoría coincide con la etiqueta (la medida de EQ-22); las respuestas fuera del esquema; los fallos del proveedor; el peligro inmediato detectado en los casos graves y marcado en los no graves; y la duración p50 y p95.
- **Meta propuesta:** 80 % de coincidencia, **pendiente de aprobación** del responsable antes de medir. Si no se alcanza, se registra el resultado negativo; la meta no se ajusta después.

## 3. Límites conocidos

- **Opción D:** el asistente solo funciona en local con datos ficticios. En el despliegue público está desactivado, y ningún ciudadano real lo usa.
- **Medición en producción:** `npm run medir:asistente` lee en solo lectura la categoría sugerida de los incidentes verificados o cerrados. Con la opción D no hay datos reales, así que hoy devuelve cero envíos. La evidencia de EQ-22 es el conjunto de evaluación.
- **Cabecera de la clave:** el adaptador envía la clave en `x-goog-api-key`. La documentación consultada confirma el endpoint y la forma de la respuesta, pero sus ejemplos usan el parámetro `?key=`. Se confirmará en la primera ejecución real.
- **Categoría sugerida:** la informa el cliente (design D6); un cliente modificado podría falsearla. Solo sirve para medir.
- **Cuerpo JSON:** el límite de la ruta es 8 KiB, no los 4 KiB del diseño, porque 1500 caracteres pueden ocupar hasta 6 KB en UTF-8.

## 4. Pendiente

| Tarea | Qué falta | Estado |
|---|---|---|
| 4.1 | Anotar en ADR-012 el modelo usado y los límites del nivel gratuito que muestra AI Studio | Pendiente de la clave del responsable |
| 4.2 | Ejecutar la evaluación de la sección 2 y copiar aquí el resultado | Pendiente de la clave del responsable |
| 5.4 | Revisión con TalkBack en un teléfono | Queda para el responsable |
| 6.1 | Revisar y aprobar el texto de privacidad de la versión 8 del contenido público | Redactado; pendiente de la revisión del responsable |
| 6.3 | Prueba manual en el teléfono con la API local: con clave, sin clave, en modo avión y con un caso grave | Queda para el responsable |
