# Informe de base de datos y caché

- **Fecha:** 01/12/2026.
- **Criterio:** 5 de la [rúbrica](../criterios-entrega-sprint-2.md): migraciones reproducibles, integridad, transacciones y concurrencia, planes de consultas, índices, mediciones y una decisión razonada sobre la caché.
- **Versión probada:** código de la etiqueta `sprint2-entrega`, compilado (`dist`). **No se modificó el producto**: los índices probados viven solo en la copia y se eliminaron al terminar.
- **Datos en bruto:** [bd-cache/](bd-cache/): [latencias-http.json](bd-cache/latencias-http.json), los 16 registros de planes reales en [planes/](bd-cache/planes/), las pruebas de índices en [indices/](bd-cache/indices/) y el [escalado del resumen](bd-cache/escalado-resumen.json).

## Resumen

1. Con **21.393 incidentes**, las consultas habituales (bandeja, mapas, avisos, historial y resumen del operador) responden en **3 a 96 ms de mediana** por HTTP, con la base de datos entre menos de 1 y 91 ms.
2. **Hay un defecto de rendimiento real en el resumen del administrador y en los indicadores:** tardan **11,7 a 21 s** (máximo 27 s). La causa, confirmada con el plan, es un barrido completo de `asignaciones_incidente` por cada incidente de la ventana (costo proporcional al producto de ambos volúmenes).
3. Un índice sobre `asignaciones_incidente (incidente_id, asignada_en)` lo lleva a **32 ms, 70 ms y 90 ms** (mejora de 133 a 478 veces) sin afectar a nada más. **No se aplicó:** la versión está congelada. Se propone como migración posterior.
4. Un índice FIFO sobre `enrutamientos_incidente (registrado_en, incidente_id)` baja la bandeja de ~25 ms a **0,4 ms**, pero **empeora el filtro «sin tomar»** (de 19 a 49 ms) con estos datos. Se documenta como resultado negativo y no se recomienda aplicarlo sin datos realistas.
5. **Decisión de caché (01/12/2026, reemplazada el 02/12/2026): sin Redis ni caché de aplicación en el MVP.** Las lecturas públicas ya usan caché HTTP; lo que parecía pedir una caché (el resumen de 15 s) se corrige con un índice. **El responsable revirtió esta decisión: ver «Actualización del 02/12/2026».**

## Actualización del 02/12/2026: índice migrado y caché de aplicación

Cambio OpenSpec [cache-resumen-indice](../../openspec/changes/cache-resumen-indice/). El responsable decidió el 01/12/2026 que la caché deja de ser opcional («ya no es un MVP»: la primera entrega ocurrió y la rúbrica pide una estrategia de caché implementada). **Esto reemplaza la decisión «sin Redis» de este informe**; el análisis que la sustentaba sigue siendo válido y el orden de las medidas también: primero el índice, después la caché.

