# Design

## Context

Ver `proposal.md` para el porqué. Estado de partida, verificado el 12–13/12/2026:

- **API:** Express en un solo proceso. Los logs son JSON por stdout con lista cerrada de campos (`compartido/logger.ts`). La caché ya tiene un adaptador Redis (`compartido/cache/almacen-redis.ts`), elegido con `REDIS_URL`. El limitador de identidad persiste en PostgreSQL. Los de contacto público y territorio cuentan en memoria (`consultas/infraestructura/limitador-*.ts`). Outbox, envíos de correo, conservación y limpieza de evidencias toman lotes con `FOR UPDATE SKIP LOCKED` o *advisory locks*. Faltan por revisar la purga de identidad, los informes de sede y la limpieza de alertas. No hay ruta de salud ni `Dockerfile`.
- **Asistente:** `config/entorno.ts` ignora la clave con `NODE_ENV=production` (ADR-012, opción D).
- **Web:** Vite estático. `vercel.json` define la reescritura `/api/*`, el respaldo del SPA y la CSP.
- **Móvil:** la URL de la API se fija al compilar con `--dart-define=API_BASE_URL`.
- **Carga:** `apps/api/carga/k6/progresiva.js` (etapas por variables). Su mezcla incluye registros de invitado y simula IPs con `X-Forwarded-For`. Eso no sirve contra un entorno real con datos de demostración.
- **Cuenta AWS:** plan gratuito con 120 USD de crédito, organización con una SCP que **deniega los servicios regionales fuera de us-east-2**. En us-east-1 sí responden ACM, WAF `CLOUDFRONT`, CloudWatch y Logs; CloudFront, Route 53 e IAM son globales. Cuota de vCPU estándar en us-east-2: 32. PostgreSQL 18.7 y Valkey 8.x disponibles en us-east-2.
- **Herramientas:** perfil de CLI `aynisafe` (usuario IAM `aynisafe-terraform`, AdministratorAccess), AWS CLI 2.43, Terraform 1.17.

## Goals / Non-Goals

**Goals:**
- Que todo el entorno se cree y se destruya con Terraform. La única acción manual es delegar los *nameservers* del dominio.
- Que el plan quepa en unos 30 USD de crédito por semana.
- Tener la evidencia de los criterios 6 y 8–13 lista en 3 días.

**Non-Goals:**
- Que Terraform corra en la CI: se aplica desde la laptop del responsable con revisión del `plan`.
- Kubernetes/ECS, base multizona, réplicas de lectura, trazas distribuidas y registros de acceso del ALB. Estos últimos guardarían las IP de los clientes.
- Migrar datos de Neon: el entorno empieza con base vacía, catálogo territorial y siembra.

## Decisions

### D1. Región us-east-2, con proveedor secundario en us-east-1
Todos los recursos regionales irán en `us-east-2`. Un alias `aws.use1` se usa solo para el certificado ACM de CloudFront y el Web ACL de alcance `CLOUDFRONT`. El panel de us-east-2 lee las métricas de CloudFront y WAF en us-east-1 con widgets entre regiones.
*Alternativa descartada:* us-east-1 para todo, porque la SCP lo bloquea. El precio es igual.

### D2. Cómputo: Auto Scaling Group de EC2 con Docker
- **Plantilla de lanzamiento:** Amazon Linux 2023 arm64 sobre **t4g.small** (2 vCPU, 2 GB; argon2 y sharp necesitan memoria), IMDSv2 obligatorio, disco gp3 cifrado y perfil de instancia con permisos mínimos.
- **Arranque (`user-data`):**
  1. Instala Docker y el agente SSM, que ya viene en AL2023.
  2. Lee de SSM la etiqueta de imagen vigente (`/aynisafe/prod/imagen`) y los secretos.
  3. Escribe `/etc/aynisafe/api.env` (0600) y la cuenta de servicio FCM (0400).
  4. Ejecuta el contenedor con el controlador de logs `awslogs` y `restart=always`.
- **ASG:** mínimo 2, deseado 2, máximo 4, en las dos subredes públicas de AZ distintas. Comprobación de salud `ELB` con 120 s de gracia. Política *target tracking* de CPU media al 50 %.
- **Renovación:** *instance refresh* con `MinHealthyPercentage=100` y `MaxHealthyPercentage=150`. Lanza antes de retirar, lo que cumple «Renovación sin corte».
- **Alternativas descartadas:**
  - ECS Fargate: más caro por vCPU, y en la exposición no se ven «instancias».
  - Elastic Beanstalk: oculta la topología que la rúbrica quiere ver.

