# Tasks

## 1. Migración y auditoría de organización

- [x] 1.1 Crear la migración `20261208100000_historial_organizacion` (D3) y el modelo `HistorialOrganizacion` en `schema.prisma`. Regenerar el cliente. Verificar con `npm run db:migrar` en `ayni_safe_dev` y `ayni_safe_test`, con `npm run typecheck` y con `esquema.test.ts`, que lleva la tabla nueva en su lista cerrada.
- [x] 1.2 Registrar la auditoría en `PrismaOrganizacionAdapter` y en `TransaccionOrganizacion`, con el actor recibido desde las rutas, según las reglas de D3. Verificar con integración: una entrada por mutación, solo cambios efectivos para habilitar, deshabilitar, suspender y reactivar, ninguna en una mutación rechazada, y los campos sin sus valores.
- [x] 1.3 Crear el caso de uso y la ruta `GET /administrador/organizacion/historial` (D4). Verificar con integración: 401 sin sesión, 403 para operador y ciudadano, 422 por periodo, orden y cursor, y lista cerrada de campos sin correos.

## 2. Eventos y avisos (C5)

- [x] 2.1 Publicar `OperadorSuspendido` y `SedeDeshabilitada` desde el adaptador (D1) e inyectar el publicador en la composición de Identidad. Verificar con integración: hay evento solo cuando el estado cambia, no lo hay tras un 409, y la carga se valida.
- [x] 2.2 Añadir `ServicioAtencion.porReasignar()`, el puerto de Alertas y su cableado en `alertasDe`, `main.ts` y el arnés (D2). Hacer que el generador consuma los dos eventos. Verificar con pruebas de unidad del generador con dobles: filtro por operador y por sede, un aviso por administrador y asignación, ningún aviso para quien ya no requiere reasignación y texto sin nombres.
- [x] 2.3 Escribir la prueba de integración de extremo a extremo con PostgreSQL. Un operador responsable de un caso se suspende y se procesa el Outbox: cada administrador tiene un `ADMIN_REASIGNACION`. Además, deshabilitar la sede y reprocesar no duplica, y reactivar antes de procesar no crea aviso. Ejecutar `npm run arquitectura:verificar` y comprobar que da 0 infracciones.

## 3. Conservación, contrato y web

- [x] 3.1 Ampliar `purgaAuditoriaIdentidad` con `historial_organizacion` a 12 meses (D6). Verificar con integración: se borra una entrada de 13 meses y se conserva una de 11.
- [x] 3.2 Documentar la ruta y el esquema en `openapi.yaml`, con una versión menor nueva. Verificar con `contrato.test.ts` y con `npm run contrato:validar`.
- [x] 3.3 Añadir al cliente web `historialOrganizacion` y la sección «Cambios de organización» en `HistorialPanel` (D5), y actualizar el aviso de alcance. Verificar con Vitest (desde `D:\`): la sección aparece solo para el administrador, con estados de carga, fallo, vacío y periodo inválido, y con paginación.

## 4. Integración y evidencia

- [x] 4.1 Ejecutar en `apps/api` `npm test` con cobertura, `typecheck`, `arquitectura:verificar` y `contrato:validar`, y las pruebas web. Registrar los resultados y los límites en `docs/validacion/consolidacion-avisos-identidad.md`.
- [x] 4.2 Actualizar `docs/revision-consolidacion.md` (RF34, RF17, el avance del cambio 12) y las notas de C5 y de auditoría pendiente de `docs/validacion/p8-avisos.md`.
- [x] 4.3 Describir en la evidencia la prueba manual del responsable: suspender, en `ayni_safe_dev`, un operador con un caso asignado; ver el aviso en la campana del administrador; y revisar «Cambios de organización».

## Workflow follow-up

- Prueba manual del responsable.
- Commit, PR y CI por el responsable.
- Sincronizar specs y archivar en `main` tras fusionar el PR.
