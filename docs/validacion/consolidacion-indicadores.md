# Consolidación 9: indicadores del panel

- **Cambio OpenSpec:** `openspec/changes/consolidacion-indicadores`.
- **Fecha:** 29/11/2026.
- **Cubre:** RF21, RF27 y HU12, según la decisión 5 del responsable (documento 11 §9).
- **Estado:** implementado y verificado con pruebas automáticas, una comprobación visual con API interceptada y la prueba manual del responsable (aprobada el 29/11/2026).

## Decisiones

Las fija el documento 11 §9: quién consulta, métricas, periodos de 7, 30 y 90 días, umbral de cinco y exclusiones. El diseño del cambio precisa lo que el documento no fijaba:

- **Fecha de referencia:** la de registro, en hora de Lima. Día ISO (lunes a domingo) y franjas 00–06, 06–12, 12–18 y 18–24.
- **Cohorte:** atendidos, descartados y tiempo hasta la asignación se calculan sobre los incidentes **registrados en el periodo**. El Inicio, en cambio, cuenta los cerrados en los últimos 7 días por fecha de cierre. La web lo rotula «De los incidentes del periodo».
- **Duplicados vinculados:** no se cuentan; cada hecho cuenta una vez, en su principal.
- **Tiempo hasta la asignación:**
  - operador: hasta la primera asignación de su institución;
  - administrador: hasta la primera asignación de cualquier institución;
  - `null` («Sin datos suficientes») con menos de cinco incidentes asignados.
- **Ocultación:**
  - toda cifra entre 1 y 4 se muestra como «Menos de 5»; el cero se muestra;
  - si en una dimensión queda un solo grupo oculto y el total es visible, también se oculta el grupo visible de menor valor.
- **Presentación (decisión del responsable, 29/11/2026):** cada dimensión es una lista clave-valor `.kv`, no una tabla (ver «Verificación visual»).

## Implementado

- **API (módulo Consultas):**
  - `dominio/indicadores.ts`: umbral, supresión secundaria, orden y nombres de día y franja;
  - `aplicacion/indicadores.use-case.ts`: `ConsultarIndicadores`, validación de `periodo` y ámbito por rol;
  - ruta `GET /panel/indicadores` en `presentacion/panel.routes.ts`, con la misma sesión, cabeceras y errores que el Inicio (401, 403, 403 `SIN_AMBITO`, 422, 503).
- **API (Operaciones):** `PrismaPanelAdapter.indicadores`, una sola consulta agregada de solo lectura. Consultas la recibe por un puerto conectado en `composicion.ts`, como el resto del panel.
- **Identidad:** `paneles.ts` marca Indicadores disponible para el operador y la añade, disponible, al administrador.
- **Contrato:** `openapi.yaml` 0.14.0, con la operación y los esquemas `CeldaIndicador`, `GrupoIndicador` e `IndicadoresPanel`.
- **Web:**
  - `paginas/indicadores/IndicadoresPanel.tsx`, montada en `Panel.tsx` para ambos roles;
  - `componentes/Metrica.tsx`, extraído sin cambios de `InicioPanel.tsx`;
  - `api/cliente.ts`: `indicadoresPanel(periodo)`.
- **Sin cambios:** app móvil y migraciones de BD.

## Pruebas nuevas o modificadas

| Archivo | Qué cubre |
|---|---|
| `apps/api/test/unidad/indicadores.test.ts` (18) | Umbral (0, 1, 4, 5), supresión secundaria (uno y dos ocultos, empates, total oculto), orden, tiempo `null` con cuatro asignados, periodo (7/30/90, 30 por defecto, 422), ámbito por rol, ninguna cifra cruda menor que 5 en la salida, claves exactas de la respuesta, y HTTP con dobles: 200, 401, 403 ciudadano, 403 `SIN_AMBITO`, 422 y 503 sin cifras. |
| `apps/api/test/integracion/indicadores.test.ts` (5) | Contra PostgreSQL: aislamiento de sedes, duplicado vinculado no contado, registro a las 03:30 UTC contado el día anterior en la franja 18–24, periodos de 7, 30 y 90 días (excluye uno de hace 100 días), descartado separado y oculto, «Sin distrito resuelto» al final para el administrador, tiempo hasta la asignación, ceros calculados, 401, 403 `SIN_AMBITO` y 422. |
| `apps/api/test/integracion/contrato.test.ts` | `GET /panel/indicadores`: 200 (operador y administrador), 401, 403, 422 y 503 contra el esquema. |
| `apps/api/test/unidad/usuario-institucional.test.ts`, `test/integracion/institucional.test.ts` | Secciones de cada panel, con Indicadores disponible. |
| `apps/web/test/indicadores.test.tsx` (9) | Cliente; ámbito, cifras, «Menos de 5» y pares término–definición; administrador sin incidentes; cambio de periodo con teclado; «Sin datos suficientes»; fallo con «Reintentar» sin ceros; `SIN_AMBITO`; 401; axe sin infracciones. |
| `apps/web/test/panel.test.tsx`, `test/api-falsa.tsx` | Secciones por rol con Indicadores operativa. La sección no operativa de referencia pasa a ser Categorías. |
| `apps/web/e2e/indicadores-visual.mjs` | Verificación visual reproducible con API interceptada (abajo). |

## Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| `apps/api`: `npm run typecheck` y `npm run test:tipos` | Sin errores |
| `apps/api`: `npm run arquitectura:verificar` | 168 archivos, 0 infracciones |
| `apps/api`: `npm run contrato:validar` | Válido; incluye `GET /panel/indicadores` |
| `apps/api`: pruebas afectadas (unidad de indicadores, `usuario-institucional`, `institucional`, `contrato`, `panel`, integración de indicadores) | 62 + 5 + 18 en verde |
| `apps/web` (lanzado desde `D:\`): `vitest run` | 20 archivos, 245 pruebas en verde |
| `apps/web`: `npm run lint` y `npm run build` | Sin errores |
| `openspec validate consolidacion-indicadores --strict` | Válido |

## Suite completa de la API

`npm run test:cobertura` en `apps/api` (29/11/2026, 675 s):

- 95 suites y 1626 pruebas en verde;
- cobertura: líneas 89,71 %, ramas 90,44 %, funciones 92,57 %.

## Verificación visual

`node e2e/indicadores-visual.mjs` contra `vite preview` del build, con la API interceptada (**no acredita la integración con el backend**). Recorre operador y administrador a 1440, 390 y 720 px (720 px equivale a 1440 px con zoom del 200 %). Comprueba en cada caso:

- las celdas «Menos de 5» y el ámbito declarado;
- que no haya desborde horizontal;
- el cambio de periodo con el teclado (consulta `periodo=7` y muestra «Sin datos suficientes»);
- el foco visible en el selector;
- axe WCAG 2 A/AA sin infracciones.

Resultado: 36 comprobaciones superadas. Capturas en [capturas-indicadores/](capturas-indicadores/).

**Hallazgo corregido.** La primera versión usaba `.table-wrap`, que fija un ancho mínimo de 44rem pensado para la bandeja:

- a 390 px la columna de cifras quedaba fuera de la vista;
- axe marcaba `scrollable-region-focusable`;
- el nombre del grupo, en `<th scope="row">`, heredaba el estilo de encabezado.

El responsable eligió la lista `.kv` del resumen del incidente, que se apila en pantallas estrechas y no amplía el sistema visual. Se actualizaron la spec y el diseño del cambio.

## Base de datos

`EXPLAIN (ANALYZE, BUFFERS)` de la consulta del administrador con 90 días sobre `ayni_safe_dev` (15 incidentes): 1,8 ms de ejecución y 5,1 ms de planificación.

El volumen no es representativo. Se observa lo siguiente, que pasa al informe de BD y caché de la fase de calidad:

- `incidentes` no tiene índice por `registrado_en`: el filtro del periodo hace un recorrido secuencial;
- la primera asignación usa un `LATERAL` sobre `asignaciones_incidente`, cuyo único índice por `incidente_id` es parcial (solo activas). Con volumen, recorre la tabla por cada incidente. El Inicio del administrador tiene la misma subconsulta;
- candidatos que se medirán en esa fase: `incidentes (registrado_en)` y `asignaciones_incidente (incidente_id, asignada_en)`.

No se añadieron índices en este cambio. La optimización se mide sobre la versión congelada.

## Límite conocido

La ocultación se aplica por dimensión y por periodo. Comparar dos periodos (por ejemplo, 7 frente a 30 días) puede acotar un valor oculto. Se acepta, porque son conteos de incidentes, no de personas, y el umbral replica el criterio ya aprobado del documento 11 §5.

## Prueba manual

- **Resultado:** el responsable la aprobó el 29/11/2026 contra `ayni_safe_dev`.

Pasos previstos:

`ayni_safe_dev` ya tiene 15 incidentes no vinculados registrados entre el 26 y el 29/11/2026, así que se ven grupos visibles y ocultos sin sembrar datos. No hace falta migrar (el cambio no tiene migraciones).

1. Iniciar la API y la web contra `ayni_safe_dev`.
2. Como administrador, abrir «Indicadores» con el periodo de 30 días. Valores esperados con los datos al 29/11/2026:
   - total 15;
   - por distrito: Ayacucho 11, y los otros dos distritos «Menos de 5»;
   - atendidos «Menos de 5» (hay 2) y descartados 0;
   - por día: jueves 10, y los otros dos días «Menos de 5».
3. Cambiar a 7 días y a 90 días con el teclado: el rango de fechas cambia y las cifras se recalculan.
4. Como operador de la Comisaría PNP Ayacucho «A», abrir «Indicadores»: solo cuenta los incidentes en que participa su sede. Comprobar que no aparecen datos de otras sedes.
5. Reducir la ventana del navegador a ancho de teléfono: cada lista se apila y no hay desplazamiento horizontal.

## No verificado

- El rendimiento con volumen representativo: queda para la fase de calidad.
- La app móvil: no cambia.
