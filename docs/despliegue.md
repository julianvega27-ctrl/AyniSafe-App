# Despliegue de AyniSafe

- **Fecha:** 04/12/2026.
- **Alcance:** arquitectura desplegada, configuración y procedimiento para integrar, desplegar y reproducir el sistema.
- **Para quién es:** quien revise la entrega o necesite volver a levantar AyniSafe desde el repositorio.
- **Secretos:** este documento nombra las variables, nunca sus valores. Ninguna credencial se versiona.

## 1. Acceso al sistema

| Recurso | Dirección |
|---|---|
| Panel web y portada | https://ayni-safe-app.vercel.app |
| API REST | https://aynisafe-api.onrender.com/api/v1 |
| APK de Android (última publicación) | https://github.com/julianvega27-ctrl/AyniSafe-App/releases/latest/download/aynisafe.apk |
| Repositorio | https://github.com/julianvega27-ctrl/AyniSafe-App |

**Instalar la app:** descargar la APK (también desde el botón de la portada), permitir la instalación desde el navegador y abrirla. Requiere Android 7.0 (API 24) o superior. La publicación vigente es `v1.0.0` (paquete `pe.edu.unsch.ayni_safe`). No está en Google Play ni en App Store; la versión para iPhone no se ha compilado.

**Primera petición:** en el plan gratuito, la API se suspende tras un periodo sin tráfico y la primera solicitud puede tardar alrededor de un minuto.

## 2. Plataformas y componentes

| Componente | Proveedor y servicio | Detalle |
|---|---|---|
| Panel web (React + Vite) | Vercel, plan Hobby | Sitio estático. Reescribe `/api/*` hacia la API, de modo que el navegador ve un solo origen. |
| API (Node.js + Express) | Render, Web Service gratuito, región Virginia | Un solo proceso: API, despachador de eventos, tareas periódicas y caché en memoria. |
| Base de datos | Neon, PostgreSQL 18, AWS us-east-1 | Conexión directa (sin *pooler*) con SSL obligatorio. |
| Fotografías de evidencia | Cloudinary | Entrega `authenticated`; la API hace de intermediaria y los clientes no reciben URL del proveedor. |
| Notificaciones push | Firebase Cloud Messaging | Solo app Android. |
| Correo | Gmail API (OAuth, HTTPS) | Activación, recuperación, cambio de correo y formulario de contacto. |
| Cartografía | Teselas ráster de OpenStreetMap | Leaflet en web y `flutter_map` en móvil. |
| Código, integración continua y APK | GitHub, GitHub Actions y GitHub Releases | |