### D3. Red sin NAT
- VPC propia `10.20.0.0/16`.
- **2 subredes públicas:** ALB y EC2. Las EC2 tienen IP pública solo para salir hacia ECR, SSM, Gmail, Cloudinary, FCM y Gemini; su SG solo admite tráfico desde el SG del ALB. Sin puerto 22: la administración va por SSM Session Manager.
- **2 subredes privadas** sin ruta a Internet: RDS y ElastiCache, con SG que solo aceptan las EC2.
- *Alternativa descartada:* EC2 en subred privada con NAT Gateway (~32 USD/mes) o con *endpoints* de VPC (~7 USD/mes cada uno, y la salida a Gemini, Gmail y Cloudinary seguiría necesitando NAT).

### D4. Datos
- **RDS PostgreSQL 18.x**, `db.t4g.micro`, 20 GB gp3, una zona, cifrado, `rds.force_ssl=1`, copias automáticas de 1 día, sin protección de borrado y `skip_final_snapshot=true`. Antes del retiro se hace `pg_dump`: una instantánea final seguiría cobrando tras el `destroy`.
- **Contraseña maestra gestionada por RDS** en Secrets Manager (`manage_master_user_password`), así no entra en el estado de Terraform. El arranque compone `DATABASE_URL` con `sslmode=verify-full` y la CA de RDS (`NODE_EXTRA_CA_CERTS`).
- **Conexiones:** pool de `pg` en 10 por instancia (valor por defecto del adaptador; `connection_limit` no aplica con `@prisma/adapter-pg`). Con 4 instancias más el proceso de tareas quedan muy por debajo del máximo de `db.t4g.micro` (~100).
- **ElastiCache Valkey 8**, `cache.t4g.micro`, un nodo, cifrado en tránsito (`rediss://`) y en reposo, sin token AUTH. El aislamiento es por subred privada y SG; se documenta como límite. Valkey es compatible con el cliente `redis` 6 de la API y es más barato que Redis OSS.

### D5. Estado compartido entre instancias en la API
- **Varias instancias declaradas:** nueva variable `API_INSTANCIAS_MULTIPLES=1`. En `entorno.ts` exige `REDIS_URL`, o el arranque falla nombrando la variable.
- **Limitadores de contacto y territorio:** pasan a un puerto con dos adaptadores.
  - Redis: `INCR` con `PEXPIRE` en la primera escritura, con la misma clave HMAC de hoy.
  - Memoria: el actual. Es también el respaldo si Redis falla.
  
  Se reutiliza la conexión de la caché.
- **Ruta de salud:** `GET /api/v1/salud`, sin autenticación ni límite. Hace `SELECT 1` con tiempo máximo de 2 s y responde `{"estado":"ok"}` o 503 `{"estado":"degradado"}`. Se documenta en `openapi.yaml`. El ALB la consulta por `/api/v1/salud`.
- **Tareas periódicas:** se revisan la purga de identidad, los informes de sede y la limpieza de alertas. Donde no haya bloqueo, se envuelve cada ejecución en `pg_try_advisory_lock(<clave por tarea>)`: si otra instancia la tiene, se omite esa vuelta. Es más simple que elegir un líder y cumple «Tareas periódicas con varias instancias».
- **IP real:** `TRUST_PROXY_HOPS=2` (CloudFront y luego ALB).

### D6. Imagen de contenedor con dos destinos
Un `Dockerfile` multietapa con base `node:24-bookworm-slim` produce dos imágenes:
- **`api`:** `npm ci --omit=dev`, `dist/` y el cliente Prisma generado, usuario no root y `HEALTHCHECK`.
- **`tareas`:** dependencias de desarrollo, `prisma` CLI, `tsx` y `scripts/`. Sirve para migrar, cargar el territorio, crear el administrador y sembrar.

Se construyen para `linux/arm64` en el *runner* `ubuntu-24.04-arm` de GitHub, sin emulación. Las dos llevan como etiqueta el SHA del commit. `.dockerignore` excluye `.env*`, `coverage/` y `node_modules/`.

