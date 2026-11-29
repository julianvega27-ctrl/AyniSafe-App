# Design

## Context

Ver `proposal.md` (Why). Estado actual relevante:

- **Eventos.** Operaciones publica `EnrutamientoResuelto` (carga `incidenteId`, `resultado`, `origen`: `regla`, `condicion_medica`, `reclasificacion`, `designacion`) y `HechoIncidente` por cada entrada del historial (carga `accion`, `valorAnterior`, `valorNuevo`; en `vincular`, `valorNuevo` es el id del principal). `ProcesadorEntregas` materializa entregas por consumidor, **incluidos los eventos anteriores a su registro**, con reintentos e idempotencia por `evento.id`.
- **Datos ajenos.** La ubicación y la ocurrencia del envío son de Reportes (`envios_incidente`), expuestas por su lectura de envíos (`ubicaciones`, originales). La categoría vigente, el estado, `principal_id`, las participaciones vigentes y el responsable son de Operaciones, expuestos por `ServicioEnrutamiento` y `ServicioAtencion`.
- **Patrón de módulo.** Alertas es la referencia: `aplicacion/puertos.ts` con los puertos hacia otros módulos, consumidores registrados en `main.ts`, adaptador Prisma propio y conexión de puertos en `composicion.ts`.
- **Distancia.** `alertas/dominio/avisos.ts` tiene haversine. Análisis no puede importarlo (dominio de otro módulo): tendrá su propia función.
- **Vinculación.** `POST /operador/incidentes/{id}/vinculo` con `referenciaPrincipal` y motivo. Solo el responsable de la principal del duplicado; impide cadenas y ciclos.

## Goals / Non-Goals

**Goals:**
- Sexto módulo de ADR-001 con la forma de los demás y sin leer tablas ajenas.
- Sugerencias correctas ante reentregas, reevaluaciones y concurrencia de dos consumidores sobre el mismo par.
- Reutilizar la vinculación existente como única forma de confirmar.

**Non-Goals:**
- Índice espacial (PostGIS) o búsqueda optimizada para volúmenes grandes: el piloto tiene decenas de incidentes abiertos por categoría.
- Edición de parámetros (cambio 11), aunque el modelo ya admite versiones.

## Decisions

### D1. Instantánea propia (`hechos_analisis`) en lugar de consultar tablas ajenas
El consumidor guarda por incidente: categoría vigente, latitud, longitud, `ocurrido_en`, `abierto` y `vinculado`, y busca candidatos en su propia tabla.
- **Por qué:** buscar candidatos exige filtrar *todos* los incidentes abiertos por categoría, tiempo y distancia. Hacerlo por fachadas obligaría a Reportes y Operaciones a exponer consultas de búsqueda que no son suyas; leer sus tablas rompe la regla de tablas ajenas (criterio 2 de la rúbrica).
- **Alternativa descartada:** calcular en lectura con un JOIN entre `envios_incidente` y `enrutamientos_incidente`. Más simple, pero es exactamente la infracción que la revisión pidió evitar.
- **Coherencia:** la instantánea se actualiza en cada evento leyendo el estado actual por fachadas, no desde la carga. Una reentrega o un evento viejo reproducido reescribe el estado actual, nunca uno antiguo.

### D2. Búsqueda en SQL con caja delimitadora y haversine
Consulta sobre `hechos_analisis`: misma categoría, `abierto AND NOT vinculado`, `ocurrido_en` dentro de ±ventana, latitud y longitud dentro de una caja derivada de la distancia, y haversine en SQL. Índice `(categoria_id, abierto, ocurrido_en)`. La función haversine del dominio de Análisis comprueba la misma regla en las pruebas unitarias.

### D3. Par canónico y unicidad en la BD
`sugerencias_duplicado` guarda `incidente_menor` e `incidente_mayor` (orden por UUID) con `UNIQUE (incidente_menor, incidente_mayor)` e inserta con `ON CONFLICT DO NOTHING`. Así cumple «una sugerencia por par» ante reentregas y ante dos consumos simultáneos de A y B, y un par descartado o confirmado no reaparece. Estados: `pendiente`, `descartada`, `confirmada`, `obsoleta`, con CHECK de coherencia (`resuelta_en`, y en `descartada` `descartada_por` y `motivo`).
- **Obsoleta no es definitiva:** si un par obsoleto por reclasificación vuelve a cumplir (por ejemplo, una segunda corrección), la evaluación lo reactiva a `pendiente` con la versión nueva. Descartada y confirmada no se reactivan.

