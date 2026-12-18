# Arnés de carga del Sprint 2

Ensayo de carga progresiva hasta **1.000 VU** (límite declarado del entorno frente a las 2.000 VU de la consigna; no se presentará como cumplimiento de esa cifra) y medición de **EQ-02**. Respalda los criterios 5 y 8 de la rúbrica y la matriz EQ.

- **Generador:** k6 (la consigna lo nombra solo como ejemplo de herramienta).
- **Entorno:** la laptop del responsable, con API y PostgreSQL **locales y aislados**: copia `ayni_safe_carga` de la base de desarrollo, API compilada (`dist`) en el puerto 3100, correo de prueba (`EMAIL_ADAPTER=prueba`), evidencias deshabilitadas y sin push. No se usa Render ni Neon.
- **Regla:** el generador y la API comparten la máquina. La CPU de k6 se muestrea para declarar el límite del generador. Un VU no equivale a una persona ni a solicitudes por segundo.

## Qué hay aquí

| Archivo | Para qué sirve |
|---|---|
| `preparar-bd.sh` | Recrea la copia aislada `ayni_safe_carga` desde `ayni_safe_dev` (`pg_dump` y `pg_restore`; no exige detener la API de desarrollo). |
| `iniciar-api.sh` | Compila y arranca la API de carga en el puerto 3100. |
| `k6/progresiva.js` | Ensayo progresivo: 10, 50, 100, 200, 500 y 1.000 VU, con rampa, meseta y recuperación. |
| `k6/eq02-registro.js` | EQ-02: 50 registros por minuto durante 10 minutos. |
| `k6/servidor.js` | Ensayo progresivo **contra el entorno AWS** (solo lectura). Ver «Ensayo en el servidor». |
| `muestrear.mjs` | CPU, memoria y conexiones de la API, PostgreSQL y k6, cada 5 s, en un CSV. |
| `verificar-persistencia.mjs` | Comprueba que cada registro confirmado existe en la base y que el Outbox no perdió entregas. |
| `preparar-medicion-bd.mjs` | Prepara la copia para el [informe de BD y caché](../../../docs/validacion/bd-cache.md): contraseñas de medición, publicaciones sembradas, consumidor de análisis en espera y `auto_explain`. Solo toca la copia. |
| `medir-consultas.mjs` | Latencia HTTP de las consultas críticas y captura de sus planes reales (`EXPLAIN ANALYZE, BUFFERS`). |
| `matriz-permisos.mjs` | Matriz usuario × recurso: 94 operaciones del OpenAPI × 4 actores y 14 casos por objeto. Informe: [matriz-permisos](../../../docs/validacion/matriz-permisos.md). |
| `probar-indices.mjs` | Prueba índices candidatos solo en la copia: plan antes y después, y los elimina. |

Los resultados se guardan en `docs/validacion/carga/`.

## Mezcla de operaciones (EQ-01)

Por iteración de cada VU, con una espera de 1 a 2 s entre iteraciones:

| Operación | Peso | Solicitud |
|---|---|---|
| Consulta del mapa público | 70 % | `GET /api/v1/publico/mapa` (40 % sin filtro y 60 % con filtro de categoría) |
| Contenido público | 10 % | `GET /api/v1/publico/contenido` |
| Registro de incidente | 20 % | `POST /api/v1/incidentes` como invitado, con `Idempotency-Key` y teléfono sintético |

La latencia de cada etapa se mide **solo en su meseta**; las rampas van aparte, con la etiqueta `rampa`.

### Por qué cada solicitud simula una IP distinta

Un invitado puede registrar como máximo 10 incidentes por hora desde la misma IP. Es un control de abuso real y no se desactiva. Como el generador sale de una sola IP, el arnés envía `X-Forwarded-For` con una IP distinta por solicitud y la API de carga se levanta con `TRUST_PROXY_HOPS=1`. **Consecuencia:** esos límites por IP no se ejercitan en este ensayo (tienen sus propias pruebas automáticas).

## Cómo ejecutarlo

Siempre desde la **raíz del repositorio**, con **la versión congelada** (etiqueta `sprint2-entrega`). Necesitas 4 terminales de Git Bash. Cierra otros programas pesados durante el ensayo.

**Terminal 1: base y API**

`bash apps/api/carga/preparar-bd.sh`

`bash apps/api/carga/iniciar-api.sh`

Espera la línea «API de carga en http://127.0.0.1:3100».

**Terminal 2: muestreo de recursos** (antes de lanzar k6; se detiene con Ctrl+C al terminar)

`cd apps/api && node carga/muestrear.mjs ../../docs/validacion/carga/recursos-progresiva.csv 3100 5`

**Terminal 3: ensayo progresivo** (unos 10 minutos)

`k6 run -e BASE_URL=http://127.0.0.1:3100 -e EJECUCION=prog1 apps/api/carga/k6/progresiva.js`

Al terminar muestra la tabla por etapa y escribe `docs/validacion/carga/progresiva-prog1.json`.

**Terminal 3: comprobar la persistencia** (con la API en reposo; usa el total «Registros confirmados» que imprimió k6)

`cd apps/api && node carga/verificar-persistencia.mjs prog1 <TOTAL_CONFIRMADOS>`

Debe terminar con `coinciden: true`. Si `entregasNoCompletadas` no es 0, espera unos minutos a que el procesador de entregas termine y repite.

**EQ-02** (unos 10 minutos; recrea la base antes para no arrastrar los datos del ensayo anterior)

`bash apps/api/carga/preparar-bd.sh`, y reinicia la API de la terminal 1.

`k6 run -e BASE_URL=http://127.0.0.1:3100 -e EJECUCION=eq02a apps/api/carga/k6/eq02-registro.js`

