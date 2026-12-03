# Tasks

## 1. Preparación del entorno (responsable)

- [x] 1.1 Crear el proyecto Firebase, registrar la app Android `pe.edu.unsch.ayni_safe` y obtener los cuatro valores de `--dart-define`. Descargar la cuenta de servicio a una ruta fuera del repositorio. En la evidencia se anotan solo los nombres de las variables, nunca sus valores.

## 2. API: arranque tolerante y errores del proveedor

- [x] 2.1 En `fcm-push.ts` y `main.ts`, comprobar al arrancar que el archivo de `GOOGLE_APPLICATION_CREDENTIALS` existe, es legible y su `project_id` coincide con `FCM_PROJECT_ID`; si no, no crear proveedor y registrar el motivo sin rutas ni contenido. Verificar con pruebas unitarias: archivo ausente, JSON inválido, proyecto distinto y válido.
- [x] 2.2 Clasificar los errores de autenticación y permisos de FCM como fallo no transitorio sin borrar tokens. Verificar con casos en la prueba del adaptador con el SDK sustituido.
- [x] 2.3 Documentar en `apps/api/README.md` la configuración local y en Render (Secret File, variables, cómo comprobar el arranque). Verificar que no aparece ningún valor real.

## 3. Móvil

- [x] 3.1 Comprobar que sin los `--dart-define` la app compila, inicia y omite el registro del token sin errores, y que con ellos registra el token en `POST /dispositivos`. Ejecutar `flutter test` de las pruebas de push; corregir `push.dart` solo si algo falla.

## 4. Validación manual con FCM real

- [x] 4.1 En local (mismo Wi-Fi) con un dispositivo Android: registrar el token, generar un aviso y comprobar la recepción con la app abierta, en segundo plano y cerrada; tocar la notificación y comprobar que abre el aviso.
- [x] 4.2 Desinstalar la app o invalidar el token y comprobar que la API lo elimina tras el rechazo de FCM.
- [x] 4.3 Arrancar la API sin credenciales y con credenciales erróneas y comprobar que inicia con el push deshabilitado.
- [x] 4.4 Repetir 4.1 en Render con el Secret File si el despliegue ya existe; si no, declararlo pendiente.
- [x] 4.5 Registrar en `docs/validacion/validacion-push-real.md` fecha, entorno, dispositivo, lo verificado y lo no verificado, con los tres niveles de la especificación. Actualizar `docs/validacion/matriz-eq.md` y `docs/trazabilidad-entrega.md` solo con lo ejecutado.

## Workflow follow-up

- Prueba manual del responsable. Con el PR fusionado: sincronizar las especificaciones y archivar el cambio en `main`.
