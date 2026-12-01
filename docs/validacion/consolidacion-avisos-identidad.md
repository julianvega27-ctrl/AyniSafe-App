# Consolidación 12: avisos de Identidad y auditoría de organización

- **Cambio OpenSpec:** `openspec/changes/consolidacion-avisos-identidad`.
- **Fecha:** 01/12/2026.
- **Cubre:** RF34 (pendiente C5 de P8: aviso al administrador por tareas de reasignación) y RF17 (auditoría de organización).
- **Estado:** implementado, verificado con pruebas automáticas y con la prueba manual aprobada por el responsable el 01/12/2026.

## Decisiones

Del diseño del cambio (`design.md`), sin decisión nueva del responsable:

- **Eventos (D1):** Identidad publica `OperadorSuspendido` y `SedeDeshabilitada` en la misma transacción del cambio. Solo los publica si el estado cambia de verdad: de activo o pendiente a suspendido, y de habilitada a no habilitada.
- **Avisos (D2):**
  - el consumidor `alertas.avisos` recalcula al procesar qué asignaciones **siguen** necesitando reasignación;
  - crea un aviso `ADMIN_REASIGNACION` por administrador activo y asignación, con la clave `reasig:<asignación>`;
  - si el operador se reactiva antes de procesar, no hay aviso.
- **Auditoría (D3, D4):**
  - **tabla:** `historial_organizacion` en Identidad, sin claves foráneas;
  - **contenido:** guarda la acción, el actor y los **nombres** de los campos cambiados, nunca sus valores;
  - **consulta:** solo el administrador, con periodo de 7 días por defecto (máximo 31) y paginación de 50.
- **Conservación (D6):** las entradas se borran a los 12 meses (documento 11 §7).
- **Sin motivo:** las rutas de organización de P3 no lo piden y siguen sin pedirlo. **Queda como pregunta abierta para el responsable.**

## Implementado

- **BD:** migración `20261208100000_historial_organizacion`, con la tabla, el CHECK de las 11 acciones y el índice `(creado_en DESC, id DESC)`. Aplicada en `ayni_safe_dev` y `ayni_safe_test`.
- **Identidad:**
  - `dominio/auditoria-organizacion.ts`: acciones, campos cambiados, filtro del historial y vista con lista cerrada de campos;
  - `PrismaOrganizacionAdapter`: auditoría y eventos dentro de cada transacción, actor en cada mutación y consulta `historial`;
  - los casos de uso de alta de sede, operador adicional y reenvío registran su entrada con `tx.auditar`;
  - ruta `GET /administrador/organizacion/historial`, con 422 para un filtro inválido;
  - `purgaAuditoriaIdentidad` incluye la tabla nueva.
- **Operaciones:** `ServicioAtencion.porReasignar()` reutiliza la misma regla que `requiereReasignacion`.
- **Alertas:** el generador consume los dos eventos nuevos mediante el puerto opcional `asignacionesPorReasignar`.
- **Composición:** `alertasDe` recibe `atencion` (en `main.ts` y en el arnés), e Identidad recibe el publicador del Outbox.
- **Contrato:** `openapi.yaml` 0.17.0, con la ruta y los esquemas `HistorialOrganizacion` y `EntradaHistorialOrganizacion`.
- **Web:** `HistorialOrganizacion.tsx`, la sección «Cambios de organización», solo para el administrador. Reutiliza `Campo`, `Boton`, `Mensaje`, `FalloDeConexion` y la línea de tiempo existentes, sin estilos nuevos. El aviso de alcance ya no declara la auditoría pendiente.
- **App móvil:** sin cambios, porque no tiene perfil de administrador.

## Pruebas nuevas o modificadas

- **API, unidad:**
  - `avisos-reasignacion.test.ts`: suscripción a los eventos, un aviso por administrador y asignación, filtro por operador y por sede, sin duplicados, sin aviso si no hay tareas, administradores ni puerto, y texto sin nombres;
  - `organizacion.test.ts`: auditoría en la transacción, campos sin valores, filtro (periodo, cursor y parámetros) y paginación del caso de uso.
