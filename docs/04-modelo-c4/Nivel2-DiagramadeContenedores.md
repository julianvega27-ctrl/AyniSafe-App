# Nivel 2 · Diagrama de contenedores

> **Proyecto:** AyniSafe  
> **Modelo:** C4 · Nivel 2 de 4 · **Versión:** 1.3 · Actualización: 13/12/2026 (despliegue en AWS)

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

Es la vista **desplegada** en AWS al 13/12/2026: de 2 a 4 instancias de la API, una base de datos y una caché compartida, estas dos en una sola zona. Infraestructura, configuración y procedimiento en [despliegue](../despliegue.md).

La API incluye el despachador y los consumidores de eventos y las tareas periódicas. El reporte y su evento pendiente se guardan juntos en PostgreSQL antes de responder `201 Created`, sin esperar al análisis ni a las notificaciones. No hay cola ni proceso de trabajo separado.

## 3. Contenedores

| Contenedor | Tecnología | Responsabilidad | Datos que maneja |
|---|---|---|---|
| **Aplicación móvil** | Flutter + Dart; Android 7.0 o superior, distribuida como APK. iPhone previsto, sin compilar. | Permite registrar reportes, adjuntar fotografías, autorizar la ubicación y consultar seguimiento, mapa y alertas. | Formulario, sesión en almacén seguro y estado de la interfaz. |
| **Web: portada y panel** | React + TypeScript + Vite; Leaflet. Sitio estático. | Portada pública con descarga y contacto; panel protegido para administradores y operadores; bandeja de avisos. | Contenido público, estado de pantalla y resultados autorizados de la API. |
| **API AyniSafe** | Node.js + Express + TypeScript; Prisma. En EC2 con Auto Scaling. | API REST, permisos y reglas de negocio, integraciones y tareas asíncronas. Es un **monolito modular**. | Datos del negocio. No guarda estado compartido en la instancia. |
| **Base de datos** | PostgreSQL 18 (Amazon RDS). | Información del negocio, historial y eventos pendientes del outbox. | Usuarios, sesiones, organización, incidentes, actuaciones, avisos, auditoría y metadatos de evidencias. |
| **Caché compartida** | Valkey 8 (Amazon ElastiCache). | Comparte entre instancias los resúmenes en caché y los límites de contacto y territorio. | Resumen del administrador (30 s), indicadores (60 s) y contadores temporales. |

**Caché:** la API la usa a través del puerto `CachePort`; ninguna consulta depende de que la caché esté disponible (ADR-005).

**Identidad, Reportes, Análisis, Operaciones, Alertas y Consultas** son módulos internos de la API y se detallan en el nivel 3.

## 4. Relaciones

| Origen | Destino | Descripción | Protocolo o mecanismo |
|---|---|---|---|
| Ciudadano | Aplicación móvil | Registra reportes y consulta seguimiento, mapa y alertas. | Interacción en el dispositivo. |
| Operador y administrador | Web | Atienden casos y configuran la organización. | Navegador mediante HTTPS. |
| Aplicación móvil | API AyniSafe | Envía reportes y consulta información según identidad y permisos. | API REST mediante HTTPS/JSON, directa a la API. |
| Web | API AyniSafe | Operaciones y consultas autorizadas por rol; consulta periódica de la bandeja. | API REST; CloudFront y el balanceador llevan `/api/*` a la API. |
| API AyniSafe | Base de datos | Lee y escribe; registra cambios y eventos pendientes de forma atómica. | SQL sobre TCP con TLS, mediante Prisma. |
| API AyniSafe | Caché compartida | Lee y escribe copias temporales y contadores. | Protocolo Redis sobre TLS. |
| API AyniSafe | Gemini | Sugiere categoría y redacción a partir del texto del ciudadano. | API HTTPS (ADR-012, opción E). |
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
| Caché compartida al haber varias instancias. | ADR-005. | Los resúmenes y los límites valen igual en cualquier instancia. |
| Infraestructura en AWS definida con Terraform. | ADR-007. | Varias instancias, supervisión y entorno reproducible para la entrega final. |
| La validación de incidentes permanece en personal autorizado. | RC05. | Las reglas sugieren; el operador confirma. |

## 6. Seguridad entre contenedores

| Comunicación o recurso | Medida aplicada |
|---|---|
| Clientes → API | HTTPS; sesión (cookie en web, token en móvil) y autorización por rol, propiedad y ámbito; límites de intentos. |
| Navegador → web | HTTPS por CloudFront con WAF; CSP estricta y cabeceras de seguridad en la distribución. |
| API → PostgreSQL y caché | TLS; subredes privadas sin acceso desde Internet; credenciales solo en el servidor. |
| API → FCM, Gmail y Gemini | Credenciales en SSM Parameter Store, leídas al arrancar. |
| API → Cloudinary | Entrega `authenticated`; la API autoriza, registra el acceso y hace de intermediaria. |
| Móvil → Ubicación | Permiso explícito y alternativa cuando se deniega. |
| Mapa, panel y alertas | Filtros de privacidad y permisos antes de entregar información; la caché guarda solo resúmenes e indicadores por rol, ámbito y periodo. |
| Revisiones y cambios de estado | Registro del actor, la acción y el momento. |

## 7. Límites

- La base de datos y la caché están en una sola zona, sin réplicas.
- El entorno es temporal y su capacidad máxima no se ha medido.
- El ensayo de carga está en [carga progresiva](../validacion/carga-progresiva.md); sus condiciones son las que declara ese informe y no equivalen a capacidad medida del despliegue.

Los límites distritales proceden de la API; el proveedor de teselas es configurable y no interviene en las reglas territoriales (ADR-009). Detalle en [especificación](../01-analisis-del-sistema/09-alcance-territorial-e-institucional.md) y en [política de operación](../01-analisis-del-sistema/11-operacion-publicacion-y-conservacion.md).
