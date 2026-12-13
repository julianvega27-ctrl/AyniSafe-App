# Trazabilidad de la entrega del Sprint 2

- **Fecha:** 01/12/2026.
- **Versión entregada:** etiqueta `sprint2-entrega` (commit `2a279db`). El código de producto es el de `main` con el PR #31 fusionado (`dac7dc3`); desde ahí solo se añadió documentación. Después de la etiqueta se agregaron únicamente documentos y herramientas de medición (evidencia de EQ-06, arnés de carga e índice), sin cambios de funcionalidad ni de interfaz.
- **Para quién es:** quien revise la entrega y necesite seguir un requisito hasta su prueba, o una prueba hasta su requisito (criterios 3 y 4 de la rúbrica, [criterios de entrega](criterios-entrega-sprint-2.md)).

## Actualización del 04/12/2026: despliegue

Posterior a la etiqueta. La web (Vercel), la API (Render), la base de datos (Neon) y la APK `v1.0.0` (GitHub Releases) quedaron publicadas; el detalle y el procedimiento están en [Despliegue](despliegue.md). Comprobado en producción: portada y rutas, web conectada a la API, contenido público, App Links con la huella de firma, descarga e instalación de la APK, envío de un reporte desde un teléfono y visualización de sus fotografías en el panel. **Siguen sin verificar en producción** el correo, el formulario de contacto, el push, la IP real tras los dos proxies y las copias de seguridad. Las filas y cifras siguientes conservan su fecha.

## Actualización del 07/12/2026: segunda versión (en curso)

El cambio [`panel-admin-reportes-periodo`](../openspec/changes/panel-admin-reportes-periodo) está en implementación y sin archivar. Añade los requisitos RF58 a RF61.

| RF | Estado | Evidencia | Falta |
|---|---|---|---|
| RF58 | I | API y web con pruebas: indicadores ampliados, gráficos (variante B) y exportación PDF; web: `indicadores.test.tsx` | Medición de 366 días (8.2) y verificación renderizada (7.6) |
| RF59 | I | `incidentes-administrador.test.ts`; web: `informes.test.tsx` | Verificación renderizada (7.6) |
| RF60 | P | `informe-sede.test.ts`, `informes-sede.test.ts`; web: `informes.test.tsx` | Medición de 100 y 500 incidentes (5.6) y recorrido en `ayni_safe_dev` (8.1) |
| RF61 | I | `archivo-panel.test.ts`, `bandeja.test.ts`; web: `informes.test.tsx` | Verificación renderizada (7.6) |

- Nada de esto está desplegado.
- El detalle, los límites y el aviso propuesto a los operadores están en [informes-sede](validacion/informes-sede.md).
- La tabla del apartado 2 y su recuento de 57 RF conservan su fecha.

## Actualización del 12/12/2026: ajustes de UI/UX de la app móvil (implementado, pendiente de verificación en dispositivo)

El cambio [`ajustes-ui-ux-movil`](../openspec/changes/ajustes-ui-ux-movil) está implementado en el árbol de trabajo y sin archivar. No añade ni quita requisitos funcionales: cambia la composición de pantallas móviles, el formulario de reporte (dos pasos y burbuja «Reporte IA» en lugar del recuadro del asistente) y el contenido público (versión 9, con campos opcionales). Los acuerdos visuales están en [DESIGN.md](../DESIGN.md) y [guia-ui.md](05-diseno-ui/guia-ui.md).

- Implementado: marca en las pantallas de acceso e Inicio, Mi cuenta con avatar de iniciales, Editar datos, Contactos con iconos por servicio, Avisos, Alertas, Mapa, Mis reportes, Conoce AyniSafe (banner con paisaje ilustrativo generado con IA) y reporte en dos pasos con la pantalla «Asistente IA para reportar».
- Verificado con pruebas automáticas: 455 pruebas de Flutter pasan; en la API, typecheck sin errores y 1164 de 1165 pruebas unitarias pasan. La que falla es preexistente (`repositorio.test.ts`, permisos de `ci.yml`) y no la toca este cambio.
- No verificado: la verificación renderizada en teléfono o emulador (estados, teclado, texto al 200 %, pantalla estrecha y TalkBack), y la prueba manual con la API local. Las capturas de referencia eran maquetas de composición, no evidencia de lo implementado.
- Contactos: el catálogo sigue pendiente y vacío; la pantalla solo muestra números aprobados. Las pruebas usan contactos de prueba locales.
- Mis reportes: la búsqueda y los contadores se calculan sobre lo ya cargado (lista paginada).
- Nada de esto está desplegado.

