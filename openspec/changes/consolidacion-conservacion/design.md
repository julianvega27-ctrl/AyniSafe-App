# Design

## Context

Motivación y alcance: ver `proposal.md`. Requisitos: ver `specs/plataforma/conservacion-datos/spec.md` y los deltas.

Estado actual relevante:
- **Limpiezas existentes**, cada una con su propio temporizador en `main.ts`:
  - `identidad.purgarCaducados` (cada hora): sesiones, ventanas, tokens y envíos de correo;
  - `alertas.limpieza` (cada 6 h): avisos a los 90 días, ubicaciones a las 24 h y dispositivos de sesiones vencidas;
  - `LimpiezaEvidencias` (cada 5 min): las filas `eliminacion_pendiente` son tareas con arriendo, reintento exponencial y motivo `plazo` ya previsto en `MotivoEliminacion`. Su comentario anticipa que P9 la reutiliza.
- **Dueños de las tablas:**
  - Reportes: `envios_incidente`, `solicitudes_envio`, `evaluaciones_incidente`, `versiones_evaluacion`, `accesos_evaluacion`, `evidencias_incidente`, `permisos_evidencia`, `accesos_evidencia`, `accesos_contacto` y `historial_categorias`.
  - Operaciones: `incidentes`, `asignaciones_incidente`, `historial_incidente`, `publicaciones_incidente`, `enrutamientos_incidente`, `participaciones_incidente` y `cambios_enrutamiento`.
  - Análisis: `hechos_analisis` y `sugerencias_duplicado`.
  - Alertas: `avisos`.
  - Consultas: `historial_contactos`.
  - Identidad: `historial_estado_cuentas`.
  - Plataforma (`compartido/eventos`): `eventos` y `entregas_evento`.
- **Claves foráneas** (todas `RESTRICT`), que fijan el orden de borrado:
  - de Reportes: `envios_incidente → incidentes`, `solicitudes_envio → incidentes`, y hacia `envios_incidente`: `evaluaciones_incidente`, `evidencias_incidente`, `permisos_evidencia` y `accesos_contacto`;
  - dentro de Reportes: `versiones_evaluacion` y `accesos_evaluacion → evaluaciones_incidente`, y `accesos_evidencia → evidencias_incidente`;
  - de Operaciones: `participaciones` y `cambios_enrutamiento → enrutamientos_incidente → incidentes`;
  - `incidentes.principal_id → incidentes`.
  - Análisis y Alertas no tienen claves hacia el incidente.
- **El descarte** es `estado = CERRADO` con `resultado = DESCARTADO`. No hay reapertura (fuera desde P6): `cerrado_en` es definitivo.
- **`historial_incidente.motivo`** tiene un CHECK de 10 a 500 caracteres, y es obligatorio en `verificacion`, `liberar` y `reasignar`.
- **`CloudinaryEvidenciasAdapter.eliminar`** ya devuelve `'no_existe'` sin lanzar error.

## Goals / Non-Goals

**Goals:**
- Una sola maquinaria de conservación por incidente: planificador, tareas y pasos por módulo, que reutiliza la limpieza de fotos para la parte externa.
- Pasos idempotentes y recálculo desde los datos, para que reintentar o restaurar no exija coordinación manual.
- Cero lecturas de tablas ajenas fuera de las fachadas: `arquitectura:verificar` en 0.

**Non-Goals:**
- Unificar en un solo planificador las limpiezas existentes (purga de Identidad y avisos). Siguen con sus temporizadores; solo se añade la auditoría.
- Una cola externa o un programador cron: ADR-004 mantiene todo dentro de la API.
- Proyecciones o agregados anónimos persistidos: los indicadores solo usan 90 días.

## Decisions

### D1. Coordinador en `src/compartido/conservacion/`, pasos en los módulos

`compartido/conservacion` contiene:
- `plazos.ts`: reglas puras. Dados la base (`cerradoEn` propio o de la principal), el `resultado` y `ahora`, devuelve los plazos vencidos: `sanitario` (30 d), `analisis` (30 d), `descartado` (30 d, solo DESCARTADO), `fotos` (90 d, o 30 d si DESCARTADO) y `expediente` (12 meses, con meses de calendario en UTC).
- `participante.ts`: el contrato `ParticipanteConservacion { nombre; pasos: Partial<Record<Plazo, (ids: string[]) => Promise<void>>> }`.
- El planificador, el ejecutor y su repositorio Prisma, que solo toca `tareas_conservacion`.

