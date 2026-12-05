# Nivel 3 · Diagrama de componentes

> **Proyecto:** AyniSafe · **Contenedor detallado:** API AyniSafe  
> **Modelo:** C4 · Nivel 3 de 4 · **Versión:** 1.2 · Actualización: 04/12/2026 (estado implementado)

## 1. Objetivo

Abrir el contenedor **API AyniSafe** del nivel 2 y mostrar los componentes del monolito modular, sus responsabilidades y sus relaciones con otros módulos, la base de datos y los servicios externos.

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿Cómo se organiza el backend y cómo colaboran sus componentes? |
| Audiencia | Arquitectos y desarrolladores. |
| Qué es un componente | Un conjunto de funcionalidades con una responsabilidad y una interfaz definidas. En AyniSafe, cada módulo de negocio es un componente del backend. |
| Nivel anterior | [Nivel 2: contenedores](Nivel2-DiagramadeContenedores.md). |
| Siguiente nivel | [Nivel 4: código del módulo Reportes](Nivel4-DiagramadeCodigo.md). |

## 2. Diagrama

![Diagrama de componentes de la API AyniSafe · Modelo C4, nivel 3](../../img/aynisafe-nivel3-componentes.svg)

[Abrir el diagrama interactivo](../../img/diagramas-interactivos/nivel3-componentes-aynisafe.html).

Las líneas continuas son llamadas en memoria mediante contratos públicos; las discontinuas, **eventos persistentes** entregados por el outbox. El diagrama resume las colaboraciones principales; la tabla de la sección 4 las detalla.

## 3. Componentes

| Componente | Responsabilidad | Funcionalidades principales | Ubicación (`apps/api/src/`) |
|---|---|---|---|
| **Entrada HTTP** | Recibir solicitudes y traducirlas a casos de uso. | Rutas `/api/v1`, sesión, validación y traducción de resultados y errores. | `app.ts` y `modules/*/presentacion/`. |
| **Identidad** | Identidad, organización y permisos. | Cuentas y sesiones, correo, tres roles, cuatro instituciones, sedes, cobertura, competencias y límites de intentos. | `modules/identidad/`. |
| **Reportes** | Envíos originales y evidencias. | Registro como invitado o con cuenta, categorías, ubicación consentida, evaluación rápida SAMU y sus versiones, fotografías y contacto autorizado. | `modules/reportes/`. |
| **Operaciones** | Incidente, asignaciones y decisiones. | Estados del incidente, enrutamiento principal y apoyos, atención, revisión, cierre y publicación controlada. | `modules/operaciones/`. |
| **Análisis** | Posibles relaciones para revisión humana. | Sugerencia de posibles duplicados. | `modules/analisis/`. |
| **Alertas** | Bandejas y notificaciones. | Avisos institucionales y ciudadanos, lectura individual, preferencias, parámetros y push. | `modules/alertas/`. |
| **Consultas** | Vistas autorizadas. | Territorio, mapa público, seguimiento, bandeja, panel e indicadores, contactos, contenido público (incluidos términos y privacidad) y formulario de contacto. | `modules/consultas/`. |
| **Compartido** | Mecanismos técnicos sin reglas de negocio. | Outbox y entregas, caché, transacciones, coordinador de conservación, registro y utilidades HTTP. | `compartido/`. |

La raíz de composición (`composicion.ts` y `main.ts`) conecta los puertos de cada módulo con las fachadas (`index.ts`) de los demás; ningún módulo importa archivos internos de otro. `npm run arquitectura:verificar` comprueba los límites en CI.

**Tareas en segundo plano** del mismo proceso: entrega de eventos, envío de correos pendientes, purga de datos caducados de Identidad, limpieza de evidencias huérfanas, limpieza de avisos y conservación por plazos.

## 4. Relaciones entre componentes

| Origen | Destino | Descripción | Tipo de comunicación |
|---|---|---|---|
| App móvil y web | Entrada HTTP | Operaciones y consultas con la identidad del usuario. | API REST mediante HTTPS/JSON. |
| Reportes | Identidad | Identifica al solicitante, aplica el limitador y obtiene el teléfono autorizado. | Puertos con la fachada de Identidad. |
| Reportes | Operaciones | Crea el incidente dentro de la misma transacción y lee su estado. | Puerto `IncidentesPort`. |
| Reportes | Consultas | Resuelve el distrito del punto. | Puerto `TerritorioPort`. |
| Operaciones | Identidad y Reportes | Determina destinatarios competentes y lee los datos del envío. | Fachadas públicas. |
| Consultas | Reportes, Operaciones, Identidad | Compone seguimiento, bandeja, panel y mapa, autorizando antes de leer fotografías o contacto. | Puertos de solo lectura. |
| Consultas | Caché | Resumen del administrador (30 s) e indicadores (60 s). | Puerto `CachePort`; sin invalidación por eventos. |
| Reportes | Operaciones | `IncidenteRegistrado` para enrutar. | Evento persistente. |
| Operaciones | Alertas y Análisis | `EnrutamientoResuelto` y `HechoIncidente` para generar avisos y sugerencias. | Evento persistente con reintentos e idempotencia por consumidor. |
| Identidad | Alertas | `OperadorSuspendido` y `SedeDeshabilitada`. | Evento persistente. |
| Alertas | Alertas (entrega push) | `AvisoCreado`. | Evento persistente, solo con FCM configurado. |
| Análisis | Reportes, Operaciones, Identidad | Obtiene los datos autorizados para sugerir y autorizar su revisión. | Fachadas públicas, sin acceso a tablas ajenas. |

