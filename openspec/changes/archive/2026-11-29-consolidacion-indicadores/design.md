# Design

## Context

Ver `proposal.md` (Why). Estado actual relevante:

- **Patrón del panel.** El Inicio y el Historial (P8) viven en Consultas (`aplicacion/panel.use-case.ts`, `presentacion/panel.routes.ts`). Leen las tablas de Operaciones con `PrismaPanelAdapter` (`operaciones/infraestructura/prisma-panel.adapter.ts`), que `composicion.ts` conecta a un puerto de Consultas. El ámbito del operador se resuelve con `identidad.consultarAmbitoOperador` y se filtra con el mismo predicado `AMBITO` de la bandeja: participación vigente de la sede y competencia por distrito y categoría, o designación.
- **Datos disponibles en Operaciones.** `incidentes` (`registrado_en`, `estado`, `resultado`, `cerrado_en`, `principal_id` del duplicado vinculado), `enrutamientos_incidente` (`categoria_id` vigente tras la corrección del cambio 4, `distrito_id` nulo si está pendiente) y `asignaciones_incidente` (`institucion`, `asignada_en`). La ocurrencia declarada está en Reportes y no se usa (D2).
- **Nombres.** Las categorías se nombran con `reportes.categorias.listar()` y los distritos con `distritosPiloto()`, como en el Historial.
- **Precedente del umbral.** Los casos reservados del mapa público se cuentan solo con cinco o más por grupo (documento 11 §5).

## Goals / Non-Goals

**Goals:**
- Una sola consulta agregada por petición, sin traer filas individuales a la aplicación.
- La regla de ocultación como función pura de dominio, probada sin BD.
- Ninguna cifra cruda sale del caso de uso sin pasar por la ocultación.

**Non-Goals:**
- Caché, vistas materializadas o proyecciones por eventos: el piloto tiene cientos de incidentes; el coste se mide en la fase de calidad (informe de BD y caché) antes de optimizar.
- Un módulo nuevo: los indicadores son una vista de Consultas (documento de diseño interno, `ConsultarIndicadores`).

## Decisions

### D1. Consultas compone; Operaciones ofrece una lectura agregada
Se añade `indicadores(ambito | null, desde, hasta)` a `PrismaPanelAdapter`. Devuelve conteos crudos por dimensión, cerrados por resultado y la lista de pares (minutos hasta la asignación) resumida en `count` y `avg`. Consultas la recibe por un puerto declarado en su caso de uso.
- **Por qué:** sigue el patrón vigente del panel y no hace que Consultas lea tablas ajenas: `arquitectura:verificar` sigue en 0.
- **Alternativa descartada:** proyección propia de Consultas alimentada por el Outbox. Es la forma que prevé el C4 («proyecciones con posible demora»), pero exige migración, consumidor y reproceso histórico. No cabe en el plazo y no hace falta con el volumen del piloto. Queda como evolución si la medida de carga lo justifica.

### D2. Fecha de referencia: el registro, en hora de Lima
Día de la semana y franja se calculan con `registrado_en AT TIME ZONE 'America/Lima'` en SQL. El periodo filtra `registrado_en >= ahora − N días`.
- **Por qué:** `registrado_en` está en Operaciones y no depende de lo que declare el informante. La ocurrencia declarada vive en Reportes y llevarla requeriría otra fachada; además puede faltar o ser imprecisa.
- **Zona fija:** Perú no aplica horario de verano, pero se usa el nombre de zona y no `-05:00` para no depender de esa suposición.

### D3. Cohorte por registro para cerrados y tiempo hasta la asignación
Atendidos y descartados son los incidentes **registrados en el periodo** que están cerrados con cada resultado. El tiempo hasta la asignación promedia los incidentes registrados en el periodo que tienen asignación.
- **Por qué:** todas las cifras de la pantalla describen el mismo conjunto de incidentes, y el umbral se aplica sobre ese conjunto.
- **Diferencia con el Inicio:** el Inicio cuenta los cerrados en los últimos 7 días por `cerrado_en`. Son preguntas distintas («qué se cerró esta semana» frente a «cómo terminaron los casos del periodo»). La web rotula la cifra de Indicadores como «De los incidentes del periodo» para que no se confundan.

### D4. Ámbito y primera asignación por rol
- **Operador:** incidentes con participación vigente de su sede (`AMBITO`), sin duplicados vinculados (`principal_id IS NULL`). La primera asignación es la de su institución (`min(asignada_en) WHERE institucion = <la de la sede>`): mide la respuesta de su institución, no la de otra.
- **Administrador:** todos los incidentes con `principal_id IS NULL`; primera asignación de cualquier institución, como en el Inicio.
- Se usa `DISTINCT` por incidente, porque una sede con dos participaciones no debe contar dos veces el mismo incidente.

