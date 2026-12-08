# Design

## Context

- `GET /panel/indicadores` calcula cifras agregadas con periodos de 7, 30 o 90 días, un umbral de cinco y una caché de 60 s (`plataforma/cache-aplicacion`). La web los muestra como pares nombre–cifra, sin gráficos.
- El administrador no ve incidentes individuales. Hoy su inicio solo tiene conteos y su historial oculta los motivos de los operadores.
- La conservación (`compartido/conservacion`) ya ejecuta pasadas al arrancar y cada hora, con tareas persistidas, arriendo y reintentos. Es el patrón que hay que reutilizar para tareas programadas en Render gratuito, donde la API se suspende.
- La reapertura de incidentes cerrados no está especificada ni implementada.
- Infraestructura de USD 0: Render (512 MB, disco efímero), Neon (0,5 GB) y Cloudinary (fotos).

Decisiones del responsable (07/12/2026):
- El administrador tiene un panel más detallado, con lista de metadatos, y exporta los indicadores a PDF.
- El informe de sede es mensual y automático, se archiva 12 meses y lo ven la sede y el administrador. Además existe un informe quincenal a demanda.
- Al terminar el mes, los incidentes cerrados salen del panel del operador. El administrador puede restituirlos.
- El informe excluye las fotos. También excluye la ficha sanitaria e incluye el contacto del informante. Los descartados figuran con datos mínimos.
- El administrador ve los informes con el contacto y el punto exacto. Esto se registra como cambio de regla.

## Goals / Non-Goals

**Goals:**
- Indicadores con rango libre, filtros y métricas nuevas.
- Lista de incidentes del administrador con metadatos.
- Informe mensual por sede, archivado e idempotente, y quincenal a demanda.
- Archivo del panel derivado del informe, sin ocultar nada antes de que el informe exista.
- Exportación PDF de los indicadores.
- Auditoría de generación y descarga.

**Non-Goals:**
- Reabrir incidentes, firmar digitalmente los PDF o enviarlos por correo.
- Exportar a CSV o Excel.
- Generar informes de sede desde el administrador.
- Un asistente con IA (será un cambio aparte).
- Modificar los estados del incidente o los plazos de conservación existentes.

## Decisions

### D1. El archivo es una regla derivada, no un estado
Un incidente está archivado para la sede S si se cerró en el mes M y existe `informe_sede(S, M)`, salvo que tenga una restitución vigente para S. La condición se calcula en las consultas de bandeja, recientes, mapa operativo y resumen con un `NOT EXISTS`. No hay columna de estado ni tarea que marque filas.
- *Por qué:* garantiza por construcción que nada se oculta antes de que el informe exista y no toca la máquina de estados de Operaciones.
- *Alternativa descartada:* una bandera `archivado` actualizada al generar el informe. Duplica la verdad y puede desincronizarse si falla a mitad de camino.
- El cierre que cuenta es el instante de cierre del incidente. Un duplicado usa el de su principal, igual que la conservación.

### D2. Generación como tarea periódica, reutilizando el patrón de conservación
Una pasada al arrancar y cada hora:
1. Calcula los pares (sede, mes) cerrados de los últimos 12 meses que tienen incidentes y no tienen informe.
2. Los genera de uno en uno, por lotes acotados.
3. Inserta con restricción única `(sede_id, periodo)` y `ON CONFLICT DO NOTHING`.

Si dos procesos coinciden, uno de los dos insertos no tiene efecto. Un fallo se registra sin datos personales y se reintenta en la pasada siguiente.
- *Por qué:* Render gratuito se suspende, así que un cron externo no garantiza ejecución. Al despertar, la pasada recupera lo pendiente.

### D3. Biblioteca de PDF en JavaScript puro, detrás de un puerto
`GeneradorPdfPort` recibe una estructura de informe ya filtrada (sin datos excluidos) y devuelve los bytes. El adaptador usa **pdfmake**: es declarativo, tiene tablas, encabezado y pie por página, y no necesita navegador.
- *Alternativas descartadas:* Puppeteer o Chromium (memoria y tamaño inviables en 512 MB) y pdfkit a mano (más código de maquetación).
- *Fuentes:* se incrusta una sola familia de DESIGN.md (las fuentes de la web ya tienen licencia abierta) para no improvisar la tipografía.
- Las exclusiones se aplican al **armar la estructura**, no en la plantilla. Así se prueban con Jest sin abrir el PDF.

### D4. Almacenamiento en PostgreSQL
Tabla `informes_sede` con `sede_id`, `periodo` (primer día del mes), `generado_en`, `bytes` (bytea), `sha256` y `tamano`. Las tablas `informes_descargas` y las entradas de historial registran la auditoría.
- *Estimación:* unos 3 KB por incidente detallado. Con 13 sedes, 12 meses y 100 cierres por sede al mes, se ocupan unos 47 MB. Cabe en Neon gratuito, pero es lo que más crecerá: se mide en la validación y se documenta el umbral para moverlo a Cloudinary como archivo privado.
- *Por qué no Cloudinary ahora:* con PostgreSQL, el inserto del informe y la condición de archivo (D1) quedan en la misma base y la eliminación por conservación sigue el mismo patrón.