Cada módulo exporta desde su `index.ts` una fábrica de participante. El coordinador recibe los participantes en `composicion.ts`, como el `ProcesadorEntregas` recibe sus consumidores. Así ningún módulo importa a otro, y el coordinador solo conoce el contrato. Lo pide ADR-004 («contratos de cada módulo, sin borrar tablas ajenas»).

*Alternativa descartada:* cada módulo con su propio temporizador que calcula sus vencimientos. Duplica la lectura de `cerrado_en` (de Operaciones) en todos los módulos y no permite ordenar Reportes antes que Operaciones en el expediente.

### D2. Los vencimientos los informa Operaciones

Operaciones expone `vencimientosConservacion(ahora, lote)`, que devuelve `{ incidenteId, base, resultado, principalId }` de los incidentes cerrados cuya base supere el plazo más corto (30 días) y a los que les quede algún plazo pendiente. Para un duplicado vinculado, la base y el resultado son los de su principal, con un `JOIN` a sí misma; si la principal está abierta, el duplicado no aparece.

Para no reexaminar siempre los mismos incidentes, el planificador descarta los pares `(incidente, plazo)` que ya tengan una tarea completada. El recálculo desde los datos se mantiene porque la consulta parte de `incidentes` (D7).

### D3. Tabla `tareas_conservacion`

Columnas:
- `id`, `incidente_id` (sin clave foránea, porque sobrevive al borrado) y `plazo` (CHECK con los cinco valores);
- `estado` (`pendiente`, `en_proceso` o `completada`), `pasos_completados TEXT[]`, `intentos` y `proximo_intento_en`;
- `bloqueado_hasta` (CHECK: `en_proceso ⇔ bloqueado_hasta NOT NULL`, como `entregas_evento`) y `ultimo_error` (nombre de error, 200 caracteres como máximo);
- `creada_en` y `completada_en`.

Lleva `UNIQUE (incidente_id, plazo)` y un índice parcial de pendientes por `proximo_intento_en`.

- **Planificar:** `INSERT … ON CONFLICT DO NOTHING`.
- **Tomar:** `UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED LIMIT n)` con un arriendo de 5 minutos, el mismo patrón que entregas y evidencias.
- **Ejecutar:** los pasos se recorren en orden de participantes. Cada paso completado se añade a `pasos_completados` en el momento. Un fallo programa un reintento con la espera de `esperaReintento` (de 1 min hasta 6 h), sin límite de intentos: la conservación no se abandona.
- **Purgar:** las tareas completadas se borran 30 días después de que se complete el `expediente` de su incidente. Mientras tanto evitan que el planificador repita trabajo.

*Alternativa descartada:* crear las tareas al consumir el evento de cierre. Un incidente cerrado antes de esta versión, o uno restaurado de un backup, nunca tendría tarea. El planificador cubre ambos casos.

### D4. Orden de participantes y pasos por plazo

Orden fijo: `eventos`, `analisis`, `alertas`, `reportes` y `operaciones`. Los eventos van primero, para que ningún consumidor procese un incidente sin datos (D9); los dependientes van antes que el incidente.

| Plazo | Eventos | Análisis | Alertas | Reportes | Operaciones |
|---|---|---|---|---|---|
| `analisis` | — | borra hechos y sugerencias del incidente | — | — | — |
| `sanitario` | — | — | — | borra `versiones_evaluacion` y `evaluaciones_incidente`; pone a NULL `heridos` y `atencion_medica` del envío | — |
| `fotos` | — | — | — | marca las vigentes con `plazo` y borra `permisos_evidencia` | — |
| `descartado` | — | — | — | vacía el envío (D5) y marca las fotos con `plazo` | borra la publicación y sustituye los motivos y el resumen de cierre por la marca |
| `expediente` | borra entregas y eventos con `agregado_id` del incidente | idem `analisis` | borra los avisos del incidente | borra accesos, evidencias (solo si ya están `eliminada`; si no, falla y reintenta), permisos, evaluación, envío y solicitud | borra cambios, participaciones, enrutamiento, publicación, historial, asignaciones e incidente |

El paso `expediente` de Reportes exige que las fotos estén `eliminada`. Si alguna sigue pendiente en el proveedor, falla con `FotosPendientesError` y se reintenta: nunca se borra una referencia que aún tiene un objeto en el proveedor. Antes de fallar, el mismo paso las marca con `plazo`, por si el plazo de fotos no se hubiera ejecutado.

