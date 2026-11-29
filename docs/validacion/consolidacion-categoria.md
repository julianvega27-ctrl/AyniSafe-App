# Consolidación 4: corrección de categoría por el responsable de la principal

- **Fecha:** 29/11/2026.
- **Cambio:** `consolidacion-categoria` (cambio 4 del plan de [revisión de consolidación](../revision-consolidacion.md), prioridad A; riesgo R4).
- **Rama:** `feat/consolidacion-categoria`. La especificación está en el commit `0fd17ec`; la implementación y esta evidencia, en los commits siguientes de la misma rama.
- **Ambiente:** Windows 11, Node 24.21.0 y PostgreSQL local aislado (`*_test` para pruebas y `ayni_safe_dev` para la prueba manual).

Este informe registra lo ejecutado. Lo que no figura como ejecutado no está validado.

## Decisiones

| # | Decisión | Fuente |
|---|---|---|
| 1 | Solo corrige el responsable asignado de la institución principal, con motivo. El ciudadano no cambia la categoría después de enviar. | Responsable, 29/11/2026 (documento 11 §2, RF11) |
| 2 | La corrección recalcula destinatarios y permisos. La sede que pierde la competencia conserva su historial restringido y pierde el acceso operativo; se avisa a las nuevas sedes. | Responsable, 29/11/2026 (documento 09, paso 8; RF40) |
| 3 | Una prioridad revisada no se sobrescribe; una propuesta se recalcula. Se conservan los datos originales del envío. | Responsable, 29/11/2026 (documento 11 §2) |
| 4 | **Interpretación técnica de «historial restringido»:** la sede retirada no ve el caso en la bandeja ni en el resumen (404), pero en la sección Historial del panel conserva las entradas de su institución hasta el instante del retiro. | `design.md`, decisión 12. **A confirmar por el responsable.** |
| 5 | La evaluación rápida sigue la categoría original. Si se corrige a una categoría con evaluación y no hay evaluación, la condición queda desconocida (PNP principal y revisión médica pendiente), como dicta la regla vigente. | `design.md`, riesgos |

## Implementado

| Grupo | Alcance |
|---|---|
| 1. Persistencia y dominio | <ul><li>Migración aditiva `20261204100000_correccion_categoria`: `retirada_en` y `causa_retiro` en `participaciones_incidente` (CHECK de coherencia), origen `reclasificacion`, acción `categoria` en el historial (con valores y motivo obligatorios) y `cambios_enrutamiento` con origen `reclasificacion` sin versión de evaluación.</li><li>Todas las lecturas de acceso filtran las participaciones retiradas: bandeja, mapa operativo, resumen (`participacionDe`), otras instituciones, avisos (`participantes`), institución responsable del seguimiento, atención (`papel`, `sedesParticipantes`, `principalUnica`) y panel.</li><li>`insertarParticipaciones` reactiva una participación retirada en lugar de duplicarla.</li><li>Función pura `planificarReclasificacion` (incorporar, cambiar papel, retirar y faltantes).</li></ul> |
| 2. Caso de uso, ruta y contrato | <ul><li>`ServicioEnrutamiento.reclasificar`: valida, bloquea en el orden de P5.1 (evaluación, enrutamiento, incidente), autoriza con la atención, recalcula con la condición médica vigente, retira, incorpora, actualiza faltantes y revisión médica, audita y publica `EnrutamientoResuelto` (origen `reclasificacion`).</li><li>`ServicioAtencion.aplicarCorreccionCategoria`: historial `categoria`, liberación auditada de las asignaciones de sedes retiradas, prioridad propuesta recalculada (la revisada se conserva) y categoría de la publicación.</li><li>Ruta `POST /operador/incidentes/{id}/categoria` con `no-store`; acción `corregir_categoria` en `accionesPermitidas`.</li><li>Categoría vigente en la instantánea de publicación, en los avisos y en el seguimiento ciudadano (composición); el catálogo activo llega de Reportes por un puerto.</li><li>Historial del panel: acción `categoria` en el filtro y el historial restringido de la sede retirada.</li><li>OpenAPI 0.12.0: operación `corregirCategoriaIncidente`, esquemas `CorreccionCategoriaSolicitud` y `ResultadoCorreccionCategoria`, códigos `CATEGORIA_SIN_CAMBIO` y `ENRUTAMIENTO_EN_PROCESO`, y las acciones nuevas en los enumerados.</li></ul> |
| 3. Panel web | <ul><li>`api.corregirCategoria` y tipos de acción e historial.</li><li>«Corregir categoría» en el «Control del caso» y `DialogoCategoria` con los componentes centrales `Dialogo`, `CampoSeleccion`, `Campo`, `Mensaje` y `Boton`: categoría vigente, efecto, selector de categorías activas sin la vigente, motivo y una sola solicitud. Sin CSS nuevo.</li><li>Si la sede deja de ser competente, vuelve a la bandeja con un aviso y la memoria de la bandeja se descarta.</li><li>El historial del resumen y la sección Historial traducen la corrección («PNP: categoría Robo → Asalto») y la liberación por pérdida de competencia.</li></ul> |
| 4. Guía | Guía UI: la reclasificación deja de figurar como no entregada y se describe la acción. |

