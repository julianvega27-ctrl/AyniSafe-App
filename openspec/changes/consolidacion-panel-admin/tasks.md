# Tasks

Orden según el recorte acordado: Contenido → Categorías y Cuentas → Reglas. Cada grupo deja su sección operativa y probada; si se recorta, las secciones no hechas siguen «Aún no disponible» en `paneles.ts`.

## 1. Base común

- [x] 1.1 Crear la migración `20261206100000_panel_administrador` (D1): `versiones_contenido` con índice único parcial de borrador, `historial_categorias`, `historial_estado_cuentas`, `parametros_alertas` con CHECK de rangos y versión inicial `alertas-v1` (1.000 m, 24 h), y CHECK `NOT VALID` de rangos en `parametros_duplicados`; actualizar `schema.prisma` y verificar con `prisma migrate deploy` sobre una base vacía y con una prueba de integración que los CHECK rechazan valores fuera de rango.
- [x] 1.2 Añadir la fachada `identidad.cuentasInstitucionales.nombres(ids)` (D3), sin correo; verificar con una prueba de integración que devuelve operadores y administradores y omite ciudadanos.

## 2. Contactos de emergencia (Consultas, web y app)

- [x] 2.1 Sustituir `versiones_contenido` por `contactos_emergencia` e `historial_contactos` en la migración y en `schema.prisma`, y crear el dominio (validación y orden), el caso de uso y el adaptador de contactos (D5); verificar con pruebas unitarias con dobles (validación, orden, 409 sin cambios, límite) y de integración con PostgreSQL (historial en la misma transacción, nada se borra).
- [x] 2.2 Componer los contactos activos en `GET /publico/contenido` y montar `GET`, `POST` y `PATCH /administrador/contactos` con el middleware `administrador`, retirando las rutas de borrador y publicación; actualizar las pruebas del contenido público y verificar con pruebas HTTP de 200, 201, 401, 403, 403 de origen, 404, 409 y 422.
- [x] 2.3 Documentar las rutas de contactos y la forma nueva de cada contacto en `openapi.yaml`, retirando las de contenido; verificar con `contrato.test.ts`.
- [x] 2.4 Sustituir `ContenidoPanel` por `ContactosPanel` (alta y edición, tarjetas agrupadas, desactivar y reactivar sin motivo, errores por campo, historial), renombrar la sección a `contactos` en `paneles.ts` y en la web; verificar con pruebas Vitest de los escenarios de la spec.
- [x] 2.5 En la app, mostrar los contactos agrupados por cobertura con nombre, institución y «Llamar al <número>», sin cambiar el marcador; verificar con pruebas de widget y con `flutter analyze`.

## 3. Categorías (Reportes)

- [x] 3.1 Añadir el cambio de estado con historial (D6): puerto, caso de uso con motivo, `SIN_CAMBIOS` y `ULTIMA_CATEGORIA_ACTIVA`, adaptador Prisma transaccional y consulta del historial con nombres de actores; verificar con pruebas unitarias y de integración (bloqueo, última activa, historial ordenado).
- [x] 3.2 Montar `GET /administrador/categorias` y `PATCH /administrador/categorias/{id}`, mantener el 405 del catálogo público y documentar en `openapi.yaml`; verificar con pruebas HTTP (200, 401, 403, 404, 409, 422) y con una prueba de integración de que un reporte con la categoría inactiva recibe 422 y un incidente previo conserva su categoría.
- [x] 3.3 Crear `CategoriasPanel.tsx` (tabla con estado en texto, diálogo de motivo, historial) y marcar `categorias` disponible; verificar con pruebas Vitest (desactivar, 409 de última activa, teclado y foco).

## 4. Cuentas (Identidad)

