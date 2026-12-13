# Spec Delta

## Purpose

Topología de ejecución de AyniSafe en la nube: varias instancias de la API tras un balanceador con autoescalado, datos en red privada, secretos gestionados, migraciones controladas, tope de costo y retiro completo del entorno.

## ADDED Requirements

### Requirement: Varias instancias tras un balanceador
El entorno desplegado MUST ejecutar la API en al menos dos instancias a la vez, en zonas de disponibilidad distintas, detrás de un balanceador de carga. El balanceador MUST repartir las solicitudes solo entre instancias sanas.

#### Scenario: Funcionamiento normal
- **WHEN** el entorno está en reposo
- **THEN** hay al menos dos instancias sanas registradas en el balanceador, en zonas distintas

#### Scenario: Caída de una instancia
- **WHEN** una instancia deja de responder a la comprobación de salud
- **THEN** el balanceador deja de enviarle tráfico, las solicitudes siguen atendidas por las demás y el grupo la reemplaza

### Requirement: Autoescalado acotado
El grupo de instancias MUST aumentar su tamaño cuando la carga supera el umbral configurado y reducirlo cuando baja, sin bajar de dos ni superar cuatro instancias.

#### Scenario: Carga sostenida
- **WHEN** la CPU media del grupo supera el objetivo durante el ensayo de carga
- **THEN** el grupo añade instancias, sin pasar de cuatro, y las registra en el balanceador cuando están sanas

#### Scenario: Fin de la carga
- **WHEN** la carga cesa
- **THEN** el grupo vuelve progresivamente a dos instancias

### Requirement: Comprobación de salud
La API MUST exponer una ruta de salud pública sin autenticación que responda 200 cuando el proceso atiende solicitudes y alcanza la base de datos, y 503 si no la alcanza. La respuesta MUST NOT incluir versiones, nombres de host, cadenas de conexión ni datos personales.

#### Scenario: Instancia sana
- **WHEN** el balanceador consulta la ruta de salud y la base responde
- **THEN** recibe 200 con un cuerpo que solo indica el estado

#### Scenario: Base inalcanzable
- **WHEN** la instancia no alcanza la base dentro del plazo de la comprobación
- **THEN** responde 503 sin detalles internos

### Requirement: Datos en red privada
La base de datos y la caché MUST NOT tener dirección pública y MUST aceptar conexiones solo desde las instancias de la API (y, durante una migración, desde el proceso de migración). Las conexiones a la base MUST usar TLS y el almacenamiento MUST estar cifrado.

#### Scenario: Acceso desde Internet
- **WHEN** se intenta conectar a la base o a la caché desde fuera de la red del entorno
- **THEN** la conexión no se establece

### Requirement: Instancias sin acceso directo
Las instancias de la API MUST aceptar tráfico HTTP solo desde el balanceador y MUST NOT exponer acceso SSH a Internet. La administración MUST hacerse mediante un canal gestionado y auditado.

#### Scenario: Petición directa a una instancia
- **WHEN** alguien envía una solicitud HTTP directamente a la dirección de una instancia
- **THEN** la solicitud no llega a la API

### Requirement: Secretos fuera del código y de la imagen
Credenciales, claves HMAC, cadenas de conexión y la cuenta de servicio de push MUST guardarse cifradas en un almacén de secretos del proveedor y entregarse a las instancias al arrancar. MUST NOT estar en el repositorio, en la imagen del contenedor, en los datos de arranque visibles ni en los logs.

#### Scenario: Inspección de la imagen
- **WHEN** se inspeccionan las capas de la imagen publicada
- **THEN** no contienen ningún valor secreto

#### Scenario: Rotación
- **WHEN** se cambia un secreto en el almacén y se renuevan las instancias
- **THEN** las nuevas instancias usan el valor nuevo sin cambios en el código

### Requirement: Migraciones antes del tráfico
Las migraciones de base de datos MUST aplicarse una sola vez por despliegue, antes de que las instancias con la nueva versión reciban tráfico. Una migración fallida MUST detener el despliegue y dejar en servicio la versión anterior.

#### Scenario: Migración fallida
- **WHEN** la migración de un despliegue falla
- **THEN** no se renuevan las instancias y el despliegue se marca como fallido

### Requirement: Tareas periódicas con varias instancias
Las tareas periódicas y el procesamiento de eventos MUST producir el mismo resultado con varias instancias que con una: ningún efecto MUST ejecutarse dos veces por la misma causa.

#### Scenario: Dos instancias ejecutan la misma tarea
- **WHEN** dos instancias ejecutan a la vez la conservación, la limpieza o los informes de sede
- **THEN** cada elemento se procesa una sola vez y no hay errores por concurrencia

### Requirement: Límites por dirección compartidos entre instancias
Los límites de frecuencia por dirección o por origen que hoy se cuentan en memoria (contacto público y consultas territoriales) MUST contarse en un almacén compartido cuando hay varias instancias, de modo que el límite efectivo no se multiplique por el número de instancias. Si el almacén no responde, MUST aplicarse el límite en memoria de la instancia, sin errores visibles.

#### Scenario: Ráfaga repartida por el balanceador
- **WHEN** una misma dirección supera el límite de contacto público y sus solicitudes llegan a instancias distintas
- **THEN** la solicitud que excede el límite recibe 429 igual que con una sola instancia

#### Scenario: Almacén compartido caído
- **WHEN** el almacén compartido no responde
- **THEN** cada instancia aplica su límite local y la API sigue respondiendo

### Requirement: Tope de costo
El entorno MUST operar dentro del crédito disponible de la cuenta. MUST existir alertas de presupuesto que avisen por correo antes de consumirlo. MUST NOT usarse recursos con costo fijo alto que no exija la rúbrica, como pasarelas NAT o bases multizona permanentes.

#### Scenario: Gasto acumulado
- **WHEN** el gasto previsto o real alcanza el umbral de alerta
- **THEN** el responsable recibe un correo antes de agotar el crédito

### Requirement: Retiro completo del entorno
Todo recurso del entorno MUST poder eliminarse con una sola orden desde su definición como código, sin dejar recursos con costo. Antes de eliminarlo MUST poder exportarse una copia de la base.

#### Scenario: Fin de la ventana de exposición
- **WHEN** el responsable ejecuta la orden de retiro
- **THEN** se eliminan instancias, balanceador, base, caché, distribución, buckets y registros, y la factura deja de crecer

### Requirement: Región permitida
Los recursos regionales MUST crearse en la región que la política de la cuenta permite. Solo el certificado y el cortafuegos de la CDN MUST crearse en la región global que exige el proveedor.

#### Scenario: Plan del entorno
- **WHEN** se revisa el plan de infraestructura
- **THEN** todos los recursos regionales están en la región permitida y solo el certificado y el WAF de la CDN en la región global
