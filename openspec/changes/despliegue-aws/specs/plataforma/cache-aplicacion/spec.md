# Spec Delta

## ADDED Requirements

### Requirement: Caché compartida con varias instancias
Cuando la configuración declara que la API se ejecuta con más de una instancia, la caché de aplicación MUST usar el adaptador compartido (Redis). Sin URL de Redis, en ese modo, el arranque MUST fallar con un mensaje que nombre la variable y no su valor. Con una sola instancia se mantiene el comportamiento actual.

#### Scenario: Varias instancias sin Redis
- **WHEN** la API arranca declarada con varias instancias y sin URL de Redis
- **THEN** no arranca y el mensaje indica que falta `REDIS_URL`

#### Scenario: Coherencia entre instancias
- **WHEN** dos instancias atienden el mismo resumen del administrador dentro del vencimiento
- **THEN** ambas responden con la misma entrada compartida y la base se consulta una vez por vencimiento

### Requirement: Conexión cifrada a la caché gestionada
Con una caché gestionada en la nube, la conexión MUST usar TLS (`rediss://`). La URL MUST tratarse como secreto y MUST NOT registrarse.

#### Scenario: Arranque en la nube
- **WHEN** la API arranca con la caché gestionada
- **THEN** el registro de arranque indica `cache_redis` sin la URL y la conexión usa TLS
