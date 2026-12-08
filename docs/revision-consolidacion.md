# Diagnóstico de consolidación antes del cierre del Sprint 2

- **Fecha:** 29/11/2026.
- **Rama:** `docs/diagnostico-consolidacion`, creada desde `docs/p8-cierre` (`5e4dd7a`), con P1–P8 fusionadas en `main`.
- **Naturaleza:** solo diagnóstico. No se modificó código, specs, migraciones ni documentos de negocio. No hay commit, push ni archivado.
- **Método:**
  - Cada afirmación se verificó en el código (`apps/api`, `apps/web`, `apps/mobile`) y en los nombres y contenidos de las pruebas. Las citas incluyen ruta y línea.
  - **No se ejecutó ninguna prueba.** Los resultados de pruebas que se citan proceden de los informes `docs/validacion/*.md` y de la CI registrada en ellos.
  - En la matriz, la columna «Prueba» identifica el archivo por su nombre y por el informe que lo cita. No se leyó cada aserción.
  - Lo que no se pudo confirmar se marca **sin verificar**.
- **No repite** las correcciones C01–C12 de `docs/revision-consistencia-y-costos.md`.

---

## 1. Resumen ejecutivo

**Estado general.** El núcleo operativo funciona de extremo a extremo y está probado con PostgreSQL real:

- registro del ciudadano como invitado o con cuenta;
- enrutamiento;
- evaluación SAMU;
- fotos;
- atención (asumir, estados, cierre, duplicados manuales, prioridad);
- publicación y mapas;
- avisos y panel con Inicio e Historial.

Según el informe de P8, se obtuvieron:

- API: 1526 pruebas Jest, con 89,37 % de líneas y 90,51 % de ramas;
- web: 203 pruebas;
- Flutter: 387 pruebas;
- OpenAPI 3.1 con 75 operaciones;
- verificación de arquitectura sin infracciones;
- CI con sus 4 jobs en verde.

Lo que falta se reparte en tres frentes.

1. **Huecos funcionales no declarados.** Algunas RF quedaron fuera sin que ninguna entrega lo dijera: la corrección de categoría por el operador (RF11), la sustitución de PNP por Serenazgo (RF57) y el apoyo local opcional (RF33).
2. **Huecos declarados.** Son conocidos, pero la rúbrica los hará visibles:
   - el módulo Análisis (ADR-001) y la sugerencia de duplicados (RF13);
   - Indicadores (RF21/RF27) (**implementados el 29/11/2026, cambio 9**, [evidencia](validacion/consolidacion-indicadores.md));
   - Categorías, Reglas y Contenido (RF23–RF25) (**implementados el 29/11/2026, cambio 11**, [evidencia](validacion/consolidacion-panel-admin.md));
   - la conservación (RF53) (**implementada el 30/11/2026, cambio 10**, [evidencia](validacion/consolidacion-conservacion.md));
   - las mediciones de calidad y la carga hasta 2.000 VU.
3. **Textos y documentos que contradicen el sistema.** Varias fuentes siguen diciendo que reportes, mapa, alertas o seguimiento no existen: `PRODUCT.md`, la guía UI, la portada web, el Inicio y el Perfil de la app y el contenido público versionado. Varios documentos de negocio también dicen «pendiente de implementación» sobre lo que ya está implementado.

### Riesgos principales para la rúbrica

| # | Riesgo | Criterio afectado | Evidencia |
|---|---|---|---|
| R1 | **No hay arnés de carga ni medidas EQ de rendimiento.** No hay k6 ni otra herramienta, ni perfil de 2.000 VU. EQ-02 y EQ-07 tienen solo evidencia parcial y las metas siguen como «propuesta por validar». | 5, 8 | Búsqueda en `git ls-files` sin resultados; doc 08 líneas 12, 25, 90 y 103 |
| R2 | **Resuelto el 29/11/2026 (cambio 5, [evidencia](validacion/consolidacion-analisis.md)).** Antes faltaba el módulo Análisis de ADR-001: el backend tenía cinco módulos y la arquitectura documentada declara seis. | 1, 2 | `apps/api/src/modules/` (alertas, consultas, identidad, operaciones, reportes); ADR-001 en doc 07, línea 5 |
| R3 | **La demo contradice al producto.** La portada web dice «Reporte de incidentes / Mapa y alertas / Seguimiento: Aún no disponible». El contenido público dice que el reporte y el mapa «se incorporarán en próximas entregas». | Entregable 2 | `apps/web/src/paginas/Portada.tsx:31-33`; `contenido-publico.json:7` |
| R4 | **RF11 no está implementado ni especificado.** El operador no puede corregir la categoría. P6 no lo declaró fuera de alcance y la guía UI lo sigue listando como «Pendiente para P6». | 3 | Sin ruta en `openapi.yaml`; sin spec; `guia-ui.md:172` |
| R5 | **El teléfono de contacto del invitado es contradictorio.** La app exige el teléfono y explica que lo usa el personal competente, pero las specs prohíben exponerlo y ninguna vista lo muestra. | 3, privacidad | `specs/movil/reporte-incidente/spec.md:18` frente a `specs/consultas/bandeja-institucional/spec.md:29,59` |
| R6 | **La trazabilidad SDD está incompleta.** Solo 8 de las 44 specs citan RF (las de P7 y P8). Las 36 restantes no citan RF/HU, y no hay un índice RF → spec → tarea → prueba. | 3 | Búsqueda de `RFxx` en `openspec/specs` (sección 2) |
| R7 | **EQ-06 (mantenibilidad) no tiene ninguna evidencia.** Es el escenario que demuestra el estilo y el enfoque arquitectónico. | 2, 6, 8 | Sin menciones de `EQ-06` en `docs/validacion` ni en `apps/api/test` |
| R8 | **Falta el informe de BD y caché.** Hay mediciones aisladas de P3 y P4 con datos pequeños, pero no de bandeja, mapa, avisos ni historial, ni con un volumen representativo. | 5 | `p3-organizacion.md:108-119`; `p4-registro.md:220-236`; `p6-atencion.md:119` |
| R9 | **El documento 08 está desordenado.** EQ-04 está duplicado, los títulos de EQ-01 y EQ-03 se repiten y varios «Estado» están obsoletos. Es la matriz que el docente leerá. | 8 | Doc 08, líneas 3, 29, 53, 120 y 122 |
| R10 | **El Outbox crece sin límite** y no hay conservación (RF53). Ambas son reglas documentadas sin código. **Resuelto el 30/11/2026 (cambio 10):** limpieza de eventos procesados a los 7 días y conservación por plazos. | 6, 8 | `src/compartido/eventos/` sin borrado de eventos; `p8-avisos.md:112` |

---

## 2. Matriz de trazabilidad

**Estados:**
- **I:** implementado.
- **P:** parcial.
- **Pe:** pendiente.
- **C:** contradictorio.
- **FA:** fuera de alcance declarado.

**Convenciones de las columnas:**
- «Spec» es la ruta bajo `openspec/specs/`.
- «Prueba» es el archivo bajo `apps/api/test/`, salvo que se indique otra ruta.
- La evidencia remite al informe de validación o al código.

