# Proposal

## Why

El diagnóstico de consolidación (`docs/revision-consolidacion.md`, riesgo R4) encontró que RF11 no está implementado ni especificado:
- el operador ve la categoría que eligió el ciudadano, pero no puede corregirla;
- si la categoría es errónea, la prioridad propuesta y el enrutamiento también lo son;
- P6 no lo declaró fuera de alcance y la guía UI lo sigue listando como pendiente.

El responsable decidió el 29/11/2026 (documento 11 §2, documento 09 paso 8, RF11 y RF40):
- solo corrige el responsable asignado de la institución principal, con motivo;
- la corrección recalcula destinatarios y permisos;
- una sede que pierde la competencia conserva su historial restringido, pero pierde el acceso operativo;
- se avisa a las nuevas sedes participantes;
- una prioridad ya revisada no se sobrescribe; una propuesta se recalcula;
- se conservan los datos originales del envío.

Es el cambio 4 del plan de consolidación (prioridad A).

## What Changes

- **API (Operaciones): `POST /operador/incidentes/{id}/categoria`.** El responsable activo de la principal de un incidente abierto y no vinculado corrige la categoría con motivo. En una sola transacción:
  - recalcula los destinatarios con la matriz vigente y la condición médica vigente;
  - incorpora las sedes elegibles nuevas, cambia papeles y retira la competencia de las sedes que ya no corresponden, sin borrar filas;
  - libera la asignación de una institución o sede que pierde la competencia;
  - recalcula los faltantes y la revisión médica pendiente;
  - recalcula la prioridad solo si su origen es `propuesta`;
  - actualiza la categoría de una publicación vigente;
  - registra el historial (anterior, nueva, actor, instante y motivo) y la auditoría del enrutamiento;
  - publica `EnrutamientoResuelto` con origen `reclasificacion`, que avisa solo a los operadores de las sedes recién incorporadas.
- **Participaciones sin competencia.** Se marcan con el instante y la causa del retiro. Dejan de dar acceso a la bandeja, al resumen, a la atención, a las fotos, a la evaluación y al teléfono, y dejan de recibir avisos. Su historial y sus actuaciones se conservan.
- **Categoría vigente.** La bandeja, el resumen, el mapa operativo, la publicación, los avisos y el seguimiento ciudadano muestran la categoría corregida. El envío original no cambia.
- **Panel web.** Acción «Corregir categoría» en el control del caso, con diálogo (categoría y motivo), visible solo para el responsable de la principal. El historial muestra la corrección.

**Fuera de alcance:**
- que el ciudadano cambie la categoría después de enviar;
- corregir la categoría de un incidente cerrado o vinculado como duplicado;
- abrir la evaluación rápida cuando la corrección pasa a una categoría con evaluación: la condición queda desconocida y la revisión médica pendiente, según la regla vigente;
- una vista de solo lectura para la sede que perdió la competencia: su historial queda conservado y restringido, sin acceso desde el panel;
- administrar el catálogo de categorías (cambio 11).

## Capabilities

### New Capabilities

- `operaciones/correccion-categoria`: corrección auditada de la categoría por el responsable de la principal, con recálculo de destinatarios, permisos, prioridad y avisos.

### Modified Capabilities

- `operaciones/enrutamiento`: una participación puede quedar sin competencia; las lecturas solo consideran las vigentes y la auditoría admite el origen `reclasificacion`.
- `operaciones/prioridad`: la propuesta se recalcula al corregir la categoría si no fue revisada.
- `web/bandeja-incidentes`: acción «Corregir categoría» en el control del caso.

## Impact

- **API:**
  - Operaciones: caso de uso en el enrutamiento, autorización en la atención, ruta y migración aditiva (`retirada_en` y `causa_retiro` en `participaciones_incidente`; CHECK de `historial_incidente.accion`, `participaciones_incidente.origen` y `cambios_enrutamiento.origen`; `version_evaluacion` opcional);
  - Reportes: contrato de categoría activa;
  - Composición: categoría vigente para avisos y seguimiento;
  - `openapi.yaml` y pruebas Jest de unidad, integración y contrato.
- **Web:** `api/cliente.ts`, `paginas/incidentes/Atencion.tsx`, el historial y pruebas Vitest.
- **App:** sin cambios; el seguimiento muestra la categoría que entrega la API.
- **Privacidad:** la sede que pierde la competencia deja de ver datos del caso en el mismo instante. Los avisos no incluyen el motivo ni datos sanitarios.