### D7. Secretos
- **SSM Parameter Store** `SecureString` (nivel estándar, sin costo) bajo `/aynisafe/prod/`.
- **Los valores no pasan por Terraform**, que solo concede `ssm:GetParametersByPath` sobre ese prefijo al rol de las instancias. Los carga el script `infra/scripts/cargar-secretos.ps1`, que lee un archivo local no versionado (`infra/secretos.prod.env`, en `.gitignore`) y ejecuta `put-parameter --overwrite`. Así el estado de Terraform no guarda secretos.
- La cuenta de servicio FCM se guarda como parámetro avanzado si supera 4 KB (~0,05 USD/mes).

### D8. CDN, DNS y borde
- **Route 53:** zona del dominio; el responsable delega los NS en su registrador. Registros:
  - `A/AAAA` alias del ápice y de `www` hacia CloudFront;
  - `origen.<dominio>` hacia el ALB;
  - validación DNS de ACM.
- **Certificados ACM:** uno en us-east-1 (ápice y `www`) para CloudFront y otro en us-east-2 (`origen.<dominio>`) para el oyente HTTPS del ALB.
- **CloudFront**, con dos orígenes:
  - **S3 privado** con OAC. Comportamiento por defecto con `CachingOptimized` y una **CloudFront Function** en *viewer-request* que reescribe las rutas sin extensión a `/index.html`. No se usan respuestas de error personalizadas, porque convertirían los 403/404 de la API en HTML.
  - **ALB por HTTPS** en `origen.<dominio>`. Comportamientos `/api/*` y `/.well-known/*` con `CachingDisabled`, `AllViewerExceptHostHeader` y todos los métodos.
  
  Una *response headers policy* reproduce la CSP y las cabeceras de `vercel.json` y añade HSTS. `index.html` va con `Cache-Control: no-cache` y los recursos con hash con `max-age=31536000, immutable`. Precio `PriceClass_100`.
- **Protección del ALB:**
  - SG que solo admite la *prefix list* administrada `com.amazonaws.global.cloudfront.origin-facing`;
  - regla del oyente que exige una cabecera secreta `X-Origen-Verificado` que inyecta CloudFront; sin ella responde 403.
  
  El valor de la cabecera se genera con `random_password` y queda en el estado, que está cifrado (D11).
- **WAF** (us-east-1, `CLOUDFRONT`):
  - `AWSManagedRulesCommonRuleSet` con `SizeRestrictions_BODY` en modo *count*, porque bloquearía las fotos de evidencia de más de 8 KB;
  - `AWSManagedRulesKnownBadInputsRuleSet` y `AWSManagedRulesSQLiRuleSet`;
  - una regla de frecuencia de 2.000 solicitudes cada 5 min por IP, que no se aplica a un *IP set* `generador-carga`, vacío salvo durante el ensayo.
- *Alternativa descartada:* Cloudflare delante, por la doble caché y el cómputo de saltos (decisión del 12/12/2026).

### D9. Despliegue continuo
- **Flujo `.github/workflows/despliegue.yml`:**
  - Se dispara con `workflow_run` de `CI` (`conclusion == success`, `head_branch == main`) y con `workflow_dispatch(sha)` para volver atrás.
  - Permisos: `id-token: write`, `contents: read`. Acciones fijadas por SHA.
  - La configuración no secreta va en **variables** del repositorio: ARN del rol, región, bucket, distribución, ASG y dominio.
- **OIDC:** proveedor `token.actions.githubusercontent.com` y rol `aynisafe-despliegue`. Su confianza exige `sub = repo:<owner>/AyniSafe-App:ref:refs/heads/main`. Permisos: publicar en ECR, `ssm:SendCommand` limitado a documentos y etiquetas del ASG, `ssm:PutParameter` solo sobre `/aynisafe/prod/imagen`, `autoscaling:StartInstanceRefresh` y `Describe*`, sincronizar el bucket e invalidar la distribución.
- **Trabajos:**
  1. `imagen`: *buildx* arm64 y envío de `api:<sha>` y `tareas:<sha>`.
  2. `migrar`: `ssm send-command` a una instancia `InService` que ejecuta el contenedor `tareas:<sha>` con `prisma migrate deploy`. Espera el resultado y, si falla, se detiene.
  3. `renovar`: actualiza `/aynisafe/prod/imagen` e inicia el *instance refresh*. Espera; si se cancela o falla, restaura la etiqueta anterior en SSM y marca el fallo.
  4. `web`: `npm ci` y `build` con `VITE_APK_URL`. `s3 sync` en dos pasadas (recursos inmutables y luego `index.html` sin caché) e invalidación de `/` y `/index.html`.
  5. `humo`: `curl` a salud, contenido público, `/acceso` y `assetlinks.json` por el dominio.
