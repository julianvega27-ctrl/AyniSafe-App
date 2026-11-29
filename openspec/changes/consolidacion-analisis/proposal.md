# Proposal

## Why

El diagnóstico de consolidación (`docs/revision-consolidacion.md`, riesgo R2 y desviación D6) encontró dos huecos relacionados:
- ADR-001 declara seis módulos (Identidad, Reportes, **Análisis**, Operaciones, Alertas y Consultas), pero el backend solo tiene cinco. No hay ADR que retire Análisis;
- RF13 y HU09 piden sugerir posibles duplicados y P6 los excluyó «(Análisis)». Hoy el operador solo puede vincular si ya conoce la referencia del otro caso.

El responsable decidió el 29/11/2026 (decisión 3, documento 11 §4 y RF13):
- posible duplicado: **misma categoría, 300 m o menos y 2 h o menos** entre ocurrencias;
- son parámetros configurables y auditados;
- la sugerencia no vincula por sí sola: el operador confirma con la vinculación existente (RF15).

Es el cambio 5 del plan de consolidación (prioridad A).

## What Changes

- **Nuevo módulo `analisis` en la API** con dominio, aplicación, puertos, infraestructura y presentación propios. Solo lee y escribe sus tablas y conoce los demás módulos por sus fachadas.
- **Parámetros versionados.** Una tabla propia guarda la versión vigente de los parámetros de duplicados (misma categoría, distancia máxima y ventana máxima), con valores iniciales 300 m y 120 min. Cada sugerencia registra la versión con que se generó. La edición desde el panel corresponde al cambio 11 (RF24).
- **Consumidor del Outbox `analisis.duplicados`.**
  - Con `EnrutamientoResuelto` (registro, reclasificación, designación y condición médica), toma una instantánea propia del incidente (categoría vigente, ubicación y ocurrencia) y busca candidatos abiertos y no vinculados que cumplan los parámetros. Crea una sugerencia por par, sin repetir pares.
  - Con `HechoIncidente`, la vinculación confirma la sugerencia del par; el cierre y la vinculación dejan obsoletas las demás sugerencias pendientes del incidente afectado.
  - La reclasificación deja obsoletas las sugerencias que ya no cumplen los parámetros.
- **API del operador:**
  - `GET /operador/incidentes/{id}/posibles-duplicados`: sugerencias pendientes del incidente cuyo otro incidente también ve la sede del operador. Devuelve referencia, categoría, distrito, estado, registro, distancia y diferencia de tiempo. No devuelve coordenadas, descripción, autor, teléfono, fotos ni evaluación.
  - `POST /operador/incidentes/{id}/posibles-duplicados/{sugerenciaId}/descartar`: el responsable de la principal descarta la sugerencia con motivo. Queda auditada y no cambia el incidente.
- **Panel web.** Bloque «Posibles duplicados» en el resumen del incidente. Cada sugerencia enlaza al otro caso y, para el responsable de la principal, ofrece «Vincular a este caso» (abre el diálogo de vinculación existente con la referencia completada) y «No es el mismo hecho».

**Fuera de alcance:**
- vincular automáticamente;
- editar los parámetros desde el panel (cambio 11);
- sugerencias en la app móvil o para el ciudadano;
- recalcular sugerencias históricas al cambiar los parámetros: solo aplican a las evaluaciones nuevas;
- un indicador de posibles duplicados en la fila de la bandeja.

## Capabilities

### New Capabilities

- `analisis/sugerencia-duplicados`: detección asíncrona de posibles duplicados por categoría, distancia y ventana configurables; consulta y descarte auditado por el operador competente.

### Modified Capabilities

- `web/bandeja-incidentes`: bloque «Posibles duplicados» en el resumen del incidente, con acceso a la vinculación existente y al descarte.

## Impact

- **API:**
  - nuevo `src/modules/analisis` y su registro en `composicion.ts` y `main.ts` (consumidor del procesador de entregas);
  - migración aditiva: `parametros_duplicados`, `hechos_analisis` (instantánea propia) y `sugerencias_duplicado`;
  - puertos hacia Operaciones (categoría vigente, estado, vinculación, visibilidad por sede y responsable) y Reportes (ubicación y ocurrencia del envío), conectados en la composición;
  - `openapi.yaml` y pruebas Jest de dominio, consumidor, integración con PostgreSQL y contrato.
- **Arquitectura:** el backend pasa a los seis módulos de ADR-001; `arquitectura:verificar` debe seguir en 0 infracciones.
- **Web:** `api/cliente.ts`, `paginas/incidentes/Atencion.tsx` y pruebas Vitest.
- **App:** sin cambios.
- **Privacidad:** la sugerencia solo se muestra si la sede del operador ve ambos incidentes y no expone datos de otros informantes (RF15, documento 11 §1). Las coordenadas de la instantánea no salen del módulo.