| RF | HU | Estado | Spec | Prueba | Evidencia y observación |
|---|---|---|---|---|---|
| RF01 | HU01 | I | identidad/acceso-ciudadano | integracion/registro.test.ts | Cambio archivado `registro-login-ciudadano` |
| RF02 | HU01 | I | identidad/acceso-ciudadano, acceso-institucional | login.test.ts, institucional.test.ts | — |
| RF03 | HU01 | P | identidad/recuperacion-activacion-cuenta | recuperacion-http, tokens-cuenta, cola-correo | El envío real desde Render no está verificado (`revision-consistencia-y-costos.md:47`) |
| RF04 | HU18 | I | identidad/perfil-ciudadano | perfil.test.ts | El cambio de correo está fuera de alcance declarado (`guia-ui.md:214`) |
| RF05 | HU01/07/11 | I | acceso-institucional, organizacion-institucional | alcance.test.ts, institucional.test.ts | Ámbito por sede, categoría y cobertura (EQ-09) |
| RF06 | HU02 | I | reportes/registro-incidentes, movil/reporte-incidente | registro-incidentes.test.ts | `p4-registro.md` |
| RF07 | HU03 | I | reportes/registro-incidentes, consultas/territorio | registro-incidentes, territorio.test.ts | GPS con permiso verificado a mano por el responsable (`p4-registro.md:470`) |
| RF08 | HU03 | I | reportes/evidencias-fotograficas | evidencias-carga.test.ts | Cloudinary validado con límites (`p5-evidencias.md:141-156`) |
| RF09 | HU02 | I | operaciones/incidentes | incidentes.test.ts | — |
| RF10 | HU04 | I | consultas/seguimiento-ciudadano, movil/seguimiento-incidentes | seguimiento.test.ts | — |
| **RF11** | HU08 | **Pe** (no declarado) | — | sin prueba | No existe ruta para corregir la categoría (`openapi.yaml`, 75 operaciones). `guia-ui.md:172` lo asignaba a P6, pero P6 no lo incluye ni lo excluye (`p6-atencion.md:111-118`) |
| RF12 | HU08/26 | I | operaciones/prioridad | prioridad.test.ts | `operaciones/dominio/prioridad.ts:12-31`, tabla v1 |
| **RF13** | HU09 | **I** (cambio 5, 29/11/2026; antes Pe, FA en P6) | — (duplicados es manual) | sin prueba | No hay sugerencias: la búsqueda de «sugerenc/correlaci» en `apps/` no encuentra nada. Solo existe `POST /operador/incidentes/{id}/vinculo` (`atencion.routes.ts:151`) |
| RF14 | HU07 | I | operaciones/atencion-institucional | atencion.test.ts | Verificación separada |
| RF15 | HU09 | I | operaciones/duplicados | duplicados.test.ts | Desvincular está fuera de alcance (`p6-atencion.md:115`) |
| RF16 | HU07 | I | atencion-institucional | atencion.test.ts | Cierre DESCARTADO |
| RF17 | HU10 | I | consultas/historial-auditoria, identidad/organizacion-institucional | atencion.test.ts, panel.test.ts, avisos-identidad.test.ts | Las actuaciones libres están fuera de alcance. Auditoría de organización desde el 01/12/2026 (cambio 12, [evidencia](validacion/consolidacion-avisos-identidad.md)) |
| RF18 | HU06/25 | I | alertas/alertas-preventivas | avisos.test.ts | Sin push real (doble de proveedor) |
| RF19 | HU13 | I | alertas/avisos | avisos.test.ts | Ídem |
| RF20 | HU05 | I | consultas/mapa-publico, movil/mapa-publico, web/mapa-operativo | publicacion.test.ts | Mapa público solo en la app, por decisión; Leaflet sustituido por un doble en las pruebas web |
| **RF21** | HU12 | **I** (cambio 9, 29/11/2026; antes Pe, FA en P8) | consultas/indicadores, web/panel-institucional | indicadores.test.ts (unidad, integración y web) | Antes: `paneles.ts:22` declaraba Indicadores con `disponible: false` |
| RF22 | HU11 | **I** (cambio 11, 29/11/2026; antes P) | identidad/administracion-cuentas, web/administracion-configuracion | administracion-cuentas.test.ts (unidad e integración), administracion.test.tsx | Antes: solo operadores y administrador por CLI. Ahora: búsqueda por correo exacto, suspensión y reactivación con motivo, e invitación de administradores |
| **RF23** | HU11 | **I** (cambio 11, 29/11/2026; antes Pe) | reportes/categorias, web/administracion-configuracion | administracion-categorias.test.ts (unidad e integración), administracion.test.tsx | Activar y desactivar con motivo e historial; no se crean, renombran ni borran (decisión 6). Antes: `paneles.ts:30` con `disponible: false` |
| **RF24** | HU11 | **I** (cambio 11, 29/11/2026; antes Pe) | alertas/parametros-alertas, analisis/sugerencia-duplicados, operaciones/consulta-reglas | reglas-administrador.test.ts (unidad e integración), avisos.test.ts | Matriz y prioridad de solo consulta; radio, antigüedad y duplicados versionados con límites y motivo. Se retira `ALERTAS_RADIO_M` |
| **RF25** | HU22 | **I** (cambio 11, 29/11/2026; antes Pe) | consultas/contactos-emergencia, consultas/contenido-publico | contactos-emergencia.test.ts (unidad e integración), contenido-publico.test.ts | El administrador gestiona los contactos (sin motivo, con historial); los textos siguen en el JSON y cambian con cada versión del software (precisión del 29/11/2026) |
| RF26 | HU07 | I | consultas/bandeja-institucional, web/bandeja-incidentes | bandeja.test.ts | — |
| RF27 | HU12 | **I** (cambio 9, 29/11/2026; antes P) | consultas/resumen-panel, consultas/indicadores | panel.test.ts, indicadores.test.ts | Se cumple con los indicadores de RF21 en el ámbito del operador |
| RF28 | HU14 | I | identidad/organizacion-institucional | organizacion.test.ts | — |
| RF29 | HU14 | I | ídem | organizacion.test.ts (EQ-12) | — |
| RF30 | HU15 | I | ídem, web/administracion-organizacion | alcance.test.ts | — |
| RF31 | HU03/05/15 | I | consultas/territorio | territorio.test.ts | `p3-territorio.md` |
| RF32 | HU07/20/21 | I | operaciones/enrutamiento | enrutamiento.test.ts | — |
| RF33 | HU20 | P (no declarado) | operaciones/enrutamiento | enrutamiento.test.ts | El «apoyo local de Serenazgo, si está habilitado» (doc 09, líneas 77-91) no tiene código: la búsqueda de «apoyoLocal» en Operaciones no encuentra nada |
| RF34 | HU16/21 | **I** (cambio 12, 01/12/2026; antes P) | alertas/avisos, consultas/resumen-panel, identidad/organizacion-institucional | avisos.test.ts, panel.test.ts, avisos-identidad.test.ts, avisos-reasignacion.test.ts | C5 resuelto: suspender un operador o deshabilitar una sede avisa a los administradores de cada reasignación pendiente. El push sigue pendiente (cambio 13) |
| RF35 | HU21 | I | operaciones/enrutamiento | pendientes-admin.test.ts | — |
| RF36 | HU17/22 | **I** (cambio 11, 29/11/2026; antes P) | consultas/contactos-emergencia, consultas/contenido-publico | contactos-emergencia.test.ts, navegacion_perfil_test.dart | La app muestra los contactos que crea el administrador, agrupados, con «Llamar al <número>» que abre el marcador. Falta cargar los números verificados (un dato, no una función) |
| RF37 | HU18 | C | movil/navegacion-ciudadana | Flutter `navegacion_perfil_test.dart` | El Perfil declara las preferencias «no disponibles» aunque la pantalla Alertas ya existe (sección 4) |
| RF38 | HU19 | C | web/portada-publica | pruebas web de la portada | La portada existe, pero su estado declarado es falso (`Portada.tsx:31-33`) |
| RF39 | HU10/20 | P | operaciones/atencion-institucional, alertas/avisos | atencion.test.ts | La recepción equivale a «asumir». Las actuaciones propias de cada institución están fuera de alcance |
| RF40 | HU09/20/23 | P | operaciones/enrutamiento, atencion-institucional | condicion-medica.test.ts | El recálculo existe por condición médica y por designación, pero no por reclasificación (depende de RF11) |
| RF41 | HU23 | I | reportes/evaluacion-rapida | evaluacion-registro, eq-sanitario | `p5-evaluacion.md` |
| RF42 | HU23/20 | I | ídem | aclarar-evaluacion, condicion-medica | — |
| RF43 | HU24/23 | I | consultas/detalle-sanitario | lecturas-sanitarias.test.ts | — |
| RF44 | HU23 | I | movil/reporte-incidente | Flutter `evaluacion_test.dart` | El recorrido con TalkBack sigue pendiente |
| RF45 | HU04/07/09 | I | operaciones/incidentes, atencion-institucional | atencion.test.ts | La reapertura está fuera de alcance (`p6-atencion.md:112`) |
| RF46 | HU10/20 | I | atencion-institucional | atencion.test.ts | — |
| RF47 | HU04/13 | I | consultas/seguimiento-ciudadano | seguimiento-responsable.test.ts | — |
| RF48 | HU26/08 | I | consultas/bandeja-institucional | bandeja.test.ts, prioridad.test.ts | EQ-16 |
| RF49 | HU05 | I | operaciones/publicacion, consultas/mapa-publico | publicacion.test.ts | `p7-publicacion.md` |
| RF50 | HU25/06 | I | alertas/alertas-preventivas | avisos.test.ts, alertas (unidad) | EQ-18 |
| **RF51** | HU01/18 | **C** | registro-incidentes, perfil-ciudadano, bandeja-institucional | registro-incidentes, perfil | El teléfono del invitado se guarda (`envio.ts:57`, `prisma-envios.adapter.ts:75`), pero ninguna vista lo expone: las specs lo prohíben. Ver sección 5, D1 |
| RF52 | HU03 | I | reportes/evidencias-fotograficas | evidencias-carga.test.ts (EQ-15) | — |
| **RF53** | HU27 | **I** (cambio 10, 30/11/2026) | plataforma/conservacion-datos | conservacion.test.ts, conservacion-http.test.ts, conservacion-tareas.test.ts, conservacion-plazos.test.ts | Plazos desde el cierre por módulo, tareas persistidas, auditoría y Outbox. Límite declarado: backups de Neon y Render ([evidencia](validacion/consolidacion-conservacion.md)) |
| RF54 | HU14/15 | I | organizacion-institucional, territorio | organizacion, territorio | — |
| RF55 | HU02/20/21 | I | operaciones/enrutamiento | enrutamiento.test.ts (EQ-19) | — |
| RF56 | HU28/20 | P | atencion-institucional | atencion.test.ts (EQ-20) | La transferencia solicitada por el operador está fuera de alcance (`p6-atencion.md:113`) |
| RF57 | HU23/20 | P (no declarado) | operaciones/enrutamiento | enrutamiento.test.ts (EQ-21) | Falta «PNP no disponible se sustituye por Serenazgo, auditado»: no hay código. P4 lo dejó para P6 (`p4-enrutamiento.md:270`) y P6 no lo menciona |
| RF58 | HU12/29 | I (segunda versión, cambio `panel-admin-reportes-periodo`, 07/12/2026) | consultas/indicadores, web/panel-institucional | indicadores.test.ts (unidad e integración), exportar-indicadores.test.ts (unidad), contrato.test.ts; web: indicadores.test.tsx | API y web con pruebas; gráficos de la variante B de DESIGN.md. Sin medir el rango de 366 días sobre `ayni_safe_carga` (8.2) ni verificar renderizado (7.6) |
| RF59 | HU29 | I (segunda versión, 07/12/2026) | consultas/incidentes-administrador, web/informes-panel | incidentes-administrador.test.ts, archivo-panel.test.ts, contrato.test.ts; web: informes.test.tsx | Sin verificación renderizada a 390 px, con teclado y con texto al 200 % (tarea 7.6) |
| RF60 | HU30 | P (segunda versión) | consultas/informes-sede, plataforma/conservacion-datos, web/informes-panel | informe-sede.test.ts (unidad), informes-sede.test.ts, contrato.test.ts; web: informes.test.tsx | Generación, descarga, quincenal, auditoría y conservación con pruebas. Sin medir el tamaño y la memoria con 100 y 500 incidentes (tarea 5.6) ni el recorrido sobre `ayni_safe_dev` (8.1) |
| RF61 | HU30 | I (segunda versión, 07/12/2026) | consultas/archivo-panel, consultas/bandeja-institucional, consultas/resumen-panel | archivo-panel.test.ts, bandeja.test.ts, contrato.test.ts; web: informes.test.tsx | El vencimiento de la restitución se probó moviendo fechas en la base, no con un reloj controlado |

