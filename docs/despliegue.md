# Despliegue de AyniSafe

- **Fecha:** 13/12/2026.
- **Alcance:** arquitectura desplegada en AWS, configuración y procedimiento para integrar, desplegar, reproducir y retirar el sistema.
- **Para quién es:** quien revise la entrega o necesite volver a levantar AyniSafe desde el repositorio.
- **Secretos:** este documento nombra las variables, nunca sus valores. Ninguna credencial se versiona.
- **Vigencia:** entorno temporal para la exposición de la entrega final; se retira como máximo 7 días después. Los datos visibles son de demostración.

## 1. Acceso al sistema

| Recurso | Dirección |
|---|---|
| Panel web y portada | https://aynisafe.online |
| API REST | https://aynisafe.online/api/v1 |
| Comprobación de salud | https://aynisafe.online/api/v1/salud |
| APK de Android (última publicación) | https://github.com/julianvega27-ctrl/AyniSafe-App/releases/latest/download/aynisafe.apk |
| Repositorio | https://github.com/julianvega27-ctrl/AyniSafe-App |

**Instalar la app:** descargar la APK (también desde el botón de la portada), permitir la instalación desde el navegador y abrirla. Requiere Android 7.0 (API 24) o superior. La publicación vigente es `v1.1.0` (paquete `pe.edu.unsch.ayni_safe`). No está en Google Play ni en App Store; la versión para iPhone no se ha compilado.

El entorno anterior (Vercel, Render y Neon) deja de ser el vigente y queda como respaldo. Su estado no se ha vuelto a comprobar; el flujo de este documento no lo actualiza.

## 2. Arquitectura

![Arquitectura desplegada de AyniSafe en AWS](../img/aynisafe-despliegue.svg)

[Abrir el diagrama interactivo](../img/diagramas-interactivos/despliegue-aynisafe.html). La vista por niveles está en el [modelo C4](04-modelo-c4/Nivel2-DiagramadeContenedores.md).

| Componente | Servicio | Detalle |
|---|---|---|
| DNS y certificados | Route 53 y ACM | Dominio `aynisafe.online`, registrado en Namecheap y delegado a Route 53. |
| Borde | CloudFront + AWS WAF | Único punto de entrada. Reglas administradas (comunes, entradas maliciosas, SQLi) y límite de 2000 solicitudes por IP cada 5 minutos. |
| Panel web (React + Vite) | S3 privado | Solo lo lee CloudFront (OAC). |
| Balanceador | Application Load Balancer | Dos zonas. Solo admite tráfico de CloudFront con una cabecera secreta. |
| API (Node.js + Express) | Auto Scaling Group, 2 a 4 EC2 `t4g.small` | Contenedor Docker arm64. Escala con CPU media al 50 %. |
| Base de datos | RDS PostgreSQL 18, `db.t4g.micro` | Una zona, subred privada, cifrada, TLS obligatorio, copias automáticas de 1 día. |
| Caché compartida | ElastiCache Valkey 8, `cache.t4g.micro` | Subred privada, TLS. Resúmenes, indicadores y límites de contacto y territorio. |
| Secretos | SSM Parameter Store y Secrets Manager | La contraseña de la base la gestiona RDS. |
| Imágenes | ECR | `aynisafe-api` y `aynisafe-tareas`, etiquetadas con el SHA del commit. |
| Observabilidad | CloudWatch | Logs (7 días), métricas, panel `aynisafe-produccion` y 5 alarmas. |
| Fotografías de evidencia | Cloudinary | Entrega `authenticated`; la API hace de intermediaria. |
| Notificaciones push | Firebase Cloud Messaging | Solo app Android. |
| Correo | Gmail API (OAuth, HTTPS) | Activación, recuperación, cambio de correo y contacto. |
| Asistente de redacción | Gemini, nivel gratuito sin facturación | Habilitado en producción por la opción E de ADR-012. |
| Cartografía | Teselas de OpenStreetMap | Leaflet en web y `flutter_map` en móvil. |

Los recursos regionales están en `us-east-2`; el certificado de CloudFront y el WAF, en `us-east-1`. No hay NAT Gateway: las EC2 tienen IP pública para salir a Internet y solo aceptan tráfico del balanceador; la administración es por SSM, sin puerto 22.

Toda la infraestructura está definida con Terraform en [`infra/`](../infra).

## 3. Configuración

### 3.1 API

El arranque de cada instancia ([`arranque.sh.tftpl`](../infra/modulos/computo/arranque.sh.tftpl)) compone el entorno.