Cada paso corre en su propia transacción y es idempotente (borrar lo inexistente no hace nada, vaciar lo vaciado tampoco).

### D5. Vaciado del envío en lugar de borrarlo a los 30 días

`envios_incidente` es el ancla de las claves foráneas de evidencias, evaluación, permisos y contacto, y de las lecturas de categoría y recepción. Por eso no se borra a los 30 días: se vacía.

La migración hace `descripcion`, `latitud` y `longitud` anulables y añade `contenido_eliminado_en TIMESTAMPTZ`, con el CHECK `(contenido_eliminado_en IS NULL) = (descripcion IS NOT NULL AND latitud IS NOT NULL AND longitud IS NOT NULL)`.

El vaciado:
- pone a NULL descripción, coordenadas, `precision_m`, `telefono_contacto`, `codigo_huella`, `codigo_emitido_en`, `heridos` y `atencion_medica`;
- conserva categoría, distrito, estado territorial, ocurrencia, recepción y `autor_usuario_id`;
- tiene que respetar los CHECK de modalidad existentes: si exigen la huella en `invitado`, se relajan con la condición `contenido_eliminado_en IS NOT NULL`. Se revisa en la tarea de migración.

**Por qué se conserva el autor.** Si se anulara, el incidente desaparecería del historial del ciudadano, y el delta de seguimiento exige que siga listado. El autor no es contenido del reporte, sino la relación que permite su seguimiento; se elimina con el expediente.

*Alternativa descartada:* borrar el envío y dejar que las lecturas toleren su ausencia. Rompe las claves de las marcas de fotos y de los accesos al contacto (auditoría) y obliga a cambiar más lecturas.

### D6. Marca de motivo en el historial

Valor fijo `'[Eliminado por plazo de conservación]'` (39 caracteres), dentro del CHECK de 10 a 500 y válido donde el motivo es obligatorio. Se aplica a `historial_incidente.motivo` no nulo del incidente y, en el mismo paso, a `participaciones_incidente.motivo` y a `incidentes.resumen_ciudadano` (obligatorio en un cerrado, de 10 a 300 caracteres), que también es narrativa de la decisión. `cambios_enrutamiento` no tiene motivos ni datos sanitarios y se conserva hasta el expediente.

### D7. Duplicados y principal en el expediente

`incidentes.principal_id` impide borrar la principal antes que sus duplicados. Como comparten la base (D2), vencen juntos, pero sus tareas pueden ejecutarse en cualquier orden. El paso `expediente` de Operaciones de una principal falla con `DuplicadosPendientesError` si quedan duplicados vinculados, y se reintenta hasta que sus tareas terminen. El planificador crea en la misma pasada las tareas de la principal y de sus duplicados.

*Alternativa descartada:* que la principal borre también a sus duplicados. Saltaría los pasos de Reportes, Análisis y Alertas de esos duplicados.

### D8. Auditoría por antigüedad y Outbox: limpiezas por lotes sin tareas

No dependen de un incidente, así que no usan `tareas_conservacion`.

- **Auditoría.** Cada participante dueño expone `purgarAuditoria(corte, lote)`:
  - Reportes: accesos a evaluación, evidencia y contacto, y `historial_categorias`;
  - Consultas: `historial_contactos`;
  - Identidad: `historial_estado_cuentas`.

  Para categorías y cuentas se excluye la fila más reciente de cada `categoria_id` o `usuario_id` con `NOT EXISTS` (una fila más reciente del mismo grupo). Los contactos se borran sin esa excepción: su estado vigente está en `contactos_emergencia`.
- **Outbox.** `compartido/eventos` gana `purgarProcesados(corte, lote)`: borra las entregas y luego los eventos `WHERE ocurrido_en < corte AND NOT EXISTS (entrega no procesada o procesada después del corte)`. Los eventos sin entregas también se borran por antigüedad. También gana `olvidarAgregado(ids)` para el paso `eventos` del expediente.

Las dos corren en la misma pasada horaria del coordinador, después de las tareas.

### D9. Eventos antes que los datos en el expediente

Enrutamiento, Alertas y Análisis leen datos del incidente al consumir. Alertas y Análisis ya devuelven sin efecto si faltan, pero Enrutamiento lanza `IncidenteSinOriginalesError` a propósito, y una prueba existente exige que un incidente fantasma falle y se reintente. En lugar de cambiar ese contrato, el paso `eventos` del expediente se ejecuta primero: borra las entregas pendientes y los eventos antes que cualquier dato, así que ningún consumidor encuentra un incidente a medio borrar. Un incidente cerrado no genera eventos nuevos (la reapertura está fuera de alcance), así que no aparecen otros después.