### D5. Ocultación en el dominio de Consultas
`dominio/indicadores.ts` recibe los conteos crudos y devuelve celdas `{ valor: number } | { oculto: true }`:
1. Cada cifra entre 1 y 4 se oculta. El cero se muestra.
2. **Supresión secundaria por dimensión:** si el total es visible y en una dimensión queda exactamente un grupo oculto, se oculta también el grupo visible de menor valor (en empate, el primero por orden de presentación).
3. El total, atendidos y descartados siguen la regla 1. El tiempo hasta la asignación es `null` si hay menos de cinco incidentes asignados.

- **Por qué en el dominio:** es una regla de privacidad del negocio, probada con casos límite (4, 5, uno o dos ocultos, empates) sin BD.
- **Alternativa descartada:** sumar los grupos pequeños en «Otros». Si esa suma también es menor que cinco, el problema reaparece y además mezcla categorías distintas.
- **Límite conocido:** la ocultación es por dimensión. Comparar periodos (7 frente a 30 días) puede acotar un valor oculto. Se acepta: las cifras son conteos de incidentes, no de personas, y el umbral replica el criterio ya aprobado del documento 11 §5.

### D6. Orden y nombres de los grupos
- Distrito y categoría: por valor descendente y luego por nombre; «Sin distrito resuelto» al final.
- Día de la semana: lunes a domingo. Franja: 00–06, 06–12, 12–18, 18–24.
- Solo se listan los grupos con al menos un incidente.
- Un identificador sin nombre conocido (por ejemplo, una categoría desactivada en el futuro) se muestra con su id, nunca se descarta del conteo.

### D7. Contrato HTTP
`GET /panel/indicadores?periodo=7|30|90`, en el router del panel con su middleware `institucional`, `Cache-Control: no-store` y los mismos errores (401, 403, 403 `SIN_AMBITO`, 422, 503). Respuesta:

```json
{
  "rol": "operador",
  "ambito": "sede",
  "periodo": { "dias": 30, "desde": "…", "hasta": "…" },
  "total": { "valor": 42 },
  "cerrados": { "ATENDIDO": { "valor": 12 }, "DESCARTADO": { "oculto": true } },
  "minutosHastaAsignacion": 18.4,
  "porDistrito": [{ "id": "…", "nombre": "Ayacucho", "valor": 20 }, { "id": "…", "nombre": "Carmen Alto", "oculto": true }],
  "porCategoria": [], "porDiaSemana": [], "porFranja": []
}
```

### D8. Web: página propia con los componentes del panel
`paginas/indicadores/IndicadoresPanel.tsx`, montada desde `Panel.tsx` como el Historial. Usa `Metrica`, que hoy es local de `InicioPanel.tsx` y se extrae sin cambios a `componentes/Metrica.tsx` para que ambas páginas la compartan, además de `Mensaje`, `Boton`, `CampoSeleccion` para el periodo (como los filtros del Historial: `GrupoOpciones` es «sin preselección» y el periodo tiene 30 días por defecto) y la lista clave-valor `.kv` del resumen del incidente para cada dimensión. Se probó primero `.table-wrap`: su ancho mínimo de 44rem (pensado para la bandeja) dejaba la columna de cifras fuera de la vista a 390 px, y el nombre del grupo en `<th scope="row">` heredaba el estilo de encabezado. El responsable eligió `.kv` el 29/11/2026: se apila en pantallas estrechas y no amplía el sistema visual. Sin librería de gráficos: la referencia de `Proyecto_incidencias_400par` (Dashboard) solo usa tarjetas de métricas, y AGENTS.md prohíbe mejoras gráficas durante la integración.

## Risks / Trade-offs

- [La consulta en línea crece con el periodo de 90 días] → Índice existente `enrutamientos_pendientes_fifo (registrado_en, incidente_id)`; se registra el EXPLAIN en el informe de BD y caché de la fase de calidad y, si hiciera falta, un índice por `incidentes.registrado_en` en ese cambio.
- [Comparar periodos acota valores ocultos] → Aceptado en D5; se declara en la evidencia.
- [Con datos de prueba escasos casi todo aparece oculto] → Es el comportamiento correcto. La prueba manual usa un conjunto sembrado con más de cinco incidentes por grupo, sin presentarlo como dato real.
- [Diferencia de criterio con «Cerrados 7 días» del Inicio] → Rótulo explícito (D3).

## Migration Plan

Sin migraciones de BD. Despliegue normal de API y web. La sección se habilita al publicar el cambio en `paneles.ts`; para revertir, basta marcarla de nuevo no disponible.
