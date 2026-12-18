
# Estilo arquitectónico

## 1. Descripción

AyniSafe utilizará un **monolito modular** como estilo arquitectónico principal del backend.

Este estilo permite organizar las funcionalidades del sistema en módulos con responsabilidades definidas, manteniéndolos dentro de una misma aplicación backend y una unidad de despliegue.

La aplicación móvil y el panel web funcionarán como clientes independientes que se comunicarán con el backend mediante una API REST.

## 2. Estilo arquitectónico seleccionado

| Elemento | Descripción |
|---|---|
| Estilo arquitectónico | Monolito modular |
| Objetivo | Organizar las funcionalidades del backend en módulos con responsabilidades delimitadas, manteniendo una unidad principal de despliegue. |
| ¿Qué problema resuelve? | Reduce el acoplamiento entre funcionalidades y evita la complejidad de administrar múltiples servicios independientes desde las primeras etapas del proyecto. |
| Organización | Módulos de Identidad, Reportes, Análisis, Operaciones, Alertas y Consultas. |
| Comunicación externa | API REST mediante HTTPS y JSON. |
| Persistencia | PostgreSQL como base de datos principal, con acceso controlado desde los módulos correspondientes. |
| Integraciones | Gmail API (correo), Cloudinary (fotografías), Gemini (asistente de redacción), Firebase Cloud Messaging (push) y teselas de OpenStreetMap en los clientes. |
| Beneficios | Facilita el mantenimiento, las pruebas, el despliegue y la evolución progresiva del sistema. |

![Estilo arquitectónico: monolito modular](../../img/aynisafe-estilo-arquitectonico.svg)

[Abrir el diagrama interactivo](../../img/diagramas-interactivos/estilo-arquitectonico-aynisafe.html).

## Responsabilidades ampliadas

Se mantienen los seis módulos; no se crean microservicios para instituciones. Identidad es propietaria de instituciones/sedes/operadores/coberturas; Reportes de categorías y distrito del envío; Operaciones del enrutamiento y la atención multiinstitucional; Alertas de bandejas individuales; Consultas de polígonos, filtros y contenido público. Reglas en [alcance territorial e institucional](../01-analisis-del-sistema/09-alcance-territorial-e-institucional.md).

El diagrama refleja el código al 13/12/2026: cada módulo tiene presentación (rutas), aplicación y dominio, e infraestructura (adaptadores); el detalle de las capas está en el [enfoque arquitectónico](enfoque-arquitectonico.md). Las fotografías se guardan en Cloudinary (ADR-006). La cartografía base se consume en los clientes; Consultas calcula los indicadores del negocio a partir de los datos propios. En AWS la misma unidad se replica en 2 a 4 instancias y comparte la caché en Valkey (ver [despliegue](../despliegue.md)).

La categoría propone prioridad inicial, confirmable o corregible por el operador, sin reordenar FIFO (decisión 23/11/2026). Análisis conserva la correlación por categoría, distancia y tiempo. La política operativa y de conservación se define en [documento 11](../01-analisis-del-sistema/11-operacion-publicacion-y-conservacion.md).