**Recuento.** De las 57 RF:

- 38 están implementadas;
- 11 son parciales;
- 6 están pendientes (RF11, RF13, RF21, RF23, RF24, RF25), más RF53, que se planificó para P9;
- 3 son contradictorias (RF37, RF38 y RF51).

Tres de los huecos (RF11, RF33 apoyo local y RF57 sustitución) no figuran como fuera de alcance en ninguna entrega.

---

## 3. Arquitectura frente a ADR-001 y a las reglas de dependencia

### 3.1 Módulos

| Módulo en ADR-001 | En el código | Valoración |
|---|---|---|
| Identidad | `modules/identidad`: cuentas, sesiones, correo y organización (ADR-010) | Conforme. Tiene `aplicacion/puertos/` explícitos. |
| Reportes | `modules/reportes`: envío, categorías, evaluación y evidencias | Conforme. Los puertos están en `aplicacion/puertos/`. |
| **Análisis** | `modules/analisis` desde el 29/11/2026 (cambio 5) | **Resuelta.** Antes: **desviación.** El doc 07, `estilo-arquitectonico.md:33` y `diseño-interno-de-modulos.md:78` lo declaran responsable de «correlación por categoría, distancia y tiempo». Hoy esa función no existe en ningún módulo. |
| Operaciones | `modules/operaciones`: incidente, enrutamiento, atención, prioridad, publicación y lectura del panel | Conforme, aunque concentra mucha responsabilidad: la publicación vive aquí y la consume Consultas. |
| Alertas | `modules/alertas` | Conforme (ADR-010). |
| Consultas | `modules/consultas`: territorio, bandeja, mapa, seguimiento, panel y contenido | Conforme. |