- **Primera puesta en marcha:** el ASG necesita una imagen. La primera se publica lanzando el flujo a mano antes de crear el ASG (orden en tasks §4–§6).
- La CI existente no cambia; sigue sin secretos ni permisos de escritura.

### D10. Observabilidad
- **Logs:** grupo `/aynisafe/api` con 7 días de retención; `awslogs-stream` igual al ID de instancia. El contenido es el JSON actual, sin campos nuevos de datos.
- **Filtros de métricas** (espacio `AyniSafe`):
  - `CacheAcierto` / `CacheFallo` (`$.evento="cache"` con su resultado);
  - `ErrorInterno` (`$.evento="error_interno"`);
  - `Solicitudes5xx` (`$.estado>=500`);
  - `Asistente` por resultado.
- **Panel `aynisafe-produccion`:**
  - CloudFront (us-east-1): solicitudes, tasa de aciertos y 4xx/5xx;
  - ALB: solicitudes, latencia p50/p95/p99, 4xx/5xx y hosts sanos;
  - ASG: instancias en servicio y deseadas, CPU;
  - RDS: CPU, conexiones, memoria libre y latencia de lectura/escritura;
  - ElastiCache: `CacheHits`/`CacheMisses`, memoria y conexiones;
  - métricas `AyniSafe`;
  - WAF: bloqueadas y permitidas.
- **Alarmas → SNS → correo del responsable**, que confirma la suscripción:
  - 5xx del ALB > 5 en 5 min;
  - p95 del ALB > 1,5 s durante 3 periodos de 1 min;
  - `HealthyHostCount` < 2 durante 3 min;
  - CPU de RDS > 80 % durante 10 min;
  - `FreeStorageSpace` < 2 GB.
- **Presupuestos:** se mantienen los dos que el responsable ya creó en la consola («gasto cero» de 1 USD y 30 USD). No se gestionan desde Terraform, para no destruirlos con el entorno.
- **Database Insights** en modo estándar, que es gratuito. Sin agente de CloudWatch en las EC2 (ahorro). La memoria del contenedor se mide en el ensayo con `docker stats` vía SSM si hace falta.

### D11. Estado de Terraform
- **Pila de arranque `infra/arranque/`**, con estado local: bucket S3 `aynisafe-tfstate-<cuenta>` con versionado, cifrado SSE-S3 y bloqueo de acceso público.
- **Pila principal `infra/`:** usa ese bucket con `use_lockfile = true`, el bloqueo nativo de S3, sin DynamoDB.
- **Organización:** módulos locales `red`, `datos`, `computo`, `borde`, `observabilidad` y `cicd`.
- **Variables:** `dominio`, `correo_alertas`, `github_repo` y `generador_carga` (booleano, crea la EC2 de k6). Van en `infra/produccion.auto.tfvars`, que no contiene secretos y se versiona.
- **Etiquetas por defecto:** `Proyecto=AyniSafe` y `Entorno=produccion`, para filtrar el costo.

### D12. Asistente: opción E de ADR-012
- **Habilitación:** `ASISTENTE_HABILITACION_PRODUCCION=ADR-012-opcion-E` habilita la clave con `NODE_ENV=production`. Cualquier otro valor equivale a no tenerla.
- **Arranque:** registra `asistente_habilitado_opcion_e`.
- **Clave:** de un proyecto de Google AI Studio **sin facturación**. Se guarda en SSM como el resto.
- **App:** cambia una sola línea del aviso en `asistente_reporte_pantalla.dart`.
- **Retiro:** al destruir el entorno se borra la clave en AI Studio y el ADR registra el cierre de la ventana.