## Actualización del 08/12/2026: asistente de redacción (en curso)

El cambio [`asistente-redaccion-reporte`](../openspec/changes/asistente-redaccion-reporte) está en implementación y sin archivar. Añade RF62 y HU31.

| RF | Estado | Especificaciones | Evidencia | Falta |
|---|---|---|---|---|
| RF62 | P | `reportes/asistente-redaccion`, `movil/reporte-incidente`, `reportes/registro-incidentes`, `plataforma/conservacion-datos` | [asistente-redaccion](validacion/asistente-redaccion.md) | Medición de EQ-22 con el proveedor real, anotación del modelo en ADR-012 y prueba manual en el teléfono |

- Implementado y probado con dobles: ruta `POST /incidentes/sugerencia` (contrato 0.22.0), `categoriaSugerida` en el envío, medición agregada, adaptador de Gemini, formulario móvil y texto de privacidad (contenido versión 8).
- Nada de esto está desplegado.
- Por la opción D de ADR-012, el asistente está desactivado en la API pública de Render. La opción E (13/12/2026) lo habilita en el despliegue de AWS de la entrega final; su verificación en el servidor se registrará en `docs/validacion/servidor/`.

## Qué es y qué no es

Este índice **enlaza** artefactos que ya existen, sin duplicarlos ni reescribir los cambios archivados. La cadena es:

**RF/HU → especificación → cambio OpenSpec y sus tareas → prueba → commit y PR → informe de validación.**

- Los números RF y HU son los de AyniSafe ([requisitos funcionales](01-analisis-del-sistema/03-requisitos-funcionales.md)); no equivalen a los del proyecto de origen.
- El estado de cada RF viene del informe de su cambio, no de una nueva ejecución por requisito. La evidencia global es la suite completa: 111 suites y 1.762 pruebas de la API, 274 pruebas web y 396 pruebas Flutter, todas aprobadas el 01/12/2026 (con una prueba intermitente de tiempos declarada en [EQ-06](validacion/eq06-mantenibilidad.md)).
- **Cambio `panel-web-cuenta-historial` (02/12/2026, posterior a la etiqueta):** perfil institucional, cambio de correo verificado, ayudas de acceso e Historial clasificado. Evidencia en [panel-web-cuenta-historial](validacion/panel-web-cuenta-historial.md): API con 1.816 pruebas (cobertura de sentencias 90,08 %) y web con 304 de 305 en la última pasada. La cifra de la línea anterior corresponde al 01/12/2026 y no se actualizó. Sin ejecutar: matriz usuario × recurso para las rutas nuevas y la revisión visual.
- Una fila «I» (implementado) significa que el comportamiento existe y tiene pruebas. No significa que se haya validado en producción: el push desde el despliegue y el envío de correo desde Render siguen sin validarse (ver «Límites»).
- La [revisión de consolidación](revision-consolidacion.md) conserva la matriz del 29/11/2026 como registro histórico. Esta es la versión vigente.
- El entregable de pruebas automatizadas y cobertura de la API tiene su [informe Jest](validacion/jest-cobertura.md), con la ejecución del 01/12/2026, métricas y artefactos para revisión (criterio 7).

## 1. Cambios entregados

«Tareas» es el recuento de casillas marcadas en el `tasks.md` archivado. Las que no están completas se explican en «Límites».