### 3.2 Reglas de dependencia

- **Imports.** `scripts/verificar-arquitectura.cjs` comprueba lo siguiente:
  - internos de otro módulo (solo se admite `index.ts`);
  - tecnología en el dominio y en la aplicación (express, prisma, pg, firebase-admin, cloudinary…);
  - dominio que depende de aplicación;
  - ciclos entre módulos (líneas 5 y 63-116).

  P8 lo registra con 0 infracciones en 157 archivos. Esta revisión no lo ejecutó.
- **Tablas ajenas.** El verificador **no** detecta SQL sobre tablas de otro módulo. Una búsqueda manual de `FROM/JOIN/INTO/UPDATE` y de `prisma.<modelo>` por módulo muestra que cada módulo toca solo sus tablas:
  - Alertas: `avisos`, `preferencias_alertas`, `ubicaciones_alerta` y `dispositivos_push`;
  - Consultas: solo las territoriales;
  - Operaciones: `incidentes`, `participaciones`, `asignaciones`, `enrutamientos`, `publicaciones`, `historial` y `cambios_enrutamiento`;
  - Reportes: `envios`, `evaluaciones`, `evidencias` y `categorias`;
  - Identidad: sus tablas.

  **No se encontraron lecturas de tablas ajenas.** Sin una prueba automatizada, esta conformidad depende de la disciplina del equipo.
- **Fachadas.** `src/composicion.ts` (563 líneas) conecta todos los puertos entre módulos mediante funciones. Ningún módulo importa a otro, salvo por `index.ts`. Hay dos observaciones:
  - Operaciones exporta clases de infraestructura en su fachada (`operaciones/index.ts:119`, `PrismaPublicacionAdapter`) y `composicion.ts:18,170,447` las pasa como tipo concreto a Consultas y Alertas. No infringe la regla del verificador, pero acopla Consultas a un adaptador Prisma de Operaciones en lugar de a un puerto.
  - `composicion.ts` concentra P4–P8 y se está volviendo un punto único de cambio. No es un fallo, pero conviene vigilarlo en EQ-06.
- **Conocimiento de otro módulo.** Las 16 categorías, propiedad de Reportes, están fijas por slug en Operaciones (`dominio/prioridad.ts:15-31` y `dominio/matriz.ts`, con 28 literales). Si RF23 permite administrar categorías, estas tablas quedarán desalineadas sin que nada lo detecte.
- **Outbox (ADR-004).** El procesador de entregas existe (`compartido/eventos/procesador-entregas.ts`), pero ningún código borra los eventos procesados (`compartido/eventos/` no contiene borrados). Declarado en `p8-avisos.md:112`.
- **Comentario obsoleto.** `composicion.ts:335` dice que «Operaciones guarda solo el centro de la celda», pero desde el 27/11 se guarda el punto exacto (doc 11 §5).

---

## 4. UI web y móvil

### 4.1 Destinos y secciones «Aún no disponible»

| Superficie | Elemento | Estado real | Evidencia |
|---|---|---|---|
| Web, operador y administrador | Indicadores | **Disponible desde el 29/11/2026 (cambio 9).** Antes: pendiente (RF21/27) | `api/src/modules/identidad/dominio/paneles.ts` |
| Web, administrador | Categorías, Reglas y Contactos (antes «Contenido y contactos») | **Disponibles desde el 29/11/2026 (cambio 11).** Antes: pendientes (RF23–25) | `paneles.ts:30-32`; el aviso se muestra en `web/src/paginas/Panel.tsx:237-240` |
| Web, administrador | Gestión de cuentas (ciudadanos y administradores) | **Sección «Cuentas» desde el 29/11/2026 (cambio 11).** Antes: no existía (RF22) | Las secciones de `paneles.ts:26-33` no la incluyen |
| App | Contactos | Sin contactos aprobados (falta un dato) | `bloque_contactos.dart:11`; `contenido-publico.json:43-46` |

### 4.2 Textos que contradicen capacidades existentes

| Texto | Dónde | Capacidad real |
|---|---|---|
| «Reporte de incidentes», «Mapa y alertas» y «Seguimiento de reportes»: **Aún no disponible** | Portada web, `apps/web/src/paginas/Portada.tsx:31-33` (el comentario de las líneas 24-27 pide actualizarlo) | Existen desde P4, P7 y P8 |
| «El reporte de incidentes, el mapa, el seguimiento de tus reportes y las alertas se incorporarán en próximas entregas» | `contenido-publico.json:7` (`funcionamiento`, estado «aprobado»). Se muestra en la portada web y en «Conoce AyniSafe» | Existen |
| «Por ahora no se comparte con ninguna institución: esta versión solo guarda tu preferencia» | `contenido-publico.json:27` (privacidad) | Exacto en la práctica (ver D1), pero no menciona la ubicación, las fotos, el teléfono del invitado, la ubicación para alertas ni los tokens push |
| «Los plazos de conservación… aún no se aplican» | `contenido-publico.json:58` | Resuelto el 30/11/2026 (cambio 10): contenido público versión 5 con los plazos aplicados, aprobado por el responsable |
| Accesos rápidos «Ver el mapa» y «Ver alertas»: **Aún no disponible** | App, Inicio, `inicio_pantalla.dart:192,206` | Ambos destinos son operativos (`shell_ciudadano.dart:252-269`) |
| Preferencias: «Aún no disponible: aquí podrás elegir qué alertas recibir» | App, Perfil, `perfil_pantalla.dart:120` | La pantalla Alertas existe. **Hipótesis confirmada.** La spec lo exige (`specs/movil/navegacion-ciudadana/spec.md:65,69`) y una prueba lo fija (`test/navegacion_perfil_test.dart:308`) |
| Teléfono del invitado: «uso restringido al personal competente del caso» | App, formulario (`specs/movil/reporte-incidente/spec.md:18`) | Ningún operador lo ve (D1) |

### 4.3 Flujos rotos o incompletos