## Pruebas nuevas o modificadas

| Prueba | Qué fija |
|---|---|
| `apps/api/test/unidad/correccion-categoria.test.ts` (nueva) | <ul><li>Planificación: cambio de principal; institución que sigue y simultánea nueva; cambio de papel; sede no competente retirada; sin sede elegible; sin distrito con designada conservada; designada de una institución que sale; accidente con condición desconocida; heridos con SAMU principal; reincorporación.</li><li>Validación del cuerpo (7 rechazos).</li><li>`corregir_categoria` solo para el responsable de la principal de un caso abierto y no vinculado.</li></ul> |
| `apps/api/test/unidad/atencion.test.ts` (2 aserciones) | La lista de acciones permitidas incluye `corregir_categoria`. |
| `apps/api/test/integracion/correccion-categoria.test.ts` (8 nuevas, PostgreSQL) | <ul><li>Robo → Asalto: respuesta, `no-store`, enrutamiento, original intacto, historial, auditoría, bandeja, asignación conservada y resumen.</li><li>Incendio → Robo: Bomberos retirado (bandeja vacía, resumen y corrección 404), asignación liberada y registrada, PNP con asignación automática y avisos `ruta` y `asig`, sin avisos nuevos para el otro operador de Bomberos e historial restringido del panel.</li><li>Robo → Vandalismo: PNP conserva participación, responsable y prioridad revisada; Serenazgo entra como simultánea y cada operador recibe un aviso; PNP no recibe otro.</li><li>Reactivación sin duplicar.</li><li>Sin sede elegible: faltante, `ENRUTAMIENTO_PENDIENTE` y prioridad recalculada.</li><li>Publicación y mapa público con la categoría nueva; seguimiento del invitado con la vigente y sin el motivo.</li><li>Rechazos: sin asumir, otro operador, apoyo, no participante, cuerpo y categoría inválidos, categoría inactiva, sin cambio, sin sesión, cerrado (sin efectos) y duplicado vinculado.</li></ul> |
| `apps/api/test/integracion/contrato.test.ts` (bloque de atención) | La operación nueva con 200, 400, 401, 403, 404, 409, 415 y 503 (enrutamiento averiado solo en la corrección). |
| `apps/api/test/integracion/esquema-enrutamiento.test.ts` (2 nuevas) | CHECK del retiro y su causa; `cambios_enrutamiento` con versión obligatoria solo para `condicion_medica`. |
| `apps/web/test/correccion-categoria.test.tsx` (8 nuevas) | <ul><li>Corrección aceptada: opciones activas sin la vigente, una sola solicitud, aviso, título y línea del historial.</li><li>Validación en el cliente sin enviar.</li><li>`conservaAcceso` falso: vuelve a la bandeja con el aviso, sin el resumen.</li><li>409 y 403 explicados en el diálogo, conservando lo escrito; 400 con el campo de la API.</li><li>Sin acción para el apoyo.</li><li>Teclado (Enter envía) y axe sin infracciones en el diálogo.</li></ul> |

