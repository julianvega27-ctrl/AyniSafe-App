# Consolidación 5: módulo Análisis y sugerencia de posibles duplicados

- **Fecha:** 29/11/2026.
- **Cambio:** `consolidacion-analisis` (cambio 5 del plan de [revisión de consolidación](../revision-consolidacion.md), prioridad A; riesgo R2 y desviación D6).
- **Rama:** `feat/consolidacion-analisis`. La especificación (`openspec/changes/consolidacion-analisis/`) aún no tiene commit; el responsable la commitea primero y después la implementación y esta evidencia.
- **Ambiente:** Windows 11, Node 24.21.0 y PostgreSQL local aislado (`*_test` para pruebas y `ayni_safe_dev` para la prueba manual).

Este informe registra lo ejecutado. Lo que no figura como ejecutado no está validado.

## Decisiones

| # | Decisión | Fuente |
|---|---|---|
| 1 | Posible duplicado: misma categoría, 300 m o menos y 2 h o menos entre ocurrencias. Parámetros configurables y auditados; la sugerencia no vincula por sí sola. | Responsable, 29/11/2026 (decisión 3; documento 11 §4, RF13) |
| 2 | Análisis guarda una instantánea propia de cada incidente (categoría vigente, ubicación, ocurrencia, abierto y vinculado) y busca candidatos solo en sus tablas. No lee tablas de Reportes ni de Operaciones. | `design.md`, D1 |
| 3 | Una sugerencia por par canónico (UNIQUE en la BD). Descartada y confirmada son definitivas; una obsoleta vuelve a pendiente si el par vuelve a cumplir. | `design.md`, D3 |
| 4 | Los parámetros se versionan en `parametros_duplicados` (semilla `dup-2026-11-29`). Su edición desde el panel corresponde al cambio 11 (RF24). `misma_categoria` solo admite `true` en esta entrega. | `design.md`, D5 |
| 5 | La distancia se expone redondeada a la decena de metros y la diferencia en minutos enteros; nunca coordenadas. | `design.md`, D7 |
| 6 | El descarte exige un motivo de 10 a 500 caracteres, como las demás acciones del caso. | Propuesta presentada al responsable el 29/11/2026; **a confirmar** si prefiere sin motivo |

## Implementado

| Grupo | Alcance |
|---|---|
| 1. Datos | Migración aditiva `20261205100000_analisis_duplicados`: `parametros_duplicados` (CHECK 50–2000 m y 15–1440 min), `hechos_analisis` (índice parcial de candidatos) y `sugerencias_duplicado` (par canónico, UNIQUE, estados y CHECK de coherencia de resolución y descarte). Sin claves foráneas a tablas de otros módulos. |
| 2. Dominio y aplicación | <ul><li>`modules/analisis/dominio/duplicados.ts`: haversine propia, coincidencia con parámetros, caja delimitadora, par canónico, transiciones y validación del motivo.</li><li>Puertos hacia Operaciones (estado actual, categoría vigente, vinculación y participaciones visibles por sede), Reportes (ubicación y ocurrencia) y catálogos.</li><li>`ServicioSugerencias`: consumidor `analisis.duplicados` sobre `EnrutamientoResuelto` y `HechoIncidente` (`vincular` confirma el par; `vincular` y `transicion` reevalúan), consulta filtrada por visibilidad de la sede y descarte por el responsable de la principal.</li></ul> |
| 3. Infraestructura, rutas y composición | <ul><li>Adaptador Prisma con búsqueda SQL (caja delimitadora y haversine parametrizadas), `ON CONFLICT` y descarte con `FOR UPDATE`.</li><li>`GET /operador/incidentes/{id}/posibles-duplicados` y `POST …/{sugerenciaId}/descartar` (`no-store`, CSRF en la mutación, mismo 404 fuera de ámbito).</li><li>`analisisDe` en `composicion.ts`, consumidor en `main.ts`, router en `app.ts`.</li><li>Operaciones expone `vinculado` en su lectura pública `estados` (cambio aditivo).</li><li>OpenAPI 0.13.0: etiqueta `Analisis`, operaciones `listarPosiblesDuplicados` y `descartarPosibleDuplicado`, esquemas nuevos y códigos `NO_RESPONSABLE` y `SUGERENCIA_NO_PENDIENTE`.</li></ul> |
| 4. Panel web | <ul><li>`api.posiblesDuplicados` y `api.descartarSugerencia`.</li><li>Bloque «Posibles duplicados» (`PosiblesDuplicados.tsx`) en el resumen: carga, vacío, error con «Reintentar» que no bloquea el resumen, enlace al otro caso y «a 120 m · 40 min de diferencia».</li><li>Con la acción `vincular`: «Vincular a este caso» reutiliza `DialogoVinculo` con la referencia completada; «No es el mismo hecho» abre un diálogo con motivo. Componentes centrales (`Dialogo`, `Campo`, `Mensaje`, `Boton`, `FalloDeConexion`); sin CSS nuevo.</li></ul> |
| 5. Documentos | `PRODUCT.md`, documento 07, guía UI, matriz de entrega y revisión de consolidación (R2, D6, RF13 y criterio 1). `PRODUCT.md` seguía listando la corrección de categoría como inexistente; también se corrigió. |

