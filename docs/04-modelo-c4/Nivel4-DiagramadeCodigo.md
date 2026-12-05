# Nivel 4 · Diagrama de código

> **Proyecto:** AyniSafe · **Módulo detallado:** Reportes  
> **Modelo:** C4 · Nivel 4 de 4 · **Notación:** UML · **Versión:** 1.2 · Actualización: 04/12/2026 (estado implementado)

## 1. Objetivo

Detallar las clases, interfaces y colaboraciones del flujo **registrar incidente** del módulo Reportes, tal como está en [`apps/api/src/modules/reportes/`](../../apps/api/src/modules/reportes/).

| Aspecto | Descripción |
|---|---|
| Pregunta que responde | ¿Qué tipos intervienen y cómo colaboran al registrar un incidente y adjuntar fotografías? |
| Audiencia | Desarrolladores. |
| Notación | UML de clases y de secuencia. |
| Por qué Reportes | Reúne validación, idempotencia, ubicación consentida, evidencias privadas y persistencia transaccional. |
| Nivel anterior | [Nivel 3: componentes](Nivel3-DiagramadeComponentes.md). |
| Alcance | Vista parcial: muestra los colaboradores del registro y la carga, no todas las clases del módulo. |

## 2. Diagrama de clases

![Diagrama UML de clases del módulo Reportes de AyniSafe](../../img/aynisafe-clases-modulo-reportes.svg)

[Explorar las relaciones y el detalle de los tipos](../../img/diagramas-interactivos/clases-modulo-reportes.html).

### 2.1 Capas de Clean Architecture

| Capa | Contiene | Regla |
|---|---|---|
| **Presentación** | `crearRouterIncidentes`, `crearRouterEvidencias`, `crearRouterCategorias`, `crearRouterEvaluacionCiudadana`. | Traduce HTTP a casos de uso; obtiene al autor de la sesión verificada. |
| **Aplicación** | Casos de uso, lecturas y puertos (`aplicacion/puertos/`). | Coordina mediante interfaces; depende del dominio. |
| **Dominio** | Validación del envío (`validarEnvio`), categorías, evaluación y evidencias. | Reglas sin Express, Prisma ni proveedores. |
| **Infraestructura** | Adaptadores Prisma, HMAC, Cloudinary, memoria y Sharp. | Implementa los puertos de Aplicación. |

`crearModuloReportes(...)` en `index.ts` construye e inyecta los colaboradores.

### 2.2 Puertos que implementan otros componentes

| Puerto | Quién lo implementa |
|---|---|
| `IncidentesPort` | Operaciones (crea el incidente y entrega su referencia y estado). |
| `TerritorioPort` | `puertoTerritorio` en `composicion.ts`, sobre Consultas. |
| `LimitadorEnviosPort` | Limitador persistente de Identidad. |
| `PublicadorEventos` | `PrismaPublicadorEventos` (`compartido/eventos`). |
| `UnidadDeTrabajo` | `PrismaUnidadDeTrabajo` (`compartido`). |

## 3. Secuencia: registrar un incidente

![Diagrama de secuencia del registro de un incidente en AyniSafe](../../img/aynisafe-secuencia-registrar-reporte.svg)

[Abrir la secuencia interactiva](../../img/diagramas-interactivos/registrar-reporte.html).

El comprobante no incluye teléfono, coordenadas ni autor. El invitado recibe un código de seguimiento y un permiso temporal de carga; de ambos solo se guarda la huella.

### 3.1 Fotografías

Se adjuntan **después** del registro, con `POST /api/v1/incidentes/{referencia}/evidencias`, usando la sesión del autor o el permiso del invitado:

1. Autoriza antes de leer el archivo.
2. Normaliza la imagen (valida el contenido, re-codifica y descarta metadatos).
3. Transacción A: reserva la ranura (máximo tres), comprueba la cuota y registra la evidencia pendiente.
4. Sube al almacén, fuera de toda transacción.
5. Transacción B: la marca disponible. Un resultado incierto lo resuelve la limpieza periódica.

Si el almacén falla, el incidente sigue registrado.

### 3.2 Alternativas y recuperación

| Situación | Comportamiento |
|---|---|
| Sesión inválida | `401` sin registrar. |
| Cuenta institucional | `403`: no registra incidentes. |
| Datos inválidos o falta `Idempotency-Key` | `400` sin persistir. |
| Misma clave con otro contenido | `409`. |
| Límite de invitado superado | `429` con `Retry-After`. |
| Fallo de la transacción o de un módulo | `503` reintentable; no se duplica. |
| Consumidor interrumpido | El evento queda pendiente y se reintenta. |

## 4. Patrones y principios visibles

| Elemento | Patrón o principio |
|---|---|
| `AlmacenEvidenciasPort` y sus adaptadores | **Adapter:** cambiar de proveedor sin tocar el caso de uso. |
| `EnviosRepositorio` y `PrismaEnviosAdapter` | **Repository:** aísla la persistencia. |
| Incidente y evento en una transacción | **Transactional Outbox** con **Unit of Work**. |
| `Idempotency-Key` por ámbito | Registro seguro ante reintentos. |
| Colaboradores recibidos por constructor | **Inversión de dependencias**, incluidos reloj y generadores. |
| Puertos pequeños | **Segregación de interfaces.** |
| Fachadas y eventos | **Monolito modular:** sin acceso a tablas ni clases internas ajenas. |

Detalle conceptual en [patrones de diseño](../03-diseño-de-software/diseño-interno/patrones-de-diseño.md), [principios de diseño](../03-diseño-de-software/diseño-interno/principios-de-diseño.md) y el [diseño interno de módulos](../03-diseño-de-software/diseño-interno/diseño-interno-de-modulos.md), cuyos fragmentos son ilustrativos. El contrato HTTP completo está en [`openapi.yaml`](../../apps/api/openapi.yaml).