| Código | Cambio (archivado) | Especificaciones que toca | Tareas | PR / commit de archivado | Informe |
|---|---|---|---|---|---|
| C01 | [registro-login-ciudadano](../openspec/changes/archive/2026-11-21-registro-login-ciudadano) | identidad/acceso-ciudadano | 32/33 | `4e5bf6e` | — |
| C02 | [correo-recuperacion-activacion](../openspec/changes/archive/2026-11-21-correo-recuperacion-activacion) | identidad/acceso-ciudadano, recuperacion-activacion-cuenta | 41/44 | `d3ee27c` | — |
| C03 | [perfil-navegacion-movil](../openspec/changes/archive/2026-11-21-perfil-navegacion-movil) | identidad/perfil-ciudadano, movil/navegacion-ciudadana, consultas/contenido-publico | 22/23 | `73d22ed` | — |
| C04 | [web-publica-acceso-institucional](../openspec/changes/archive/2026-11-23-web-publica-acceso-institucional) | identidad/acceso-institucional, aprovisionamiento-administrador, web/panel-institucional, web/portada-publica, plataforma/integracion-continua | 30/34 | `0774f55` | [p0-linea-base](validacion/p0-linea-base.md) |
| C05 | [api-jest-cobertura-arquitectura](../openspec/changes/archive/2026-11-24-api-jest-cobertura-arquitectura) | plataforma/pruebas-api, limites-arquitectonicos, integracion-continua | 16/16 | `50a9356` | — |
| C06 | [replica-visual-web-movil](../openspec/changes/archive/2026-11-25-replica-visual-web-movil) | plataforma/fidelidad-visual, web/portada-publica, web/panel-institucional, movil/navegacion-ciudadana | 20/20 | PR #1 · `dbacb27` | [p2-replica-visual](validacion/p2-replica-visual.md) |
| C07 | [territorio-versionado](../openspec/changes/archive/2026-11-26-territorio-versionado) | consultas/territorio | 20/20 | PR #2 · `cc6f23c` | [p3-territorio](validacion/p3-territorio.md) |
| C08 | [organizacion-institucional](../openspec/changes/archive/2026-11-26-organizacion-institucional) | identidad/organizacion-institucional, reportes/categorias, web/administracion-organizacion | 20/20 | PR #3 · `e23e378` | [p3-organizacion](validacion/p3-organizacion.md) |
| C09 | [registro-incidentes](../openspec/changes/archive/2026-11-26-registro-incidentes) | reportes/registro-incidentes, operaciones/incidentes, movil/reporte-incidente, plataforma/eventos-asincronos | 27/27 | PR #5 · `2ba4223` | [p4-registro](validacion/p4-registro.md) |
| C10 | [enrutamiento-bandeja-inicial](../openspec/changes/archive/2026-11-26-enrutamiento-bandeja-inicial) | operaciones/enrutamiento, consultas/bandeja-institucional, web/bandeja-incidentes | 22/22 | PR #7 y #8 · `88fe867` | [p4-enrutamiento](validacion/p4-enrutamiento.md) |
| C11 | [evaluacion-rapida-samu](../openspec/changes/archive/2026-11-27-evaluacion-rapida-samu) | reportes/evaluacion-rapida, consultas/detalle-sanitario, movil/reporte-incidente | 30/30 | PR #11 · `3201297` | [p5-evaluacion](validacion/p5-evaluacion.md) |
| C12 | [evidencias-fotograficas](../openspec/changes/archive/2026-11-27-evidencias-fotograficas) | reportes/evidencias-fotograficas, consultas/acceso-evidencias | 28/28 | PR #13 · `20f0722` | [p5-evidencias](validacion/p5-evidencias.md) |
| C13 | [atencion-vinculacion](../openspec/changes/archive/2026-11-27-atencion-vinculacion) | operaciones/atencion-institucional, duplicados, prioridad, incidentes | 33/33 | PR #15 · `fbb2b87` | [p6-atencion](validacion/p6-atencion.md) |
| C14 | [publicacion-mapas](../openspec/changes/archive/2026-11-27-publicacion-mapas) | operaciones/publicacion, consultas/mapa-publico, mapa-operativo, movil/mapa-publico, web/mapa-operativo | 35/35 | PR #17 · `5470d91` | [p7-publicacion](validacion/p7-publicacion.md) |
| C15 | [avisos-panel](../openspec/changes/archive/2026-11-28-avisos-panel) | alertas/avisos, alertas-preventivas, push, consultas/historial-auditoria, resumen-panel, movil/avisos-alertas | 29/30 | PR #19 · `26a6d8d` | [p8-avisos](validacion/p8-avisos.md) |
| C16 | [consolidacion-estado-real](../openspec/changes/archive/2026-11-29-consolidacion-estado-real) | web/portada-publica, movil/navegacion-ciudadana | 14/14 | PR #21 · `4200810` | [consolidacion-estado-real](validacion/consolidacion-estado-real.md) |
| C17 | [consolidacion-telefono-contacto](../openspec/changes/archive/2026-11-29-consolidacion-telefono-contacto) | consultas/contacto-informante, identidad/perfil-ciudadano, web/bandeja-incidentes | 15/15 | PR #22 · `4200810` | [consolidacion-telefono-contacto](validacion/consolidacion-telefono-contacto.md) |
| C18 | [consolidacion-categoria](../openspec/changes/archive/2026-11-29-consolidacion-categoria) | operaciones/correccion-categoria, enrutamiento, prioridad | 14/14 | PR #24 · `d8f355e` | [consolidacion-categoria](validacion/consolidacion-categoria.md) |
| C19 | [consolidacion-analisis](../openspec/changes/archive/2026-11-29-consolidacion-analisis) | analisis/sugerencia-duplicados, web/bandeja-incidentes | 14/14 | PR #26 · `764a44c` | [consolidacion-analisis](validacion/consolidacion-analisis.md) |
| C20 | [consolidacion-indicadores](../openspec/changes/archive/2026-11-29-consolidacion-indicadores) | consultas/indicadores, web/panel-institucional | 13/13 | PR #27 · `7f3c828` | [consolidacion-indicadores](validacion/consolidacion-indicadores.md) |
| C21 | [consolidacion-panel-admin](../openspec/changes/archive/2026-11-29-consolidacion-panel-admin) | identidad/administracion-cuentas, reportes/categorias, alertas/parametros-alertas, operaciones/consulta-reglas, consultas/contactos-emergencia, web/administracion-configuracion | 21/23 | PR #28 · `e72c4f4` | [consolidacion-panel-admin](validacion/consolidacion-panel-admin.md) |
| C22 | [consolidacion-conservacion](../openspec/changes/archive/2026-12-01-consolidacion-conservacion) | plataforma/conservacion-datos, eventos-asincronos | 16/16 | PR #29 · `5b59d6f` | [consolidacion-conservacion](validacion/consolidacion-conservacion.md) |
| C23 | [consolidacion-avisos-identidad](../openspec/changes/archive/2026-12-01-consolidacion-avisos-identidad) | alertas/avisos, identidad/organizacion-institucional, consultas/historial-auditoria | 12/12 | PR #30 · `fcea3be` | [consolidacion-avisos-identidad](validacion/consolidacion-avisos-identidad.md) |
| C24 | [portada-pasos-emergencia](../openspec/changes/archive/2026-12-01-portada-pasos-emergencia) | web/portada-publica, consultas/contenido-publico | 11/11 | PR #31 · `21f8c13` | [consolidacion-portada-pasos-emergencia](validacion/consolidacion-portada-pasos-emergencia.md) |

