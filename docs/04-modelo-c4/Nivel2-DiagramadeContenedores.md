# Nivel 2 · Diagrama de contenedores

> **Proyecto:** AyniSafe  
> **Modelo:** C4 · Nivel 2 de 4 · **Versión:** 1.2 · Actualización: 04/12/2026 (estado desplegado)

## 1. Objetivo

Abrir la caja **AyniSafe** del nivel 1 y mostrar las aplicaciones y almacenes de datos que la componen, sus responsabilidades, tecnologías y comunicaciones.

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿Qué aplicaciones y almacenes forman AyniSafe y cómo se comunican? |
| Audiencia | Arquitectos, desarrolladores y responsables de operación. |
| Qué es un contenedor | Una aplicación o almacén de datos que se ejecuta o despliega por separado; no equivale necesariamente a un contenedor Docker. |
| Nivel anterior | [Nivel 1: contexto del sistema](Nivel1-DiagramadeContextodelSistema.md). |
| Siguiente nivel | [Nivel 3: componentes de la API](Nivel3-DiagramadeComponentes.md). |

## 2. Diagrama

![Diagrama de contenedores de AyniSafe · Modelo C4, nivel 2](../../img/aynisafe-nivel2-contenedores.svg)

[Abrir el diagrama interactivo](../../img/diagramas-interactivos/nivel2-contenedores-aynisafe.html).

Es la vista **desplegada** al 04/12/2026: una instancia de la API y una base de datos, sin réplicas. Proveedores, configuración y procedimiento en [despliegue](../despliegue.md).

La API incluye el despachador y los consumidores de eventos y las tareas periódicas. El reporte y su evento pendiente se guardan juntos en PostgreSQL antes de responder `201 Created`, sin esperar al análisis ni a las notificaciones. No hay cola ni proceso de trabajo separado.

## 3. Contenedores

| Contenedor | Tecnología | Responsabilidad | Datos que maneja |
|---|---|---|---|
| **Aplicación móvil** | Flutter + Dart; Android 7.0 o superior, distribuida como APK. iPhone previsto, sin compilar. | Permite registrar reportes, adjuntar fotografías, autorizar la ubicación y consultar seguimiento, mapa y alertas. | Formulario, sesión en almacén seguro y estado de la interfaz. |
| **Web: portada y panel** | React + TypeScript + Vite; Leaflet. Sitio estático. | Portada pública con descarga y contacto; panel protegido para administradores y operadores; bandeja de avisos. | Contenido público, estado de pantalla y resultados autorizados de la API. |
| **API AyniSafe** | Node.js + Express + TypeScript; Prisma. | API REST, permisos y reglas de negocio, integraciones y tareas asíncronas. Es un **monolito modular**. | Datos del negocio y, en memoria, copias temporales del resumen del administrador (30 s) y de los indicadores (60 s). |
| **Base de datos** | PostgreSQL. | Información del negocio, historial y eventos pendientes del outbox. | Usuarios, sesiones, organización, incidentes, actuaciones, avisos, auditoría y metadatos de evidencias. |

**Caché:** no es un contenedor aparte. La API la usa a través del puerto `CachePort` con un adaptador en memoria; existe un adaptador Redis opcional (`REDIS_URL`) que **no está desplegado** (ADR-005).

**Identidad, Reportes, Análisis, Operaciones, Alertas y Consultas** son módulos internos de la API y se detallan en el nivel 3.

## 4. Relaciones

| Origen | Destino | Descripción | Protocolo o mecanismo |
|---|---|---|---|
| Ciudadano | Aplicación móvil | Registra reportes y consulta seguimiento, mapa y alertas. | Interacción en el dispositivo. |
| Operador y administrador | Web | Atienden casos y configuran la organización. | Navegador mediante HTTPS. |
| Aplicación móvil | API AyniSafe | Envía reportes y consulta información según identidad y permisos. | API REST mediante HTTPS/JSON, directa a la API. |
| Web | API AyniSafe | Operaciones y consultas autorizadas por rol; consulta periódica de la bandeja. | API REST; Vercel reescribe `/api/*` hacia la API. |
| API AyniSafe | Base de datos | Lee y escribe; registra cambios y eventos pendientes de forma atómica. | SQL sobre TCP con SSL, mediante Prisma. |
| API AyniSafe | Firebase Cloud Messaging | Solicita en segundo plano la entrega de avisos. | API HTTPS de FCM. |
| API AyniSafe | Gmail API | Envía correos de cuenta y contacto. | API HTTPS con OAuth. |
| API AyniSafe | Cloudinary | Sube, obtiene y elimina fotografías. Los clientes no reciben URL del proveedor. | API HTTPS. |
| Aplicación móvil y web | OpenStreetMap | Obtienen las teselas del mapa. | HTTPS. |
| Aplicación móvil | Ubicación del dispositivo | Solicita coordenadas solo con permiso. | API de la plataforma. |

## 5. Decisiones arquitectónicas reflejadas

| Decisión | Referencia | Motivo |
|---|---|---|
| Dos clientes independientes con una API compartida. | RC01–RC03 y ADR-003. | Reglas comunes en el backend. |
| Un backend organizado como monolito modular. | ADR-001 y ADR-002. | Separar responsabilidades manteniendo una unidad de despliegue. |
| Registro inmediato y procesamiento posterior recuperable. | ADR-004. | Confirmar el reporte sin esperar servicios externos y recuperar tareas pendientes. |
| PostgreSQL para datos y Cloudinary para fotografías. | ADR-006. | Separar los archivos privados de sus metadatos. |
| Caché de aplicación en la memoria de la API. | ADR-005. | Evitar recalcular resumen e indicadores sin añadir un servicio; ninguna consulta depende de la caché. |
| Vercel, Render y Neon en planes gratuitos. | ADR-007. | Coste cero, sin garantía de alta disponibilidad. |
| La validación de incidentes permanece en personal autorizado. | RC05. | Las reglas sugieren; el operador confirma. |

## 6. Seguridad entre contenedores

| Comunicación o recurso | Medida aplicada |
|---|---|
| Clientes → API | HTTPS; sesión (cookie en web, token en móvil) y autorización por rol, propiedad y ámbito; límites de intentos. |
| Navegador → web | Cabeceras de seguridad y CSP estricta definidas en `vercel.json`. |
| API → PostgreSQL | Conexión con SSL; credenciales solo en el servidor; sin acceso desde los clientes. |
| API → FCM y Gmail | Credenciales como variables y archivo secreto del servidor. |
| API → Cloudinary | Entrega `authenticated`; la API autoriza, registra el acceso y hace de intermediaria. |
| Móvil → Ubicación | Permiso explícito y alternativa cuando se deniega. |
| Mapa, panel y alertas | Filtros de privacidad y permisos antes de entregar información; la caché guarda solo resúmenes e indicadores por rol, ámbito y periodo. |
| Revisiones y cambios de estado | Registro del actor, la acción y el momento. |

## 7. Límites

- La API en el plan gratuito se suspende sin tráfico; las tareas periódicas se retoman al volver.
- Con más de una instancia, la caché en memoria no se compartiría: ahí correspondería activar Redis.
- El ensayo de carga está en [carga progresiva](../validacion/carga-progresiva.md); sus condiciones son las que declara ese informe y no equivalen a capacidad medida del despliegue.

Los límites distritales proceden de la API; el proveedor de teselas es configurable y no interviene en las reglas territoriales (ADR-009). Detalle en [especificación](../01-analisis-del-sistema/09-alcance-territorial-e-institucional.md) y en [política de operación](../01-analisis-del-sistema/11-operacion-publicacion-y-conservacion.md).