**Las fija la infraestructura:** `NODE_ENV`, `PORT`, `TRUST_PROXY_HOPS=2`, `API_PUBLIC_URL`, `WEB_ORIGIN`, `WEB_PUBLIC_URL`, `API_INSTANCIAS_MULTIPLES=1`, `REDIS_URL`, `DATABASE_URL`, `NODE_EXTRA_CA_CERTS` y `GOOGLE_APPLICATION_CREDENTIALS`.

**Las aporta el responsable** en `infra/secretos.prod.env` (fuera de Git), a partir de [la plantilla](../infra/secretos.prod.env.ejemplo); [`cargar-secretos.ps1`](../infra/scripts/cargar-secretos.ps1) las sube a SSM:

| Grupo | Variables |
|---|---|
| Códigos y límites | `RATE_LIMIT_HMAC_SECRET`, `TRACKING_CODE_HMAC_SECRET` |
| Correo | `EMAIL_ADAPTER`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, `MAIL_REMITENTE_DIRECCION`, `MAIL_REMITENTE_NOMBRE`, `CONTACTO_DESTINO` |
| Fotografías | `EVIDENCIAS_ADAPTADOR`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Push | `FCM_PROJECT_ID`, `FCM_CUENTA_SERVICIO_ARCHIVO` (ruta local del JSON) |
| Asistente | `ASISTENTE_API_KEY`, `ASISTENTE_MODELO`, `ASISTENTE_HABILITACION_PRODUCCION` |
| App | `ANDROID_PACKAGE`, `ANDROID_CERT_SHA256` |
| Primer administrador | `ADMIN_CORREO`, `ADMIN_NOMBRE` |

Cambiar `TRACKING_CODE_HMAC_SECRET` invalida los códigos de seguimiento ya emitidos.

La huella de firma publicada es `EA:4D:5F:4F:B7:DB:33:59:EF:09:26:3E:1C:D0:0C:C4:55:36:4D:70:62:1D:E1:57:BF:95:A2:A6:1D:8D:9D:87`.

### 3.2 Terraform y GitHub

- [`infra/produccion.auto.tfvars`](../infra/produccion.auto.tfvars): dominio y repositorio autorizado. Sin secretos.
- Variables del repositorio en GitHub (no son secretos): `AWS_ROL_DESPLIEGUE`, `AWS_REGION`, `AWS_ASG`, `AWS_BUCKET_WEB`, `AWS_DISTRIBUCION`, `AWS_REGISTRO`, `DOMINIO` y `APK_URL`.

### 3.3 App Android (al compilar, fuera de Git)

| Elemento | Dónde |
|---|---|
| `API_BASE_URL` | `--dart-define` |
| `FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_SENDER_ID`, `FIREBASE_PROJECT_ID` | Archivo local pasado con `--dart-define-from-file` |
| `ayni.api.host` (App Links) | `apps/mobile/android/local.properties` |
| Firma: `storeFile`, `storePassword`, `keyAlias`, `keyPassword` | `apps/mobile/android/key.properties`; el almacén `.jks` vive fuera del repositorio, con respaldo |

## 4. Reproducir el despliegue

Requisitos: Git, Node.js 24.9 o superior, Docker, Terraform, AWS CLI, Flutter 3.47.7 con Android SDK, una cuenta de AWS, un dominio y cuentas en Cloudinary, Firebase, Google Cloud (Gmail API), AI Studio y GitHub.

El orden importa: **estado de Terraform → DNS y certificados → datos y secretos → imagen → cómputo y borde → datos iniciales → APK.**

