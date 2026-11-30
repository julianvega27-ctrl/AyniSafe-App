# Consolidación 11: panel del administrador

- **Cambio OpenSpec:** `openspec/changes/consolidacion-panel-admin`.
- **Fecha:** 29/11/2026.
- **Cubre:** RF01 (invitación de administradores), RF22, RF23, RF24, RF25 y RF36, según la decisión 6 del responsable y su precisión del mismo día.
- **Estado:** implementado y verificado con pruebas automáticas y una comprobación visual con API interceptada. **Falta la prueba manual del responsable** (abajo).

## Decisiones

La decisión 6 fija el alcance: categorías, reglas, contactos y cuentas. El 29/11/2026 el responsable precisó además:

- **Límites:** radio de cercanía de 100 m a 10 km (documento 11 §6); antigüedad máxima para alertar de 1 a 24 h; distancia de duplicados de 100 a 1.000 m; ventana de duplicados de 30 a 360 min. «Misma categoría» queda fija.
- **Cuentas:** el administrador encuentra una cuenta ciudadana solo por su correo exacto; no hay listado.
- **Contactos (sustituye a la edición del contenido, registrada en RF25):**
  - el panel solo gestiona los números de contacto que muestra la app (por ejemplo, el 105 de la PNP o el fijo del Serenazgo de un distrito);
  - los textos públicos (finalidad, funcionamiento, alcance, desarrolladores y privacidad) siguen en el JSON del repositorio y cambian con cada versión del software;
  - cada contacto lleva institución, nombre visible, número, cobertura (todo el piloto o un distrito), fuente y fecha de verificación;
  - se publica al guardar, **sin motivo**; el historial registra quién y cuándo. Categorías, reglas y cuentas mantienen el motivo;
  - la app los agrupa (todo el piloto primero, luego cada distrito) con «Llamar al <número>», que abre el marcador con el número listo.

Decisiones técnicas registradas durante la implementación:

- **Prefijo de rutas:** `/administrador/...`, como las de organización.
- **Registro con categoría inactiva:** responde 400 `VALIDATION_ERROR` en `categoriaId`, el contrato vigente del registro; se corrigió la spec, que decía 422.
- **Middleware común:** `compartido/http/administrador.ts` y `compartido/errores-administracion.ts`, usados por cinco módulos (design.md D2).
- **Push al suspender:** la entrega push ya descarta los tokens de sesiones no vigentes, y suspender revoca las sesiones.
- **Compatibilidad de la app instalada:** cada contacto conserva los campos que la app ya leía (`institucion`, `numero`, `cobertura`, `fuente`, `verificadoAt`) y añade `nombre` y `distritoId`.
- **Tope:** como máximo 50 contactos activos (409 `LIMITE_CONTACTOS`).

## Implementado

- **BD:** migración `20261206100000_panel_administrador` con `historial_categorias`, `parametros_alertas` (versión inicial `alertas-v1`: 1.000 m y 24 h), `contactos_emergencia`, `historial_contactos`, `historial_estado_cuentas` y los límites nuevos de `parametros_duplicados` (`NOT VALID`).
- **API por módulo** (cada uno con sus tablas; `arquitectura:verificar` en 0 infracciones):

| Módulo | Rutas | Archivos principales |
|---|---|---|
| Consultas | `GET` y `POST /administrador/contactos`, `PATCH /administrador/contactos/{id}`; `GET /publico/contenido` compone los contactos activos | `dominio/contactos.ts`, `aplicacion/contactos.use-case.ts`, `infraestructura/prisma-contactos.adapter.ts`, `presentacion/contactos.routes.ts` |
| Reportes | `GET /administrador/categorias`, `PATCH /administrador/categorias/{id}` | `aplicacion/administrar-categorias.use-case.ts`, `infraestructura/prisma-categorias.adapter.ts` |
| Identidad | `GET /administrador/cuentas`, `PATCH /administrador/cuentas/{id}`, `POST /administrador/administradores`; fachada `cuentasInstitucionales.nombres` | `aplicacion/administracion-cuentas.use-case.ts`, `infraestructura/prisma-administracion-cuentas.adapter.ts`, `dominio/paneles.ts` |
| Alertas | `GET` y `PUT /administrador/reglas/alertas`; el generador y la entrega push leen radio y antigüedad vigentes en cada hecho | `aplicacion/parametros-alertas.ts`, `infraestructura/prisma-parametros-alertas.adapter.ts` |
| Análisis | `GET` y `PUT /administrador/reglas/duplicados` | `aplicacion/parametros-duplicados.ts` |
| Operaciones | `GET /administrador/reglas/enrutamiento` (solo lectura) | `aplicacion/consulta-reglas.ts`, `dominio/matriz.ts` (`reglasMatriz`) |

