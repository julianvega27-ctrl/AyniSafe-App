# Tasks

> **[R]** = acción del responsable en una consola o servicio externo. Las demás las ejecuta el agente; todo `terraform apply` requiere confirmación del responsable tras revisar el `plan`.

## 1. ADR-012 opción E y asistente en producción

- [x] 1.1 Registrar en `docs/01-analisis-del-sistema/07-desiciones-aquitectonicas.md` la opción E (13/12/2026): alcance, ventana, aviso en la app, proyecto sin facturación, retiro. Actualizar documento 11 §7, el texto de privacidad y `PRODUCT.md` donde digan que el asistente está desactivado en el despliegue público. Verificar con `grep -rn "opción D"` que no quedan afirmaciones contradictorias.
- [x] 1.2 En `config/entorno.ts`, habilitar la clave en producción solo con `ASISTENTE_HABILITACION_PRODUCCION=ADR-012-opcion-E` y registrar el evento de arranque. Añadir la variable a `.env.example`. Verificar con pruebas Jest de los tres escenarios del delta `reportes/asistente-redaccion`.
- [x] 1.3 Cambiar la línea de aviso en `asistente_reporte_pantalla.dart` para pedir que no se incluyan nombres, teléfonos ni datos de salud, y actualizar su prueba de widget. Verificar con `flutter analyze` y `flutter test`.

## 2. API preparada para varias instancias

- [x] 2.1 Añadir `GET /api/v1/salud` (`SELECT 1` con 2 s de límite, 200/503 sin detalles) a `openapi.yaml`. Verificar con pruebas de integración (base disponible e inalcanzable) y `npm run contrato:validar`.
- [x] 2.2 Añadir `API_INSTANCIAS_MULTIPLES`: con valor `1` y sin `REDIS_URL`, el arranque falla nombrando la variable. Verificar con pruebas de `entorno.ts`.
- [x] 2.3 Llevar los limitadores de contacto público y territorio a un puerto con adaptadores Redis (`INCR` + `PEXPIRE`) y memoria (respaldo ante fallo), reutilizando la conexión de la caché. Verificar con pruebas Jest: límite compartido entre dos instancias simuladas y respaldo con Redis caído. Pasar también `npm run arquitectura:verificar`.
- [x] 2.4 Revisar la purga de identidad, los informes de sede y la limpieza de alertas. Donde falte bloqueo, envolver cada ejecución en `pg_try_advisory_lock`. Verificar con una prueba de integración que lanza dos ejecuciones simultáneas y comprueba un único efecto.
- [x] 2.5 Crear el `Dockerfile` multietapa (destinos `api` y `tareas`, usuario no root, `HEALTHCHECK`) y el `.dockerignore`. Verificar con `docker build --target api` local, el arranque contra PostgreSQL local, la respuesta de `/api/v1/salud` y que `docker history` no muestre secretos.
- [ ] 2.6 Ejecutar `npm run typecheck`, `npm run test:cobertura` y la CI completa en una rama, y comprobar que todo pasa sin bajar la cobertura.

## 3. Base de Terraform y red

- [x] 3.1 Crear `infra/arranque/` (bucket de estado versionado, cifrado y privado) y `infra/` con proveedores (us-east-2 y alias us-east-1), *backend* S3 con `use_lockfile`, etiquetas por defecto, variables y `.gitignore` (`*.tfstate*`, `.terraform/`, `secretos.*`). Verificar con `terraform init` y `terraform validate`.
- [ ] 3.2 Aplicar `infra/arranque` (con confirmación). Verificar con `aws s3api get-bucket-versioning`.
- [ ] 3.3 Crear el módulo `red`: VPC, dos subredes públicas y dos privadas en AZ distintas, sin NAT, y SG de ALB, EC2, RDS y Redis según D3. Verificar con `plan` y `apply`, y comprobar que las subredes privadas no tienen ruta `0.0.0.0/0`.
- [ ] 3.4 [R] Comprar el dominio (Namecheap o Porkbun, sin renovación automática) y comunicar su nombre.
- [ ] 3.5 Crear la zona Route 53 y mostrar los 4 NS. [R] Delegarlos en el registrador. Verificar con `nslookup -type=NS <dominio> 8.8.8.8`.

## 4. Datos y secretos