## Pruebas nuevas o modificadas

| Prueba | Qué fija |
|---|---|
| `apps/api/test/unidad/analisis.test.ts` (25 nuevas) | Límites exactos (300 m y 120 min) y un poco más; categoría; par canónico; transiciones; distancia expuesta; validación del motivo. Consumidor con dobles: par que cumple y no cumple, reentrega sin duplicar, evento antiguo con estado actual cerrado, eventos ajenos, vinculación (confirma y deja obsoletas las demás), cierre, corrección de categoría con reactivación y par descartado que no reaparece. Consulta y descarte: campos expuestos sin coordenadas ni datos del informante, visibilidad, 404, 403 y 409. |
| `apps/api/test/integracion/analisis.test.ts` (7 nuevas, PostgreSQL) | Extremo a extremo: dos robos a ~111 m y 40 min sugeridos (no los de 445 m ni de otra categoría), vista sin datos privados, vinculación que confirma la sugerencia; la sugerencia no cambia estado ni historial; descarte con validación, `NO_RESPONSABLE`, `FORBIDDEN_ORIGIN`, 401, 404, auditoría y no reactivación; otra sede recibe 404; cierre que deja obsoletas; **cinco rondas de dos evaluaciones simultáneas del mismo par dejan una sola sugerencia**; parámetros iniciales y CHECK. |
| `apps/api/test/integracion/contrato.test.ts` (bloque nuevo) | GET con 200, 401, 403, 404 y 503; POST con 200, 400, 401, 403, 404, 409, 415 y 503 (servicio averiado en una app aparte). |
| `apps/api/test/integracion/esquema.test.ts` e `incidentes.test.ts` (expectativas actualizadas) | Las tres tablas nuevas y el campo `vinculado` de `estados`. |
| `apps/web/test/posibles-duplicados.test.tsx` (13 nuevas) | Cliente y rutas; texto de cercanía; sugerencia con enlace; vacío; fallo con reintento sin bloquear el resumen; sin acciones para el apoyo; vincular con la referencia completada y una sola solicitud; descarte con aviso y desaparición; validación en el cliente; 400, 403 y 409 en el diálogo conservando el motivo; teclado, foco en el bloque y axe sin infracciones. |

## Verificación ejecutada