*Alternativa descartada:* que todos los consumidores toleren el incidente inexistente. Ocultaría fallos reales del registro (el caso fantasma) y cambia un contrato probado.

### D10. Lecturas con contenido eliminado

`LecturaEnvios` devuelve `descripcion: null`, `ocurrencia` con instante y modo y `contenidoEliminado: true` cuando `contenido_eliminado_en` no es nulo. Consultas propaga `contenidoEliminado` en el resumen del operador y en el detalle del autor, y OpenAPI lo documenta como campo opcional con una versión menor nueva. Web y app muestran «Contenido eliminado por plazo de conservación» en lugar de la descripción, con el componente de texto existente y sin tokens nuevos.

Las lecturas de coordenadas (mapa operativo y publicación) ya excluyen los cerrados. Se verifican con una prueba que no rompan con NULL.

### D11. Temporizador y logs

`main.ts` programa `conservacion.programar()`: una pasada al arrancar y otra cada hora, con `unref` y una ejecución en curso por instancia. Cada pasada:
1. planifica;
2. procesa tareas hasta 20 lotes de 20;
3. purga la auditoría y el Outbox;
4. purga las tareas completadas;
5. cuenta los incidentes abiertos con más de 90 días.

El log `evento: 'conservacion'` lleva solo cantidades por plazo y paso, reintentos, nombres de error y `abiertos90`. Se añade al tipo de evento del logger.

### D12. Pruebas con reloj inyectado

`ahora` se inyecta en el coordinador y en los participantes. Las pruebas de integración crean incidentes con `cerrado_en` en el pasado, ejecutan una pasada y comprueban, por plazo, las filas restantes en cada tabla. Para el fallo parcial se usa un participante doble que falla una vez. Para la restauración, se reinsertan datos vencidos y se ejecuta otra pasada.

## Risks / Trade-offs

- [El expediente se bloquea por fotos que el proveedor no consigue borrar] → Se reintenta sin límite con espera de hasta 6 h y el log registra `FotosPendientesError`. El incidente sigue cerrado y sin contenido visible; es preferible a dejar objetos huérfanos en el proveedor.
- [Una restauración reintroduce datos vencidos hasta la siguiente pasada (hasta 1 h)] → Pasada al arrancar. Límite declarado en EQ-17, porque los backups de Neon y Render no se controlan.
- [Anular columnas de `envios_incidente` afecta a los tipos de las lecturas existentes] → Se cambian los tipos y se compila. Las lecturas solo reciben NULL para incidentes vaciados, que siempre están cerrados.
- [Borrar eventos de 7 días impide que un consumidor nuevo procese el histórico] → Declarado en la spec. Un consumidor nuevo se despliega con su propia carga inicial si la necesita.
- [El volumen real del piloto no ejercita los plazos antes de la entrega] → Pruebas de integración con reloj inyectado. La prueba manual usa una copia de `ayni_safe_dev` con `cerrado_en` retrocedido, nunca la base real.
- [El vaciado de descartes conserva `autor_usuario_id` hasta los 12 meses] → Se decide así para no romper el historial del autor (D5). No es contenido del reporte, y el expediente lo elimina. Un invitado pierde el acceso al vaciarse la huella del código; lo recoge el delta de seguimiento.

## Migration Plan

1. Migración `20261207100000_conservacion`:
   - crea `tareas_conservacion`;
   - en `envios_incidente`, hace anulables las columnas, añade `contenido_eliminado_en` y su CHECK y relaja los de modalidad;
   - quita la clave `accesos_evaluacion → evaluaciones_incidente`;
   - crea índices parciales sobre `incidentes (cerrado_en) WHERE cerrado_en IS NOT NULL` y sobre las fechas de auditoría si EXPLAIN lo justifica.
2. Aplicar con `npm run db:migrar` en `ayni_safe_dev` y `ayni_safe_test` antes de la prueba manual, y en Neon al desplegar.
3. En el primer arranque, la pasada procesa los incidentes ya vencidos. En el piloto ninguno supera 30 días desde su cierre, así que no se espera borrado inmediato.
4. **Reversión:** desactivar la programación (variable `CONSERVACION_DESHABILITADA=1`, leída en `main.ts`) detiene los borrados sin revertir la migración. Los datos ya eliminados no se recuperan: es el comportamiento pedido.
