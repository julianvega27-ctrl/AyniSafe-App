# Proposal

## Why

RF53, HU27 y EQ-17 piden conservar cada dato solo durante su plazo, bloquearlo al vencer y eliminarlo de forma recuperable ante fallos. El documento 11 §7 fija los plazos del piloto, pero hoy solo se aplican en parte: avisos y ubicaciones de alerta (90 días y 24 h), fotos huérfanas o fallidas y la purga de sesiones y tokens de Identidad. Nada se borra por el cierre de un incidente, la auditoría crece sin límite y el Outbox tampoco tiene limpieza (riesgo R10 de `docs/revision-consolidacion.md`). El contenido público lo declara: «aún no se aplican en esta versión».

Es el cambio 10 del plan de consolidación (P9b, prioridad B). Por la decisión 10 del 29/11/2026, la conservación entra en el Sprint 2. El 30/11/2026 el responsable decidió:
- borrado total del incidente a los 12 meses del cierre, sin conservar una fila anónima;
- alcance completo de la tabla del documento 11 §7;
- 7 días de conservación para los eventos del Outbox ya procesados.

## What Changes

- **Plazos contados desde el cierre** (documento 11 §7). La base es el `cerrado_en` del incidente. Para un duplicado vinculado se usa el cierre de su principal, porque consolidar no reinicia el reloj.
  - **Evaluación sanitaria: 30 días.** Se borran la evaluación, sus versiones y las respuestas SAMU originales del envío. Su auditoría de accesos se conserva hasta su propio plazo.
  - **Descartados: 30 días.** Se vacía el contenido del envío (descripción, coordenadas, teléfono, código y respuestas), se borran la publicación retirada y las fotos, y los motivos del historial se sustituyen por una marca. Quedan el incidente, el evento de la decisión y el vínculo con la cuenta autora (para que siga en su historial), sin narrativa.
  - **Fotos: 90 días.** Pasan a eliminación con el motivo `plazo`: se bloquean al instante y se borran del proveedor con la limpieza persistente que ya existe. La fila queda como marca sin contenido.
  - **Expediente: 12 meses.** Cada módulo borra sus filas del incidente: Reportes, Análisis, Alertas y Operaciones, en ese orden. También se borran sus eventos y las marcas de las fotos. El seguimiento y la bandeja responden como ante un incidente inexistente.
  - **Análisis:** olvida el incidente (hechos y sugerencias) a los 30 días del cierre, porque solo compara casos abiertos.
- **Auditoría independiente: 12 meses desde cada evento.** Se borran por lotes los accesos a la evaluación, a las fotos y al teléfono de contacto, y los historiales de categorías, contactos y estado de cuentas. Se conserva siempre el registro más reciente de cada categoría y cada cuenta, porque explica su estado vigente.
- **Tareas persistidas.** Una tabla `tareas_conservacion` guarda una tarea por incidente y plazo vencido. Cada tarea registra sus pasos completados, se toma con arriendo (`FOR UPDATE SKIP LOCKED`) y se reintenta con espera creciente. Un planificador detecta los vencimientos al arrancar y cada hora. Los pasos son idempotentes, así que un fallo a mitad de camino se retoma sin duplicar ni perder nada.
- **Limpieza del Outbox.** Se borran por lotes los eventos con más de 7 días cuyas entregas están todas procesadas. Las entregas pendientes, en proceso o fallidas nunca se borran por antigüedad. El expediente de 12 meses borra también los eventos del incidente.
- **Control de casos abiertos.** Cada pasada registra en el log cuántos casos siguen abiertos tras 90 días, sin cerrarlos ni mostrar su contenido (documento 11 §7: «no cerrar automáticamente»).
- **Contenido público.** La sección «Conservación y eliminación» se reescribe con los plazos aplicados. El texto nuevo requiere la aprobación del responsable, según la spec de contenido público.

**Fuera de alcance, declarado:**
- Pantalla de supervisión para el administrador (decisión 6) y conservación excepcional por requerimiento documentado.
- Rotación y reaplicación sobre backups de Neon o Render: la plataforma no los controla. Como los plazos se recalculan desde `cerrado_en`, una restauración vuelve a borrar lo vencido en la siguiente pasada. Es una mitigación, no la garantía de EQ-17; queda como límite declarado.
- Reapertura de incidentes cerrados: sigue fuera desde P6. Por eso el cierre es definitivo para los plazos.
- Detectar datos sanitarios copiados por error en descripciones o notas.

## Capabilities

### New Capabilities

- `plataforma/conservacion-datos`: plazos por tipo de dato contados desde el cierre, bloqueo al vencer, borrado por lotes mediante contratos de cada módulo, tareas persistidas con reintento, purga de auditoría por antigüedad y control de casos abiertos.

### Modified Capabilities

- `reportes/evidencias-fotograficas`: las fotos se eliminan por plazo (90 días desde el cierre, o 30 días si se descartó) con la limpieza persistente; la marca se borra con el expediente.
- `plataforma/eventos-asincronos`: limpieza de eventos procesados tras 7 días, sin tocar entregas pendientes ni fallidas.
- `consultas/seguimiento-ciudadano`: qué ve el autor o el invitado cuando el contenido de su reporte se eliminó por plazo o el expediente ya no existe.
- `consultas/bandeja-institucional`: el resumen de un incidente con contenido eliminado por plazo lo indica, sin errores ni datos residuales.

## Impact

- **BD:** migración nueva.
  - Tabla `tareas_conservacion`.
  - `envios_incidente`: columna `contenido_eliminado_en`; `descripcion`, `latitud` y `longitud` pasan a admitir nulos, con un CHECK de coherencia.
  - `accesos_evaluacion`: se retira su clave foránea a `evaluaciones_incidente`, para que la auditoría sobreviva al borrado sanitario.
  - Índices de apoyo para `cerrado_en` y para las fechas de auditoría.
- **API:**
  - `src/compartido/conservacion/` con las reglas puras de plazos, el planificador, el ejecutor de tareas y el contrato de participante;
  - participantes en `reportes`, `operaciones`, `analisis`, `alertas`, `consultas` e `identidad`, que borran solo sus propias tablas;
  - `compartido/eventos` gana la purga de procesados;
  - composición y temporizadores en `main.ts`; nuevos eventos de log `conservacion`.
  - Las lecturas de Reportes, Consultas y Operaciones toleran el contenido vaciado.
  - Contenido público versión 5.
- **Contrato:** `openapi.yaml` documenta el contenido eliminado por plazo en el resumen del operador y en el detalle del autor. No hay rutas nuevas.
- **Web y app:** muestran «Contenido eliminado por plazo de conservación» donde falte la descripción. Es un cambio mínimo, con los componentes existentes.
- **Pruebas:** Jest de dominio (cálculo de plazos), ejecutor (reintento, arriendo, idempotencia) e integración con PostgreSQL por plazo y módulo, con reloj inyectado. `arquitectura:verificar` debe seguir en 0 infracciones.
- **Calidad:** aporta la evidencia de EQ-17 (bloqueo, eliminación y no reaparición tras restaurar, con su límite declarado).
