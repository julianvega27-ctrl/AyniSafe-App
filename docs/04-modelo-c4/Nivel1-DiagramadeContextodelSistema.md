# Nivel 1 · Diagrama de contexto del sistema

> **Proyecto:** AyniSafe  
> **Modelo:** C4 · Nivel 1 de 4 · **Versión:** 1.2 · Actualización: 04/12/2026 (estado desplegado)

## 1. Objetivo

Mostrar **AyniSafe como un solo sistema**: quiénes lo utilizan y con qué servicios externos se comunica para registrar incidentes y apoyar la seguridad ciudadana en Ayacucho.

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿Qué es AyniSafe, quién lo usa y con qué sistemas se relaciona? |
| Audiencia | Ciudadanos, responsables de operación y equipo de desarrollo. |
| Qué no muestra | Módulos internos, bases de datos ni servidores. Véase [despliegue](../despliegue.md). |
| Siguiente nivel | [Nivel 2: contenedores](Nivel2-DiagramadeContenedores.md). |

## 2. Diagrama

![Diagrama de contexto de AyniSafe · Modelo C4, nivel 1](../../img/aynisafe-nivel1-contexto.svg)

[Abrir el diagrama interactivo](../../img/diagramas-interactivos/nivel1-contexto-aynisafe.html).

Las flechas indican quién utiliza AyniSafe y qué solicita a cada servicio; no representan una secuencia temporal. AyniSafe incluye la aplicación móvil, la web (portada y panel), la API y su base de datos.

## 3. Personas (usuarios)

| Persona | Descripción | Qué hace en el sistema |
|---|---|---|
| **Ciudadano** | Usuario de la app Android en Ayacucho, con cuenta o como invitado. | Reporta y sigue sus reportes; consulta mapa por distrito, alertas, contactos, perfil e información de la app. |
| **Operador autorizado** | Personal autorizado de una sede e institución. | Recibe avisos de su ámbito y revisa, clasifica y atiende casos; registra decisiones y actuaciones. |
| **Administrador** | Responsable de la organización y configuración. | Crea instituciones y sedes con su operador inicial; configura cobertura, competencias, reglas y categorías; recibe avisos de su ámbito de supervisión. |

El visitante de la portada web puede informarse, descargar la APK, leer los términos y la privacidad y enviar el formulario de contacto, sin constituir un rol.

## 4. Sistemas y servicios

| Sistema o servicio | Tipo | Responsabilidad | Quién lo construye o provee |
|---|---|---|---|
| **AyniSafe** | Sistema en alcance | Permite reportar, revisar y seguir incidentes, consultar el mapa y recibir alertas preventivas. | El equipo del proyecto. |
| **Notificaciones push** | Sistema externo | Entrega avisos a los dispositivos Android. | Firebase Cloud Messaging. APNs (iPhone) no está configurado. |
| **Correo** | Sistema externo | Entrega los correos de activación, recuperación, cambio de correo y contacto. | Gmail API. |
| **Almacenamiento de evidencias** | Sistema externo | Almacena las fotografías privadas. | Cloudinary. |
| **Mapas y geolocalización** | Servicios externos agrupados | Cartografía para visualizar incidentes y coordenadas cuando el ciudadano concede permiso. | Teselas de OpenStreetMap; ubicación mediante la plataforma del dispositivo. |

## 5. Relaciones

| Origen | Destino | Descripción | Mecanismo de comunicación |
|---|---|---|---|
| Ciudadano | AyniSafe | Reporta incidentes y consulta su estado, el mapa y las alertas. | Interacción de usuario. |
| Operador autorizado | AyniSafe | Revisa reportes, gestiona incidentes y registra actuaciones. | Interacción de usuario. |
| Administrador | AyniSafe | Administra organización, operadores, categorías, reglas y supervisión. | Interacción de usuario. |
| AyniSafe | Firebase Cloud Messaging | Solicita la entrega de avisos a destinatarios elegibles. | API HTTPS de FCM. |
| AyniSafe | Gmail API | Envía correos de cuenta y mensajes del formulario de contacto. | API HTTPS con OAuth. |
| AyniSafe | Cloudinary | Guarda y obtiene fotografías; el acceso lo controla AyniSafe. | API HTTPS. |
| AyniSafe | Mapas y geolocalización | Obtiene cartografía y solicita coordenadas solo con autorización. | Teselas HTTPS y API de ubicación del dispositivo. |

Los canales y protocolos de los clientes se detallan en el nivel 2.

## 6. Decisiones y supuestos

| # | Decisión o supuesto | Motivo |
|---|---|---|
| 1 | AyniSafe se representa como una sola caja. | Delimitar el sistema y sus relaciones externas en el nivel 1. |
| 2 | El ciudadano selecciona categoría; el operador revisa y decide. | Mantener la supervisión humana establecida en RC05. |
| 3 | La ubicación se incorpora solo con autorización y la información pública se limita a datos permitidos. | Proteger la privacidad de ciudadanos, reportes y evidencias. |
| 4 | Las integraciones se adaptan a los contratos de los proveedores. | Los servicios externos se administran fuera del proyecto. |
| 5 | No hay integraciones directas con la Policía Nacional del Perú, Serenazgo ni otras centrales. | Requieren convenios, autorizaciones e interfaces disponibles, conforme a RC06. |
| 6 | AyniSafe conserva las referencias y los metadatos de las evidencias; el archivo está en el proveedor. | Separar archivos privados de datos transaccionales (ADR-006). |

### Pendientes

| Tema | Detalle |
|---|---|
| Servicios externos en producción | Verificar correo y push desde el despliegue ([estado](../despliegue.md#7-estado-verificado-y-pendiente-04122026)). |
| Datos compartidos | Revisión legal de los términos, la privacidad y los datos que recibe cada proveedor. |
| iPhone | La versión iOS y APNs no se han compilado ni configurado. |

## 7. Alcance institucional

Solo existen ciudadano, administrador y operador; «personal autorizado» significa operador. El administrador crea registros institucionales y sedes con su operador inicial, dentro del catálogo exclusivo de PNP, Bomberos, SAMU y Serenazgo. Las cuatro instituciones participan mediante sus operadores en AyniSafe; no se presupone integración con sus centrales externas.

El panel obtiene sus notificaciones desde la API. La cartografía base es externa y la ubicación procede del dispositivo; los distritos y reglas territoriales pertenecen a AyniSafe. Véase [especificación](../01-analisis-del-sistema/09-alcance-territorial-e-institucional.md).

Acuerdos de operación: [catálogo de cinco distritos y sedes candidatas](../01-analisis-del-sistema/10-catalogo-territorial-y-sedes.md) y [política de estados, FIFO, publicación, alertas y conservación](../01-analisis-del-sistema/11-operacion-publicacion-y-conservacion.md). La etiqueta de prioridad se asigna manualmente en el MVP; las correlaciones están en Análisis. Las sedes documentadas no se consideran integraciones institucionales activas.