Los cambios C01 a C05 se hicieron antes de adoptar un PR por cambio; su commit de archivado es la referencia. Además de estos cambios, la fase 2 aplicó los ajustes de interfaz de [DESIGN.md](../DESIGN.md) («Ajustes de UI/UX del Sprint 2», acordados el 01/12/2026), dentro del PR #31.

## 2. Requisitos funcionales

**Estados:** I implementado · P parcial. **Especificación:** ruta bajo `openspec/specs/`. **Prueba:** archivo bajo `apps/api/test/` (`integracion/` o `unidad/`), salvo que lleve `web:` (`apps/web/test/`) o `movil:` (`apps/mobile/test/`). En **negrita** el estado que cambió después de la matriz del 29/11/2026.

| RF | HU | Estado | Especificación | Cambio | Prueba | Observación |
|---|---|---|---|---|---|---|
| RF01 | HU01 | I | identidad/acceso-ciudadano | C01 | registro, login | — |
| RF02 | HU01 | I | identidad/acceso-ciudadano, acceso-institucional | C01, C04 | login, institucional | — |
| RF03 | HU01 | P | identidad/recuperacion-activacion-cuenta | C02, C04 | recuperacion-http, tokens-cuenta, cola-correo | El envío real desde Render no está verificado. |
| RF04 | HU18 | I | identidad/perfil-ciudadano | C03 | perfil | El cambio de correo está fuera de alcance declarado. |
| RF05 | HU01/07/11 | I | identidad/acceso-institucional, organizacion-institucional | C04, C08 | alcance, institucional | Ámbito por sede, categoría y cobertura (EQ-09). |
| RF06 | HU02 | I | reportes/registro-incidentes, movil/reporte-incidente | C09 | registro-incidentes | — |
| RF07 | HU03 | I | reportes/registro-incidentes, consultas/territorio | C07, C09 | registro-incidentes, territorio | El GPS con permiso lo verificó a mano el responsable. |
| RF08 | HU03 | I | reportes/evidencias-fotograficas | C12 | evidencias-carga | Cloudinary validado con límites. |
| RF09 | HU02 | I | operaciones/incidentes | C09, C13 | incidentes | — |
| RF10 | HU04 | I | consultas/seguimiento-ciudadano, movil/seguimiento-incidentes | C09, C13 | seguimiento; `movil:` seguimiento_pantallas | — |
| **RF11** | HU08 | **I** | operaciones/correccion-categoria | **C18** | correccion-categoria (integración y unidad); `web:` correccion-categoria | Antes pendiente. Corrige solo el responsable de la principal, con motivo. |
| RF12 | HU08/26 | I | operaciones/prioridad | C13, C18 | prioridad | — |
| **RF13** | HU09 | **I** | analisis/sugerencia-duplicados | **C19** | analisis (integración y unidad); `web:` posibles-duplicados | Antes pendiente. El operador confirma el vínculo. |
| RF14 | HU07 | I | operaciones/atencion-institucional | C13 | atencion | La verificación va separada del estado. |
| RF15 | HU09 | I | operaciones/duplicados | C13 | duplicados | Desvincular está fuera de alcance. |
| RF16 | HU07 | I | operaciones/atencion-institucional | C13 | atencion | Cierre «descartado». |
| RF17 | HU10 | I | consultas/historial-auditoria, identidad/organizacion-institucional | C15, **C23** | atencion, panel, avisos-identidad | Auditoría de organización desde el 01/12/2026. Las actuaciones libres están fuera de alcance. |
| RF18 | HU06/25 | I | alertas/alertas-preventivas | C15, C21 | avisos | Push con FCM real validado solo en local (03/12/2026, [validacion-push-real](validacion/validacion-push-real.md)). |
| RF19 | HU13 | I | alertas/avisos | C15 | avisos | Ídem. |
| RF20 | HU05 | I | consultas/mapa-publico, movil/mapa-publico, web/mapa-operativo | C14 | publicacion; `web:` mapa; `movil:` mapa_publico | El mapa público es solo de la app, por decisión. |
| **RF21** | HU12 | **I** | consultas/indicadores | **C20** | indicadores (integración y unidad); `web:` indicadores | Antes pendiente. |
| **RF22** | HU11 | **I** | identidad/administracion-cuentas, web/administracion-configuracion | **C21** | administracion-cuentas (integración y unidad); `web:` administracion | Búsqueda por correo exacto, suspensión y reactivación con motivo, e invitación de administradores. |
| **RF23** | HU11 | **I** | reportes/categorias, web/administracion-configuracion | **C21** | administracion-categorias (integración y unidad); `web:` administracion | Activar y desactivar con motivo e historial; no se crean ni se borran. |
| **RF24** | HU11 | **I** | alertas/parametros-alertas, analisis/sugerencia-duplicados, operaciones/consulta-reglas | **C21** | reglas-administrador (integración y unidad), avisos | Matriz y prioridad de solo consulta; radio, antigüedad y duplicados versionados con motivo. |
| **RF25** | HU22 | **I** | consultas/contactos-emergencia, consultas/contenido-publico | **C21**, C24 | contactos-emergencia (integración y unidad), contenido-publico | Los contactos los gestiona el administrador. Desde C24 la portada los muestra. |
| RF26 | HU07 | I | consultas/bandeja-institucional, web/bandeja-incidentes | C10, C13 | bandeja | — |
| **RF27** | HU12 | **I** | consultas/resumen-panel, indicadores | C15, **C20** | panel, indicadores | — |
| RF28 | HU14 | I | identidad/organizacion-institucional | C08 | organizacion | — |
| RF29 | HU14 | I | identidad/organizacion-institucional | C08 | organizacion | EQ-12. |
| RF30 | HU15 | I | identidad/organizacion-institucional, web/administracion-organizacion | C08 | alcance | — |
| RF31 | HU03/05/15 | I | consultas/territorio | C07 | territorio | — |
| RF32 | HU07/20/21 | I | operaciones/enrutamiento | C10 | enrutamiento | — |
| RF33 | HU20 | P | operaciones/enrutamiento | C10 | enrutamiento | El «apoyo local de Serenazgo» no tiene código. No figura como fuera de alcance en ninguna entrega. |
| **RF34** | HU16/21 | **I** | alertas/avisos, consultas/resumen-panel, identidad/organizacion-institucional | C15, **C23** | avisos, panel, avisos-identidad, avisos-reasignacion | Suspender un operador o deshabilitar una sede avisa a los administradores. El push sigue pendiente. |
| RF35 | HU21 | I | operaciones/enrutamiento | C10 | pendientes-admin | — |
| **RF36** | HU17/22 | **I** | consultas/contactos-emergencia, consultas/contenido-publico | **C21** | contactos-emergencia; `movil:` navegacion_perfil | La app muestra los contactos agrupados, con «Llamar al <número>». Los números se cargan desde el panel. |
| **RF37** | HU18 | **I** | movil/navegacion-ciudadana | **C16** | `movil:` navegacion_perfil | Antes contradictorio: el Perfil declaraba «no disponible» unas Alertas que ya existían. |
| **RF38** | HU19 | **I** | web/portada-publica | **C16**, C24 | `web:` portada; `web:` a11y | Antes contradictorio: el estado declarado era falso. Desde C24 incluye franja de emergencia y pasos. |
| RF39 | HU10/20 | P | operaciones/atencion-institucional, alertas/avisos | C13, C15 | atencion | La recepción equivale a «asumir». Las actuaciones propias de cada institución están fuera de alcance. |
| **RF40** | HU09/20/23 | **I** | operaciones/enrutamiento, correccion-categoria | **C18** | condicion-medica, correccion-categoria | Antes parcial: el recálculo por reclasificación depende de RF11. |
| RF41 | HU23 | I | reportes/evaluacion-rapida | C11 | evaluacion-registro, eq-sanitario | — |
| RF42 | HU23/20 | I | reportes/evaluacion-rapida | C11 | aclarar-evaluacion, condicion-medica | — |
| RF43 | HU24/23 | I | consultas/detalle-sanitario | C11 | lecturas-sanitarias | — |
| RF44 | HU23 | I | movil/reporte-incidente | C11 | `movil:` evaluacion | El recorrido con TalkBack sigue pendiente. |
| RF45 | HU04/07/09 | I | operaciones/incidentes, atencion-institucional | C13 | atencion | La reapertura está fuera de alcance. |
| RF46 | HU10/20 | I | operaciones/atencion-institucional | C13 | atencion | — |
| RF47 | HU04/13 | I | consultas/seguimiento-ciudadano | C13 | seguimiento-responsable | — |
| RF48 | HU26/08 | I | consultas/bandeja-institucional | C13 | bandeja, prioridad | EQ-16. |
| RF49 | HU05 | I | operaciones/publicacion, consultas/mapa-publico | C14 | publicacion | — |
| RF50 | HU25/06 | I | alertas/alertas-preventivas | C15 | avisos; unidad alertas | EQ-18. |
| **RF51** | HU01/18 | **I** | consultas/contacto-informante, identidad/perfil-ciudadano | **C17** | contacto; unidad lectura-contacto | Antes contradictorio. El responsable asignado de la principal ve el teléfono, con auditoría. |
| RF52 | HU03 | I | reportes/evidencias-fotograficas | C12 | evidencias-carga | EQ-15. |
| **RF53** | HU27 | **I** | plataforma/conservacion-datos | **C22** | conservacion, conservacion-http, conservacion-tareas; unidad conservacion-plazos | Plazos por módulo, tareas persistidas y Outbox. Límite declarado: copias de seguridad de Neon y Render. |
| RF54 | HU14/15 | I | identidad/organizacion-institucional, consultas/territorio | C07, C08 | organizacion, territorio | — |
| RF55 | HU02/20/21 | I | operaciones/enrutamiento | C10 | enrutamiento | EQ-19. |
| RF56 | HU28/20 | P | operaciones/atencion-institucional | C13 | atencion | EQ-20. La transferencia solicitada por el operador está fuera de alcance. |
| RF57 | HU23/20 | P | operaciones/enrutamiento | C10 | enrutamiento | EQ-21. Falta «PNP no disponible se sustituye por Serenazgo, auditado»: no hay código. |

