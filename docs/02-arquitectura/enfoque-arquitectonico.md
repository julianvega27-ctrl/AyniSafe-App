
# Enfoque arquitectónico

## 1. Descripción

AyniSafe utilizará **Clean Architecture (Arquitectura Limpia)** como enfoque arquitectónico para organizar las responsabilidades y dependencias internas de su backend.

Este enfoque establece que las reglas de negocio deben mantenerse independientes de los frameworks, las bases de datos, las interfaces de usuario y los servicios externos.

Su principio fundamental es que las dependencias del código deben orientarse hacia las capas internas, especialmente hacia el dominio del sistema.

## 2. Enfoque arquitectónico seleccionado

| Elemento | Descripción |
|---|---|
| Patrón / enfoque arquitectónico | Clean Architecture (Arquitectura Limpia) |
| Objetivo | Separar las responsabilidades del sistema y controlar las dependencias internas para proteger las reglas de negocio. |
| ¿Qué problema resuelve? | Evita que las reglas de negocio dependan directamente de Express, Prisma, PostgreSQL o proveedores externos de notificaciones y almacenamiento. |
| Capas definidas | Presentación, Aplicación, Dominio e Infraestructura. |
| Beneficios | Facilita el mantenimiento, las pruebas unitarias, la sustitución de tecnologías y la evolución de los módulos sin afectar innecesariamente las reglas de negocio. |

![Enfoque arquitectónico: Clean Architecture](../../img/aynisafe-enfoque-arquitectonico.svg)

[Abrir el diagrama interactivo](../../img/diagramas-interactivos/enfoque-arquitectonico-aynisafe.html).

Los puertos los declara la capa de Aplicación y los implementan los adaptadores de Infraestructura: repositorios con Prisma, correo (Gmail API o SMTP), evidencias (Cloudinary), asistente de redacción (Gemini), push (FCM) y caché (Redis o memoria).

## Extensiones del alcance

Flutter/Dart y React son clientes independientes. Los contratos internos incorporan organización institucional, cobertura territorial y destinatarios sin depender de SDK móviles. El proveedor cartográfico no decide el distrito del negocio; la API aplica geometrías versionadas y permisos. FCM entrega push móvil; la bandeja web se consulta mediante REST.