### D13. Datos de demostración
- **Herramienta:** script `apps/api/scripts/demostracion.ts` (`sembrar`, `retirar`, `clave <correo>`), que se ejecuta en el contenedor `tareas` vía SSM. Personas, sedes y casos están en `scripts/demostracion/datos.ts` (tabla aprobada por el responsable el 13/12/2026).
- **Organización:** las 12 sedes del documento 10 (sin SED-09, que no tiene respaldo) con coberturas y competencias explícitas, **marcadas `es_demostracion`** por la regla del documento 10 §4. La etiqueta «Demostración» solo aparece en las pantallas del administrador (Organización y enrutamientos pendientes); incidentes, mapa, bandeja, indicadores y app no muestran rótulos. La BD exige `verificada` con fuente y fecha para habilitar la atención: la fuente declara «Catálogo de sedes del documento 10, configurado para la exposición del proyecto».
- **Cuentas:** administradores, 15 operadores (dos en la Comisaría Ayacucho «A» y tres en SAMU, uno de verificación) y 8 ciudadanos, con correos `@<dominio>` para que ningún envío llegue a terceros. Se crean activas con hash Argon2id, como `admin-bootstrap`. **Contraseñas:** se derivan con HMAC-SHA256 de una semilla y del correo; solo la semilla vive en SSM (`/aynisafe/prod/demostracion/semilla`, creada por `cargar-secretos.ps1`). Ninguna contraseña se imprime ni se guarda; `infra/scripts/clave-demostracion.ps1` muestra la de una cuenta a pedido, y k6 deriva la de verificación en el generador.
- **Incidentes:** 26 casos recorren la **API real en proceso** (supertest sobre la composición de `main.ts`, sin red): registro ciudadano, fotos, enrutamiento por el Outbox, asumir, verificar (que publica, decisión del 27/11/2026), atender, cerrar y precisión de SAMU. La app efímera relaja solo sus propios límites por IP, deja el correo en memoria y no tiene push. Después se **desplazan las marcas de tiempo** de cada caso (todas las columnas de fecha de las tablas con `incidente_id`, salvo tareas de conservación y permisos temporales) a 0–19 días: los abiertos quedan dentro de los 7 días del mapa y todo, dentro de los 30 días de datos sanitarios.
- **Asignación automática:** si la sede principal tiene un solo operador activo, el caso se le asigna y pasa a EN_REVISION (regla vigente). Los casos «registrados sin asumir» caen en sedes con dos operadores.
- **Fotos:** 20 imágenes generadas con IA, aportadas por el responsable. Se revisaron una por una (rostros, matrículas y coherencia con el caso); procedencia y resultado en `docs/validacion/servidor/fotos-demostracion.md`. **No se versionan ni entran en imágenes** (`.gitignore`, `.dockerignore`). Viajan por un bucket S3 privado (`infra/material.tf`, prefijo `fotos-demostracion/`, solo lectura del rol de instancia); `aynisafe-tarea` las sincroniza en el host y las monta en solo lectura (`DEMOSTRACION_FOTOS`). La siembra las sube por el puerto de evidencias (Cloudinary) y avisa si falta alguna.
- **Retiro:** `retirar` borra los incidentes de los autores sembrados (con sus fotos del almacén), las sedes de demostración y las cuentas de la lista fija. Una sede o cuenta referida por auditoría ajena se desactiva o suspende en vez de borrar historia.
- **Idempotencia:** clave `Idempotency-Key` determinista por caso (`solicitudes_envio.clave`); una segunda ejecución no crea nada.
- **Verificación:** `test/integracion/demostracion.test.ts` contra PostgreSQL con la cartografía INEI: estados por flujo, publicaciones vigentes, fechas, ingreso con la clave derivada, ausencia de «prueba», «test», «demo», «piloto» y «ficticio», idempotencia y retiro selectivo.

### D14. Validación en el servidor
- **E2E:** `apps/web/e2e/servidor.mjs` con `playwright-core` y Chrome local. Recibe `E2E_URL` y las credenciales de las cuentas de verificación por variables de entorno. Hace solo lecturas y un ciclo de sesión, y guarda capturas e informe en `docs/validacion/servidor/`. El trabajo `humo` del despliegue cubre lo que no requiere credenciales.
- **k6:**
  - Nuevo escenario `apps/api/carga/k6/servidor.js` que reutiliza el formato de etapas, sin `X-Forwarded-For` falso.
  - Mezcla de solo lectura: mapa público (con y sin filtro), contenido público, territorio y resumen e indicadores del administrador con una sesión iniciada en `setup()` (ejercita la caché Redis).
  - Excluye registros, evidencias, asistente y contacto, y lo declara.
  - Generador: EC2 `c7i-flex.large` temporal (`generador_carga=true`) con k6 amd64 (el plan gratuito de la cuenta no admite `c7g.large`), ejecutado vía SSM. Su IP se añade al *IP set* del WAF solo durante el ensayo.
