# Caída de una instancia (EQ-03, 14/12/2026)

## Método

Carga de solo lectura de 50 VU (`k6/servidor.js`, ≈ 31 solicitudes/s) desde el generador temporal. A las 14:45:14 UTC (09:45:14 en Perú) se terminó una de las dos instancias con `aws ec2 terminate-instances`. Se registró cada 5–10 s el estado del grupo de destino y del grupo de autoescalado.

## Resultados

| Hito | Hora UTC | Desde la terminación |
|---|---|---|
| Instancia fuera del grupo de destino | 14:45:42 | ≈ 28 s |
| Último error | 14:45:47 | 33 s |
| Grupo la marca `Unhealthy` | 14:46:05 | 51 s |
| Se lanza el reemplazo | 14:46:15 | 61 s |
| Dos instancias sanas otra vez | 14:48:28 | 3 min 14 s |

- 20 065 solicitudes en total; 198 fallidas (0,99 %): 114 con 502 y 84 con 504, todas en los 33 s siguientes a la terminación.
- Desde la terminación: 98,8 % de éxito (16 016 solicitudes hasta el final del ensayo, 14:53:43).
- Desde que la instancia salió del tráfico: ≈ 99,8 % de éxito, con 0 errores después de 14:45:47.
- p95 de la meseta: 20 ms.

![Métricas de la caída](carga/cloudwatch-caida-20261214.png)

## Lectura frente a la medida propuesta de EQ-03

Retirar la instancia en 60 s o menos: **cumplido** (≈ 28 s). Atender al menos el 99 % desde ese momento: **cumplido en consultas**, con una ventana observada de 8 minutos (la medida pide 10).

## Límites

- Una ejecución, con carga baja: no prueba que una sola instancia soporte la carga máxima.
- No se probaron registros durante la caída ni la integridad de reportes recién confirmados.
- Una terminación de EC2 no representa otras fallas (proceso colgado, zona caída, base de datos).

## Datos

- [caida-20261214.csv](caida-20261214.csv)
- [servidor-caida-20261214.json](carga/servidor-caida-20261214.json)
