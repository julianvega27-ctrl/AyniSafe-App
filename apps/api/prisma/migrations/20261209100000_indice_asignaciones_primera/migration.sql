-- Cache del resumen (cambio cache-resumen-indice, tarea 1.1). El resumen del administrador y los indicadores
-- buscan la primera asignacion de cada incidente (min(asignada_en)). Sin este indice recorrian toda la tabla
-- por cada incidente (informe docs/validacion/bd-cache.md, hallazgo 1). CREATE INDEX simple: al volumen del
-- piloto bloquea escrituras de la tabla solo unos milisegundos.
CREATE INDEX asignaciones_incidente_primera ON asignaciones_incidente (incidente_id, asignada_en);