## Verificación ejecutada

| Comprobación | Comando | Resultado |
|---|---|---|
| Pruebas puntuales | `npm run test:integracion -- correccion-categoria.test`, `-- contrato.test`, `-- esquema-enrutamiento.test esquema.test`; `jest` unidad de `correccion-categoria`, `matriz-enrutamiento` y `atencion` | 8/8, 18/18, 47/47 y 91/91 aprobadas |
| OpenSpec | `openspec validate consolidacion-categoria --strict` | Válido |
| Web | `npx vitest run`, `npm run lint`, `npm run typecheck`, `npm run build` y `npm run verificar:dist` | 18 archivos y **223 pruebas** aprobadas (215 antes, más 8 nuevas). Lint, tipos, compilación y artefacto correctos. |
| BD de desarrollo | `npm run db:migrar` | `20261204100000_correccion_categoria` aplicada en `ayni_safe_dev`. |
| API, tipos, arquitectura, contrato y suite completa | `npm run typecheck`, `npm run test:tipos`, `npm run arquitectura:verificar`, `npm run contrato:validar` y `npm run test:cobertura` | Ver la sección siguiente. |

## Suite completa de la API

`npm run test:cobertura` (apps/api, PostgreSQL local aislado), ejecutado una vez al final, junto con `typecheck`, `test:tipos`, `arquitectura:verificar` (160 archivos, 0 infracciones) y `contrato:validar` (OpenAPI 3.1.0, versión 0.12.0), todos sin errores:

- **91 suites y 1570 pruebas; 1569 aprobadas y 1 fallida**, en 811,8 s. Antes del cambio eran 89 suites y 1541 pruebas.
- **El fallo:** `test/integracion/atencion.test.ts`, que fijaba la lista exacta de acciones permitidas sin `corregir_categoria`. Es una expectativa anterior al cambio, no un defecto. Se actualizó y esa suite se volvió a ejecutar sola: **17/17 aprobadas**. **La suite completa no se repitió** tras la corrección.
- **Cobertura total:**
  - líneas y sentencias: 89,57 % (antes 89,35 %);
  - ramas: 90,51 % (antes 90,54 %);
  - funciones: 92,3 %.
- La desviación de la tarea 2.1 queda registrada: la autorización y el orden de las escrituras se prueban con PostgreSQL, no con dobles.

## Prueba manual

- **Resultado:** aprobada por el responsable el 29/11/2026, en el panel web contra `ayni_safe_dev` (tarea 5.4).
- **Incidencia durante la prueba:** el detalle de los reportes quedaba en blanco. La causa fue el servidor de desarrollo de Vite, que sirvió una versión intermedia de `Atencion.tsx` (`useCategorias is not defined`) tras dos escrituras seguidas del archivo. El código en disco era correcto. Se resolvió forzando la recompilación, sin cambiar código, y se comprobó en Chrome sin interfaz que el resumen carga sin errores.
- **Riesgo observado:** el panel no tiene un límite de errores de React, así que cualquier excepción de render deja la página en blanco sin mensaje. Queda fuera de este cambio.

## No verificado

- La interpretación de «historial restringido» (decisión 4) sigue a la espera de que el responsable la confirme expresamente.
- La app móvil no cambia; el seguimiento muestra la categoría que entrega la API, verificado solo por la prueba de integración.
- El texto de los avisos a las sedes incorporadas reutiliza la plantilla de incorporación existente; no se revisó su redacción para este caso.