1. **Estado:** `terraform -chdir=infra/arranque init` y `apply` (bucket del estado).
2. **DNS:** crear la zona de Route 53 (aplicación dirigida a `aws_route53_zone`), poner sus 4 servidores de nombres en el registrador y esperar la propagación. Después, los certificados.
3. **Datos y secretos:** aplicar red, datos y ECR; ejecutar `infra/scripts/cargar-secretos.ps1`.
4. **Primera imagen:** el grupo de autoescalado necesita una imagen publicada en ECR y su etiqueta en `/aynisafe/prod/imagen`.
5. **Resto:** `terraform -chdir=infra apply`. Definir en GitHub las variables de 3.2 (salida `variables_github`).
6. **Datos iniciales**, en una instancia por SSM, con `aynisafe-tarea <sha> <comando>`: migraciones (sin comando), `npm run territorio -- importar --activar`, `npm run admin:bootstrap -- --correo ... --nombre ...` y `npm run demostracion -- sembrar` (ver [fotografías de demostración](validacion/servidor/fotos-demostracion.md)).
7. **APK:** compilar desde `apps/mobile/` con `--dart-define=API_BASE_URL=https://aynisafe.online` y publicarla en GitHub Releases ([README de la app, «Firma de la APK»](../apps/mobile/README.md#firma-de-la-apk)).

## 5. Integración y despliegue continuo

![Integración continua y despliegue de AyniSafe en AWS](../img/aynisafe-integracion-despliegue.svg)

[Abrir el diagrama interactivo](../img/diagramas-interactivos/integracion-despliegue-aynisafe.html).

- **Integración continua** ([`ci.yml`](../.github/workflows/ci.yml)), en cada empuje a `main` y en cada solicitud de cambios: API (tipos, compilación, contrato OpenAPI, límites de arquitectura y Jest con cobertura sobre PostgreSQL 17 efímero), app (`flutter analyze` y `flutter test`), web (lint, tipos, compilación y pruebas) y escaneo de secretos.
- **Despliegue** ([`despliegue.yml`](../.github/workflows/despliegue.yml)), cuando la CI de `main` termina en verde:
  1. construye las imágenes arm64 y las publica en ECR;
  2. aplica las migraciones en una instancia por SSM;
  3. renueva el grupo de autoescalado sin bajar de la capacidad deseada;
  4. compila la web, la sube a S3 e invalida `index.html`;
  5. hace pruebas de humo por el dominio.
- **Acceso a AWS:** por OIDC, sin claves de larga vida; el rol solo admite la rama `main` de este repositorio.
- **Manual:** Terraform, carga de secretos y publicación de la APK.
- **Versión de PostgreSQL:** producción usa la 18 y CI la 17.

**Volver atrás:** ejecutar el flujo «Despliegue» a mano con el SHA anterior. Las migraciones no tienen reversión automática; se corrigen con una migración nueva.

## 6. Comprobación tras desplegar

| Comprobación | Cómo |
|---|---|
| API en línea | `GET /api/v1/salud` y `/api/v1/publico/contenido` responden 200 |
| Rutas directas | `/acceso`, `/terminos` y `/privacidad` cargan al abrirlas |
| HTTPS | `http://aynisafe.online` redirige con 301 |
| App Links | `/.well-known/assetlinks.json` muestra la huella de firma |
| Recorrido | [`apps/web/e2e/servidor.mjs`](../apps/web/e2e/servidor.mjs) |
| Carga | [`apps/api/carga/k6/servidor.js`](../apps/api/carga/k6/servidor.js), solo lectura |
| Reporte de extremo a extremo | Enviar desde la APK un reporte con fotografía y verlo en la bandeja del operador |

## 7. Estado verificado y pendiente (13/12/2026)

**Comprobado en el entorno:**

- Portada, `/acceso`, salud, contenido público, `assetlinks.json` y `www` con 200; redirección a HTTPS; cabeceras de seguridad.
- Bloqueo del WAF ante una inyección SQL de prueba (403), acceso directo al bucket rechazado (403) y balanceador sin respuesta fuera de CloudFront.
- Despliegue completo desde `main` con las dos instancias sanas.
- Datos de demostración sembrados: 26 casos, 20 fotografías, 25 cuentas y 12 sedes.
- Recorrido de extremo a extremo en verde ([informe](validacion/servidor/e2e/informe-2026-12-13T23-16-09-571Z.md)).
- Carga corta de 10 usuarios virtuales durante 1 minuto: p95 de 248 ms en la meseta y sin errores ([datos](validacion/servidor/carga/corto-20261213.json)). No mide la capacidad máxima.
- APK `v1.1.0` instalada y probada en un teléfono.

**Sin verificar:**

- Ensayo de carga progresiva y escalado a 3 o 4 instancias.
- Reemplazo automático al caer una instancia.
- Vuelta atrás y renovación sin errores medida durante un despliegue.
- Aviso por correo de las alarmas: existen, pero no tienen destinatario suscrito.
- Que los logs centralizados no contengan datos personales.
- Entrega de correo y de notificaciones push desde este entorno, y el asistente de redacción desde la app.
- Restauración de copias de seguridad.
- Revisión legal de los términos y la política de privacidad.

**Límites:** base de datos y caché en una sola zona, sin réplicas; capacidad máxima no medida. El despliegue no implica convenio ni integración con ninguna institución.

## 8. Costo y retiro

Con todo encendido el gasto estimado, a precios de lista, es de unos 3 USD por día, cubierto por el crédito de AWS. El único gasto propio es el dominio. Hay dos presupuestos de aviso creados en la consola (1 USD y 30 USD), fuera de Terraform.

**Retiro:** respaldo con `pg_dump` fuera del repositorio, `terraform -chdir=infra destroy`, vaciado y borrado del bucket del estado, borrado de la clave de AI Studio y desactivación de la clave IAM usada por Terraform.