### D5. Quincenal y exportación de indicadores sin archivo
El informe quincenal se arma con las mismas funciones que el mensual y se envía en la respuesta (`Content-Disposition: attachment`, `Cache-Control: no-store`). La exportación de indicadores reutiliza el caso de uso de indicadores y el mismo puerto. Ninguno se guarda.

### D6. Ubicación en módulos
Todo vive en el módulo `consultas`: informes, archivo, restituciones y lista del administrador, porque son lecturas y reglas de visibilidad. Se usan las proyecciones o contratos públicos que ya consume Consultas, no tablas internas de otros módulos. La eliminación a los 12 meses se registra como participante de la conservación. `npm run arquitectura:verificar` debe seguir con cero infracciones.

### D7. Umbral de cinco solo para el operador
El administrador ya ve los metadatos de cada incidente, así que el umbral no lo protege de nada y solo le quitaría información. Para el operador se mantiene. La clave de caché ya distingue el rol.

### D8. Descartados sin motivo
El responsable aceptó un descartado con «código, categoría, fechas y motivo». Sin embargo, `plataforma/conservacion-datos` sustituye el motivo por una marca fija a los 30 días. Un informe que se conserva 12 meses lo mantendría 11 meses de más. El responsable confirmó (07/12/2026) excluir el motivo para no contradecir esa regla.

### D9. Gráficos de la web
La web hoy no tiene gráficos y DESIGN.md no define una función visual para ellos. Antes de implementar la sección Indicadores, se propone en DESIGN.md una función visual «gráfico de barras y serie» con tokens existentes y la elige el responsable (regla de AGENTS.md). El responsable confirmó (07/12/2026) que esa propuesta es una tarea previa de este cambio y bloquea la implementación de los gráficos.

### D10. Informes retroactivos en el primer arranque
El responsable decidió (07/12/2026) generar en el primer arranque los informes de los meses cerrados de los últimos 12 meses. En ese momento, los incidentes cerrados de esos meses salen del panel de cada sede. Los informes de meses antiguos solo contienen lo que todavía se conserva: los descartados con más de 30 días ya figuraban con datos mínimos. Al anunciar el despliegue se debe avisar a los operadores de este efecto. Cada gráfico se acompaña de una tabla equivalente por accesibilidad.

## Risks / Trade-offs

- [El administrador accede a datos personales mediante los informes] → La advertencia antes de descargar, la auditoría de cada descarga, la leyenda en cada página y el registro del cambio de regla en el documento 11 §3 y en `PRODUCT.md`.
- [Un PDF descargado escapa a la conservación] → Se documenta como límite en el documento 11 §7. El sistema solo controla la copia archivada.
- [La sede pierde acceso al detalle de un cierre reciente] → La restitución por el administrador y el informe mensual con el detalle completo. La reapertura queda fuera y se señala.
- [Un informe generado tarde mantiene visibles los cerrados] → Es aceptable por diseño (D1). El administrador ve en Informes qué sedes tienen pendiente su informe.
- [Memoria al generar informes grandes] → Una sede a la vez y un límite de incidentes por informe, con continuación en varias partes si se supera. Medido el 08/12/2026 sobre una copia de la base de carga; límite elegido: 2 000 incidentes por parte (unos 375 kB, 2 s y 75 MB de heap). Las partes de un mes se guardan en una transacción; el quincenal entrega la parte pedida.
- [El rango de 366 días sobre más de 20.000 incidentes es lento] → Se reutilizan el índice de asignaciones y la caché. Se mide con el arnés de `docs/validacion/bd-cache.md`.
- [Cambio en el comportamiento de la bandeja (BREAKING para el operador)] → Se comunica en la web (explicación ante `INCIDENTE_ARCHIVADO`) y en la sección Informes.

## Migration Plan

1. Migraciones Prisma: `informes_sede`, `informes_descargas` y `restituciones_panel`, con sus índices. Se aplican a `ayni_safe_dev` y a la base de pruebas.
2. Despliegue de la API con la pasada de informes. En el primer arranque genera los informes de los meses cerrados con incidentes, hasta 12 meses atrás (D10). A partir de ahí los cerrados de esos meses se archivan. Antes se avisa a los operadores.
3. Despliegue de la web.
4. Reversión: desactivar la pasada con una variable de entorno y vaciar `informes_sede` hace que todo vuelva a verse en la bandeja, porque el archivo es derivado (D1).

## Open Questions

- **Función visual de los gráficos (D9):** la propuesta en DESIGN.md la elige el responsable durante la tarea correspondiente.
- **Reapertura:** se planificará como cambio aparte (decisión del 07/12/2026). Hasta entonces, la restitución solo permite consultar.