- **Navegación sin salida:** no se encontró ninguna. Los destinos de la app (`shell_ciudadano.dart:219-279`) llevan a pantallas operativas. Alertas sin sesión pide iniciarla (`alertas_pantalla.dart:48-53`).
- **Corrección de categoría.** El operador ve la categoría del ciudadano, pero no puede corregirla (RF11). Si es errónea, la prioridad propuesta y el enrutamiento también lo serán.
- **Código muerto.** `componentes/destino_pendiente.dart` ya no se usa: solo aparece en su propia definición.
- **Sin verificar:** el render actual de cada pantalla. Esta revisión no abrió la web ni la app.

---

## 5. Contradicciones y ambigüedades entre documentos

| ID | Tema | Qué dice cada fuente | Resolución propuesta (no aplicada) |
|---|---|---|---|
| D1 | Teléfono de contacto | **RF51** y **doc 11 §1:** obligatorio para el invitado, con «uso operativo restringido a personal competente del caso»; con cuenta, compartirlo requiere autorización. **Specs** `bandeja-institucional:29,59` y `mapa-operativo`: MUST NOT incluir teléfono. **Código:** se guarda y nunca se lee. **Contenido público:** «no se comparte». | **Decisión de negocio.** O se expone el teléfono al responsable asignado de la principal (con auditoría de acceso), o se deja de exigir y de prometer. Registrarla en el doc 11 §1 y en RF51 antes de implementar. |
| D2 | Estado del producto | `PRODUCT.md:45-46` dice que «aún no existen» reportes, mapa, alertas, evaluación, bandejas ni alta de operadores. `PRODUCT.md:21,29,42` dice «todavía no implementados» o «pendiente». | Actualizar «Capabilities and Constraints» con lo implementado en P3–P8 y lo pendiente. Es un resumen y no cambia reglas. |
| D3 | «Pendiente de implementación» en documentos de negocio | Doc 03, línea 3; doc 07, línea 28; doc 11, líneas 70, 97 y 211-213 («faltan geometrías/UBIGEO»), aunque el territorio y la evaluación están implementados (P3, P5). | Añadir una nota fechada de estado, sin reescribir las reglas. |
| D4 | Guía UI | Contradicen el código: `guia-ui.md:129` («Reportar deshabilitado»), `:130-131` (Mapa, Alertas y preferencias «no disponibles»), `:135` (teléfono), `:167` (Inicio del administrador «solo el bloque…», ampliado en `:251`) y `:172` («Pendiente para P6: reclasificación…»). | Actualizar las filas superadas y mover las capacidades no entregadas a «Aspectos pendientes». |
| D5 | Avisos del administrador | Resuelto el 28/11: el doc 11 §6 registra el cambio frente al doc 09 (paso 4). | Sin acción. Se cita para no reabrirlo. |
| D6 | Módulo Análisis (**resuelto el 29/11/2026, cambio 5**) | ADR-001, doc 09, línea 153, `estilo-arquitectonico.md:33` y `comparacion-proyecto-incidencias.md:86` lo definen. P6 excluyó RF13 «(Análisis)». No hay ADR que lo retire. | Implementarlo con RF13 (y, si se decide, con RF21), o tramitar un cambio de ADR-001. **No** se recomienda retirarlo sin ADR. |
| D7 | Parámetros de duplicados | Doc 11 §4 (línea 64): «los parámetros de duplicados aún deben definirse». RF13 pide parámetros configurables. | **Decisión de negocio:** distancia, ventana y categorías. Registrarla en el doc 11 §4. |
| D8 | Documento 08 | EQ-04 se repite (líneas 120 y 122). Los títulos de EQ-01 y EQ-03 duplican «(evolución, fuera del MVP)» (líneas 3 y 29). El «Estado» de EQ-04 dice «Pendiente de definir los permisos» (línea 53), aunque hay pruebas aprobadas. EQ-02, EQ-07 y EQ-08 siguen como «Propuesta por validar». | Borrar el duplicado, corregir los títulos y actualizar los estados con enlaces a la evidencia. **Aprobar las metas antes de medir** (doc 08 y matriz de entrega, sección «Validación de calidad»). |
| D9 | Matriz de entrega | `criterios-entrega-sprint-2.md:222,228` dice «Identidad y Consultas existen» y «La API usa Vitest». | Actualizar la columna «situación» con la evidencia de P1–P8. |
| D10 | Comparación | `comparacion-proyecto-incidencias.md:3` dice «todas las fases del plan están pendientes». En la fila de P7 (línea 78) aparecen «Estado (fecha)» y dos estados opuestos: «aprobados» y «pendientes la revisión manual, el PR y la CI». | Corregir la cabecera y la fila P7, y añadir el estado de P8. |
| D11 | Spec del Perfil | `specs/movil/navegacion-ciudadana/spec.md:65,69` exige mostrar las preferencias como no disponibles. P8 no la modificó. | Delta en el cambio de consolidación: el Perfil enlaza con Alertas. |
| D12 | Apoyo local y sustitución de PNP | El doc 09 (matriz, columna de apoyo) y RF57 los definen. P4 los deja para P6 (`p4-enrutamiento.md:270`) y P6 no los menciona. | **Decisión:** implementarlos o declararlos fuera de alcance en una entrega, con su motivo. |
| D13 | Contenido público | `revision-consistencia-y-costos.md:48` y los specs dicen que el administrador lo «mantiene» (RF25). En realidad es un JSON en el repositorio y su cambio exige un despliegue. | Decidir el alcance de RF25 (ver sección 9). |

---

## 6. Calidad: escenarios EQ

**Columnas:**
- **Prueba:** una prueba automatizada que ejercita el escenario.
- **Medida:** un número medido frente a una meta aprobada.

Ningún escenario tiene una medida de aceptación con una meta aprobada.