`cd apps/api && node carga/verificar-persistencia.mjs eq02a <TOTAL_CONFIRMADOS>`

**Limpieza:** detén la API con Ctrl+C y, si quieres, `dropdb -h 127.0.0.1 -p 5433 -U ayni ayni_safe_carga`.

## Parámetros útiles

| Variable (`-e`) | Valor por defecto | Efecto |
|---|---|---|
| `ETAPAS` | `10,50,100,200,500,1000` | VU de cada etapa |
| `RAMPA_S`, `MESETA_S`, `RECUPERACION_S` | `30`, `60`, `60` | Duración en segundos |
| `POR_MINUTO`, `DURACION` | `50`, `10m` | Solo EQ-02 |

Para una prueba de humo del arnés: `-e ETAPAS=2,5 -e RAMPA_S=3 -e MESETA_S=10 -e RECUPERACION_S=4`.

## Criterios de lectura

- **Umbrales por etapa (EQ-01, propuesta):** p95 por debajo de 3.000 ms y menos del 1 % de errores técnicos. Cada etapa informa si los cumple; no hay umbrales que se relajen.
- **EQ-02 (meta aprobada):** p95 de 2.000 ms o menos y menos del 1 % de errores con 50 registros por minuto durante 10 minutos, y todo registro confirmado presente en la base.
- **Criterio de parada:** el ensayo se detiene si más de la mitad de las solicitudes fallan (tras 30 s). Se conserva lo medido y se explica el cuello de botella; no se registra éxito en una etapa que no se alcanzó.
- Se informan: VU alcanzados por etapa, solicitudes, p50, p95 y p99, errores, registros confirmados y fallidos, y el CSV de recursos.

## Límites declarados

- **Una sola máquina:** API, PostgreSQL y k6 comparten la laptop. A 1.000 VU, k6 puede limitar la carga que realmente se genera; compara `k6_cpu_pct` del CSV.
- **EQ-02 sin demoras externas:** la meta pide «demoras simuladas de 30 s en los servicios externos». El registro no invoca servicios externos de forma síncrona (ADR-004), y aquí los adaptadores son de prueba o están deshabilitados, así que **esas demoras no se simulan con un doble lento**. Se informa como límite.
- **Regla de invitados por IP no ejercitada** (ver arriba).
- **Una instancia:** no acredita EQ-01 con dos instancias.
- **EQ-07 (20 tareas en 5 minutos) y EQ-14 no los cubre este arnés.**
- **Arranque en frío y servicio activo:** la API se calienta durante la etapa de 10 VU. Si necesitas separar el arranque en frío, lanza antes una ejecución corta de humo.

## Ensayo en el servidor (entorno AWS)

`k6/servidor.js` repite el formato de etapas de `progresiva.js` contra `https://<dominio>` (CloudFront → WAF → ALB → ASG). Respalda los criterios 8 y 11 con la infraestructura real; no sustituye al ensayo local, que mide los registros (EQ-02).

**Mezcla de solo lectura** (por iteración, espera de 1 a 2 s):

| Operación | Peso | Solicitud |
|---|---|---|
| Mapa público | 50 % | `GET /api/v1/publico/mapa` (40 % sin filtro, 60 % con categoría) |
| Contenido público | 15 % | `GET /api/v1/publico/contenido` |
| Distritos | 5 % | `GET /api/v1/publico/territorio/distritos` |
| Límites distritales | 5 % | `GET /api/v1/publico/territorio/limites` |
| Inicio del administrador | 15 % | `GET /api/v1/panel/resumen` (caché Redis compartida) |
| Indicadores | 10 % | `GET /api/v1/panel/indicadores` (caché Redis compartida) |

**Excluido, y por qué:**

- **Registro de incidentes, evidencias y contacto:** escribirían en la base de producción junto a los datos de demostración y dispararían correos y notificaciones reales.
- **Asistente de redacción:** consumiría la cuota gratuita de Gemini.
- **Resolución territorial** (`POST /publico/territorio/resolver`): tiene un límite de 60 por minuto por IP y el generador sale de una sola IP. El límite no se elude.
- **Sin `X-Forwarded-For` falso:** la API está detrás de dos proxies de confianza (CloudFront y ALB). La IP del generador solo se exime de la **regla de frecuencia del WAF** (IP set `generador-carga`) mientras dura el ensayo; las reglas administradas siguen activas.

**Generador:** EC2 `c7i-flex.large` temporal en la misma región (`generador_carga=true`), operada por SSM, sin puertos de entrada. **Límite declarado:** la latencia medida no incluye la red desde Perú.

### Procedimiento

1. `terraform apply -var generador_carga=true`. Anota `generador_ip` y `generador_id` de la salida.
2. `terraform apply -var generador_carga=true -var 'ips_generador_carga=["<ip>/32"]'` (exención temporal en el WAF).
3. Copia el script a la instancia y ejecútalo por SSM. La contraseña de la cuenta de verificación se lee de SSM en la propia instancia; no pasa por tu terminal ni por el historial de comandos. Prueba corta (tarea 11.2): `-e ETAPAS=10 -e RAMPA_S=10 -e MESETA_S=60 -e RECUPERACION_S=10`.
4. Durante el ensayo, captura el panel `aynisafe-produccion`: instancias en servicio, CPU, latencia del ALB y aciertos de Valkey.
5. Al terminar: `terraform apply` sin las dos variables (retira la IP y destruye el generador).
6. Comprueba que la base no tiene incidentes ni cuentas nuevas. Redacta el informe en `docs/validacion/servidor/carga.md`: etapas, p95/p99, errores, rps, instancias por etapa y límites declarados.

El resultado de cada ejecución es una **medición de ese momento**, no una garantía de capacidad. Si una etapa no cumple la meta EQ-01 (p95 < 3 s y < 1 % de errores), se informa tal cual.
