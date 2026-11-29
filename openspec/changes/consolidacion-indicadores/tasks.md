# Tasks

## 1. Dominio y caso de uso en Consultas

- [x] 1.1 Crear `src/modules/consultas/dominio/indicadores.ts` con la ocultación de D5 (umbral de cinco, cero visible, supresión secundaria por dimensión con desempate por orden) y el orden de grupos de D6; verificar con pruebas unitarias Jest de los límites (4, 5, 0), uno y dos grupos ocultos, empates, total oculto y tiempo `null` con cuatro asignados.
- [x] 1.2 Crear `aplicacion/indicadores.use-case.ts` con el puerto de lectura agregada, la validación de `periodo` (7, 30, 90; 30 por defecto; 422 en otro caso), el ámbito por rol (operador con su sede, `SIN_AMBITO` sin sede; administrador sin ámbito) y los nombres de distrito, categoría, día y franja; verificar con pruebas unitarias con dobles que ninguna cifra cruda sale sin ocultar y que la respuesta no contiene identificadores de incidente.

## 2. Lectura agregada, ruta y composición

- [x] 2.1 Añadir `indicadores(ambito | null, desde, hasta)` a `PrismaPanelAdapter` según D2–D4 (zona `America/Lima`, `principal_id IS NULL`, `DISTINCT` por incidente, primera asignación de la institución de la sede para el operador); verificar con pruebas de integración contra PostgreSQL: aislamiento de sedes, duplicado vinculado no contado, día y franja de un registro a las 03:30 UTC, sin distrito resuelto, cerrados separados por resultado y promedio de asignación.
- [x] 2.2 Añadir `GET /panel/indicadores` al router del panel con su middleware y errores, conectar el puerto en `composicion.ts`; verificar con pruebas HTTP de 200 (operador y administrador), 401, 403 ciudadano, 403 `SIN_AMBITO`, 422 y 503.
- [x] 2.3 Marcar «Indicadores» disponible para el operador y añadirla, disponible, al administrador en `identidad/dominio/paneles.ts`; actualizar las pruebas que fijan las secciones y verificar con `npm test` de Identidad.
- [x] 2.4 Documentar la operación y sus esquemas (celda visible u oculta) en `openapi.yaml` con una versión menor nueva; verificar con `contrato.test.ts` y la validación del contrato.

## 3. Panel web

- [x] 3.1 Añadir `indicadores(periodo)` y sus tipos a `api/cliente.ts`; verificar con pruebas Vitest del cliente.
- [x] 3.2 Extraer `Metrica` de `InicioPanel.tsx` a `componentes/Metrica.tsx` sin cambiar su marcado; verificar que las pruebas del Inicio siguen en verde.
- [x] 3.3 Crear `paginas/indicadores/IndicadoresPanel.tsx` (ámbito, selector de periodo con `CampoSeleccion` (como los filtros del Historial; `GrupoOpciones` no admite valor por defecto), métricas, rótulo «De los incidentes del periodo» en cerrados, listas `.kv` por dimensión (decisión del 29/11/2026 tras la verificación visual), «Menos de 5», «Sin datos suficientes», vacío, carga y error con «Reintentar») y montarla en `Panel.tsx` para ambos roles, retirando el texto pendiente de Indicadores; verificar con pruebas Vitest de cada escenario de la spec, incluido el teclado y la sesión vencida.
- [x] 3.4 Verificar el resultado renderizado en el navegador (operador y administrador, periodo 7/30/90, ancho estrecho y zoom 200 %) y registrar lo observado.

## 4. Integración y evidencia

- [x] 4.1 Ejecutar en `apps/api` `npm test` con cobertura, `arquitectura:verificar` y `typecheck`, y en `apps/web` las pruebas (desde `D:\`) y el build; registrar los resultados, el EXPLAIN de la consulta de 90 días y el límite conocido de D5 en `docs/validacion/consolidacion-indicadores.md`.
- [x] 4.2 Actualizar la documentación de estado: `docs/revision-consolidacion.md` (RF21/RF27 implementados, avance del cambio 9), la guía UI (Indicadores ya no pendiente) y `PRODUCT.md` si lo lista como pendiente; verificar con `grep` que ninguna fuente siga declarando Indicadores no disponible.
- [x] 4.3 Comprobar que `ayni_safe_dev` tiene incidentes suficientes para ver grupos visibles y ocultos (tiene 15 reales; no se siembran datos ficticios), y describir la prueba manual del responsable en la evidencia (operador y administrador, cambio de periodo, grupo oculto).

## Workflow follow-up

- Prueba manual del responsable sobre `ayni_safe_dev`.
- Commit, PR y CI por el responsable.
- Sincronizar specs y archivar en `main` tras fusionar el PR.
