# Evidencia de carga: ensayo progresivo hasta 1.000 VU (EQ-01, perfil académico)

- **Fecha:** 01/12/2026.
- **Ejecución:** `prog1`. Se ejecutó una sola vez.
- **Escenario:** [EQ-01](../01-analisis-del-sistema/08-escenarios-atributos-calidad.md) con el perfil de carga académico del 29/11/2026. El techo de **1.000 VU** es un límite declarado del entorno frente a las 2.000 VU de la consigna: **no se presenta como cumplimiento de esa cifra**.
- **Versión probada:** código de la etiqueta `sprint2-entrega`, compilado (`dist`).
- **Arnés:** [apps/api/carga](../../apps/api/carga/README.md). Datos en bruto: [progresiva-prog1.json](carga/progresiva-prog1.json), [recursos-progresiva.csv](carga/recursos-progresiva.csv) y [persistencia-prog1.json](carga/persistencia-prog1.json).

## Entorno y configuración

| Elemento | Valor |
|---|---|
| Máquina | La laptop del responsable (24 núcleos lógicos, Windows 11). API, PostgreSQL 18 y k6 en la misma máquina. |
| API | Una instancia de Node 24 (un solo proceso), compilada, puerto 3100, `EMAIL_ADAPTER=prueba`, `EVIDENCIAS_ADAPTADOR=deshabilitado`, sin push. |
| Base de datos | Copia aislada `ayni_safe_carga` de la base de desarrollo, con 17 incidentes de partida. |
| Generador | k6 v2.4.0. |
| Etapas | 10, 50, 100, 200, 500 y 1.000 VU. Cada una con 30 s de rampa y 60 s de meseta, más una recuperación final de 60 s. |
| Mezcla por iteración | 70 % mapa público, 10 % contenido público y 20 % registro de incidente como invitado. Cada VU espera de 1 a 2 s entre iteraciones. |
| Umbrales evaluados (EQ-01, propuesta) | p95 menor de 3.000 ms y menos del 1 % de errores técnicos, por etapa. |
| Criterio de parada | Más del 50 % de errores (no se activó). |

Cada solicitud de registro simula una IP distinta (`X-Forwarded-For`, con `TRUST_PROXY_HOPS=1` en este entorno): un invitado tiene un límite de 10 registros por hora por IP y, con una sola IP real, el generador lo habría activado. **Los límites por IP no se ejercitan en este ensayo.**

## Resultados por etapa

La latencia se mide solo en la meseta de cada etapa.

| Etapa (VU) | VU alcanzados | Solicitudes | Solicitudes/s | p50 (ms) | p95 (ms) | p99 (ms) | Máx (ms) | Errores | p95 del registro (ms) | Cumple p95 < 3.000 |
|---|---|---|---|---|---|---|---|---|---|---|
| 10 | 10 | 399 | 6,7 | 2,4 | 18,4 | 37,0 | 139 | 0 % | 29,3 | Sí |
| 50 | 50 | 2.002 | 33,4 | 2,1 | 15,8 | 22,4 | 41 | 0 % | 21,9 | Sí |
| 100 | 100 | 3.990 | 66,5 | 1,6 | 12,1 | 19,6 | 143 | 0 % | 19,0 | Sí |
| 200 | 200 | 7.970 | 132,8 | 1,5 | 11,0 | 14,8 | 138 | 0 % | 14,8 | Sí |
| 500 | 500 | 19.975 | 332,9 | 1,8 | 17,5 | 28,0 | 78 | 0 % | 28,0 | Sí |
| **1.000** | **1.000** | **37.905** | **631,8** | **25,9** | **314,5** | **1.010,7** | **1.396** | **0 %** | **1.013,4** | **Sí** |
| Recuperación | ver nota | 19.181 | 319,7 | 8,2 | 337,7 | 1.183,1 | 1.327 | 0 % | 1.179,1 | Sí |

**Totales de la ejecución:** 118.894 solicitudes, 197,7 solicitudes/s de media, **0 solicitudes fallidas**, 23.866 registros confirmados (201) y ninguno fallido, y 1.000 VU como máximo. Ningún umbral se incumplió.

**Nota sobre «Recuperación».** Esa ventana es la rampa de bajada de 1.000 a 10 VU. Al empezar aún hay 1.000 VU, y por eso su máximo de VU es 1.000 y sus latencias se parecen a las de la etapa de 1.000. **No mide la recuperación con baja carga** y no debe leerse como tal.

## Lo que muestran los números

