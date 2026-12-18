<div align="center">

<img src="branding/AyniSafe_web_512.png" alt="Logotipo de AyniSafe" width="140">

# AyniSafe

**Cuidarnos es tarea de todos.**

Reporte ciudadano georreferenciado y atención multiinstitucional de incidentes de seguridad en el área metropolitana de Ayacucho.

![Flutter](https://img.shields.io/badge/App-Flutter-02569B?logo=flutter&logoColor=white)
![React](https://img.shields.io/badge/Panel-React%20%2B%20TypeScript-149ECA?logo=react&logoColor=white)
![Node](https://img.shields.io/badge/API-Node.js%20%2B%20Express-339933?logo=node.js&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/BD-PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![AWS](https://img.shields.io/badge/Despliegue-AWS%20%2B%20Terraform-FF9900?logo=amazonaws&logoColor=white)
![CI](https://github.com/julianvega27-ctrl/AyniSafe-App/actions/workflows/ci.yml/badge.svg)

</div>

<p align="center">
  <img src="branding/portada-originales/01-hero-app-y-panel.png" alt="Ilustración de la app ciudadana y del panel del operador" width="720"><br>
  <sub>Ilustración conceptual: las pantallas y cifras que muestra no son datos del sistema.</sub>
</p>

> **Aviso importante.** AyniSafe **no despacha emergencias** ni sustituye al 105, 106, 116 u otros servicios. Es un canal ciudadano con revisión humana y trazabilidad. Durante el piloto no está confirmada la participación de las instituciones: registrar un reporte no garantiza que una institución lo atienda.

## ¿Qué es AyniSafe?

Un vecino reporta un incidente desde su teléfono, con su ubicación y hasta tres fotos. El reporte llega al operador de la institución que corresponde (PNP, Bomberos, SAMU o Serenazgo) según la categoría y el distrito. El operador lo revisa, lo clasifica, le da seguimiento y lo cierra. El ciudadano ve en qué estado va su reporte y recibe alertas de su zona.

El proyecto es un entregable del curso de **Arquitectura de Software** de la UNSCH. Se construyó con Scrum, con decisiones arquitectónicas documentadas y con evidencia medida de sus atributos de calidad.

### Cómo funciona

| | Paso | Qué ocurre |
|:-:|---|---|
| 1 | **Reportar** | Con cuenta o como invitado: categoría (16 disponibles), descripción, punto en el mapa y fotos. |
| 2 | **Enrutar** | El sistema dirige el reporte a la institución y sede según categoría y distrito. |
| 3 | **Atender** | El operador asume el caso, confirma o corrige la categoría y la prioridad, y registra actuaciones. Los casos se atienden por orden de llegada. |
| 4 | **Seguir** | El ciudadano consulta el estado de su reporte (con cuenta o con un código secreto) y recibe avisos. |

### Quién lo usa

| Rol | Superficie | Qué hace |
|---|---|---|
| **Ciudadano** | App Android (Flutter) | Reporta, consulta el mapa, las alertas y los contactos. Puede ser invitado. |
| **Operador** | Panel web | Revisa la bandeja, atiende, clasifica, deriva y vincula duplicados. |
| **Administrador** | Panel web | Gestiona instituciones, sedes, coberturas, operadores, reglas y contenido. Supervisa con indicadores. No obtiene permisos de atención. |

Solo existen estos tres roles.

## Qué incluye

- **Reporte georreferenciado** con punto obligatorio (GPS o selección manual), evaluación rápida para SAMU con botones y «No sé» siempre visible, y hasta tres fotos.
- **Enrutamiento por categoría y distrito** hacia cuatro instituciones, con un piloto de cinco distritos metropolitanos.
- **Bandeja del operador** en orden de llegada, con prioridad propuesta por categoría que el operador confirma, eleva o reduce con motivo e historial.
- **Duplicados vinculados** a un incidente principal, conservando cada envío, con sugerencia de posibles duplicados por ubicación, tiempo y categoría.
- **Mapas** en la app y en el panel, con zonas aproximadas y sin datos personales en la vista pública.
- **Avisos y alertas preventivas** por ámbito, indicadores filtrables e informes PDF mensuales por sede.
- **Privacidad por diseño**: conservación por plazos desde el cierre (datos sanitarios y descartes a los 30 días, fotos a los 90, borrado total a los 12 meses).
- **Asistente de redacción** opcional para cuentas, que sugiere categoría y descripción; el ciudadano revisa y decide.

Las reglas de negocio completas están en [`docs/01-analisis-del-sistema/`](docs/01-analisis-del-sistema/), y el resumen de producto en [PRODUCT.md](PRODUCT.md).

<p align="center">
  <img src="img/aynisafe-portada-publica.png" alt="Portada pública del panel web de AyniSafe" width="720"><br>
  <sub>Portada pública, capturada del sitio desplegado el 17/12/2026.</sub>
</p>

<p align="center">
  <img src="img/aynisafe-panel-operador-mapa.png" alt="Mapa de incidencias del panel del operador, con los incidentes reportados sobre el mapa de Ayacucho" width="560"><br>
  <sub>Mapa del operador: incidentes de su sede sobre el mapa y lista del período. Captura del 13/12/2026 sobre el entorno desplegado, con datos de demostración.</sub>
</p>

## Arquitectura

**Monolito modular** como estilo del backend (una sola unidad de despliegue, módulos con responsabilidades definidas), con la app móvil y el panel web como clientes independientes que hablan con la API REST. La decisión, sus alternativas y los atributos de calidad que la guían están documentados.

| Componente | Tecnología | Carpeta |
|---|---|---|
| App ciudadana | Flutter y Dart (Android; iPhone previsto) | [`apps/mobile`](apps/mobile) |
| Panel web y portada | React, TypeScript y Vite | [`apps/web`](apps/web) |
| API REST | Node.js, Express, Prisma y PostgreSQL | [`apps/api`](apps/api) |
| Infraestructura | Terraform sobre AWS | [`infra`](infra) |

<p align="center">
  <img src="img/aynisafe-nivel2-contenedores.svg" alt="Diagrama C4 de contenedores de AyniSafe" width="760"><br>
  <sub>Modelo C4, nivel 2: contenedores.</sub>
</p>

Documentación arquitectónica:

- [Enfoque arquitectónico](docs/02-arquitectura/enfoque-arquitectonico.md) y [estilo arquitectónico](docs/02-arquitectura/estilo-arquitectonico.md)
- [Decisiones arquitectónicas](docs/01-analisis-del-sistema/07-desiciones-aquitectonicas.md) y [escenarios de calidad](docs/01-analisis-del-sistema/08-escenarios-atributos-calidad.md)
- Modelo C4: [contexto](docs/04-modelo-c4/Nivel1-DiagramadeContextodelSistema.md), [contenedores](docs/04-modelo-c4/Nivel2-DiagramadeContenedores.md), [componentes](docs/04-modelo-c4/Nivel3-DiagramadeComponentes.md) y [código](docs/04-modelo-c4/Nivel4-DiagramadeCodigo.md)
- [Diseño interno de módulos](docs/03-diseño-de-software/diseño-interno/diseño-interno-de-modulos.md), [patrones](docs/03-diseño-de-software/diseño-interno/patrones-de-diseño.md) y [principios de diseño](docs/03-diseño-de-software/diseño-interno/principios-de-diseño.md)

## Despliegue en AWS

Para la exposición de la entrega final, el sistema se desplegó en AWS con Terraform: CloudFront con WAF como único punto de entrada, panel en S3, API en un grupo de Auto Scaling (2 a 4 instancias) detrás de un balanceador, PostgreSQL en RDS y caché en ElastiCache. El despliegue continuo desde GitHub Actions asume un rol de AWS por OIDC, sin llaves de larga vida.

<p align="center">
  <img src="img/aynisafe-despliegue.svg" alt="Arquitectura de despliegue de AyniSafe en AWS" width="760">
</p>

> **Estado del entorno.** Es un entorno temporal para la exposición, con datos de demostración, y se retira después de ella. Si `aynisafe.online` ya no responde, es porque se retiró. El procedimiento para volver a levantarlo desde cero está en [Despliegue](docs/despliegue.md). El entorno anterior (Vercel, Render y Neon) quedó como respaldo y su estado no se ha vuelto a comprobar.

La APK de Android está en [GitHub Releases](https://github.com/julianvega27-ctrl/AyniSafe-App/releases/latest/download/aynisafe.apk) (Android 7.0 o superior; no está en Google Play).

## Calidad y evidencia

La calidad se verifica con pruebas y mediciones, no con promesas. Cada resultado indica su fecha, su entorno y sus límites.

| Evidencia | Resultado | Detalle |
|---|---|---|
| Pruebas de la API (Jest, sobre PostgreSQL) | 2 052 pruebas en 133 suites, 2 omitidas (corrida local del 17/12/2026; la única falla, un fin de línea CRLF en Windows, se corrigió y se volvió a ejecutar) | [Cobertura Jest](docs/validacion/jest-cobertura.md) |
| Carga progresiva en AWS (14/12/2026) | Hasta 1 000 usuarios virtuales sin errores y con p95 de 36 ms. Con 2 000 el p95 sube a 2,1 s, también sin errores | [Ensayo de carga](docs/validacion/servidor/carga.md) |
| Caída de una instancia (14/12/2026) | 99,8 % de éxito desde que la instancia sale del tráfico; el grupo recupera dos instancias sanas en 3 min 14 s | [Ensayo de caída](docs/validacion/servidor/caida.md) |
| Escenarios de calidad EQ-01 a EQ-21 | Estado, prueba y límites de cada uno | [Matriz de escenarios](docs/validacion/matriz-eq.md) |
| Permisos por rol | Matriz y pruebas | [Matriz de permisos](docs/validacion/matriz-permisos.md) |

Las mediciones son de un momento concreto sobre un entorno temporal: no son garantías de capacidad. La trazabilidad de requisitos a pruebas está en [Trazabilidad de la entrega](docs/trazabilidad-entrega.md) y los criterios de la rúbrica en [Criterios del Sprint 2](docs/criterios-entrega-sprint-2.md). El contrato de la API está en [`openapi.yaml`](apps/api/openapi.yaml), hay una colección de [Postman](postman) y las capacidades se especifican con [OpenSpec](openspec).

## Ejecutar y verificar

| Parte | Carpeta | Comandos | Más información |
|---|---|---|---|
| API | `apps/api` | `npm run dev`, `npm test` / `npm run test:cobertura` (Jest con `TEST_DATABASE_URL`), `npm run test:unidad` (sin BD), `npm run test:tipos`, `npm run arquitectura:verificar` | [README de la API](apps/api/README.md) |
| App ciudadana | `apps/mobile` | `flutter run`, `flutter analyze`, `flutter test` | [README de la app](apps/mobile/README.md) |
| Web | `apps/web` | `npm run dev`, `npm run lint`, `npm test`, `npm run build` | [README de la web](apps/web/README.md) |
| Administrador inicial | `apps/api` | `npm run admin:bootstrap -- --correo ... --nombre ...` | [procedimiento](apps/api/README.md#administrador-inicial) |

Las cuentas de administrador se crean con ese procedimiento controlado, sin contraseñas en Git. Las de operador las crea el administrador desde el panel. Ninguna ruta pública crea cuentas privilegiadas.

**Integración continua** ([`ci.yml`](.github/workflows/ci.yml)): en cada empuje a `main` y en cada solicitud de cambios verifica la API (tipos, compilación, contrato, arquitectura y Jest con cobertura sobre PostgreSQL efímero), la app (`flutter analyze` y `flutter test`), la web (lint, tipos, compilación, artefacto y pruebas) y busca credenciales versionadas. No usa secretos del repositorio, solo permisos de lectura y acciones fijadas por SHA de commit. El [despliegue continuo](.github/workflows/despliegue.yml) se dispara cuando CI termina en verde en `main`.

## Estructura del repositorio

```text
apps/
  api/        API REST (Node.js, Express, Prisma, Jest)
  mobile/     App ciudadana (Flutter)
  web/        Panel y portada (React, TypeScript, Vite)
branding/     Logotipo, iconos e imágenes de la portada
docs/         Análisis, arquitectura, diseño, C4, despliegue y evidencia de validación
img/          Diagramas de arquitectura (SVG, PNG e interactivos)
infra/        Terraform del despliegue en AWS
openspec/     Especificaciones y cambios de la plataforma
postman/      Colección y entornos de la API
scripts/      Escáner de secretos del repositorio
```

## Documentación

| Para | Documento |
|---|---|
| Entender el producto | [PRODUCT.md](PRODUCT.md) |
| Reglas de negocio y alcance | [`docs/01-analisis-del-sistema/`](docs/01-analisis-del-sistema/) |
| Alcance territorial e institucional | [Documento 09](docs/01-analisis-del-sistema/09-alcance-territorial-e-institucional.md) y [catálogo de distritos y sedes](docs/01-analisis-del-sistema/10-catalogo-territorial-y-sedes.md) |
| Operación, plazos de conservación y privacidad | [Documento 11](docs/01-analisis-del-sistema/11-operacion-publicacion-y-conservacion.md) |
| Identidad visual y componentes | [DESIGN.md](DESIGN.md) y [guía de UI](docs/05-diseno-ui/guia-ui.md) |
| Revisar la entrega | [Criterios del Sprint 2](docs/criterios-entrega-sprint-2.md), [trazabilidad](docs/trazabilidad-entrega.md) y [revisión de la consolidación](docs/revision-consolidacion.md) |
| Levantar o retirar el sistema | [Despliegue](docs/despliegue.md) |
| Trabajar con el repositorio | [AGENTS.md](AGENTS.md) |

## Límites conocidos

- Los distritos y las trece sedes del catálogo son candidatos del piloto: **no acreditan funcionamiento ni cobertura real**.
- Los contactos de emergencia se publican solo cuando el administrador los carga con fuente y fecha verificadas.
- El push se validó contra FCM real solo en local; no está validado en el despliegue ([detalle](docs/validacion/validacion-push-real.md)).
- La versión para iPhone no se ha compilado.
- La interfaz está solo en español.

## Equipo

**Julián Anthony Vega Salvatierra** — Desarrollador.
Universidad Nacional de San Cristóbal de Huamanga (UNSCH) · Arquitectura de Software · 2026-II.