**Recuento de los 57 RF:** 52 implementados y 5 parciales (RF03, RF33, RF39, RF56 y RF57). Ninguno pendiente ni contradictorio.

## 3. Contrato REST (criterio 4)

- **Contrato:** [apps/api/openapi.yaml](../apps/api/openapi.yaml), OpenAPI 3.1, versión 0.18.0, de la misma revisión del código.
- **Validación:** `npm run contrato:validar` (en `apps/api`).
- **Pruebas:** `integracion/contrato.test.ts` valida cada operación documentada contra la API real (éxito, validación, autenticación, permisos y errores). Cada cambio de la tabla 1 que añadió endpoints actualizó el contrato en su PR.
- **Para la demostración:** `node apps/api/scripts/visor-openapi.mjs` abre un visor Swagger UI del contrato local en `http://localhost:4010`. Necesita conexión para cargar Swagger UI.

## 4. Atributos de calidad

| Escenario | Informe | Estado |
|---|---|---|
| EQ-04, EQ-05, EQ-09 a EQ-21 | Los informes de la tabla 1 (por ejemplo [p4-enrutamiento](validacion/p4-enrutamiento.md) y [p5-evidencias](validacion/p5-evidencias.md)) | Probados, con pruebas automáticas. EQ-04 y EQ-09 añaden la [matriz usuario × recurso](validacion/matriz-permisos.md). |
| EQ-06 | [eq06-mantenibilidad](validacion/eq06-mantenibilidad.md) | Ejecutado el 01/12/2026: dos cambios de prueba revertidos, con sus diffs. |
| EQ-01, EQ-02 | [Carga progresiva](validacion/carga-progresiva.md), [EQ-02](validacion/carga-eq02.md) y el [arnés](../apps/api/carga/README.md) | Medidos el 01/12/2026. Progresiva: 1.000 VU alcanzados, 0 errores, p95 de 314,5 ms en la etapa máxima. EQ-02: p95 de 24,9 ms y 0 % de errores. Techo declarado de 1.000 VU, no las 2.000 de la consigna; las demoras externas de EQ-02 no se simularon. |
| EQ-07, EQ-08, EQ-14 | — | Mecanismo probado; faltan las medidas con meta aprobada (EQ-07: 60 s y 20 tareas en 5 minutos) o sin umbral definido (EQ-14). EQ-08 requiere sesiones con personas. |