| EQ | Prueba existente | Medida real | Situación |
|---|---|---|---|
| EQ-01 | No | No | Evolución, fuera del MVP. La rúbrica pide igualmente la carga progresiva hasta 2.000 VU. |
| EQ-02 | `registro:medir`: 200 registros en serie con un consumidor bloqueado | Parcial: p95 de 7,6–8,9 ms en proceso, sin red (`p4-registro.md:229-236`) | Solo meta. Falta 50/min durante 10 min con demoras externas y HTTP real. |
| EQ-03 | No | No | Evolución, fuera del MVP. |
| EQ-04 | Sí: listas cerradas de campos, 404 uniformes y exclusiones (P4–P8) | Sin medida numérica (la meta es «100 % rechazado») | Probado por casos. Falta una matriz consolidada usuario × recurso. |
| EQ-05 | Sí: `atencion.test.ts`, historial atómico con reversión | — | Probado (`p6-atencion.md:56`). |
| EQ-06 | **No** | **No** | **Sin evidencia.** |
| EQ-07 | Sí: el fallo y el reintento quedan registrados (`avisos.test.ts`, `push.test.ts`, con un proveedor doble) | **No:** sin la medida de 60 s ni la de 20 tareas en 5 min (`p8-avisos.md:88`) | Mecanismo probado; medida pendiente. |
| EQ-08 | Pruebas de widget y un recorrido manual en Android | No: sin sesiones con 10 participantes | Solo meta. Las pruebas unitarias no sustituyen a las personas (matriz de entrega). |
| EQ-09 | Sí (P3, P4, P7, P8) | — | Probado. |
| EQ-10 | Sí (`avisos.test.ts`) | — | Probado con BD real. |
| EQ-11 | Sí (P3 y P4, `territorio:medir`) | Cinco puntos de oráculo | Probado. |
| EQ-12 | Sí (`organizacion.test.ts`) | — | Probado. |
| EQ-13 | Sí (`eq-sanitario.test.ts` y evaluación en Flutter) | — | Probado. TalkBack pendiente. |
| EQ-14 | Sí (procesador nuevo, P4 y P8) | No: sin tiempo objetivo de recuperación definido | Mecanismo probado; falta la meta (doc 08, línea 118). |
| EQ-15 | Sí (`evidencias-carga.test.ts`) | — | Probado. |
| EQ-16 | Sí (`prioridad.test.ts`) | — | Probado. |
| EQ-17 | Implementado (cambio 10): retiro al cerrar (P7), bloqueo y eliminación por plazos y reaplicación tras restaurar | Sí, con reloj inyectado (`conservacion.test.ts`) | Los backups de Neon y Render no se controlan: lo restaurado se vuelve a eliminar en la siguiente pasada (hasta 1 h), sin garantía sobre las copias. |
| EQ-18 | Sí (`avisos.test.ts`) | — | Probado. |
| EQ-19 | Sí (`enrutamiento.test.ts`, `pendientes-admin.test.ts`) | — | Probado. |
| EQ-20 | Sí (`atencion.test.ts`, carrera 201/409) | — | Probado con BD real. |
| EQ-21 | Sí (P4–P6) | — | Probado, salvo la sustitución de PNP (D12). |

---

## 7. Criterios del Sprint 2

| # | Criterio | Evidencia actual | Qué falta |
|---|---|---|---|
| 1 | Estilo arquitectónico (monolito modular) | Seis módulos desde el 29/11/2026 (Análisis, cambio 5), raíz de composición y recorrido real cliente → API → BD (P4–P8) | Un documento breve con el recorrido de una petición real, citado por archivo. |
| 2 | Enfoque arquitectónico (Clean Architecture) | `arquitectura:verificar` en la CI, con 0 infracciones | Una regla o prueba de **tablas ajenas**; los puertos de Operaciones en lugar de clases Prisma en la fachada; la evidencia de EQ-06. |
| 3 | SDD: specs, aceptación, tareas | 15 cambios archivados y 44 specs, con tareas y validación por fase | Un **índice de trazabilidad** RF/HU → spec → tarea → prueba → commit (R6). Cerrar los huecos no declarados (RF11, RF33, RF57) o declararlos. |
| 4 | REST y OpenAPI | `openapi.yaml` 0.10.0, 75 operaciones, validado, y `contrato.test.ts` por estado | Exponer Swagger UI o un visor para la demostración: **sin verificar** que exista. Actualizar el contrato con cada consolidación. |
| 5 | BD y caché | 19 migraciones aditivas; restricciones y concurrencia probadas (EQ-20); EXPLAIN aislados de P3 y P4; decisión «sin caché» argumentada en P3 | Un **informe de BD y caché** de las consultas críticas: bandeja FIFO, mapa público, avisos e historial, con volumen representativo, `EXPLAIN (ANALYZE, BUFFERS)`, índices y latencias. Una decisión de caché basada en esas medidas. |
| 6 | SOLID y patrones | Puertos y adaptadores (Evidencias, Push y Correo con dobles y adaptadores reales), Outbox, fachadas y Unit of Work | Un documento con ejemplos reales y una **prueba de sustitución** (EQ-06). Limpieza del Outbox. |
| 7 | Jest, cobertura y CI | API con Jest (1526 pruebas, 89 % de líneas) y artefacto de cobertura en la CI (`ci.yml:79-85`); la web usa Vitest y Flutter `flutter_test`, admitidos por la matriz | Nada estructural. Revisar los puntos débiles de la sección 8. |
| 8 | Atributos de calidad | Escenarios funcionales EQ-04/05/09–21 probados | **Arnés de carga progresiva hasta 2.000 VU**, metas aprobadas de EQ-02, EQ-07, EQ-08 y EQ-14, medidas, EQ-06 y una matriz EQ con prueba, ambiente, umbral, resultado y límites (R1). |

**Los cinco entregables:**

- código organizado: cumple;
- primera versión funcional: cumple, aunque la portada la contradice (R3);
- OpenAPI: cumple, falta un visor;
- Jest y cobertura: cumple;
- evidencias de calidad: **no cumple todavía**.

---

## 8. Deuda técnica relevante

- **Pruebas que fijan un comportamiento obsoleto:**
  - `apps/mobile/test/navegacion_perfil_test.dart:308` exige «aquí podrás elegir qué alertas recibir»;
  - las pruebas de la portada web probablemente fijan `ESTADO_ACTUAL` (**sin verificar** el archivo exacto).

  Si alguien corrige el texto, la prueba fallará y empujará a conservar la contradicción.
- **Dobles que ocultan huecos:**
  - **FCM.** `fcm-push.ts` tiene 36,2 % de líneas cubiertas (`p8-avisos.md:69`). Todo EQ-07 de push se probó con un proveedor doble, sin validación real. Está declarado.
  - **Leaflet.** El lienzo se sustituye por un doble en las pruebas web (`p7-publicacion.md:131`). El render del mapa solo tiene la aprobación manual del responsable.
  - **Evidencias en memoria.** `memoria-evidencias.adapter.ts` vive en `src`, pero `main.ts:290-295` lo prohíbe en producción. Bien protegido.
- **Cobertura engañosa.** El total (89 %) incluye scripts al 0 % y archivos de solo tipos, lo que la rebaja en lugar de inflarla. El riesgo es el contrario: un 89 % alto no demuestra RF11, RF13 ni RF53, que no tienen código. No se encontraron exclusiones injustificadas en `jest.config.cjs:27-35`.
- **Código y textos muertos:**
  - `destino_pendiente.dart` ya no se usa;
  - el comentario de `composicion.ts:335` está obsoleto;
  - la cadena «Aún no disponible» de Inicio no corresponde a ningún destino pendiente.
- **Acoplamientos frágiles:** las categorías fijas en Operaciones (sección 3.2) y la clase Prisma de Operaciones expuesta en su fachada.
- **Crecimiento sin límite:** la tabla `eventos` y las `entregas_evento` (Outbox), sin limpieza.
- **Seguridad de dependencias:** P8 declara hallazgos de `npm audit` sin analizar (`p8-avisos.md:113`).
- **Pendientes manuales acumulados:**
  - TalkBack (P2, P5, P8);
  - envío de correo desde Render;
  - los ensayos de proxy de Vercel a Render (P0, tareas 1.1 y 1.2);
  - `vercel.json` con un marcador inválido (`p0-linea-base.md:57`; **sin verificar** si sigue igual).

---

## 9. Plan de consolidación propuesto

Cambios OpenSpec en orden sugerido.

**Prioridades:**
- **A:** imprescindible para la rúbrica.
- **B:** importante.
- **C:** deseable.