- **Se retira** `ALERTAS_RADIO_M` de `main.ts` y del arnés de pruebas.
- **Contrato:** `openapi.yaml` 0.15.0, con 13 operaciones nuevas, la forma nueva de cada contacto, el 503 de `GET /publico/contenido` y la etiqueta Administracion.
- **Web:** `paginas/administracion/` con `CategoriasPanel`, `ReglasPanel`, `ContactosPanel`, `CuentasPanel` y `comun.tsx`; `CampoTextoLargo` en `componentes/Campo.tsx` (motivos), con las clases existentes; secciones «Contactos» y «Cuentas» en el menú. Sin tokens, colores ni radios nuevos.
- **App:** `ContactoEmergencia` lee `nombre` y `distritoId`; `BloqueContactos` agrupa por cobertura; la tarjeta muestra nombre, institución y número, y el botón «Llamar al <número>» abre el marcador como antes, sin iniciar la llamada.

## Pruebas nuevas o modificadas

| Archivo | Qué cubre |
|---|---|
| `apps/api/test/integracion/esquema-panel-administrador.test.ts` (18) | Versión inicial de alertas, CHECK de rangos de alertas y duplicados, contactos (número, institución, distrito), contacto con historial no borrable, historiales con FK y cambio real. |
| `apps/api/test/integracion/contactos-emergencia.test.ts` (9) | Sin contactos: pendiente y vacío; publicados al guardar y ordenados (todo el piloto primero); desactivado deja de publicarse; crear, editar, desactivar y reactivar sin motivo con historial y sin borrar; lista del administrador con inactivos; 422 por campo (fuente, número, fecha futura o inválida, distrito, institución, campos extra); 409 `SIN_CAMBIOS`; 404; 422 al mezclar datos y estado; 409 `LIMITE_CONTACTOS`; 401, 403, 403 de origen y 405. |
| `apps/api/test/integracion/administracion-categorias.test.ts` (8) | Desactivar y reactivar con historial, 409 `SIN_CAMBIOS` y `ULTIMA_CATEGORIA_ACTIVA`, desactivaciones simultáneas, 404, 422, 401, 403, 405; reporte nuevo con categoría inactiva da 400 y un incidente previo la conserva. |
| `apps/api/test/integracion/administracion-cuentas.test.ts` (15) | Fachada de nombres; búsqueda exacta sin teléfono; 404 idéntico para otro rol; 422 parcial; suspensión con sesiones revocadas; reactivación; 409; invitación con activación real; correo ya registrado sin modificar la cuenta. |
| `apps/api/test/integracion/reglas-administrador.test.ts` (10) | Parámetros de alertas y duplicados (vigente, límites, historial, 422); matriz coherente con `resolverDestinatarios` y prioridad igual a `TABLA_PRIORIDAD`; solo lectura (405). |
| `apps/api/test/integracion/avisos.test.ts` (+4) | Antigüedad de 6 h y radio de 2.000 m aplicados sin reiniciar; valores iniciales. |
| `apps/api/test/unidad/` (`contactos-emergencia`, `administracion-cuentas`, `administracion-categorias`, `reglas-administrador`) | Validación antes de escribir, orden de contactos, forma pública compatible, fecha de Lima, traducción de resultados a errores del contrato. |
| `apps/api/test/integracion/contrato.test.ts` | Cada estado documentado de las 13 operaciones nuevas y el 200 y 503 de `GET /publico/contenido` con contactos, contra el esquema. |
| `apps/api/test/integracion/alcance.test.ts`, `institucional.test.ts`, `unidad/usuario-institucional.test.ts`, `esquema.test.ts` | Rutas de Identidad (solo la invitación crea administradores), secciones con Contactos y Cuentas, tablas nuevas. |
| `apps/web/test/administracion.test.tsx` (19) | Categorías (motivo, 409, teclado, 403, 401), Reglas (sin edición de la matriz, rango, 422 junto al campo), Contactos (crear sin motivo, 422 por campo conservando lo escrito, grupos, desactivar sin diálogo, editar solo lo cambiado, sin edición de textos) y Cuentas. |
| `apps/web/test/panel.test.tsx`, `test/api-falsa.tsx` | Menú con Contactos y Cuentas; una sección no disponible sigue declarándose «Aún no disponible». |
| `apps/mobile/test/navegacion_perfil_test.dart` (+1) | «Llamar al <número>» abre el marcador sin llamar; agrupación (todo el piloto antes que Carmen Alto) con nombre visible e institución. |
| `apps/web/e2e/administracion-visual.mjs` | Verificación visual reproducible con API interceptada (abajo). |

## Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| `apps/api`: `npm run typecheck` y `tsc -p tsconfig.test.json` | Sin errores |
| `apps/api`: `npm run arquitectura:verificar` | 188 archivos, 0 infracciones |
| `apps/api`: `npm run contrato:validar` | Válido (OpenAPI 3.1.0, versión 0.15.0) |
| `apps/web` (lanzado desde `D:\`): `vitest run` | 21 archivos, 264 pruebas en verde |
| `apps/web`: `npm run lint` y `npm run build` | Sin errores ni avisos |
| `apps/mobile`: `flutter test` y `flutter analyze` | 391 pruebas en verde; sin incidencias |
| `openspec validate consolidacion-panel-admin` | Válido |

## Suite completa de la API

`npm run test:cobertura` en `apps/api` (29/11/2026):

- 1713 pruebas: 1712 en verde y 1 por tiempo agotado (`bandeja.test.ts`, EQ-09, 30 s) mientras la máquina ejecutaba a la vez Flutter, la vista previa web y Playwright. Repetida sola, pasa en 392 ms (11 de 11 en el archivo). No toca código de este cambio;
- cobertura: líneas 90,17 %, ramas 90,51 %, funciones 92,93 %.

## Verificación visual

`node e2e/administracion-visual.mjs` contra `vite preview` del build, con la API interceptada (**no acredita la integración con el backend**). Recorre las cuatro secciones a 1440, 390 y 720 px (720 px equivale a 1440 px con zoom del 200 %) y comprueba:

- que no haya desborde horizontal en ninguna sección ni en el diálogo;
- axe WCAG 2 A/AA sin infracciones;
- Categorías: estado «Inactiva» en texto; el diálogo se abre con Enter, Escape lo cierra sin enviar y el foco vuelve al botón;
- Reglas: la matriz no tiene botones; una antigüedad de 48 h muestra el rango y no abre el diálogo;
- Contactos: grupos «Todo el piloto» y del distrito con nombre largo, estado «Inactivo» en texto, ningún campo de motivo y el formulario de edición;
- Cuentas: la ficha con nombre y correo largos se ajusta sin desbordar.

Resultado: 57 comprobaciones superadas. Capturas en [capturas-panel-admin/](capturas-panel-admin/).

**Hallazgo corregido:** la ficha de la cuenta quedaba pegada al botón «Buscar»; ahora usa la lista `.cards`, que ya tiene el margen del sistema.

## Base de datos de desarrollo

`ayni_safe_dev` migrada el 29/11/2026. La migración se revisó después de aplicarla (contactos en lugar de versiones del contenido): se eliminó `versiones_contenido`, se crearon las dos tablas de contactos y se actualizó el checksum en `_prisma_migrations`. `prisma migrate status`: esquema al día.

## Pendientes

- **Render:** el repositorio no define `ALERTAS_RADIO_M`, pero no hay acceso al panel de Render para comprobarlo. Si existe allí, deja de tener efecto y conviene quitarla.
- **App en dispositivo:** no se verificó en el Samsung. Las pruebas de widget cubren la agrupación y el marcador.
- **Datos:** no hay contactos verificados cargados. La app muestra que aún no están disponibles hasta que el administrador cree el primero.
- **Caché del contenido:** un contacto nuevo tarda hasta 5 minutos en verse (`max-age=300`).

## Prueba manual

Pendiente del responsable, contra `ayni_safe_dev`:

1. Iniciar la API y la web. Entrar como administrador.
2. **Categorías:** desactivar «Vandalismo» con motivo y comprobar que la app no la ofrece al reportar. Reactivarla.
3. **Reglas:** cambiar el radio a 1.500 m y la antigüedad a 12 h con motivo; probar 48 h (debe indicar el rango). Cambiar los duplicados a 500 m y 90 min.
4. **Contactos:** crear «Central PNP», PNP, 105, todo el piloto, con fuente y fecha; y un Serenazgo de un distrito. En la app (Contactos), comprobar los dos grupos y que «Llamar al 105» abre el marcador con el número sin llamar. Desactivar uno y comprobar que desaparece de la app (hasta 5 minutos).
5. **Cuentas:** buscar una cuenta ciudadana por su correo, suspenderla con motivo, comprobar que la app pierde la sesión y no puede iniciarla, y reactivarla. Invitar a un administrador con un correo propio y activar la cuenta con el enlace.