- **Hasta 500 VU el sistema no se acerca a los límites:** el p95 se mantiene entre 11 y 18 ms y el p99, por debajo de 28 ms.
- **Entre 500 y 1.000 VU aparece el punto de quiebre:** el p95 pasa de 17,5 a 314,5 ms (18 veces) y el p99, de 28 a 1.011 ms (36 veces). El máximo sube de 78 ms a 1,4 s. Sigue muy por debajo del umbral de 3 s y sin errores.
- **El registro se degrada más que las lecturas** en la etapa de 1.000 VU: su p95 es 1.013 ms, frente a 314,5 ms de todas las operaciones.
- **No se probó una etapa por encima de 1.000 VU.** No hay evidencia de dónde empiezan los errores.

## Recursos (muestreo cada 5 s)

| Recurso | Máximo | p95 de las muestras | Lectura |
|---|---|---|---|
| CPU de la API | 114 % de un núcleo | 97 % | Un proceso de Node usa casi un núcleo completo (de 24) en la carga máxima. |
| CPU de PostgreSQL (suma de procesos) | 97 % de un núcleo | 91 % | Cerca de un núcleo. |
| CPU de k6 | 34 % de un núcleo | 25 % | El generador no limitó la carga. |
| Memoria de la API | 423 MB | 419 MB | — |
| Memoria de PostgreSQL | 1.079 MB | 952 MB | — |
| Conexiones a la base | 11 | 11 | Tope estable del conjunto de conexiones. |

**Lectura (inferida, no demostrada):** que el proceso de la API se acerque a un núcleo es consistente con el punto de quiebre entre 500 y 1.000 VU, porque Node ejecuta el código de la aplicación en un solo hilo. No se hizo un perfil de CPU ni se probó una segunda instancia, así que esta es una hipótesis y no una causa confirmada.

## Persistencia y procesamiento asíncrono

Verificado con [persistencia-prog1.json](carga/persistencia-prog1.json), con la API en reposo:

| Comprobación | Resultado |
|---|---|
| Registros confirmados por k6 frente a envíos existentes en la base | **23.866 = 23.866** |
| Entregas del Outbox no procesadas | **0** (ninguna pendiente, en proceso ni fallida) |
| `operaciones.enrutamiento` | 23.883 procesadas = 23.866 registros + 17 incidentes que ya tenía la copia |
| `alertas.avisos` | 71.644 procesadas |
| `analisis.duplicados` | 71.643 procesadas |

La diferencia de 1 entre los dos últimos se explica: `alertas.avisos` también consume el evento `OperadorSuspendido`, y la copia traía uno de su historial. Los eventos son: 23.883 `IncidenteRegistrado`, 23.887 `EnrutamientoResuelto` y 47.756 `HechoIncidente`.

Al terminar la carga, una primera verificación encontró 2.395 entregas sin completar (2.378 pendientes y 17 en proceso, todas de `analisis.duplicados`). Se vaciaron en los minutos siguientes, con la API ya sin carga. **El procesamiento asíncrono no terminó al ritmo de la carga máxima, pero no perdió ni duplicó nada.** No se midió cuánto tardó en vaciarse ni cuándo empezó a acumularse.

## Límites

- **Una sola ejecución:** no hay repeticiones ni varianza entre corridas.
- **Una sola máquina:** la API, PostgreSQL y k6 comparten la laptop; los resultados dependen de ella y no son extrapolables a Render ni a otro hardware.
- **Una sola instancia de la API:** esto no acredita EQ-01 con dos instancias ni EQ-03.
- **Mesetas de 60 s:** son cortas para afirmar estabilidad sostenida; muestran el comportamiento a cada nivel, no su resistencia en el tiempo.
- **Resolución del muestreo:** 5 s. Picos más breves pueden no aparecer. Las medias del CSV incluyen minutos con la API en reposo antes y después del ensayo, así que no son medias de carga. El CSV tiene también algunas muestras negativas de CPU de k6 al terminar su proceso; no afectan los máximos.
- **Datos sintéticos y mezcla simplificada:** solo invitados, sin fotos, correos ni push, con una distribución de operaciones fija y el mismo punto geográfico aproximado.
- **Arranque en frío:** no se separó. La etapa de 10 VU incluye el calentamiento de la API.
- **No ejercita:** los límites por IP, la subida de fotos, el envío real de correo y el push, ni la lectura de la bandeja institucional.
- **Techo de 1.000 VU:** no se alcanzaron los 2.000 VU de la consigna.

## Pendiente

- **EQ-02** (50 registros por minuto durante 10 minutos, p95 de 2 s o menos, menos del 1 % de errores): se mide en una ejecución aparte, con la base recreada.
- **EQ-07 y EQ-14:** no los cubre este arnés.