**No se despliega Redis.** La caché de aplicación vive en la memoria del proceso de la API; Redis es un adaptador opcional ya implementado (ver [README de la API](../apps/api/README.md#cache-de-aplicacion)).

![Arquitectura desplegada de AyniSafe](../img/aynisafe-despliegue.svg)

[Abrir el diagrama interactivo](../img/diagramas-interactivos/despliegue-aynisafe.html).

La vista por niveles está en el [modelo C4](04-modelo-c4/Nivel2-DiagramadeContenedores.md).

## 3. Configuración

### 3.1 API (variables en Render)

| Variable | Contenido | ¿Secreto? |
|---|---|---|
| `NODE_ENV` | `production` | No |
| `NODE_VERSION` | `24` | No |
| `TRUST_PROXY_HOPS` | `1` | No |
| `DATABASE_URL` | Cadena de conexión de Neon, con SSL | **Sí** |
| `RATE_LIMIT_HMAC_SECRET` | Aleatorio, 32 caracteres o más | **Sí** |
| `TRACKING_CODE_HMAC_SECRET` | Aleatorio, 32 caracteres o más. Cambiarlo invalida los códigos de seguimiento ya emitidos | **Sí** |
| `API_PUBLIC_URL` | URL pública de la API, sin ruta | No |
| `WEB_ORIGIN`, `WEB_PUBLIC_URL` | URL pública de la web, sin ruta; deben coincidir | No |
| `EMAIL_ADAPTER` | `gmail-api` | No |
| `MAIL_REMITENTE_NOMBRE`, `MAIL_REMITENTE_DIRECCION` | Remitente; la dirección es la cuenta que autorizó el token | No |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | Credenciales OAuth de Gmail | **Sí** |
| `CONTACTO_DESTINO` | Correo que recibe el formulario de contacto | No versionar |
| `EVIDENCIAS_ADAPTADOR` | `cloudinary` | No |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Cuenta de Cloudinary | **Sí** (clave y secreto) |
| `FCM_PROJECT_ID` | Proyecto de Firebase | No |
| `GOOGLE_APPLICATION_CREDENTIALS` | `/etc/secrets/cuenta-servicio.json` (archivo secreto de Render) | El archivo, **sí** |
| `ANDROID_CERT_SHA256` | Huella del certificado de firma de la APK | No (pública) |

La huella publicada es `EA:4D:5F:4F:B7:DB:33:59:EF:09:26:3E:1C:D0:0C:C4:55:36:4D:70:62:1D:E1:57:BF:95:A2:A6:1D:8D:9D:87`.

Variables opcionales (límites de intentos, cuotas de evidencias, caché, SMTP): [`apps/api/.env.example`](../apps/api/.env.example).

### 3.2 Web (Vercel y `vercel.json`)

- `VITE_APK_URL` (variable de entorno, se lee al compilar): enlace de la APK. Sin ella, los botones muestran «Aún no disponible».
- [`apps/web/vercel.json`](../apps/web/vercel.json): reescritura `/api/:path*` hacia la API, respaldo del SPA y cabeceras de seguridad. La CSP permite imágenes propias, `data:`, `blob:` (fotografías descargadas con la sesión) y las teselas de OpenStreetMap. No usar `cleanUrls`: rompe las rutas directas del panel.

### 3.3 App Android (al compilar, fuera de Git)

| Elemento | Dónde |
|---|---|
| `API_BASE_URL` | `--dart-define` |
| `FIREBASE_API_KEY`, `FIREBASE_APP_ID`, `FIREBASE_SENDER_ID`, `FIREBASE_PROJECT_ID` | Archivo local pasado con `--dart-define-from-file` |
| `ayni.api.host` (App Links) | `apps/mobile/android/local.properties` |
| Firma: `storeFile`, `storePassword`, `keyAlias`, `keyPassword` | `apps/mobile/android/key.properties`; el almacén `.jks` vive fuera del repositorio, con respaldo |

## 4. Reproducir el despliegue

Requisitos: Git, Node.js 24.9 o superior, Flutter 3.47.7 con Android SDK, herramientas de PostgreSQL 18 y cuentas en Neon, Render, Vercel, Cloudinary, Firebase, Google Cloud (Gmail API) y GitHub.

El orden importa: **base de datos → API → web → APK.**

### 4.1 Base de datos (Neon)

1. Crear el proyecto (PostgreSQL 18, región cercana a la de la API) y copiar la cadena de conexión **directa**.
2. Aplicar las migraciones desde `apps/api/`, con `DATABASE_URL` apuntando a Neon:

   ```bash
   npm ci
   npm run db:migrar
   ```

3. Elegir los datos iniciales:
   - **Instalación limpia:** crear el administrador con `npm run admin:bootstrap -- --correo ... --nombre ...` ([procedimiento](../apps/api/README.md#administrador-inicial)) y, desde el panel, instituciones, sedes y operadores.
   - **Copiar una base existente** (lo que se hizo el 04/12/2026, desde la base local). Excluye los datos de sesiones, tokens e intentos; `restore --clean` reemplaza el contenido del destino:

     ```bash
     pg_dump -Fc --schema=public --no-owner --no-privileges \
       --exclude-table-data=sesiones --exclude-table-data=tokens_cuenta --exclude-table-data=ventanas_intentos \
       -d "$URL_ORIGEN" -f ayni.dump
     pg_restore --clean --if-exists --single-transaction --no-owner --no-privileges -d "$URL_NEON" ayni.dump
     ```

     El volcado contiene datos personales y huellas de contraseñas: no se versiona y se borra al terminar. Los códigos de seguimiento copiados solo funcionan con el mismo `TRACKING_CODE_HMAC_SECRET`. Si ambas bases usan la misma cuenta de Cloudinary, comparten los archivos: borrar una fotografía en una afecta a la otra.

### 4.2 API (Render)

| Ajuste | Valor |
|---|---|
| Tipo | Web Service, entorno Node, plan Free |
| Rama | `main` |
| Directorio raíz | `apps/api` |
| Compilación | `npm ci --include=dev && npm run db:generar && npm run build` |
| Arranque | `npm start` |
| Comprobación de salud | `/api/v1/publico/contenido` |

Definir las variables de 3.1 y subir la cuenta de servicio de Firebase en *Secret Files* como `cuenta-servicio.json`. Para el correo, obtener el *refresh token* según el [README de la API](../apps/api/README.md#recuperacion-de-contrasena-y-activacion-de-cuentas).

El comando de compilación **no aplica migraciones**: cuando un cambio añada una, ejecutar `npm run db:migrar` contra Neon antes de desplegar la API.

### 4.3 Web (Vercel)

1. Si la URL de la API es distinta, cambiarla en la reescritura de `apps/web/vercel.json` (hay una prueba que la fija en `apps/web/test/estatico.test.ts`).
2. Importar el repositorio en Vercel: directorio raíz `apps/web`, preajuste Vite, resto por defecto.
3. Poner en la API `WEB_ORIGIN` y `WEB_PUBLIC_URL` con el dominio que asigne Vercel y volver a desplegarla.

### 4.4 APK (GitHub Releases)

1. Crear la clave y `key.properties` ([README de la app, «Firma de la APK»](../apps/mobile/README.md#firma-de-la-apk)) y poner su huella en `ANDROID_CERT_SHA256`.
2. Definir `ayni.api.host=<host de la API>` en `android/local.properties`.
3. Subir `version` en `pubspec.yaml` si es una actualización y compilar desde `apps/mobile/`:

   ```bash
   flutter pub get
   flutter build apk --release \
     --dart-define-from-file=<ruta-local>/app-defines.json \
     --dart-define=API_BASE_URL=https://aynisafe-api.onrender.com
   ```

4. Comprobar que no aparece el aviso de firma con clave de depuración. Copiar `build/app/outputs/flutter-apk/app-release.apk` como `aynisafe.apk` y publicarlo:

   ```bash
   gh release create vX.Y.Z build/app/outputs/flutter-apk/aynisafe.apk --target main --latest --title "AyniSafe X.Y.Z"
   ```

5. En Vercel, definir `VITE_APK_URL` con el enlace `releases/latest/download/aynisafe.apk` y volver a desplegar sin caché de compilación. Las publicaciones siguientes conservan el mismo enlace.

## 5. Integración y actualización

![Integración continua y despliegue de AyniSafe](../img/aynisafe-integracion-despliegue.svg)

[Abrir el diagrama interactivo](../img/diagramas-interactivos/integracion-despliegue-aynisafe.html).

- **Integración continua** ([`ci.yml`](../.github/workflows/ci.yml)), en cada empuje a `main` y en cada solicitud de cambios: API (tipos, compilación, contrato OpenAPI, límites de arquitectura y Jest con cobertura sobre PostgreSQL 17 efímero), app (`flutter analyze` y `flutter test`), web (lint, tipos, compilación, artefacto y pruebas) y escaneo de secretos. No usa secretos del repositorio.
- **Despliegue de la web:** Vercel publica al recibir el empuje a `main` y **no espera a que CI termine**.
- **Despliegue de la API:** Render compila desde `main` según la opción *Auto-Deploy* del servicio.
- **Migraciones y APK:** manuales (4.1 y 4.4).
- **Versión de PostgreSQL:** producción usa la 18 y CI la 17.
- **Orden recomendado:** verificar CI en una solicitud de cambios antes de fusionar a `main`.

**Volver atrás:** en Render y Vercel se puede volver a publicar un despliegue anterior. Las migraciones no tienen reversión automática; se corrige con una migración nueva.

## 6. Comprobación tras desplegar

| Comprobación | Cómo |
|---|---|
| API en línea | `GET /api/v1/publico/contenido` responde 200 |
| Web conectada a la API | La misma ruta bajo el dominio de la web responde 200 |
| Rutas directas | `/acceso`, `/terminos` y `/privacidad` cargan al abrirlas directamente |
| App Links | `/.well-known/assetlinks.json` de la API muestra la huella de firma |
| Acceso | Iniciar sesión como administrador y como operador |
| Reporte de extremo a extremo | Enviar desde la APK un reporte con fotografía y verlo en la bandeja del operador, con la imagen |
| Descarga | El botón de la portada descarga `aynisafe.apk` |

## 7. Estado verificado y pendiente (04/12/2026)

**Comprobado en producción:** portada y rutas del panel; API a través de la web; contenido público y distritos; `assetlinks.json` con la huella; rechazo de credenciales inválidas; descarga de la APK; instalación en un teléfono y envío de un reporte que llegó al panel; fotografías visibles tras corregir la CSP.

**Sin verificar:**

- Correo desde Render (activación y recuperación) y formulario de contacto.
- Push desde Render (la entrega solo se validó en local, ver [validación](validacion/validacion-push-real.md)).
- Que `TRUST_PROXY_HOPS=1` entregue la IP real con Vercel delante de Render; si no, el límite por IP puede agrupar clientes.
- Copias de seguridad, restauración y alta disponibilidad.
- Comportamiento de las tareas periódicas mientras la API está suspendida: se ejecutan al volver a arrancar o en el siguiente intervalo.
- Revisión legal de los términos y la política de privacidad.

Los planes son gratuitos, sin garantía de disponibilidad ni capacidad medida en producción. El despliegue no implica convenio ni integración con ninguna institución.
