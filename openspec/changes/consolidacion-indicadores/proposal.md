# Proposal

## Why

RF21, RF27 y HU12 piden indicadores agregados de los incidentes, pero la sección «Indicadores» del operador sigue marcada «Aún no disponible» (`identidad/dominio/paneles.ts`) y el administrador ni siquiera la tiene. El diagnóstico de consolidación lo registra como hueco declarado (`docs/revision-consolidacion.md`, sección 2, RF21 en «Pe»).

El responsable fijó el alcance el 29/11/2026 (decisión 5, documento 11 §9):
- el operador consulta los incidentes en que participa su sede dentro de su ámbito; el administrador, los de toda el área del piloto;
- métricas: incidentes por distrito, categoría, día de la semana y franja de 6 horas; cerrados como atendidos y como descartados por separado; tiempo hasta la asignación;
- periodos de 7, 30 y 90 días;
- se oculta todo grupo con menos de cinco incidentes;
- sin descripción, fotos, teléfonos, identidad, códigos, coordenadas ni datos sanitarios. Los indicadores no reordenan la bandeja ni deciden despacho.

Es el cambio 9 del plan de consolidación (prioridad B), el siguiente en el orden acordado del 29/11/2026.

## What Changes

- **Consulta de indicadores en Consultas.** Nuevo caso de uso `ConsultarIndicadores` (el que el documento de diseño interno asigna a Consultas) y ruta `GET /panel/indicadores?periodo=7|30|90` para operador y administrador con sesión institucional. Lee las tablas de Operaciones mediante un adaptador de solo lectura, como el Inicio del panel.
- **Métricas calculadas en el periodo** (incidentes registrados en los últimos 7, 30 o 90 días, hora de Lima):
  - total de incidentes;
  - por distrito, por categoría, por día de la semana y por franja de 6 horas (00–06, 06–12, 12–18, 18–24);
  - cerrados como ATENDIDO y como DESCARTADO, por separado;
  - tiempo promedio en minutos desde el registro hasta la primera asignación.
- **Umbral de cinco.** Un grupo con menos de cinco incidentes se devuelve como «oculto», sin cifra. Si en una dimensión queda un solo grupo oculto, también se oculta el menor de los visibles para que no se deduzca por resta. Los totales y el tiempo hasta la asignación siguen la misma regla.
- **Exclusión de duplicados vinculados.** Un incidente vinculado como duplicado de otro no se cuenta: el hecho se cuenta una vez, en su principal.
- **Panel web.** La sección «Indicadores» pasa a estar disponible para el operador y se añade al panel del administrador. Muestra un selector de periodo, las cifras con el componente de métricas del Inicio y tablas por dimensión con sus estados de carga, vacío, error y grupos ocultos. Sin gráficos nuevos ni tokens locales.

**Fuera de alcance:**
- exportar los indicadores o consultarlos por un rango libre de fechas;
- indicadores en la app móvil o para la ciudadanía;
- cruces entre dimensiones (por ejemplo, distrito × categoría);
- caché o proyecciones precalculadas: se consulta en línea y se mide en la fase de calidad;
- usar los indicadores para priorizar, ordenar la bandeja o decidir despacho.

## Capabilities

### New Capabilities

- `consultas/indicadores`: indicadores agregados por ámbito del rol, con periodos fijos, umbral de cinco y exclusión de datos personales y sanitarios.

### Modified Capabilities

- `web/panel-institucional`: «Indicadores» operativa para el operador y añadida al panel del administrador; la sección deja de declararse pendiente.

## Impact

- **API:**
  - `src/modules/consultas/aplicacion/indicadores.use-case.ts`, `dominio/indicadores.ts` (umbral y supresión) y `presentacion/indicadores.routes.ts`;
  - consulta de solo lectura en un adaptador de Operaciones, conectada en `composicion.ts` y montada en `main.ts`;
  - `identidad/dominio/paneles.ts`: Indicadores disponible para el operador y nueva para el administrador;
  - `openapi.yaml` y pruebas Jest de dominio, caso de uso, integración con PostgreSQL y HTTP.
- **Arquitectura:** sin módulos nuevos; `arquitectura:verificar` debe seguir en 0 infracciones.
- **Web:** `api/cliente.ts`, nueva página `paginas/indicadores/IndicadoresPanel.tsx`, `Panel.tsx` y pruebas Vitest.
- **App:** sin cambios.
- **BD:** sin migraciones; se revisa con EXPLAIN si hace falta un índice por `registrado_en` y se deja para el informe de BD de la fase de calidad.
- **Privacidad:** solo cifras agregadas; ninguna fila individual, referencia ni coordenada sale de la consulta.