- [x] 4.1 Implementar la búsqueda por correo exacto, el cambio de estado con historial y revocación de sesiones, y la invitación de administradores (D7); comprobar si la revocación retira los tokens push y, si no, retirarlos en la misma transacción; verificar con pruebas unitarias y de integración (404 idéntico para otro rol, 422 parcial, 409 sin cambio, sesión revocada da 401, reactivación permite iniciar sesión, invitación crea la cuenta pendiente y encola el correo, correo duplicado da 409 sin modificar la cuenta).
- [x] 4.2 Montar `GET /administrador/cuentas`, `PATCH /administrador/cuentas/{id}` y `POST /administrador/administradores`, y documentarlas en `openapi.yaml`; verificar con pruebas HTTP de cada código de la spec y con `contrato.test.ts`.
- [x] 4.3 Añadir la sección `cuentas` en `paneles.ts` después de `contenido-contactos` y crear `CuentasPanel.tsx` (búsqueda, ficha sin datos editables, suspender o reactivar con motivo, invitar administrador); verificar con pruebas Vitest (404, suspensión, invitación, correo ya registrado).

## 5. Reglas (Alertas, Análisis y Operaciones)

- [x] 5.1 En Alertas, crear `ParametrosAlertasPort` y su adaptador, pasar la ventana a `preventivaVigente`, leer radio y antigüedad vigentes en cada hecho (D4) y retirar `radioCercaniaM` y `ALERTAS_RADIO_M`; verificar con pruebas de los escenarios «Antigüedad configurada», «Valor inicial» y «Radio cambiado», y que las pruebas previas de alertas siguen en verde.
- [x] 5.2 Montar `GET` y `PUT /administrador/reglas/alertas` con límites (100–10.000 m, 1–24 h) y motivo; verificar con pruebas HTTP (200, 401, 403, 422 fuera de rango y sin cambios).
- [x] 5.3 En Análisis, añadir el registro de versión de duplicados con límites (100–1.000 m, 30–360 min) y «misma categoría» fija, y montar `GET` y `PUT /administrador/reglas/duplicados`; verificar con pruebas unitarias e HTTP, incluida la de que la evaluación posterior usa la versión nueva.
- [x] 5.4 En Operaciones, exponer la matriz y la tabla de prioridad como datos de solo lectura y montar `GET /administrador/reglas/enrutamiento` (405 para otros métodos); verificar con una prueba de que cada fila coincide con `resolverDestinatarios` y con pruebas HTTP de 200, 401, 403 y 405.
- [x] 5.5 Documentar las rutas de reglas en `openapi.yaml`; verificar con `contrato.test.ts`.
- [x] 5.6 Crear `ReglasPanel.tsx` (matriz y prioridad sin edición, con la etiqueta de prioridad existente; formularios de parámetros con límites y motivo; historiales) y marcar `reglas` disponible; verificar con pruebas Vitest de los escenarios de la spec.

## 6. Integración y evidencia

- [x] 6.1 Ejecutar en `apps/api` `npm test` con cobertura, `arquitectura:verificar` (0 infracciones) y `typecheck`, y en `apps/web` las pruebas (desde `D:\`) y el build; registrar los resultados en `docs/validacion/consolidacion-panel-admin.md`.
- [ ] 6.2 Verificar en el navegador las cuatro secciones (estados, teclado, 320 px y zoom 200 %) y en la app que una categoría desactivada deja de ofrecerse y que un contacto publicado aparece en Contactos; registrar lo observado en la evidencia.
- [ ] 6.3 Aplicar la migración a `ayni_safe_dev`, comprobar si Render define `ALERTAS_RADIO_M` y describir la prueba manual del responsable en la evidencia.
- [x] 6.4 Actualizar el estado: `docs/revision-consolidacion.md` (RF22–RF25 y RF36, avance del cambio 11), la guía UI (secciones ya no pendientes, «Cuentas») y `PRODUCT.md` si las lista como pendientes; verificar con `grep` que ninguna fuente siga declarándolas no disponibles.

## Workflow follow-up

- Prueba manual del responsable sobre `ayni_safe_dev`.
- Commit, PR y CI por el responsable.
- Sincronizar specs y archivar en `main` tras fusionar el PR.