El registro responde `201 Created` después de guardar en una transacción local el incidente, los originales y el evento. El análisis y las notificaciones no bloquean esa respuesta.

## 5. Relaciones con la base de datos y servicios externos

| Componente | Destino | Descripción | Protocolo o mecanismo | Patrón |
|---|---|---|---|---|
| Todos los módulos | PostgreSQL | Persistencia con repositorios propios; cambios y eventos se guardan juntos. | SQL sobre TCP mediante Prisma. | Repository, Transactional Outbox. |
| Reportes | Cloudinary | Fotografías normalizadas y sin metadatos; entrega a través de la API. | API HTTPS. | Adapter (`AlmacenEvidenciasPort`). |
| Alertas | Firebase Cloud Messaging | Entrega push a dispositivos elegibles. | API HTTPS. | Adapter. |
| Identidad | Gmail API | Correos de cuenta; Consultas usa este mismo envío para el formulario de contacto. | HTTPS con OAuth. | Adapter (también SMTP y archivo en local). |
| Caché | Redis (opcional, no desplegado) | Alternativa al adaptador en memoria. | Protocolo Redis. | Adapter. |

## 6. Reglas del monolito modular

| # | Regla | Motivo |
|---|---|---|
| 1 | Todos los componentes pertenecen a la API y se despliegan juntos. | ADR-001. |
| 2 | Los módulos colaboran mediante contratos públicos expuestos desde `index.ts`. | Permitir cambios internos sin romper a los consumidores. |
| 3 | Cada módulo controla sus datos; entre módulos se usan contratos públicos o proyecciones autorizadas. | Evitar accesos directos a tablas ajenas. |
| 4 | Reportes conserva el envío original; Operaciones, el estado del incidente y sus actuaciones. | No perder autoría, evidencias ni historial. |
| 5 | Los eventos se persisten con el cambio de negocio y se procesan con reintentos e idempotencia. | Recuperar tareas y evitar efectos duplicados. |
| 6 | Los casos de uso dependen de puertos; Infraestructura integra proveedores. | Reglas independientes de la tecnología. |
| 7 | Cada módulo aplica Clean Architecture: Presentación, Aplicación, Dominio e Infraestructura. | Dependencias hacia el núcleo. |
| 8 | El operador valida y registra las decisiones con actor, acción y momento. | Revisión humana y trazabilidad. |

Una desviación conocida está declarada en la [trazabilidad](../trazabilidad-entrega.md#5-límites-y-pendientes-declarados): la regla de tablas ajenas del verificador y un puerto pendiente en la fachada de Operaciones (EQ-06).

## 7. Responsabilidades territoriales e institucionales

RF41–RF44: Reportes captura la evaluación rápida para SAMU y conserva sus versiones, incluidas las aclaraciones autorizadas; Consultas entrega el detalle con permisos sanitarios específicos; los avisos no llevan datos individuales de salud. La falta de respuestas no bloquea el registro.

| Componente | Alcance | Requisitos |
|---|---|---|
| Identidad | Instituciones, sedes, operadores, roles, coberturas y competencias. | RF28–RF30 |
| Reportes | Catálogo de 16 categorías, distrito, versión territorial y evaluación rápida. | RF06, RF23, RF31, RF41–RF42 |
| Operaciones | Enrutamiento, principal y apoyos, clasificación y actuaciones auditadas. | RF11–RF12, RF32–RF33, RF35, RF39–RF40, RF43 |
| Alertas | Bandejas por usuario, lectura independiente, deduplicación y push. | RF34 |
| Consultas | Límites y filtros, contactos, portada pública y consulta sanitaria autorizada. | RF20, RF31, RF36–RF38, RF43 |

La tabla asigna responsabilidades; no declara completo cada requisito. Siguen parciales el apoyo local de Serenazgo (RF33), las actuaciones propias de cada institución (RF39), la transferencia solicitada por el operador (RF56) y la sustitución de PNP por Serenazgo (RF57); véase la [trazabilidad](../trazabilidad-entrega.md).

Acuerdos de operación: [catálogo de cinco distritos y sedes candidatas](../01-analisis-del-sistema/10-catalogo-territorial-y-sedes.md) y [política de estados, FIFO, publicación, alertas y conservación](../01-analisis-del-sistema/11-operacion-publicacion-y-conservacion.md). Las sedes documentadas no se consideran integraciones institucionales activas.
