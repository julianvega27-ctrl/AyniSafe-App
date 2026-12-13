# Spec Delta

## Purpose

Evidencia de funcionamiento y de capacidad sobre el entorno desplegado: pruebas de extremo a extremo contra el dominio público y ensayo de carga k6 progresivo, con resultados guardados y límites declarados.

## ADDED Requirements

### Requirement: Pruebas de extremo a extremo contra el servidor
MUST existir un conjunto E2E que, contra la URL pública indicada, recorra en un navegador real al menos: la portada, el acceso del administrador y de un operador, la bandeja del operador con un incidente sembrado y su detalle, el mapa operativo y el cierre de sesión. MUST fallar si alguna etapa falla.

#### Scenario: Ejecución tras desplegar
- **WHEN** se ejecuta el conjunto E2E contra el dominio después de un despliegue
- **THEN** cada etapa pasa y se guarda un informe con capturas

#### Scenario: Entorno caído
- **WHEN** la API no responde
- **THEN** el conjunto falla indicando la etapa

### Requirement: E2E sin alterar los datos de demostración
Las pruebas contra el servidor MUST usar cuentas dedicadas a la verificación y MUST NOT modificar los incidentes, cuentas ni contenidos sembrados para la exposición. Las credenciales MUST llegar por variables de entorno y MUST NOT imprimirse.

#### Scenario: Repetición de la suite
- **WHEN** la suite se ejecuta varias veces
- **THEN** los datos de demostración visibles quedan iguales

### Requirement: Envío de reporte de extremo a extremo
MUST verificarse al menos una vez, en un teléfono Android con la APK apuntando al dominio, que un reporte con fotografía llega a la bandeja del operador con la imagen visible y que llega la notificación push. La verificación es manual y MUST registrarse con fecha y capturas.

#### Scenario: Reporte desde la APK
- **WHEN** un ciudadano envía un reporte con foto desde la APK
- **THEN** el operador de la sede lo ve en su bandeja con la foto y queda registrado como evidencia

### Requirement: Ensayo de carga progresivo en el servidor
MUST ejecutarse un ensayo k6 por etapas crecientes de usuarios virtuales contra el dominio, desde un generador en la misma región y fuera de las instancias de la API, midiendo latencia p95 y p99, tasa de errores y solicitudes por segundo de cada etapa en su meseta.

#### Scenario: Resultado por etapa
- **WHEN** termina el ensayo
- **THEN** se guarda un resumen por etapa con latencias, errores, solicitudes por segundo e instancias en servicio

### Requirement: Ensayo de carga sin efectos en los datos ni en servicios externos
La mezcla del ensayo en el servidor MUST NOT crear incidentes, cuentas ni evidencias, MUST NOT llamar al asistente, al correo, al push ni al almacenamiento de fotos, y MUST NOT eludir los límites por dirección. Las operaciones excluidas MUST declararse en el informe.

#### Scenario: Revisión tras el ensayo
- **WHEN** termina el ensayo
- **THEN** la base no tiene incidentes ni cuentas nuevas y las cuotas de los servicios externos no cambiaron por él

### Requirement: Escalado observado
El ensayo MUST mostrar si el grupo escaló y cuántas instancias atendieron cada etapa, con capturas del panel de observabilidad del periodo.

#### Scenario: Grupo escalado
- **WHEN** la carga supera el objetivo de CPU
- **THEN** el informe registra la hora en que se añadieron instancias y su efecto en la latencia

### Requirement: Resultados honestos
Los informes MUST distinguir metas de resultados medidos, MUST declarar el límite del generador y del entorno, y MUST NOT presentar como cumplida una cifra no alcanzada ni presentar los datos de demostración como uso real.

#### Scenario: Meta no alcanzada
- **WHEN** una etapa supera el umbral de errores o de latencia
- **THEN** el informe la marca como no cumplida y registra en qué etapa se degradó el servicio
