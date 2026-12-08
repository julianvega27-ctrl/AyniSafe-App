# Proposal

## Why

En la revisión de la primera versión se pidió un panel del administrador más completo: consultar los incidentes de cualquier fecha, filtrar por estado y resultado, y obtener documentos con los casos atendidos. Hoy el administrador solo ve conteos de 7, 30 o 90 días, con grupos menores de cinco ocultos, y no existe ningún documento exportable. Para la segunda versión, el responsable decidió (07/12/2026) ampliar el panel y cerrar cada mes con un informe PDF por sede, que pasa a ser la vía de consulta de los incidentes cerrados de meses anteriores.

## What Changes

- **Indicadores ampliados.** Rango de fechas libre (hasta 366 días por consulta) además de 7/30/90. Filtros por distrito, categoría, institución, sede, estado, resultado y prioridad. Nuevas métricas: por institución y sede, por prioridad, tiempo hasta el cierre, serie temporal, abiertos con más de 90 días, duplicados vinculados y prioridades corregidas. El umbral de cinco se mantiene para el operador y **deja de aplicarse al administrador**.
- **Lista de incidentes del administrador (cambio de regla).** Metadatos no sensibles de cualquier incidente conservado: referencia, categoría, distrito, institución principal, sedes, estado, resultado, prioridad, fechas y tiempos. Sin descripción, coordenadas, contacto, código, fotos ni datos sanitarios.
- **Informe de indicadores en PDF.** El administrador lo exporta con los filtros aplicados. No se archiva y no contiene datos personales.
- **Informe mensual de sede en PDF.** Al terminar cada mes calendario (hora de Lima), el sistema genera y archiva un informe por sede. Contiene el detalle de los incidentes cerrados en el mes, incluidos el punto exacto y el contacto del informante, y la lista de los que siguen abiertos. Excluye fotos, ficha sanitaria y código de consulta. Los descartados figuran solo con datos mínimos. Se conserva 12 meses. Lo ven los operadores de la sede y el administrador. Se audita cada generación y cada descarga.
- **Informe quincenal a demanda.** El operador genera el informe de una quincena dentro del plazo de conservación. Se descarga sin archivarse y queda registrado.
- **BREAKING (operador): los cerrados salen del panel.** Cuando existe el informe mensual de su sede, los incidentes cerrados en ese mes salen de la bandeja, del resumen y de los «recientes» de esa sede. El seguimiento ciudadano no cambia.
- **Restitución por el administrador.** Con motivo, el administrador devuelve un incidente archivado al panel de una sede durante 30 días. Queda en el historial.
- **Cambio de regla documentado.** El administrador accede a datos que antes no veía: lista con metadatos y, mediante los informes de sede, punto exacto, contacto y motivos de la institución. Se actualizan el documento 11 y `PRODUCT.md`.

## Capabilities

### New Capabilities

- `consultas/informes-sede`: informe mensual automático y quincenal a demanda por sede, con contenido, exclusiones, archivo, acceso y auditoría.
- `consultas/incidentes-administrador`: lista filtrable de incidentes con metadatos para el administrador.
- `consultas/archivo-panel`: salida de los incidentes cerrados del panel del operador tras el informe mensual, y restitución por el administrador.
- `web/informes-panel`: secciones web de informes (sede y administrador) y lista de incidentes del administrador.

### Modified Capabilities

- `consultas/indicadores`: rango libre, filtros, nuevas métricas, umbral solo para el operador y exportación a PDF.
- `consultas/bandeja-institucional`: excluye los incidentes archivados para la sede.
- `consultas/resumen-panel`: los «recientes» y el resumen de un incidente excluyen los archivados.
- `plataforma/conservacion-datos`: plazo y eliminación de los informes archivados.
- `web/panel-institucional`: la sección Indicadores incorpora rango, filtros, métricas nuevas, gráficos y exportación.

## Impact

- **API:** módulo `consultas` (casos de uso, controladores y repositorios nuevos), puerto `GeneradorPdfPort` con su adaptador, tarea periódica del informe mensual siguiendo el patrón de `compartido/conservacion`, migraciones Prisma (informes, descargas, restituciones), OpenAPI y pruebas Jest.
- **Web:** sección Indicadores, nueva sección Informes y lista de incidentes del administrador.
- **Dependencia nueva:** una biblioteca de PDF en JavaScript puro, sin navegador headless, para que funcione en el plan gratuito de Render.
- **Base de datos:** los PDF archivados ocupan espacio en Neon (estimación en el diseño).
- **Documentación:** documento 11 (§3 visibilidad del administrador, §7 conservación de informes), `PRODUCT.md`, RF nuevos en el documento 03 y `DESIGN.md` (función visual de los gráficos, que debe elegirse antes de implementar la web).
- **Fuera de alcance:** la reapertura de incidentes cerrados (no existe hoy en ningún spec), los informes de sede generados por el administrador, la firma digital y el asistente con IA.
