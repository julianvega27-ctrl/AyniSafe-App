# Spec Delta

## Purpose

Publicación de AyniSafe bajo un dominio propio: DNS, HTTPS, red de distribución de contenido para la web, mismo origen para web y API, y protección perimetral.

## ADDED Requirements

### Requirement: Dominio propio con HTTPS
La web y la API MUST servirse bajo el dominio del proyecto con un certificado válido. Toda solicitud HTTP MUST redirigirse a HTTPS y las respuestas MUST incluir HSTS.

#### Scenario: Acceso por HTTP
- **WHEN** un navegador abre `http://<dominio>/`
- **THEN** recibe una redirección permanente a `https://<dominio>/` y la página carga con un certificado válido

#### Scenario: Subdominio www
- **WHEN** se abre `https://www.<dominio>/`
- **THEN** se redirige o se sirve el mismo sitio con un certificado válido

### Requirement: DNS gestionado como código
Los registros DNS del dominio MUST definirse junto con la infraestructura, incluidos los de validación del certificado. El responsable MUST solo delegar el dominio a los servidores de nombres indicados.

#### Scenario: Consulta del dominio
- **WHEN** se resuelve el dominio y el subdominio www desde una red externa
- **THEN** apuntan a la distribución de contenido

### Requirement: Mismo origen para web y API
La distribución MUST servir la web en `/` y reenviar `/api/*` y `/.well-known/*` a la API, de modo que el navegador y la app usen un solo origen. Las rutas directas del panel MUST cargar la aplicación.

#### Scenario: Ruta directa del panel
- **WHEN** se abre `https://<dominio>/acceso` directamente
- **THEN** se entrega la aplicación web y la ruta se resuelve en el cliente

#### Scenario: Llamada a la API
- **WHEN** la web pide `https://<dominio>/api/v1/publico/contenido`
- **THEN** la respuesta viene de la API sin solicitudes de origen cruzado

#### Scenario: Enlaces de la app
- **WHEN** Android consulta `https://<dominio>/.well-known/assetlinks.json`
- **THEN** recibe la huella de firma de la APK publicada

### Requirement: Caché de borde solo para contenido estático
La distribución MUST almacenar en caché los recursos estáticos con nombre versionado durante un plazo largo, y el documento HTML con un plazo corto o revalidación. MUST NOT almacenar respuestas de `/api/*` ni reenviar cookies a la web estática.

#### Scenario: Respuesta autenticada
- **WHEN** un operador con sesión pide su bandeja
- **THEN** la respuesta no se guarda en la caché de borde y nunca se entrega a otra persona

#### Scenario: Nueva versión de la web
- **WHEN** se publica una versión nueva
- **THEN** los usuarios reciben el nuevo HTML tras la invalidación y los recursos versionados nuevos

### Requirement: Origen de la web privado
Los archivos de la web MUST alojarse en un almacenamiento sin acceso público, legible solo por la distribución.

#### Scenario: Acceso directo al almacenamiento
- **WHEN** alguien pide un archivo de la web directamente al almacenamiento
- **THEN** recibe acceso denegado

### Requirement: Balanceador solo detrás de la distribución
El balanceador de la API MUST aceptar tráfico solo de la distribución de contenido. La API MUST obtener la dirección real del cliente contando exactamente los saltos de la distribución y del balanceador.

#### Scenario: Petición directa al balanceador
- **WHEN** alguien llama al nombre público del balanceador sin pasar por la distribución
- **THEN** la solicitud se rechaza

#### Scenario: Cabecera falsificada
- **WHEN** un cliente envía su propia cabecera `X-Forwarded-For` con otra dirección
- **THEN** los límites por dirección se aplican a la dirección real del cliente

### Requirement: Cortafuegos de aplicación
La distribución MUST tener un cortafuegos de aplicación con reglas gestionadas contra ataques comunes y una regla de frecuencia por dirección. Una dirección autorizada del generador de carga MUST poder excluirse de la regla de frecuencia solo durante el ensayo.

#### Scenario: Patrón de inyección
- **WHEN** una solicitud contiene un patrón conocido de inyección SQL
- **THEN** el cortafuegos la bloquea antes de llegar a la API

#### Scenario: Ráfaga desde una dirección
- **WHEN** una dirección no autorizada supera el umbral de frecuencia
- **THEN** sus solicitudes se bloquean temporalmente

### Requirement: Cabeceras de seguridad de la web
Las respuestas de la web MUST conservar la política de seguridad de contenido y las cabeceras de seguridad vigentes del despliegue anterior, incluida la autorización de teselas de OpenStreetMap y de imágenes `blob:`.

#### Scenario: Mapa y fotos
- **WHEN** un operador abre el mapa y una evidencia fotográfica
- **THEN** las teselas y la foto se muestran sin errores de política de contenido
