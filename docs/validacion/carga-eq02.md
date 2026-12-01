# Evidencia de EQ-02: registro de incidentes con carga sostenida

- **Fecha:** 01/12/2026.
- **Ejecución:** `eq02a`. Se ejecutó una sola vez.
- **Escenario:** [EQ-02](../01-analisis-del-sistema/08-escenarios-atributos-calidad.md), con la meta aprobada el 29/11/2026.
- **Meta:** con 50 solicitudes de registro por minuto durante 10 minutos y demoras simuladas de 30 segundos en los servicios externos, el 95 % de los registros se confirma en 2 segundos o menos, con menos del 1 % de errores técnicos. Todo registro confirmado debe existir en la base de datos y conservar sus tareas pendientes.
- **Versión probada:** código de la etiqueta `sprint2-entrega`, compilado (`dist`).
- **Arnés y datos en bruto:** [apps/api/carga](../../apps/api/carga/README.md), [eq02-eq02a.json](carga/eq02-eq02a.json), [recursos-eq02.csv](carga/recursos-eq02.csv) y [persistencia-eq02a.json](carga/persistencia-eq02a.json).

## Configuración

| Elemento | Valor |
|---|---|
| Generador | k6 v2.4.0, ejecutor `constant-arrival-rate`: 50 solicitudes por minuto durante 10 minutos (600 s). |
| Operación | `POST /api/v1/incidentes` como invitado, con `Idempotency-Key` única y una IP simulada distinta por solicitud. |
| Entorno | La misma laptop del ensayo progresivo: API compilada de una instancia (puerto 3100), PostgreSQL 18 local y k6. Base `ayni_safe_carga` **recreada** antes de la ejecución, con 17 incidentes de partida. |
| Adaptadores externos | Correo de prueba, evidencias deshabilitadas y sin push. |

## Resultados frente a la meta

| Criterio | Meta | Resultado | Cumple |
|---|---|---|---|
| Tasa de registros | 50 por minuto durante 10 minutos | 501 solicitudes en 600 s (0,83 por segundo) | Sí |
| Confirmación al 95 % | 2.000 ms o menos | **p95 = 24,9 ms** (p50 16,6 ms, p99 31,8 ms, máximo 127 ms) | Sí |
| Errores técnicos | Menos del 1 % | **0 %** (501 de 501 respuestas 201) | Sí |
| Todo registro confirmado existe en la base | Sí | **501 confirmados por k6 = 501 envíos en la base** | Sí |
| Tareas pendientes conservadas | Sí | 518 entregas de enrutamiento = 501 registros + 17 incidentes previos de la copia; **0 sin completar** | Sí, con la salvedad de abajo |
| Demoras simuladas de 30 s en servicios externos | Sí | **No se simularon** | No evaluado |

El generador necesitó solo 20 VU preasignados (el máximo configurado era 200): el sistema respondió siempre mucho más rápido que el intervalo entre solicitudes.

## Recursos (muestreo cada 5 s)

| Recurso | Máximo | Media |
|---|---|---|
| CPU de la API | 6,1 % de un núcleo | 2,4 % |
| CPU de PostgreSQL | 6,4 % de un núcleo | 0,1 % |
| CPU de k6 | 2,6 % de un núcleo | 0,0 % |
| Memoria de la API | 244 MB | 204 MB |
| Memoria de PostgreSQL | 686 MB | 634 MB |
| Conexiones a la base | 5 | 3,1 |

Las medias incluyen minutos con la API en reposo antes y después de la carga.

## Persistencia y procesamiento asíncrono

Verificado con [persistencia-eq02a.json](carga/persistencia-eq02a.json), con la API en reposo:

| Consumidor | Entregas procesadas |
|---|---|
| `operaciones.enrutamiento` | 518 (501 registros + 17 previos) |
| `alertas.avisos` | 1.549 |
| `analisis.duplicados` | 1.548 |

La diferencia de 1 entre los dos últimos es la misma explicada en el [informe de carga progresiva](carga-progresiva.md): `alertas.avisos` también consume el evento `OperadorSuspendido`, y la copia traía uno de su historial. No quedó ninguna entrega pendiente, en proceso ni fallida.

**Alcance de la comprobación de «tareas pendientes»:** se verificó que cada registro generó su entrega y que todas se procesaron. **No se observó el estado «pendiente» durante la ejecución**, porque el procesador asíncrono las completó al ritmo de esta carga. La persistencia de las tareas ante un reinicio o un fallo corresponde a EQ-07, que este ensayo no cubre.

## Límites

- **Las demoras externas de 30 s no se simularon.** La meta las pide. El registro no invoca servicios externos de forma síncrona (ADR-004) y aquí los adaptadores son de prueba o están deshabilitados. No se probó con un doble que tarde 30 s, así que **esta parte de la meta no queda demostrada por este ensayo**; solo se puede decir que, con esos adaptadores, la confirmación no depende de ellos.
- **La latencia es la que mide k6 en el cliente** (`http_req_duration`, en la misma máquina), y no la que registra la API desde la recepción de la solicitud. Con la red local la diferencia es de milisegundos, pero no es exactamente la medición descrita en el escenario.
- **Una sola ejecución, una sola máquina y una sola instancia** de la API, con datos sintéticos de invitados. No ejercita los límites por IP, las fotos ni el correo real.
- **La carga de EQ-02 es muy inferior a la capacidad medida:** 0,83 solicitudes por segundo frente a 632 por segundo en la etapa de 1.000 VU del [ensayo progresivo](carga-progresiva.md). Que se cumpla con mucho margen no dice dónde estaría el límite de este escenario; eso lo muestra la progresiva.
