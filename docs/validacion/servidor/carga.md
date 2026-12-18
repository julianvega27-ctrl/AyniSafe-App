# Ensayo de carga progresiva sobre AWS (14/12/2026)

Medición de un momento concreto; no es una garantía de capacidad.

## Entorno y método

- Destino: `https://aynisafe.online` (CloudFront → WAF → ALB → ASG de 2 a 4 `t4g.small`), RDS `db.t4g.micro`, Valkey `cache.t4g.micro`.
- Generador: EC2 `c7i-flex.large` temporal en la misma región (`us-east-2`), operada por SSM. Su IP estuvo exenta solo de la regla de frecuencia del WAF. Destruida al terminar (`terraform plan` sin diferencias).
- Herramienta: k6 2.4.0 con `apps/api/carga/k6/servidor.js`. Etapas de 10, 50, 100, 200, 500, 1 000 y 2 000 VU; 30 s de rampa y 180 s de meseta. La latencia de cada etapa se mide en su meseta.
- Mezcla de solo lectura: mapa público 50 %, contenido 15 %, distritos 5 %, límites 5 %, resumen del panel 15 %, indicadores 10 %.
- Inicio: 13:57:51 UTC (08:57:51 en Perú). Comando: `ETAPAS=10,50,100,200,500,1000,2000 RAMPA_S=30 MESETA_S=180 RECUPERACION_S=60`.

## Resultados por etapa

| VU | Solicitudes | Solicitudes/s | p50 (ms) | p95 (ms) | p99 (ms) | Errores |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 1 194 | 6,6 | 10 | 23 | 51 | 0 % |
| 50 | 5 978 | 33 | 10 | 20 | 32 | 0 % |
| 100 | 11 903 | 66 | 9 | 19 | 29 | 0 % |
| 200 | 23 796 | 132 | 9 | 19 | 31 | 0 % |
| 500 | 59 482 | 330 | 9 | 21 | 45 | 0 % |
| 1 000 | 118 699 | 659 | 11 | 36 | 110 | 0 % |
| 2 000 | 170 615 | 948 | 493 | 2 089 | 2 686 | 0 % |

Total: 482 689 solicitudes (incluye rampas y recuperación), sin errores. Las solicitudes por segundo son las de la meseta (solicitudes ÷ 180 s).

## Recursos

CloudWatch, ventanas de 5 minutos (hora de Perú):

| Ventana | VU | CPU API media / máx. | CPU base media | Instancias |
|---|---|---|---|---|
| 09:05–09:10 | ≈ 100 | 8 % / 12 % | 9 % | 2 |
| 09:10–09:15 | 200–500 | 19 % / 27 % | 19 % | 2 |
| 09:15–09:20 | 500–2 000 | 41 % / 54 % | 39 % | 2 |
| 09:20–09:25 | 2 000 | 57 % / 65 % | 62 % | 2 → 3 |

- Conexiones a la base: fijas en 20 desde las 09:12 (10 por instancia, valor por defecto del pool).
- Valkey: hasta ≈ 9 300 aciertos por minuto, CPU del motor por debajo del 3 %.
- Generador: CPU media ≤ 19 % y máxima 37 %; no limitó la carga según esta métrica.

![Métricas del ensayo](carga/cloudwatch-ensayo-20261214.png)

## Autoescalado

La alarma *target tracking* (CPU media > 50 %, 3 periodos de 60 s) pasó a `ALARM` a las 09:24:18, unos 5,5 minutos después de iniciar la etapa de 2 000 VU y cuando la carga ya terminaba. El grupo pasó de 2 a 3 instancias (sanas hacia las 09:26) y volvió a 2 a las 09:41. Las instancias usan monitorización básica de EC2 (un dato cada 5 minutos). Registro: [autoescalado-20261214.csv](carga/autoescalado-20261214.csv).

## Lectura

- Se cumple la meta propuesta de EQ-01 (p95 < 3 s y < 1 % de errores) en lectura, hasta 2 000 VU.
- Entre 1 000 y 2 000 VU hay saturación: el p95 pasa de 36 ms a 2,09 s y el caudal solo de 659 a 948 solicitudes/s.
- Causas probables, **no aisladas**: pool de 10 conexiones por instancia y un solo proceso de Node en máquinas de 2 vCPU.
- El autoescalado respondió, pero demasiado tarde para una ráfaga de 3 minutos.

## Límites declarados

- Un solo generador en la misma región: la latencia no incluye la red desde Perú.
- Solo lectura: no mide registro de incidentes, fotografías, asistente ni notificaciones.
- Una ejecución.
- No se crearon incidentes: tras las pruebas, el administrador ve 27 (26 de demostración y 1 registrado a mano desde el teléfono a las 09:01, ver [reporte-apk.md](reporte-apk.md)). Las únicas escrituras del ensayo fueron el inicio y cierre de sesión de la cuenta de verificación.

## Datos

- [servidor-prog-20261214.json](carga/servidor-prog-20261214.json): resumen completo de k6.