### D4. Eventos consumidos
Un consumidor `analisis.duplicados` con tipos `EnrutamientoResuelto` y `HechoIncidente`:
- `EnrutamientoResuelto` (cualquier origen): refresca la instantánea, deja obsoletas las pendientes que ya no cumplen y evalúa candidatos si el incidente está abierto y no vinculado.
- `HechoIncidente` con `accion = vincular`: confirma la sugerencia del par (duplicado, `valorNuevo`) si existe y deja obsoletas las demás pendientes del duplicado. Marca la instantánea como vinculada.
- `HechoIncidente` con `accion = transicion` y estado nuevo `CERRADO`: marca la instantánea como cerrada y deja obsoletas sus pendientes.
- Cualquier otra acción: sin efecto.
- **Arranque:** al registrar el consumidor, el procesador reproduce los eventos anteriores, de modo que los incidentes existentes se evalúan sin un script de carga. Como D1 lee el estado actual, los casos ya cerrados quedan como cerrados.

### D5. Parámetros versionados en `parametros_duplicados`
Filas con `version`, `misma_categoria`, `distancia_m`, `ventana_min`, `vigente_desde`, `motivo` y `actor` (nulo en la semilla). La vigente es la de `vigente_desde` más reciente. La migración inserta la versión `dup-2026-11-29` (true, 300, 120) con motivo «Decisión del responsable del 29/11/2026». CHECK de límites: distancia 50–2000 m, ventana 15–1440 min. `misma_categoria` existe para fidelidad con RF13, pero en esta entrega solo se admite `true` (CHECK), porque la decisión no definió una comparación entre categorías distintas.

### D6. Autorización y visibilidad por fachadas
- **Consulta:** la ruta resuelve la participación con el `participacionDe(ambito, id)` de Operaciones (mismo 404). Para filtrar los otros incidentes visibles, un puerto `visibles(ambito, ids)` de Operaciones devuelve los que tienen participación vigente de la sede, con referencia, categoría vigente, distrito, estado y registro.
- **Descarte:** un puerto `esResponsablePrincipal(incidenteId, operadorId)` de Operaciones, que también comprueba incidente abierto y no vinculado. 403 si no lo es; 409 `SUGERENCIA_NO_PENDIENTE` con bloqueo `FOR UPDATE` de la sugerencia.
- Las rutas viven en `analisis/presentacion` y reutilizan los middlewares compartidos de sesión, rol y CSRF que usan las rutas del operador.

### D7. Datos expuestos
Distancia redondeada a la decena de metros y diferencia en minutos enteros. Así el operador puede juzgar la cercanía sin reconstruir la ubicación exacta de un caso que, de todos modos, puede abrir porque su sede participa.

### D8. Web
Bloque en el resumen de `Atencion.tsx`, con su propia carga y error. «Vincular a este caso» reutiliza `DialogoVinculo` con una referencia inicial (nueva propiedad opcional). El descarte usa un diálogo con el mismo formulario de motivo que los demás. Tras vincular o descartar, recarga el resumen y el bloque.

## Risks / Trade-offs

- [La sugerencia llega unos segundos después del registro] → Es asíncrona por diseño (no retrasa el registro, EQ-02). El bloque se carga al abrir el resumen; no hay tiempo real.
- [La instantánea puede quedar atrasada si un evento falla de forma definitiva] → Los reintentos del procesador y la reevaluación en cada `EnrutamientoResuelto`. Las entregas fallidas son visibles en la observabilidad de entregas.
- [El par se sugiere aunque solo uno de los dos sea visible para una sede] → El filtro de visibilidad se aplica en la lectura, por sede; la sugerencia no da acceso.
- [El responsable de B no puede vincular B en A si A tiene duplicados] → Es la regla vigente de RF15 (sin cadenas). La sugerencia ofrece la acción y la API responde 409 con el mensaje existente.
- [Crece el número de consumidores del Outbox] → Uno más; sin cambios en el procesador.

## Migration Plan

1. Migración aditiva `20261205100000_analisis_duplicados` (tres tablas, índices, CHECK y la semilla de parámetros). Rollback: eliminar las tres tablas; ningún otro módulo depende de ellas.
2. Desplegar la API: el consumidor nuevo procesa los eventos históricos una vez.
3. Aplicar la migración a `ayni_safe_dev` antes de la prueba manual.
