# Spec Delta

## Purpose

Visibilidad del entorno desplegado: logs centralizados de todas las instancias, métricas de cada capa, un panel único, alarmas y alertas de presupuesto, sin datos personales en la telemetría.

## ADDED Requirements

### Requirement: Logs centralizados
Los registros estructurados de cada instancia de la API MUST enviarse a un almacén central, identificando la instancia de origen, con una retención de 7 días y consultables por evento, ruta, estado y duración.

#### Scenario: Buscar errores de todas las instancias
- **WHEN** el responsable consulta los registros con estado 5xx de la última hora
- **THEN** obtiene los de todas las instancias, cada uno con su instancia de origen

### Requirement: Telemetría sin datos personales
Logs, métricas, paneles y alarmas MUST conservar la lista cerrada de campos del registro estructurado: MUST NOT contener cuerpos, cabeceras, tokens, correos, teléfonos, direcciones IP de clientes, textos de reportes ni salidas del asistente.

#### Scenario: Error con datos personales en la solicitud
- **WHEN** falla una solicitud cuyo cuerpo contiene un nombre y un teléfono
- **THEN** ningún registro ni métrica centralizada contiene esos datos

### Requirement: Métricas por capa
El entorno MUST publicar métricas de la distribución (solicitudes, tasa de aciertos, errores), del balanceador (solicitudes, latencia p50/p95/p99, 4xx, 5xx, instancias sanas), del grupo (instancias en servicio, CPU), de la base (CPU, conexiones, memoria libre, latencia de E/S) y de la caché (aciertos, fallos, memoria).

#### Scenario: Consulta durante un ensayo
- **WHEN** se ejecuta un ensayo de carga
- **THEN** cada una de esas métricas muestra datos del periodo del ensayo

### Requirement: Métricas de aplicación derivadas de los logs
El entorno MUST derivar de los registros estructurados, sin cambiar su contenido, al menos los aciertos y fallos de la caché de aplicación, los errores internos y las respuestas del asistente por resultado.

#### Scenario: Tasa de aciertos de la caché
- **WHEN** se consultan los resúmenes del panel tras varias peticiones
- **THEN** el panel muestra aciertos y fallos de la caché de aplicación por periodo

### Requirement: Panel único
MUST existir un panel que reúna en una vista el tráfico, la latencia, los errores, el número de instancias, la CPU, la base, la caché y la CDN, apto para mostrarse durante el ensayo de carga.

#### Scenario: Escalado visible
- **WHEN** el ensayo provoca el autoescalado
- **THEN** el panel muestra a la vez el aumento de instancias y la evolución de la latencia y la CPU

### Requirement: Alarmas
MUST existir alarmas que notifiquen por correo al responsable al menos ante: errores 5xx sostenidos del balanceador, latencia p95 por encima del objetivo, menos instancias sanas que el mínimo, CPU de la base sostenida alta y poco almacenamiento libre en la base.

#### Scenario: Instancias insuficientes
- **WHEN** el número de instancias sanas cae por debajo de dos durante varios minutos
- **THEN** el responsable recibe un correo con el nombre de la alarma

### Requirement: Alertas de presupuesto
MUST existir alertas de presupuesto por correo ante cualquier cargo fuera del crédito y ante un gasto mensual previsto que supere el umbral acordado.

#### Scenario: Previsión por encima del umbral
- **WHEN** la previsión del mes supera el umbral
- **THEN** el responsable recibe un correo