**Qué se implementó** (código posterior a la etiqueta `sprint2-entrega`):
- Migración `20261209100000_indice_asignaciones_primera`: `CREATE INDEX asignaciones_incidente_primera ON asignaciones_incidente (incidente_id, asignada_en)`, el índice propuesto en el hallazgo 1.
- Puerto `CachePort` con adaptadores en memoria (valor por defecto) y Redis (`REDIS_URL`), con una sola ejecución por clave, espera máxima de 200 ms y degradación sin error (ver el [README de la API](../../apps/api/README.md#cache-de-aplicacion)).
- Se guardan **solo** el resumen del administrador (30 s) y los indicadores por rol, ámbito y periodo (60 s). **No se guarda el resumen del operador**: incluye sus casos «míos» y se consulta justo después de actuar. Las respuestas incluyen `calculadoEn` y la web lo muestra.
- Qué contiene una entrada: cifras agregadas del área o de la sede, con el umbral de cinco ya aplicado. Ninguna entrada tiene descripciones, teléfonos, datos sanitarios ni incidentes individuales, así que no puede reexponer un incidente retirado ni saltarse permisos; la clave lleva rol y ámbito, nunca datos personales.

**Planes con el índice migrado** ([migrado/](bd-cache/migrado/), misma consulta y parámetros que los planes del hallazgo 1, base `ayni_safe_carga` con 21.395 incidentes; mejor de 3 ejecuciones de `EXPLAIN (ANALYZE, BUFFERS)`):

| Consulta | Antes (plan capturado) | Con la migración | Búsqueda de la primera asignación |
|---|---|---|---|
| Resumen, administrador | 30.680 ms | **32,7 ms** | usa `asignaciones_incidente_primera` |
| Indicadores, administrador | 15.570 ms | **68,9 ms** | ídem |
| Indicadores, operador | 11.660 ms | **83,6 ms** | ídem |
| Bandeja, primera página (control) | 25,0 ms | 23,3 ms | sin regresión |
| Bandeja, «sin tomar» (control) | 20,3 ms | 12,2 ms | sin regresión |

**Medición por HTTP de la API compilada** (misma máquina; [cache/](bd-cache/cache/); script [medir-cache.mjs](../../apps/api/carga/medir-cache.mjs)). «Primera» es la primera solicitud tras arrancar la API (sin entrada, calcula contra la base; **una sola medida**) y «siguientes» son 30 solicitudes seguidas dentro de la vigencia (p50 y p95):

| Endpoint | 1. Sin índice, caché en memoria | 2. Con índice, caché en memoria | 3. Con índice, caché en Redis |
|---|---|---|---|
| Resumen, administrador: primera | 15.294 ms | 49,7 ms | 55,8 ms |
| Resumen, administrador: siguientes | 1,8 / 2,3 ms | 2,0 / 2,5 ms | 3,6 / 5,7 ms |
| Indicadores, administrador: primera | 15.435 ms | 70,1 ms | 74,6 ms |
| Indicadores, administrador: siguientes | 1,6 / 2,2 ms | 2,0 / 2,3 ms | 3,4 / 4,6 ms |
| Indicadores, operador: primera | 11.746 ms | 93,1 ms | 90,5 ms |
| Indicadores, operador: siguientes | 2,5 / 3,1 ms | 2,5 / 3,0 ms | 5,0 / 7,1 ms |
| Resumen, operador (no se guarda): p50 / p95 | 50,5 / 54,3 ms | 50,1 / 52,8 ms | 50,5 / 59,5 ms |

En todas las solicitudes de un mismo grupo, `calculadoEn` fue idéntico (la entrada se sirvió de la caché). Con Redis detenido a mitad de la prueba, el resumen del administrador respondió 200 en 29–31 ms recalculando cada vez, sin error y registrando el fallo sin URL ([4-redis-caido.txt](bd-cache/cache/4-redis-caido.txt)).

**Lectura honesta de los números:**
- **El índice resuelve el defecto; la caché no.** Con el índice, la consulta cuesta 50–93 ms. La caché reduce las consultas repetidas a unos 2–5 ms, pero la primera tras vencer cada entrada (30 o 60 s) cuesta lo mismo que sin caché. Sin el índice, esa primera consulta seguiría tardando 12–15 s y se repetiría cada 30–60 s.
- **Ganancia modesta con el índice:** de unos 50–90 ms a 2–5 ms. Se justifica por la rúbrica y por evitar que varias sesiones del panel repitan agregados sobre todo el área, no porque sin ella el sistema fuera lento.
- **Redis es más lento que la memoria en esta medición** (3,4–5 ms frente a 1,6–2,5 ms): añade un salto de red local. Con una sola instancia, la memoria basta; Redis aporta persistencia entre reinicios y un camino hacia varias instancias.

**Limitaciones:** la «primera» es una sola medida por celda; las «siguientes» son 30 solicitudes en una ventana de menos de 30 s; la API, PostgreSQL y Redis (contenedor local) están en la misma laptop y **no se midió contra Render ni Render Key Value**; los datos son sintéticos y concentrados (ver «Entorno y datos»); no se midió con varias sesiones simultáneas ni con carga (k6). La prueba con Redis real se ejecuta con `REDIS_TEST_URL` y se omite sin esa variable.

## Entorno y datos

| Elemento | Valor |
|---|---|
| Servidor | PostgreSQL 18.1 local, en la laptop del responsable (24 núcleos lógicos, Windows 11). Cliente: la API compilada, en la misma máquina, sin latencia de red. |
| Configuración | `shared_buffers` 160 MB, `effective_cache_size` 5 GB, `work_mem` 4 MB, `random_page_cost` 4. |
| Base | Copia `ayni_safe_carga`: 393 MB, con las 25 migraciones del repositorio. |
| Volumen | **21.393 incidentes**, 21.393 envíos y enrutamientos, 26.789 participaciones, 21.389 asignaciones, 42.806 filas de historial, 48.168 avisos y 85.573 eventos. |
| Cómo se generó | Con el [arnés de carga](../../apps/api/carga/README.md): 20.875 registros nuevos de invitados en 3 minutos, más los 518 de ensayos anteriores. Datos sintéticos. |
| Estadísticas | `VACUUM (ANALYZE)` antes de medir. |

**Representatividad: léase con estas salvedades.**
- **Datos concentrados:** todos los incidentes caen dentro de un cuadrado de unos 2,2 km de lado y en pocos minutos, y casi todos tienen un responsable asignado automáticamente (cada sede tiene un solo operador). Es una distribución artificial.
- **Publicaciones sembradas por SQL:** el mapa público solo muestra incidentes publicados y la carga no publicó ninguno. Se sembraron **1.500 publicaciones vigentes** con la misma forma que escribe la API ([preparar-medicion-bd.mjs](../../apps/api/carga/preparar-medicion-bd.mjs)).
- **El volumen supera con mucho el esperable en el piloto.** Sirve para ver cómo escalan las consultas, no para predecir la latencia del piloto.
- **Consumidor de análisis en pausa durante la medición** (ver «Hallazgo 4»): sus reintentos pendientes se pusieron en espera 24 h para que no compitiera por CPU. No se borró nada.

## Método

1. En la copia se activó `auto_explain` (`log_analyze`, `log_buffers`) y el registro de sentencias con parámetros. Así PostgreSQL deja el **plan real, con tiempos y buffers, de cada consulta que ejecuta la API**, y no una reconstrucción manual.
2. Un script ([medir-consultas.mjs](../../apps/api/carga/medir-consultas.mjs)) inicia sesión como operador y administrador y, por endpoint: 3 solicitudes de calentamiento y **30 medidas** (p50, p95 y máximo). Si la primera solicitud pasa de 2 s, usa **5 medidas** (se declara).
3. Después, una solicitud aislada por endpoint cuyo fragmento de registro se guarda por posiciones de archivo.
4. Un segundo script ([probar-indices.mjs](../../apps/api/carga/probar-indices.mjs)) toma el SQL y los parámetros exactos del registro y ejecuta `EXPLAIN (ANALYZE, BUFFERS)` antes y después de crear cada índice candidato.

**Una primera pasada se descartó.** Detecté que el consumidor de análisis seguía procesando en segundo plano (cientos de inserciones por ventana de 1,6 s). Pausé sus reintentos, comprobé que no quedaban consultas activas y **repetí toda la medición**. Las ventanas definitivas tienen 0 inserciones de fondo.

## Resultados por endpoint

Mediciones HTTP de la API en la misma máquina. «BD» es el tiempo de ejecución de la consulta más costosa de esa solicitud, tomado del plan real.

| Endpoint | n | p50 (ms) | p95 (ms) | Máx (ms) | BD (ms) | Buffers | Acceso observado en el plan |
|---|---|---|---|---|---|---|---|
| Bandeja, primera página | 30 | 29,9 | 33,8 | 34,3 | 25,0 | 1.334 | `Seq Scan` de incidentes, enrutamientos y participaciones (21.393, 21.393 y 15.308 filas) y orden «top-N» |
| Bandeja, página 40 del cursor | 30 | 28,8 | 31,4 | 32,9 | 23,8 | 1.341 | El mismo plan: el cursor no recorta el barrido |
| Bandeja, «sin tomar» | 30 | 25,4 | 39,3 | 75,2 | 20,3 | 1.660 | Igual, más un anti-join con asignaciones |
| Bandeja, «míos» | 30 | 40,8 | 53,8 | 63,8 | 32,6 | 1.799 | Igual, con las asignaciones activas |
| Mapa público | 30 | 9,2 | 13,0 | 22,1 | 5,6 | 455 | Unión de las 1.507 publicaciones con incidentes |
| Mapa público, por categoría | 30 | 7,6 | 11,0 | 11,4 | 3,6 | 455 | Igual |
| Mapa operativo, 7 días | 30 | 39,0 | 47,7 | 60,0 | 32,1 | 2.691 | Igual que la bandeja |
| Avisos, lista | 30 | 3,4 | 4,1 | 4,4 | menos de 1 | — | Índice `avisos_usuario_recientes` |
| Avisos, no leídos (límite 20) | 30 | 3,0 | 4,0 | 6,2 | menos de 1 | — | Índice de no leídos |
| Avisos, contador | 30 | 12,7 | 17,9 | 18,0 | 13,2 | 1.721 | `Seq Scan` de avisos: el operador de prueba tiene 26.146 de 48.168 |
| Historial, operador | 30 | 96,0 | 120,1 | 134,8 | 91,0 | 142.064 | `Seq Scan` de historial (42.806) y un subplan por fila |
| Historial, administrador | 30 | 41,2 | 47,1 | 52,5 | 58,6 | 1.453 | `Seq Scan` de historial |
| Resumen, operador | 30 | 63,1 | 84,1 | 85,7 | 67,2 | 77.717 | `Seq Scan` y conteos de la sede |
| **Resumen, administrador** | **5** | **21.007,7** | **27.242,6** | **27.242,6** | **30.680** | **7.061.411** | **`Nested Loop` con `Seq Scan` de asignaciones por incidente** |
| **Indicadores, operador** | **5** | **11.701,5** | **19.688,3** | **19.688,3** | **11.660** | **5.156.408** | Igual |
| **Indicadores, administrador** | **5** | **15.878,3** | **16.542,4** | **16.542,4** | **15.570** | **7.124.288** | Igual |

El `Seq Scan` sobre tablas de 21.000 filas no es un problema por sí mismo: a este tamaño cuesta de 1 a 3 ms y el planificador lo elige con razón. Lo que importa es cuánto crece.

## Hallazgo 1 (crítico): resumen del administrador e indicadores

**Plan real** del resumen del administrador (30.680 ms, 7.061.411 buffers):

```
Nested Loop  (actual time=6.179..30598 rows=21386)
  ->  Seq Scan on incidentes i            (rows=21393)
  ->  Aggregate  (actual time=1.427 loops=21393)         -- por cada incidente
        ->  Seq Scan on asignaciones_incidente
              Filter: (incidente_id = i.id)
              Rows Removed by Filter: 21388              -- por cada incidente
```

La consulta calcula «minutos hasta la asignación»: para cada incidente de la ventana busca `min(asignada_en)` en `asignaciones_incidente`. Esa tabla solo tiene un índice parcial (`asignaciones_una_activa`, con `WHERE activa`), que no sirve para esa búsqueda, así que cada incidente recorre las 21.389 filas: unos **458 millones de comparaciones**. Los indicadores (operador y administrador) usan el mismo patrón.

**Escalado, medido:** el tiempo es lineal en los incidentes de la ventana, con la tabla de asignaciones fija (21.389 filas).

| Incidentes en la ventana | Tiempo de la subconsulta |
|---|---|
| 500 | 382 ms |
| 1.000 | 757 ms |
| 2.000 | 1.529 ms |
| 5.000 | 3.668 ms |
| 10.000 | 7.344 ms |
| 21.000 | 15.514 ms |

Son unos 0,74 ms por incidente. Como el barrido por incidente crece con el tamaño de la tabla de asignaciones, el costo total crece con el **producto de ambos volúmenes** (cuadrático si los dos crecen juntos). **Estimación (extrapolada del modelo, no medida):** con unos 1.000 incidentes y 1.000 asignaciones sería del orden de 35 ms, y con unos 5.000 de ambos, de 1 s. A la escala del piloto el defecto es invisible; aparece cuando el volumen sube.

**Índice probado, solo en la copia** (creación 116 ms, 864 kB):

```sql
CREATE INDEX prueba_asignaciones_primera ON asignaciones_incidente (incidente_id, asignada_en);
```

| Consulta | Antes | Después | Mejora | Buffers (antes → después) |
|---|---|---|---|---|
| Resumen, administrador | 15.353 ms | **32,1 ms** | 478 veces | 7.061.411 → 44.508 |
| Indicadores, administrador | 15.759 ms | **70,0 ms** | 225 veces | 7.124.288 → 43.987 |
| Indicadores, operador | 11.980 ms | **90,3 ms** | 133 veces | 5.156.408 → 105.211 |
| Bandeja, primera página (control) | 25,6 ms | 23,3 ms | sin cambio | 1.334 → 1.334 |
| Bandeja, «sin tomar» (control) | 18,4 ms | 17,9 ms | sin cambio | 1.660 → 1.660 |

Las consultas de control no empeoran. **Propuesta de migración posterior a la entrega** (no incluida en la versión congelada):

```sql
CREATE INDEX asignaciones_incidente_primera ON asignaciones_incidente (incidente_id, asignada_en);
```

**Una observación sobre la interfaz:** hoy se retiró la tarjeta «Tiempo hasta la asignación» del Inicio del administrador, pero su dato se sigue calculando en el servidor (es el subselect lento). La sección «Indicadores» sí lo muestra.

## Hallazgo 2: la bandeja y el orden FIFO

La bandeja ordena por `e.registrado_en, e.incidente_id` de `enrutamientos_incidente`. Su único índice con ese orden, `enrutamientos_pendientes_fifo`, es parcial (solo `ENRUTAMIENTO_PENDIENTE`) y no lo puede usar. Para devolver 51 filas, PostgreSQL une las 15.308 participaciones de la sede, las ordena con «top-N» y descarta el resto. Cuesta unos 25 ms con este volumen y crece linealmente.

**Índice probado, solo en la copia** (las mismas columnas del índice parcial existente, pero sin su filtro; creación 54 ms, 864 kB):

```sql
CREATE INDEX prueba_enrutamientos_fifo ON enrutamientos_incidente (registrado_en, incidente_id);
```

| Consulta de la bandeja | Antes | Después | Buffers (antes → después) |
|---|---|---|---|
| Primera página | 23,5 ms | **0,4 ms** | 1.334 → 500 |
| Página 40 del cursor | 24,6 ms | **0,4 ms** | 1.341 → 560 |
| «Míos» | 36,5 ms | **0,5 ms** | 1.799 → 702 |
| **«Sin tomar»** | 19,3 ms | **48,9 ms (peor)** | 1.660 → **109.593** |

**Resultado negativo.** Con el índice, el planificador recorre el orden FIFO para evitar la ordenación, pero el filtro «sin tomar» descarta casi todo: en esta copia solo 7 de 21.393 incidentes no tienen responsable (la asunción automática los asigna). Tiene que recorrer casi todo el índice para encontrar 51 filas, y la consulta empeora 2,5 veces. En datos reales, donde «sin tomar» sea frecuente, el resultado podría ser distinto, y **no se midió**.

**Conclusión:** a este volumen la bandeja ya responde en ~30 ms por HTTP; el índice reduce la parte de base de datos a menos de 1 ms, pero no resuelve un problema actual y trae un caso peor. **No se recomienda aplicarlo sin validarlo con datos realistas.** Es una opción para cuando la bandeja de una sede supere los cientos de miles de filas.

## Hallazgo 3: historial

El historial del operador (96 ms de mediana, 142.064 buffers) hace un `Seq Scan` de las 42.806 filas de la ventana y, por cada una, una búsqueda en `participaciones_incidente` (42.806 sondeos por el índice `participaciones_una_por_sede`). **Crece linealmente con el historial de la ventana.** No se probó ningún índice: la ordenación es por `date_trunc('milliseconds', creado_en)`, expresión que depende de la zona horaria y que PostgreSQL no permite indexar. Es aceptable a este volumen; es la siguiente consulta a vigilar si el historial crece. El filtro de periodo (7 días en esta medición, según los parámetros del plan) acota el barrido.

## Hallazgo 4: el consumidor de análisis con datos concentrados

No es una lectura crítica, pero apareció durante el poblado y es relevante para la capacidad:

- Con los 21.393 incidentes, la tabla `sugerencias_duplicado` llegó a **929.095 filas (232 MB)**, con una media observada de 52,7 sugerencias por incidente (máximo 145) en una muestra intermedia de 414.350 filas.
- El procesador de análisis fue **el consumidor más lento**: al terminar el poblado quedaban unas **38.000 entregas pendientes** de análisis y avanzaba a unas 10 por segundo (83 en 8 s en una comprobación), mientras que enrutamiento y avisos terminaron en minutos.
- **Causa probable, no verificada:** todos los puntos sintéticos están dentro de un cuadrado de unos 2,2 km de lado y en pocos minutos, así que casi cada incidente es candidato a duplicado de cientos de otros (parámetros vigentes: 300 m, 2 horas, misma categoría). Es el peor caso para este consumidor y no refleja una distribución real de incidentes.
- No se midió con una distribución geográfica realista. Queda como riesgo declarado.

## Índices existentes que se revisaron

| Tabla | Índices relevantes | Observación |
|---|---|---|
| `incidentes` | clave primaria, `incidentes_duplicados (principal_id)`, `incidentes_cerrado_en` | Sin índice por `registrado_en` ni `estado`: las consultas de conteo hacen `Seq Scan`; a 21.000 filas cuesta 1 a 2 ms. |
| `enrutamientos_incidente` | `enrutamientos_pendientes_fifo (registrado_en, incidente_id) WHERE resultado = 'ENRUTAMIENTO_PENDIENTE'` | Es parcial: sirve solo para los pendientes de designación. No hay un índice FIFO general (ver Hallazgo 2). |
| `participaciones_incidente` | `participaciones_sede_incidente (sede_id, incidente_id)` y la restricción única `participaciones_una_por_sede (incidente_id, sede_id)` | La restricción única la usa el historial. |
| `asignaciones_incidente` | `asignaciones_una_activa` y `asignaciones_activas` (ambos parciales, `WHERE activa`) | **No cubre la búsqueda por `incidente_id` de las asignaciones no activas** (Hallazgo 1). |
| `historial_incidente` | `historial_incidente_orden (incidente_id, creado_en, id)` | No sirve para el listado general por fecha. |
| `avisos` | `avisos_usuario_recientes`, `avisos_usuario_no_leidos` (parcial), `avisos_vencimiento` | Lista y no leídos: menos de 1 ms. El contador hace `Seq Scan` porque el usuario de prueba concentra más de la mitad de la tabla. |
| `publicaciones_incidente` | `publicaciones_vigentes (vence_en)` (parcial), `publicaciones_distrito_ocurrencia` | Con 1.507 filas el planificador prefiere el barrido; 5,6 ms. |

## Decisión sobre la caché (01/12/2026, reemplazada el 02/12/2026)

> Reemplazada por la «Actualización del 02/12/2026». Se conserva el análisis original.

**No se agrega Redis ni una caché de aplicación en el MVP.** Razones, con evidencia:

1. **Las lecturas críticas ya son rápidas.** A 21.393 incidentes, todas las consultas habituales responden en menos de 100 ms de mediana por HTTP. En el [ensayo de carga](carga-progresiva.md), con la mezcla de operaciones a 1.000 VU, el p95 global fue de 314,5 ms y no hubo errores.
2. **Lo único lento no necesita una caché, sino un índice.** El resumen del administrador y los indicadores (15 s) pasan a menos de 100 ms con un índice de 864 kB. Poner una caché delante ocultaría el defecto y obligaría a decidir cuándo invalidarla.
3. **Las lecturas públicas ya usan caché HTTP del navegador y de intermediarios:** `GET /publico/mapa` con `Cache-Control: public, max-age=30` y `GET /publico/contenido` con `max-age=300`, ambas con `ETag`.
4. **Una caché de aplicación añade infraestructura y complejidad** (otro servicio que operar, invalidación y datos obsoletos) en un alojamiento gratuito, sin una medida que la justifique.

**Candidatos si más adelante hace falta**, en este orden: (a) `GET /publico/territorio/limites`, que devuelve 228 KB de geometrías estáticas en 9,7 ms de mediana pero con `Cache-Control: no-store`, así que cada carga del mapa las descarga completas (se aplicaría caché HTTP con `ETag`); (b) el resumen del administrador, si tras el índice sigue siendo costoso, con una caché de 30 a 60 s; (c) una caché compartida solo si hay varias instancias de la API.

**Criterio para revisar esta decisión:** un p95 sostenido por encima de 500 ms en una lectura crítica, o una CPU de la base cerca del 70 % durante la carga.

## Integridad, migraciones y concurrencia

Evidencia que ya existe; **no se repitió hoy**, salvo que la suite completa de la API (111 suites, 1.762 pruebas) se ejecutó contra una base PostgreSQL real.

- **Migraciones:** 25 migraciones ordenadas en `apps/api/prisma/migrations/`. La base de prueba de Jest se prepara aplicándolas con `prisma migrate deploy` (`test/preparar-bd.ts`). La copia de este informe se creó con `pg_dump` y `pg_restore` a partir de la base de desarrollo.
- **Integridad:** restricciones `CHECK` en la base, por ejemplo la coherencia de cierre de un incidente, el vencimiento de siete días de una publicación o la coherencia de la prioridad (ver `incidentes_cierre_coherente` y `publicaciones_vencimiento`).
- **Transacciones y atomicidad:** actuación, cambio e historial se confirman o se revierten juntos (EQ-05, [p6-atencion](p6-atencion.md)); la alta de sede con su operador inicial es atómica (EQ-12, [p3-organizacion](p3-organizacion.md)).
- **Concurrencia:** carrera de asunción con respuestas 201 y 409 sobre PostgreSQL real (EQ-20); idempotencia de los envíos por clave. Ver la [matriz EQ](matriz-eq.md).
- **Procesamiento asíncrono:** Outbox transaccional con reintentos; el ensayo de carga confirmó que 23.866 registros produjeron 23.883 entregas de enrutamiento procesadas, sin pérdidas ([carga-progresiva](carga-progresiva.md)).

## Límites

- **Una sola máquina y sin red:** API y PostgreSQL en la misma laptop. En producción (Render y Neon) cada consulta suma el viaje de red, y una solicitud con varias consultas lo multiplica. Estas cifras no son las de producción.
- **Caché caliente:** todo el conjunto de trabajo estaba en memoria (los planes muestran solo `shared hit`). **No se midió con caché fría ni con la base mayor que la memoria.**
- **Una distribución de datos artificial** (ver «Representatividad») y **un solo operador** de medición: una sede con 15.308 participaciones. Sedes más pequeñas serían más rápidas.
- **Treinta repeticiones por endpoint, una sola corrida.** En los tres endpoints lentos solo cinco. Los p95 y máximos de esos tres son orientativos.
- **No se midió bajo concurrencia** de estas consultas: el [ensayo progresivo](carga-progresiva.md) mide la mezcla de operaciones, no cada consulta por separado.
- **Los índices probados no se aplicaron** a la versión congelada ni se validaron con una migración real.
- **Los números de los planes son del servidor de la copia** y la unión con el cliente HTTP puede variar unos milisegundos.

## Cómo reproducirlo

Desde la raíz del repositorio, con PostgreSQL local encendido:

1. `bash apps/api/carga/preparar-bd.sh`
2. `bash apps/api/carga/iniciar-api.sh` (en otra terminal)
3. Poblar: `k6 run -e BASE_URL=http://127.0.0.1:3100 -e POR_MINUTO=7200 -e DURACION=3m -e EJECUCION=bd1 apps/api/carga/k6/eq02-registro.js`
4. Esperar a que el Outbox se vacíe, salvo el análisis: `cd apps/api && node carga/verificar-persistencia.mjs bd1 <TOTAL>`
5. `cd apps/api && node carga/preparar-medicion-bd.mjs`, y reiniciar la API de carga.
6. `cd apps/api && node carga/medir-consultas.mjs ../../docs/validacion/bd-cache 30`
7. `cd apps/api && node carga/probar-indices.mjs ../../docs/validacion/bd-cache`