- Si los límites por IP de territorio frenan la mezcla, esa operación se excluye y se declara; no se eluden.

### D15. App Android
- Se compila con `--dart-define=API_BASE_URL=https://<dominio>` y se publica una versión nueva en GitHub Releases. El enlace `releases/latest` no cambia.
- `ANDROID_CERT_SHA256` se carga en SSM para `assetlinks.json`.

## Risks / Trade-offs

- **[La SCP del plan gratuito deniega más acciones: creación de RDS, ElastiCache, WAF, `t4g`, etc.]** → Se aplica por etapas (`red` → `datos` → `computo` → `borde`) y se prueba cada una. Si un servicio está bloqueado, se sustituye, con su costo revisado: por ejemplo, Redis en una EC2 `t4g.micro` si ElastiCache no está permitido, o `t3` si `t4g` no lo está.
- **[El crédito no cubre algo: dominio, *Marketplace*]** → Solo servicios nativos. El dominio se compra fuera de AWS. La alerta de gasto cero avisa ante cualquier cargo.
- **[El WAF bloquea subidas de fotos u otras peticiones legítimas]** → `SizeRestrictions_BODY` en *count*. Se revisan las métricas de bloqueos tras el humo y el E2E, y las reglas problemáticas pasan a *count*.
- **[Gemini gratuito: Google puede usar el texto; la cuota no es contractual]** → Opción E con aviso en la app, solo durante la ventana. El 503 no bloquea el formulario. La clave se revoca al retirar el entorno.
- **[La propagación de NS retrasa el certificado]** → La zona se crea y se delega el primer día. El resto se aplica mientras se valida ACM.
- **[Pérdida de datos al destruir]** → `pg_dump` cifrado guardado fuera del repositorio antes del `destroy`.
- **[Perder el estado de Terraform impide el retiro limpio]** → Estado en S3 versionado. Todo se etiqueta `Proyecto=AyniSafe`, y el Tag Editor sirve de respaldo para localizar recursos.
- **[Módulos nativos en arm64: argon2, sharp, motores de Prisma]** → Tienen binarios precompilados para `linux-arm64`. La imagen se construye en un *runner* arm64 nativo y el humo verifica el arranque.
- **[Redis sin AUTH]** → Solo es alcanzable desde el SG de las EC2 en subred privada y con TLS. Se declara como límite.
- **[Una sola zona para la base]** → Se declara. Multi-AZ duplicaría el costo y no lo exige la rúbrica. El criterio 9 se argumenta con el pool, los índices medidos, el escalado vertical y la caché.
- **[El generador k6 y la API comparten la región]** → Se declara. La latencia medida no incluye la red desde Perú.

## Migration Plan

1. **Día 1:**
   - pila de arranque y módulo `red`;
   - zona Route 53 y delegación de NS por el responsable;
   - módulo `datos` y carga de secretos;
   - cambios de la API (salud, Redis obligatorio, limitadores, bloqueos, opción E) con pruebas Jest y `Dockerfile`.
2. **Día 2:**
   - ECR, primer envío manual de imagen y módulo `computo` (ALB + ASG);
   - migración, territorio, administrador y siembra;
   - módulo `borde` (certificados, CloudFront y WAF);
   - flujo de despliegue y OIDC;
   - observabilidad;
   - APK.
3. **Día 3:** humo, E2E, ensayo k6 con escalado, evidencias y documentación.
4. **Durante la ventana:** Vercel, Render y Neon siguen como respaldo; `docs/despliegue.md` documenta el entorno AWS como el vigente.
5. **Vuelta atrás de una versión:** `workflow_dispatch` con el SHA anterior.
6. **Retiro (≤ 7 días tras la exposición):**
   1. `pg_dump`;
   2. `demostracion.ts retirar` (opcional);
   3. `terraform destroy` de la pila principal y vaciado y borrado del bucket de estado;
   4. borrar la clave de AI Studio y desactivar la clave IAM;
   5. registrar el cierre en ADR-012 y en `despliegue.md`.

## Open Questions

- Nombre exacto del dominio. Solo cambia `produccion.auto.tfvars`.
- Origen de las fotos de demostración: propias o de dominio público. No cambia el flujo.
- Cifras reales de la cuota gratuita de Gemini al crear la clave. Se anotan en ADR-012.