- [ ] 4.1 Crear el módulo `datos`: RDS PostgreSQL 18 `db.t4g.micro` (contraseña gestionada, `force_ssl`, cifrado, 1 día de copias) y ElastiCache Valkey `cache.t4g.micro` con TLS. Verificar con `apply` y con que ninguno tenga dirección pública (`describe-db-instances`, `describe-cache-clusters`).
- [ ] 4.2 Crear `infra/scripts/cargar-secretos.ps1` y la plantilla `infra/secretos.prod.env.ejemplo`. [R] Rellenar `infra/secretos.prod.env` con las claves de Gmail, Cloudinary, FCM, Gemini (proyecto sin facturación), los HMAC nuevos y la huella APK. Ejecutar el script. Verificar con `aws ssm get-parameters-by-path --query "Parameters[].Name"` que están los nombres esperados, sin mostrar valores.
- [ ] 4.3 Crear el repositorio ECR (`api` y `tareas`, con política de ciclo de vida de 10 imágenes) y publicar a mano la primera imagen arm64. Verificar con `aws ecr describe-images`.

## 5. Cómputo

- [ ] 5.1 Crear el módulo `computo`: rol de instancia mínimo, plantilla AL2023 arm64 `t4g.small` con IMDSv2 y `user-data` (secretos → env 0600, FCM → archivo 0400, contenedor con `awslogs`), ALB con oyente HTTPS de `origen.<dominio>` y regla de cabecera secreta, grupo de destino con salud `/api/v1/salud`, ASG 2–4 con *target tracking* al 50 % de CPU y política de *instance refresh*. Verificar con `apply`, 2 *targets* `healthy` y la ausencia de puerto 22 en el SG.
- [ ] 5.2 Ejecutar en una instancia, vía SSM, el contenedor `tareas` con `prisma migrate deploy`, `npm run territorio` y `npm run admin:bootstrap`. Verificar con los registros de SSM y que `/api/v1/salud` responde 200 a través del ALB con la cabecera.
- [ ] 5.3 Comprobar la caída de una instancia: terminarla a mano y verificar que el ALB deja de enviarle tráfico y que el ASG la reemplaza. Registrar la hora y una captura en `docs/validacion/servidor/`.

## 6. Borde: certificados, CDN, DNS y WAF

- [ ] 6.1 Crear el módulo `borde`: ACM en us-east-1 (ápice y `www`) y en us-east-2 (`origen`) con validación DNS, bucket web privado con OAC, CloudFront con comportamientos `/api/*` y `/.well-known/*`, función de respaldo SPA, *response headers policy* (CSP de `vercel.json` y HSTS) y registros alias. Verificar con `apply` y certificados en estado `ISSUED`.
- [ ] 6.2 Añadir el Web ACL (us-east-1) con las reglas administradas de D8, la regla de frecuencia y el *IP set* `generador-carga` vacío. Asociarlo a la distribución. Verificar con una petición `?id=1' OR '1'='1` bloqueada (403) y una subida de foto de prueba permitida.
- [ ] 6.3 Comprobar los escenarios de `plataforma/dominio-cdn`: redirección HTTP→HTTPS, rutas directas `/acceso`, `/terminos` y `/privacidad`, `/api/v1/publico/contenido` con 200, `assetlinks.json` con la huella, 403 al llamar al ALB sin cabecera y 403 al pedir un objeto del bucket directamente. Guardar la salida en `docs/validacion/servidor/borde.md`.

## 7. Despliegue continuo

- [ ] 7.1 Crear en el módulo `cicd` el proveedor OIDC y el rol `aynisafe-despliegue`, con confianza limitada a `main` del repositorio y permisos de D9. Verificar con `apply` y con `aws iam get-role` que muestre la condición `sub`.
- [ ] 7.2 Crear `.github/workflows/despliegue.yml` (trabajos `imagen`, `migrar`, `renovar`, `web` y `humo`, acciones fijadas por SHA, sin volcar el entorno) y [R] definir las variables del repositorio que se indiquen. Verificar con un despliegue real desde `main` que termine en verde y con la etiqueta en ejecución igual al SHA.
- [ ] 7.3 Probar la vuelta atrás con `workflow_dispatch` y el SHA anterior, y la renovación sin corte con un bucle de `curl` durante el despliegue (sin 5xx). Registrar la evidencia en `docs/validacion/servidor/despliegue.md`.
- [ ] 7.4 Actualizar `docs/despliegue.md` (entorno AWS como vigente; Vercel, Render y Neon como respaldo), los diagramas de despliegue e integración, y el modelo C4 de contenedores si cambia. Verificar que no queden menciones al estado anterior como vigente.

## 8. Observabilidad

