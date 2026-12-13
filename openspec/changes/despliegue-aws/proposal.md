# Proposal

## Why

La entrega final exige demostrar sobre un servidor real lo que hoy solo se mide en local: al menos dos instancias de la API detrás de un balanceador o con autoescalado, base de datos y caché gestionadas, dominio con DNS y CDN, CI/CD, pruebas de extremo a extremo y de carga k6 contra el servidor, y métricas y observabilidad (rúbrica final, criterios 6 y 8–13). El despliegue actual (Vercel, Render gratuito con un solo proceso y Neon) no permite varias instancias ni medir el escalado. El responsable decidió el 12/12/2026 desplegar en AWS con un tope estricto: **solo el crédito de 120 USD del plan gratuito**. El único gasto propio es el dominio. La exposición es hacia el 15/12/2026; el entorno se mantiene como máximo una semana y luego se destruye.

## What Changes

- **Infraestructura como código (Terraform)** en `infra/`, cuenta del proyecto, región **us-east-2**. Una política de la organización del plan gratuito deniega los servicios regionales fuera de us-east-2; en us-east-1 solo se usan el certificado y el WAF de CloudFront.
- **API en contenedor** (imagen en ECR) sobre un **Auto Scaling Group** de mínimo 2 y máximo 4 EC2 Graviton, detrás de un **Application Load Balancer**. Escala por CPU y se renueva sin cortar el servicio.
- **Estado compartido entre instancias:** **Redis (ElastiCache)** pasa a ser obligatorio cuando hay más de una instancia, para la caché y para los limitadores que hoy viven en memoria (contacto y territorio). Se añade un **endpoint de salud** para el balanceador.
- **PostgreSQL en RDS** (una zona, red privada, cifrado, copias automáticas) con migraciones aplicadas por el flujo de despliegue.
- **Web estática en S3 privado + CloudFront**, que también enruta `/api/*` al balanceador para conservar el mismo origen. Dominio comprado por el responsable, zona en **Route 53**, certificado **ACM**, **WAF** y Shield Standard. El balanceador solo acepta tráfico de CloudFront.
- **Secretos en SSM Parameter Store** (base, HMAC, Gmail, Cloudinary, FCM y Gemini). Ninguno en Git, en la imagen ni en el estado visible del CI.
- **Despliegue continuo** con GitHub Actions por OIDC, sin claves de larga duración. Construye la imagen, migra, renueva las instancias, publica la web e invalida la CDN. Solo despliega desde `main` cuando la CI está en verde.
- **Observabilidad:** logs estructurados centralizados en CloudWatch, métricas de ALB, ASG, RDS, ElastiCache y CloudFront, tasa de aciertos de caché derivada de los logs, panel único, alarmas por correo y presupuestos de AWS.
- **Validación en el servidor:** E2E con Playwright contra el dominio público, y ensayo k6 progresivo desde una EC2 generadora temporal en la misma región. Los resultados se guardan como evidencia con sus límites declarados.
- **Datos de demostración:** siembra idempotente con personas ficticias y reportes verosímiles de Huamanga, sin rótulos de «prueba» o «piloto» en la interfaz. Los correos usan el dominio propio. No se presentan como uso real.
- **ADR-012, nueva opción E (elegida el 13/12/2026):** Gemini gratuito, sin facturación, activo en el despliegue de AWS **solo durante la ventana de la entrega**, mediante una habilitación explícita. La salvaguarda de producción sigue activa por defecto. La pantalla del asistente avisa que no se incluyan nombres, teléfonos ni datos de salud. Se apaga al destruir el entorno.
- **App Android:** nueva compilación apuntando al dominio; `assetlinks.json` servido desde ese dominio.
- **Retiro:** `terraform destroy` al cierre de la ventana y desactivación de la clave IAM. Vercel, Render y Neon quedan como respaldo hasta entonces.

## Capabilities

### New Capabilities

- `plataforma/despliegue-nube`: topología de ejecución en AWS. Cubre instancias, balanceo, autoescalado, salud, red privada de datos, secretos, migraciones, tope de costo y retiro del entorno.
- `plataforma/dominio-cdn`: dominio, DNS, HTTPS, CDN, mismo origen para web y API, reglas de caché de borde y WAF.
- `plataforma/despliegue-continuo`: publicación automática desde `main` tras la CI, con identidad federada, migración, renovación sin corte y vuelta atrás.
- `plataforma/observabilidad`: logs centralizados, métricas, panel, alarmas y presupuestos, sin datos personales en la telemetría.
- `plataforma/validacion-servidor`: pruebas E2E y ensayo de carga k6 contra el entorno desplegado, con evidencia y límites declarados.
- `plataforma/datos-demostracion`: siembra de datos ficticios verosímiles, idempotente y reversible.

### Modified Capabilities

- `plataforma/cache-aplicacion`: con más de una instancia, la caché y los limitadores en memoria se comparten mediante Redis; el arranque falla si falta.
- `reportes/asistente-redaccion`: la clave se ignora en producción salvo con una habilitación explícita de demostración (ADR-012, opción E), registrada al arrancar.
- `movil/reporte-incidente`: el aviso de la pantalla del asistente pide no incluir nombres, teléfonos ni datos de salud.

## Impact

- **Código nuevo:** `infra/` (Terraform, plantillas de arranque), `apps/api/Dockerfile`, `.github/workflows/despliegue.yml`, script de siembra, E2E contra servidor y variantes de k6 en `apps/api/carga/`.
- **API:** `config/entorno.ts` (habilitación del asistente y Redis obligatorio con varias instancias), limitadores de `consultas` sobre Redis, ruta de salud, `openapi.yaml`, pruebas Jest.
- **Móvil:** texto del aviso en `asistente_reporte_pantalla.dart` y su prueba; compilación con la URL del dominio.
- **Documentación:** `docs/despliegue.md`, diagramas de despliegue, ADR-012 (doc 07), documento 11 §7, texto de privacidad, `docs/criterios-entrega-sprint-2.md` y evidencias en `docs/validacion/`.
- **Costo:** ~25–30 USD de crédito por semana; el dominio, de 1 a 11 USD, lo paga el responsable. Sin NAT Gateway ni Multi-AZ permanente.
- **Fuera de alcance:** alta disponibilidad multizona de la base, réplicas de lectura con enrutamiento de consultas, trazas distribuidas, publicación en tiendas y la compilación para iPhone.
