# Design

## Context

El motivo está en `proposal.md` y los requisitos, en las specs delta. Puntos de partida observados en el código:

- **Dónde vive la categoría.** El original está en Reportes (`envios_incidente.categoria_id`) y no debe cambiar. Operaciones ya guarda una copia en `enrutamientos_incidente.categoria_id`, y la bandeja, el resumen, el mapa operativo y el panel filtran el ámbito con esa copia (`prisma-enrutamientos.adapter.ts`, `prisma-panel.adapter.ts:47`).
- **Lecturas que usan el original.** La publicación (`publicacion.ts`, por la fachada de Reportes), los avisos (`composicion.ts`, `datos`) y el seguimiento ciudadano (`opcionesSeguimiento`).
- **Precedente de recálculo.** `ServicioEnrutamiento.aplicarCondicionMedica` (P5.1) recalcula destinatarios en una transacción, audita en `cambios_enrutamiento`, llama a `alCambiarPrincipal` (asignación automática) y publica `EnrutamientoResuelto`. Solo incorpora o eleva; nunca retira.
- **Avisos.** `GeneradorAvisos.enrutamiento` avisa a los operadores de las sedes participantes con clave única por usuario e incidente: las sedes que ya participaban no reciben otro aviso.
- **Participaciones.** «Nunca se borran» (schema). Todas las lecturas de acceso pasan por `participaciones_incidente`: bandeja, `participacionDe` (resumen, atención, fotos, evaluación y teléfono), `participantes` (avisos), `principales` (seguimiento), el panel y la atención (`papel`, `sedesParticipantes`, `principalUnica`).
- **Orden de bloqueo vigente.** Evaluación → enrutamiento → incidente (P5.1 y asignación automática).

## Goals / Non-Goals

**Goals:**
- Una sola transacción que corrige la categoría y deja coherentes destinatarios, faltantes, asignaciones, prioridad, publicación, historial y auditoría.
- Que la pérdida de competencia surta efecto en todas las lecturas de acceso sin tocar cada consumidor.
- Conservar el envío original y todo el historial.

**Non-Goals:**
- Cambiar la categoría de la evaluación rápida de Reportes.
- Una vista del caso para la sede que perdió la competencia (su historial restringido se resuelve en la decisión 12).
- Volver a enviar alertas preventivas ciudadanas ya enviadas.

## Decisions

1. **Caso de uso en `ServicioEnrutamiento.reclasificar`.** Operaciones es el único que escribe enrutamientos y participaciones. La autorización del responsable de la principal la aporta `ServicioAtencion` mediante un método nuevo, `autorizarResponsablePrincipal(tx, p, operadorId)`, que reutiliza `autorizarPrincipal` sin comparar el estado esperado. Orden de bloqueo: condición médica (evaluación), enrutamiento e incidente, el mismo de P5.1.
2. **Validación.** Cuerpo con exactamente `categoriaId` y `motivo` (10 a 500 caracteres, como la prioridad). La categoría MUST existir en el catálogo activo de Reportes (contrato `categoriaActiva(id)`) y tener regla en la matriz. Igual a la vigente: 409 `CATEGORIA_SIN_CAMBIO`. Sin enrutamiento todavía: 409 `ENRUTAMIENTO_EN_PROCESO`.
3. **Recálculo de destinatarios.** Con la categoría nueva y la condición médica vigente (la de la evaluación bloqueada o, sin evaluación, desconocida) se resuelve el objetivo de la matriz. Para cada institución objetivo:
   - con distrito, las sedes elegibles para la categoría nueva participan: las que ya participaban conservan su fila y adoptan el papel nuevo; las que faltaban se incorporan con origen `reclasificacion`;
   - las participaciones por regla de esa institución que no son elegibles quedan sin competencia;
   - las participaciones por designación se conservan mientras su institución siga en el objetivo: son una excepción administrativa del caso;
   - sin sedes ni designación, la institución es faltante `sin_sede_elegible`; sin distrito, `sin_distrito`.

   Las instituciones que salen del objetivo quedan sin competencia en todas sus sedes. **Alternativa descartada:** la lógica solo positiva de P5.1. No sirve: corregir Incendio a Robo debe quitar a Bomberos.