- **API, integración (PostgreSQL), `avisos-identidad.test.ts`:**
  - un 409 no deja evento ni auditoría;
  - repetir una suspensión o una deshabilitación no publica otro evento;
  - `SedeDeshabilitada` lleva su causa;
  - suspender al responsable avisa a cada administrador activo y no al suspendido;
  - deshabilitar la sede y reentregar no duplican los avisos;
  - la campana del administrador sale sin `incidenteId`;
  - reactivar antes de procesar no crea aviso;
  - las 9 acciones quedan auditadas con su actor y una alta rechazada no deja entrada;
  - la consulta no muestra correos ni teléfonos, y la paginación con cursor no repite ni omite;
  - 403 para el operador, 401 sin sesión, 422 por periodo y 405;
  - la purga a los 12 meses.
- **API, ajustes:** `contrato.test.ts` (estados 200, 401, 403, 422, 500 y 503 de la ruta nueva), `alcance.test.ts` (lista cerrada de rutas), `esquema.test.ts` (tabla nueva) y `arnes.ts` (limpieza y publicador).
- **Web, `panel.test.tsx`:**
  - el operador no ve la sección;
  - el administrador ve las entradas, los campos y la paginación;
  - estados de vacío, periodo inválido y fallo con reintento.

## Verificación ejecutada

| Comprobación | Resultado |
|---|---|
| `npm run typecheck` y `npm run test:tipos` (API) | Sin errores |
| `npm run arquitectura:verificar` | 201 archivos, 0 infracciones |
| `npm run contrato:validar` | Contrato válido (OpenAPI 3.1.0) |
| `avisos-identidad.test.ts` | 9/9 |
| `contrato.test.ts` y `alcance.test.ts` | 25/25 |
| Web: `npm run lint` y `tsc` | Sin errores |
| Web: `vitest run` (desde `D:\`) | 266/267. Falla `publicacion.test.tsx` por tiempo bajo carga; ejecutada sola, pasa 7/7 dos veces. No la toca este cambio |

## Suite completa de la API

`npm run test:cobertura` el 01/12/2026: **111 suites, 1760 pruebas, todas pasan.** Cobertura global: 90,36 % de sentencias y líneas, 90,79 % de ramas y 93 % de funciones.

## Límites declarados

- **Volumen de tareas:** `porReasignar` lee como máximo `LIMITE_ASIGNACIONES` (200) asignaciones activas, igual que la tarjeta «Responsables activos». Basta para el piloto.
- **Push:** los avisos del administrador existen en la campana; el push depende del cambio 13.
- **Administradores nuevos:** quien se activa después del evento no recibe el aviso de una tarea antigua, pero la ve en Inicio.
- **Instituciones:** desactivar una institución no publica evento, porque exige que no tenga sedes habilitadas.
- **Datos anteriores:** los cambios de organización previos a la migración no tienen auditoría.

## Prueba manual

Sobre `ayni_safe_dev`, con la migración aplicada (`npm run db:migrar`) y la API y la web locales:

1. Con una sede PNP habilitada con dos operadores activos, el primero asume un caso abierto.
2. El administrador suspende a ese operador desde «Operadores».
3. En segundos, la campana del administrador muestra «Reasignación pendiente» con la referencia y la categoría. Al abrirla, se llega a Inicio, donde el caso aparece en «Responsables activos».
4. Deshabilitar la sede no crea un segundo aviso del mismo caso.
5. En Historial, la sección «Cambios de organización» lista la suspensión y la deshabilitación con el nombre del administrador y sin correos.
6. Como operador, Historial no muestra esa sección.

### Resultado (01/12/2026)

El responsable revisó y aceptó la prueba manual.

## No verificado

- Push real de estos avisos (cambio 13).
- Lectores de pantalla en la sección nueva: solo se verificó por roles y etiquetas en Vitest.