**Tamaños:**
- **S:** menos de 1 día.
- **M:** 1–3 días.
- **L:** más de 3 días.

| Orden | Cambio | Alcance | Cubre | Prio. | Tamaño | Depende de |
|---|---|---|---|---|---|---|
| 1 | `consolidacion-estado-real` | <ul><li>Portada (`ESTADO_ACTUAL`), Inicio y Perfil de la app (enlace a Alertas), contenido público v3 (funcionamiento y privacidad).</li><li>Delta de `movil/navegacion-ciudadana` y `web/portada-publica`.</li><li>Borrar `destino_pendiente.dart` y actualizar las pruebas que fijan los textos obsoletos.</li></ul> | RF37, RF38 y RF25 (contenido); D11 | A | S | Aprobación de los textos de privacidad y funcionamiento |
| 2 | `consolidacion-documental` (solo documentos, sin spec) | <ul><li>D2, D3, D4, D8 (estructura y estados), D9 y D10.</li><li>Nota de estado en los docs 03, 07 y 11, sin cambiar las reglas.</li></ul> | Criterio 3 | A | S | — |
| 3 | `consolidacion-telefono-contacto` | <ul><li>Según la decisión D1: vista restringida y auditada del teléfono para el responsable de la principal, o retirar la exigencia y la promesa.</li><li>Delta de las specs de bandeja y reporte; OpenAPI.</li></ul> | RF51, EQ-04 | A | S–M | Decisión D1 registrada en el doc 11 y en RF51 |
| 4 | `consolidacion-categoria` | <ul><li>El operador competente confirma o corrige la categoría con motivo.</li><li>Recálculo auditado de destinatarios y permisos.</li><li>No sobrescribe una prioridad ya revisada.</li><li>Historial y aviso a los nuevos participantes.</li></ul> | RF11, RF40, EQ-09 (cambio de ámbito), doc 09 paso 8 | A | M | — |
| 5 | `consolidacion-analisis` | <ul><li>Módulo `analisis` con dominio, aplicación, puertos e infraestructura propios.</li><li>Sugerencias de posibles duplicados por categoría, distancia y ventana configurables, revisables.</li><li>El operador confirma mediante el vínculo existente.</li><li>Consumidor del Outbox; lecturas por fachadas.</li></ul> | RF13, HU09, ADR-001, ADR-004 | A | M | Decisión D7; orden 4 recomendado antes |
| 6 | `validacion-calidad` (P9a) | <ul><li>Metas aprobadas de EQ-02, EQ-07, EQ-08 y EQ-14.</li><li>Arnés k6 (u otro) con etapas de 10 a 2.000 VU en un entorno controlado.</li><li>Medidas de EQ-02 y EQ-07.</li><li>Informe de BD y caché (EXPLAIN de bandeja, mapa, avisos e historial).</li><li>Matriz EQ final con resultados negativos.</li></ul> | EQ-01 (perfil académico), 02, 07, 14; criterios 5 y 8 | A | L | Órdenes 3–5 congelados (medir la versión final) |
| 7 | `validacion-mantenibilidad` (EQ-06) | <ul><li>Dos cambios de prueba: sustituir el proveedor push (FCM por otro adaptador) y modificar una regla (por ejemplo, el radio o la caducidad).</li><li>Diff acotado, dependencias y pruebas de regresión.</li><li>Prueba de **tablas ajenas** en `arquitectura:verificar`.</li><li>Puerto en lugar de `PrismaPublicacionAdapter` en la fachada.</li></ul> | EQ-06; criterios 2 y 6 | A | S–M | — |
| 8 | `trazabilidad-entrega` (documento) | Índice RF/HU → spec → tarea → prueba → commit → informe, a partir de la sección 2, sin reescribir los archivados. Visor de OpenAPI para la demostración. | Criterios 3 y 4 | A | S | Órdenes 1–7 |
| 9 | `consolidacion-indicadores` | Sección Indicadores con agregados por distrito, categoría, día y franja horaria, solo de su ámbito, sin datos personales ni sanitarios. Atendido y descartado separados. | RF21, RF27, HU12 | B | M | Decisión del alcance (P4); Análisis si se ubica allí |
| 10 | `consolidacion-conservacion` (P9b) | <ul><li>Bloqueo al vencer y borrado por lotes de incidentes, fotos y datos sanitarios.</li><li>Limpieza del Outbox.</li><li>Tareas persistidas.</li></ul> | RF53, EQ-17, ADR-004 | B | L | — |
| 11 | `consolidacion-panel-admin` | <ul><li>Categorías: consulta y desactivar/activar auditado, sin borrar.</li><li>Reglas: consulta de la configuración versionada vigente.</li><li>Contenido: según la decisión D13.</li></ul> | RF23–RF25, RF36 | B/C | M–L | Decisiones del alcance; desacoplar las categorías de Operaciones |
| 12 | `consolidacion-avisos-identidad` | Evento de Identidad al desactivar una cuenta o sede (C5) y auditoría de organización. | RF34 (C5), RF17 (organización) | C | M | — |
| 13 | `validacion-push-real` | Proyecto Firebase y validación en el Samsung. | ADR-008, RF18/19 (push) | C | S | Credenciales del responsable |

### Orden acordado (29/11/2026)

Sustituye el orden numérico de la tabla anterior. El responsable decidió dejar el sistema funcionando como desea, incluidos los ajustes de UI y UX, **antes** de medir. Así, las medidas de calidad se obtienen sobre la versión que se entrega.

| Fase | Cambios | Condición |
|---|---|---|
| 1. Funcionalidad | 3 teléfono → 4 categoría → 5 Análisis → 9 indicadores → 11 panel del administrador → 10 conservación → 12 avisos de identidad → 13 push | Cada cambio incluye sus pruebas (Jest, Flutter y web) y su OpenAPI; las pruebas no se aplazan. El arnés de carga puede construirse en paralelo, sin ejecutarse. |
| 2. UI y UX | Ajustes que decida el responsable | Antes, registrar en `DESIGN.md` la nueva dirección (AGENTS.md: la integración reproduce el origen «sin mejoras gráficas»). |
| 3. Congelación | Commit identificado como versión de entrega | Desde aquí no cambian la funcionalidad ni la UI. |
| 4. Calidad | 7 mantenibilidad (EQ-06) → 6 carga hasta 1.000 VU, medidas EQ e informe de BD y caché | Todo se mide sobre la versión congelada. |
| 5. Entrega | 8 índice de trazabilidad y visor de OpenAPI | Enlaza la versión definitiva. |

**Plazo.** La entrega es el **martes 1/12/2026**: quedan unos dos días desde el 29/11. Al ritmo de P1–P8, la fase 1 completa no cabe junto con las fases 2 a 5. Si el tiempo no alcanza, se recorta en este orden, empezando por lo menos importante para la rúbrica:

1. Cambios 13 (push) y 12 (avisos de identidad): prioridad C.
2. Cambio 10 (conservación): se declara pendiente con su motivo.
3. Cambio 11 (panel del administrador): primero Contenido y contactos, después Categorías y Cuentas; Reglas al final.
4. Cambio 9 (indicadores).
5. Ajustes de UI y UX no esenciales.

**No se recortan las fases 3 a 5** (congelación, calidad y trazabilidad). Son la evidencia que exigen los criterios 3, 5 y 8 de la rúbrica.

### Propuesta de «fuera de alcance» para el Sprint 2, con su motivo

Se recomienda declararlo en un documento de la entrega, no solo en las specs.

- **EQ-01 y EQ-03 con varias instancias:** ya figuran como evolución. Se mide la carga académica en una sola instancia.
- **Push real (FCM):** si no hay proyecto Firebase antes de la demostración. Los avisos funcionan en la app y en el panel, por decisión del 28/11.
- **Edición libre de reglas (RF24):** el doc 11 §4 prohíbe la edición libre de la tabla de prioridad, y las reglas de enrutamiento son configuración versionada. Se propone una vista de consulta.
- **Apoyo local de Serenazgo (RF33) y sustitución de PNP (RF57):** se exceptúan si no se aprueba implementarlos. Requieren una decisión de operación institucional que no existe en el piloto.
- **Reapertura, transferencia solicitada, actuaciones libres y desvincular:** ya están declarados en P6.
- **Cambio de correo, iOS, TalkBack y sesiones de usabilidad con personas (EQ-08):** se mantienen como pendientes declarados. No se sustituyen por pruebas unitarias.
- **Contactos de emergencia:** el código existe y el bloqueo es de datos (no hay contactos verificados). No se inventan.

### Decisiones del responsable (29/11/2026)

**Registradas el 29/11/2026 en el cambio 2 (`consolidacion-documental`):**
- documento 03 (RF01, RF11, RF13, RF21–RF25, RF27, RF33, RF36, RF51 y RF57);
- documento 11 (§1 teléfono, §2 corrección de categoría, §4 duplicados, §6 parámetros editables y §9 indicadores);
- documento 09 (administradores por invitación, apoyo local fuera de alcance, paso 8);
- documento 08 (metas aprobadas y perfil de carga).

**Avance del plan:**
- **Cambio 1 (`consolidacion-estado-real`):** aplicado; falta la prueba manual del responsable ([evidencia](validacion/consolidacion-estado-real.md)).
- **Cambio 2:** aplicado. Resuelve D2, D3, D4, D8, D9 y D10 en `PRODUCT.md`, los documentos 07, 08 y 11, la guía UI, la matriz de entrega y la comparación.
- **Cambio 5 (`consolidacion-analisis`):** aplicado el 29/11/2026; falta la prueba manual del responsable ([evidencia](validacion/consolidacion-analisis.md)). Resuelve R2 y D6 e implementa RF13.
- **Cambio 11 (`consolidacion-panel-admin`):** aplicado el 29/11/2026; falta la prueba manual del responsable ([evidencia](validacion/consolidacion-panel-admin.md)). Implementa RF22–RF25 y RF36, según la decisión 6 y su precisión del mismo día (el panel solo gestiona contactos, sin motivo).
- **Cambio 9 (`consolidacion-indicadores`):** aplicado el 29/11/2026, con la prueba manual aprobada por el responsable ([evidencia](validacion/consolidacion-indicadores.md)). Implementa RF21 y RF27 para el operador y el administrador.
- **Cambio 10 (`consolidacion-conservacion`):** aplicado el 30/11/2026, con la prueba manual aprobada por el responsable el 01/12/2026 sobre una copia de la base ([evidencia](validacion/consolidacion-conservacion.md)). Implementa RF53 y la evidencia de EQ-17, y resuelve R10. Decisiones del responsable del 30/11: borrado total a los 12 meses, alcance completo del documento 11 §7 y 7 días para el Outbox.
- **Cambio 12 (`consolidacion-avisos-identidad`):** aplicado el 01/12/2026, con la prueba manual aprobada por el responsable el mismo día ([evidencia](validacion/consolidacion-avisos-identidad.md)). Resuelve C5 (RF34) y la auditoría de organización (RF17). Queda abierto si las acciones de organización deben pedir motivo.

**EQ-14 sigue sin tiempo objetivo de recuperación.** La aprobación «tal como están» no fija un número que el documento no tenía. Se medirá y se informará sin umbral de aceptación hasta que el responsable lo defina.

| # | Decisión | Destino del registro |
|---|---|---|
| 1 | Entran los 13 cambios del plan. | Este informe |
| 2 | El responsable asignado de la principal ve el teléfono del invitado, y el de la cuenta si su titular autorizó compartirlo. Cada consulta queda auditada; nadie más lo ve. | Doc 11 §1, RF51 |
| 3 | Posibles duplicados: misma categoría, 300 m o menos y 2 h o menos de diferencia. Son parámetros configurables y el operador confirma la vinculación. | Doc 11 §4, RF13 |
| 4 | Solo el responsable de la principal corrige la categoría, con motivo. Se aplica el paso 8 del doc 09: se recalculan los destinatarios; la sede que pierde la competencia conserva el historial restringido, pero pierde el acceso operativo, y se avisa a las nuevas sedes participantes. | Doc 11 §2, RF11, RF40 |
| 5 | Indicadores para el operador (su ámbito) y para el administrador (el área), ocultando los grupos de menos de 5 casos. Métricas: incidentes por distrito, categoría, día de la semana y franja de 6 h; atendidos y descartados por separado; tiempo hasta la asignación; periodos de 7, 30 y 90 días. | Doc 11 (sección nueva), RF21, RF27 |
| 6 | Panel del administrador. **Categorías:** activar y desactivar con motivo, sin crear, renombrar ni borrar. **Reglas:** consulta de la matriz y de la tabla de prioridad, y edición auditada de los parámetros numéricos (radio, antigüedad para alertar, parámetros de duplicados). **Contenido y contactos:** edición con borrador, publicación y versión; un contacto solo se publica con fuente y fecha de verificación (precisado el mismo día: el panel solo gestiona contactos, sin motivo; los textos cambian con cada versión del software). **Cuentas:** suspender o reactivar ciudadanos con motivo e invitar a otro administrador. La supervisión de la conservación no entra. | RF01, RF22–RF25, RF36 |
| 7 | RF33 (apoyo local de Serenazgo) y RF57 (sustitución de PNP) quedan fuera del alcance del Sprint 2. | RF33, RF57, doc 09 |
| 8 | Se redactan nuevos textos de «funcionamiento» y privacidad para la revisión del responsable. | Contenido público |
| 9 | Se aprueban las metas de EQ-02, EQ-07, EQ-08 y EQ-14 tal como están. La carga académica llega **hasta 1.000 VU** en la laptop del responsable. Es un límite declarado frente a las 2.000 VU de la consigna, no su cumplimiento. | Doc 08, matriz de entrega |
| 10 | La conservación (RF53) y el push real entran en el Sprint 2. El push requiere las credenciales de Firebase del responsable. | Este informe |