4. **Pérdida de competencia sin borrar.** Columnas `retirada_en` y `causa_retiro` (`reclasificacion`) en `participaciones_incidente`. Todas las lecturas de acceso filtran `retirada_en IS NULL`. Si una sede retirada vuelve a ser elegible en una corrección posterior, su fila se reactiva (se limpia el retiro y se actualizan papel y origen) en lugar de insertarse otra, por la unicidad `(incidente, sede)`.
5. **Asignaciones.** Se libera la asignación activa cuya sede queda sin participación vigente. Se registra `liberar` con el actor operador que corrigió y el motivo «Pérdida de competencia por corrección de categoría». El responsable de una institución que pasa de principal a apoyo conserva su asignación como apoyo (regla del cambio de principal). Después se llama a `alCambiarPrincipal` para la asignación automática de la nueva principal.
6. **Prioridad.** Si `prioridad_origen` es `revisada`, no se toca. En otro caso se fija la propuesta de la categoría nueva (o `SIN_EVALUAR` si la configuración no es válida) con su versión.
7. **Publicación.** Si hay una publicación vigente, su instantánea toma la categoría nueva en la misma transacción. Publicar después usa la categoría vigente de Operaciones, no la original.
8. **Historial y auditoría.**
   - `historial_incidente`: acción `categoria`, valor anterior y nuevo (identificadores de categoría, que el panel traduce), actor, institución, motivo e instante.
   - `cambios_enrutamiento`: origen `reclasificacion`, `version_evaluacion` nula, antes y después.
   - `EnrutamientoResuelto` con origen `reclasificacion`: el generador de avisos ya avisa solo a quienes no tenían aviso del caso. Las participaciones con origen `reclasificacion` usan el texto de incorporación.
9. **Categoría vigente fuera de Operaciones.** `ServicioEnrutamiento.categorias(ids)` devuelve la categoría vigente por incidente. La composición la usa para sustituir la del original en los avisos y el seguimiento ciudadano. Consultas no consulta tablas de Operaciones.
10. **Respuesta HTTP.** 200 con `{ categoria, prioridad, prioridadOrigen, conservaAcceso }`. `conservaAcceso` es falso si la sede del operador perdió la competencia; el panel entonces vuelve a la bandeja con un aviso. Errores: 400 de validación, 403 `NO_PRINCIPAL` o `ASIGNACION_REQUERIDA`, 404 si no participa, 409 `INCIDENTE_CERRADO`, `INCIDENTE_VINCULADO`, `CATEGORIA_SIN_CAMBIO` o `ENRUTAMIENTO_EN_PROCESO`.
11. **Web.** Acción `corregir_categoria` en `accionesPermitidas` (responsable de la principal, abierto, no vinculado). Diálogo con el patrón de `DialogoPrioridad`: categoría vigente, selector de categorías activas (excluida la vigente), motivo y una sola solicitud. Sin estilos nuevos.
12. **Historial restringido de la sede retirada.** La sección Historial del panel (`GET /panel/historial`) conserva para la sede retirada solo las entradas de su institución registradas hasta el retiro. No ve las acciones posteriores ni las de otras instituciones, y el resumen del caso responde 404. Es la lectura del documento 09, paso 8: «conservar historial restringido, pero no acceso operativo».

## Risks / Trade-offs

- **[Riesgo] Una lectura de acceso olvida el filtro de retiro.** → Prueba de integración que, tras la corrección, comprueba con la sede retirada la bandeja, el resumen, las fotos, la evaluación, el teléfono, el mapa operativo, el panel y los avisos.
- **[Riesgo] Corrección concurrente con una aclaración médica.** → Mismo orden de bloqueo que P5.1; la segunda transacción ve el resultado de la primera.
- **[Compromiso] La evaluación rápida sigue la categoría original.** Si se corrige a Accidente de tránsito sin evaluación, la condición queda desconocida: PNP principal y revisión médica pendiente, como dicta la regla. Precisarla queda fuera de alcance.
- **[Compromiso] El operador que corrige puede perder el acceso.** Es la regla: la sede que pierde la competencia pierde el acceso operativo. La respuesta lo indica y la acción queda en el historial.

## Migration Plan

Migración aditiva `20261204100000_correccion_categoria`: columnas nuevas nulas, CHECK ampliados y `version_evaluacion` opcional con CHECK `origen = 'condicion_medica'` ⇒ no nula. Se aplica con `npx prisma migrate deploy` y, en desarrollo, sobre `ayni_safe_dev` antes de la prueba manual. Para volver atrás se revierte el código: sin correcciones, las columnas quedan nulas.