La [matriz EQ final](validacion/matriz-eq.md) reúne, para los 21 escenarios, la prueba, el ambiente, el umbral, el resultado, los artefactos y las limitaciones, con los resultados negativos incluidos.

**Base de datos y caché (criterio 5):** el [informe de BD y caché](validacion/bd-cache.md) reúne los planes reales (`EXPLAIN ANALYZE, BUFFERS`) de las consultas críticas con 21.393 incidentes, las pruebas de índices en la copia y la decisión de caché (sin Redis en el MVP). Hallazgo principal: el resumen del administrador y los indicadores tardan de 12 a 21 s por un barrido de `asignaciones_incidente` por incidente; un índice de 864 kB los baja a 32–90 ms. El índice no se aplicó a la versión congelada. **Actualización del 02/12/2026** (cambio `cache-resumen-indice`, posterior a la etiqueta `sprint2-entrega`): el responsable revirtió la decisión «sin Redis»; el índice se migró y se implementó una caché de aplicación (memoria o Redis) para el resumen del administrador y los indicadores. Mediciones y límites en la [actualización del informe](validacion/bd-cache.md#actualización-del-02122026-índice-migrado-y-caché-de-aplicación).

## 5. Límites y pendientes declarados

- **Push real (FCM):** el 03/12/2026, posterior a la etiqueta, se validó la entrega en local en un dispositivo Android ([validacion-push-real](validacion/validacion-push-real.md)). También se comprobó el borrado del token tras desinstalar la app. Sin validar: la entrega desde Render.
- **Correo real desde Render:** no verificado (RF03).
- **Parciales sin código:** apoyo local de Serenazgo (RF33), sustitución de PNP por Serenazgo (RF57), transferencia solicitada por el operador (RF56) y actuaciones propias de cada institución (RF39).
- **Tareas sin completar en cambios archivados** (se explican en el `tasks.md` de cada uno): C01 (1), C02 (3), C03 (1), C04 (4), C15 (1) y C21 (2). Son, en general, verificaciones manuales en dispositivo o en el despliegue.
- **Accesibilidad con lector de pantalla** (TalkBack, NVDA): pendiente.
- **EQ-06, complemento:** la regla de tablas ajenas en el verificador de arquitectura y el puerto de Operaciones en lugar de `PrismaPublicacionAdapter` en su fachada no se hicieron.
- **Fuera del alcance de la integración:** no se reescribieron los cambios archivados ni la matriz del 29/11/2026.