| Comprobación | Comando | Resultado |
|---|---|---|
| Pruebas puntuales | `jest` de `analisis` (unidad e integración), `contrato`, `esquema` e `incidentes` | 25/25, 7/7, 19/19 y 43/43 aprobadas |
| Arquitectura | `npm run arquitectura:verificar` | 166 archivos, **0 infracciones**, con el módulo `analisis` |
| Contrato | `npm run contrato:validar` | OpenAPI 3.1.0 válido, versión 0.13.0 |
| Tipos | `npm run typecheck` y `npm run test:tipos` (API); `npm run typecheck` (web) | Sin errores |
| Web | `npx vitest run`, `npm run lint`, `npm run build` | 19 archivos y **236 pruebas** aprobadas (223 antes, más 13 nuevas). Lint y compilación correctos. |
| OpenSpec | `openspec validate consolidacion-analisis --strict` | Válido |
| BD de desarrollo | `npm run db:migrar` | `20261205100000_analisis_duplicados` aplicada en `ayni_safe_dev`. |

**Nota sobre Vitest en Windows:** ejecutado desde una ruta con la unidad en minúscula (`d:\…`), Vitest 5.1.1 falla en todas las suites con «failed to find the current suite», incluso en las que ya existían. Desde `D:\…` funciona. Es un problema del entorno, no del código.

## Suite completa de la API

`npm run test:cobertura` (apps/api, PostgreSQL local aislado), junto con `typecheck`, `test:tipos`, `arquitectura:verificar` y `contrato:validar`, todos sin errores.

- **Ejecución final: 93 suites y 1603 pruebas, todas aprobadas**, en 404,5 s. Antes del cambio eran 91 suites y 1570 pruebas.
- **Cobertura total:**
  - líneas y sentencias: 89,51 % (antes 89,57 %);
  - ramas: 90,39 % (antes 90,51 %);
  - funciones: 92,49 % (antes 92,3 %).
- **Cobertura del módulo `analisis` (líneas / ramas):** dominio 100 / 97,3 %; aplicación 100 / 91,6 %; adaptador Prisma 100 / 88,9 %; rutas 98,4 / 75,5 %. `aplicacion/puertos.ts` figura con 0 % porque solo declara tipos.
- **Ejecuciones anteriores:**
  1. 1601/1603. Dos expectativas fijaban el estado anterior al cambio: la lista exacta de tablas (`esquema.test.ts`) y los campos de `estados` (`incidentes.test.ts`). Se actualizaron.
  2. 1601/1603. La prueba de contrato nueva provocaba el 503 renombrando `sugerencias_duplicado` mientras el procesador del arnés seguía entregando eventos. Superó el tiempo límite y dejó la tabla renombrada para la prueba siguiente. Se sustituyó por una app aparte con el servicio averiado, como en otras secciones del contrato. Es un defecto de la prueba, no del producto.

## Prueba manual

- **Resultado:** el responsable la realizó el 29/11/2026 contra `ayni_safe_dev` e informó que un reporte se puede vincular a otro desde la sugerencia (pasos 2, 3 y 5).
- **Sin informar:** el descarte con «No es el mismo hecho» (paso 4) y el caso que no debe sugerirse (paso 6).

Pasos previstos:


1. Iniciar la API y la web contra `ayni_safe_dev`. Al arrancar, el consumidor nuevo procesa una vez los eventos anteriores, así que los incidentes existentes también se evalúan.
2. Registrar desde la app dos robos en el mismo lugar (a menos de 300 m) con poca diferencia de tiempo, en un distrito con sede PNP.
3. En el panel, como operador de esa sede, abrir uno de los dos: el bloque «Posibles duplicados» muestra el otro con distancia y diferencia.
4. Tomar el caso y elegir «No es el mismo hecho» con motivo: la sugerencia desaparece de ambos casos.
5. Repetir con otro par y elegir «Vincular a este caso»: el diálogo trae la referencia; al confirmar, el caso queda vinculado y la sugerencia desaparece.
6. Comprobar que un tercer reporte de otra categoría o lejano no aparece.

## No verificado

- El descarte y el caso negativo de la prueba manual (pasos 4 y 6), que el responsable no informó.
- El rendimiento de la búsqueda con volumen grande: no hay índice espacial; se decidió así para el piloto (`design.md`, Non-Goals). Entra en el informe de BD del cambio 6.
- La decisión 6 (motivo obligatorio en el descarte) espera la confirmación del responsable.
- La app móvil no cambia.