- [ ] 8.1 Crear el módulo `observabilidad`: grupo de logs con 7 días, filtros de métricas de D10, panel `aynisafe-produccion` (incluidos los widgets de us-east-1), tema SNS con suscripción de correo y las 5 alarmas. [R] Confirmar la suscripción. Verificar con `apply` y una alarma forzada con `set-alarm-state` que llegue por correo.
- [ ] 8.2 Comprobar que los logs centralizados no contienen datos personales: enviar un contacto con nombre y teléfono ficticios y buscarlos en Logs Insights sin resultados. Registrar la consulta en `docs/validacion/servidor/observabilidad.md`.

## 9. Datos de demostración

- [x] 9.1 [R] Aportar de 6 a 10 fotos propias o de dominio público, sin rostros ni matrículas. Registrar su procedencia en `docs/validacion/servidor/fotos-demostracion.md`. *(El responsable aportó 20 imágenes generadas con IA; revisadas y registradas el 13/12/2026, fuera de Git, entregadas por el bucket privado de `infra/material.tf`.)*
- [x] 9.2 Crear `apps/api/scripts/demostracion.ts` (`sembrar` / `retirar`): cuentas ficticias `@<dominio>`, operadores por sede, cuentas de verificación, incidentes por casos de uso en proceso, fechas en los últimos 1–20 días, fotos por el puerto de evidencias y contraseñas en SSM. Verificar con una prueba Jest contra la base de pruebas: idempotencia, retiro selectivo y ningún texto con «prueba», «test», «demo», «piloto» ni «ficticio».
- [ ] 9.3 Subir las fotos al bucket de material (comando en `docs/validacion/servidor/fotos-demostracion.md`) y ejecutar la siembra en el entorno vía SSM. Verificar en el panel: bandeja, mapa, indicadores y detalle de un accidente con SAMU + PNP y su evaluación.
- [ ] 9.4 Declarar en `docs/criterios-entrega-sprint-2.md` y en la plantilla del informe final que los datos visibles son de demostración.

## 10. App Android

- [ ] 10.1 [R] Compilar y firmar la APK con `--dart-define=API_BASE_URL=https://<dominio>` y publicarla como nueva versión en GitHub Releases. Verificar instalándola y abriendo el mapa público.
- [ ] 10.2 [R] Enviar desde el teléfono un reporte con foto y comprobar que llega a la bandeja del operador con la imagen y la notificación push. Probar el asistente con un texto ficticio. Registrar fecha y capturas en `docs/validacion/servidor/reporte-apk.md`.

## 11. Validación en el servidor

- [ ] 11.1 Crear `apps/web/e2e/servidor.mjs` (portada, acceso del administrador y del operador, bandeja y detalle sembrado, mapa operativo y cierre de sesión, con credenciales por variables y capturas). Verificar con dos ejecuciones seguidas en verde y los datos de demostración intactos.
- [ ] 11.2 Crear `apps/api/carga/k6/servidor.js` con la mezcla de solo lectura de D14 y documentar las exclusiones en `apps/api/carga/README.md`. Verificar con una ejecución corta (10 VU, 1 min) contra el dominio.
- [ ] 11.3 Crear el generador (`generador_carga=true`), añadir su IP al *IP set* y ejecutar el ensayo progresivo con capturas del panel. Retirar la IP y destruir el generador. Verificar con el informe en `docs/validacion/servidor/carga.md` (etapas, p95/p99, errores, rps, instancias por etapa, límites declarados) y con que la base no tenga incidentes ni cuentas nuevas.
- [ ] 11.4 Actualizar la matriz de `docs/criterios-entrega-sprint-2.md` y `docs/trazabilidad-entrega.md` con la evidencia de los criterios 6 y 8–13, distinguiendo metas de resultados medidos.

## 12. Verificación integral y costo

- [ ] 12.1 Recorrer todos los escenarios de los deltas contra el entorno y marcar en `docs/validacion/servidor/resumen.md` los verificados y los no verificados.
- [ ] 12.2 Consultar Cost Explorer filtrado por `Proyecto=AyniSafe` y registrar el gasto acumulado y la previsión de la semana. Comprobar que no hay cargos fuera del crédito.
- [ ] 12.3 Ejecutar `openspec validate despliegue-aws` sin errores. El único aviso admitido en `--strict` es la longitud heredada del requisito MODIFIED «Burbuja "Reporte IA"…», que no se divide en este cambio.

## Workflow follow-up

- Retiro (≤ 7 días tras la exposición): `pg_dump` cifrado fuera del repositorio, `demostracion.ts retirar` (opcional), `terraform destroy` de la pila principal, vaciado y borrado del bucket de estado, borrado de la clave de AI Studio, desactivación de la clave IAM `aynisafe-terraform` y registro del cierre en ADR-012 y `docs/despliegue.md`.
- Archivar el cambio cuando el responsable dé por cumplida la revisión.
