# Proposal

## Why

Desde P6 y P7 el incidente cambia de estado, se asigna, se cierra y se publica, pero nadie recibe aviso:
- la campana del panel está «Aún no disponible»;
- la app no tiene Avisos ni Alertas;
- el Inicio del operador y el Historial siguen pendientes.

RF18, RF19, RF34 y RF50 (documento 11 §3 y §6) exigen:
- avisos persistentes por usuario, recuperables tras reinicio y sin duplicados (EQ-07, EQ-10, EQ-14);
- alertas preventivas por distrito y cercanía (EQ-18);
- el resumen y el historial del panel dentro del ámbito de cada rol.

Es la fila P8 del plan de integración.

## What Changes

Ordenado por prioridad de entrega. El grupo A es el núcleo obligatorio; B y C se implementan si alcanza el tiempo y, si no, quedan como pendientes explícitos en la evidencia.

Decisiones del responsable (28/11/2026), registradas antes de implementar en el documento 11 §6 («Precisiones de P8»), el documento 09 (paso 4) y RF18/RF19/RF34/RF50:
- FCM solo si se valida;
- avisos y alertas solo con cuenta;
- ubicación compartida de forma expresa durante 24 h;
- contenido sin datos privados;
- el administrador recibe avisos solo de designaciones pendientes y tareas de reasignación;
- Inicio del administrador con el tiempo promedio hasta la asignación;
- historial basado en `historial_incidente`.

**Grupo A — avisos recuperables (núcleo).**
- **Hechos del caso como eventos.** Cada entrada del historial del incidente publica, en la misma transacción, un evento `HechoIncidente` en el Outbox existente (ADR-004). La carga lleva solo acción, institución e identificadores, nunca el motivo. El enrutamiento ya publica `EnrutamientoResuelto`.
- **Módulo Alertas** (ADR-001 y ADR-010), con el consumidor `alertas.avisos`, que crea un aviso por usuario y hecho:
  - **clave única** `(usuario, clave)`: repetir la entrega no duplica (EQ-07, EQ-10);
  - **reinicio:** sobrevive gracias a las entregas persistidas (EQ-14).
- **Destinatarios del grupo A.**
  - **Autor con cuenta:** cambios de estado, cierre con resultado y vinculación como duplicado.
  - **Operador:** caso nuevo enrutado a su sede, incorporación de su institución, asignación automática o reasignación a su nombre, y liberación o reasignación de su caso.
  - **Administrador:** designación pendiente.
- **Lectura por usuario.** `GET /avisos`, `GET /avisos/contador`, `POST /avisos/{id}/lectura` y `POST /avisos/lectura`. Leer no cambia la lectura de otro usuario. Los avisos vencen a los 90 días: la API deja de servirlos y una limpieza los borra.
- **Contenido** construido solo con plantillas: referencia pública, categoría, distrito y etiqueta de estado. Nunca descripción, teléfono, código, datos sanitarios, nombres de operadores ni coordenadas.
- **Panel:** la campana del origen con contador de no leídos, sondeo cada 30 s con la pestaña visible y al recuperar el foco, lista, marcar como leído y abrir el caso.
- **App:** pantalla «Avisos» desde el Drawer, con contador. Se consulta al abrir la app, al volver a primer plano y al entrar en la pantalla.

**Grupo B — alertas preventivas por distrito y categoría.**
- **Preferencias** en `GET` y `PUT /ciudadano/alertas/preferencias`:
  - distritos (de 0 a 5) y categorías;
  - cercanía;
  - interruptor general;
  - seguimiento de mis reportes.
- **Disparador:** la publicación (`HechoIncidente` con acción `publicar`) avisa a los suscriptores del distrito y la categoría si la ocurrencia tiene menos de 24 h.
- **Reglas del aviso:** uno solo por usuario e incidente; el autor no recibe el suyo; se omite si la publicación ya no está vigente o el caso se cerró.
- **App:** pantalla «Alertas» con las preferencias; el aviso preventivo abre el mapa público filtrado por el distrito.

**Grupo C — si alcanza.**
- **Cercanía:** `PUT` y `DELETE /ciudadano/alertas/ubicacion` guardan una lectura expresa durante 24 h. El cálculo se hace en el backend con un radio de 1 km configurable. Si coinciden distrito y cercanía sale un solo aviso, y una ubicación vencida o borrada no se usa (EQ-18).
- **Push FCM:**
  - **Envío:** puerto `ProveedorPush` con adaptador nulo y uno FCM (`firebase-admin`), el consumidor `alertas.push` y `POST`/`DELETE /dispositivos`.
  - **Tokens:** se ligan a la sesión y se descartan al cerrarla o cuando FCM los declara inválidos.
  - **Caducidad:** se verifica antes de enviar; sin push pasadas 24 h.
  - **App:** `firebase_messaging` configurado con `--dart-define`. Se valida solo con el proyecto Firebase del responsable.
- **Inicio del panel** (`GET /panel/resumen`):
  - **operador:** sin tomar, míos, conteo por estado, cerrados en 7 días por resultado y los 6 recientes;
  - **administrador:** designaciones y reasignaciones pendientes, sedes y operadores activos, conteos del área y tiempo promedio hasta la asignación.
- **Historial** (`GET /panel/historial`) sobre `historial_incidente`:
  - **ámbito:** el operador ve solo los casos donde participa su sede; el administrador, el área;
  - **filtros:** período, acción, institución y distrito;
  - **datos excluidos:** valores internos, motivos ajenos y datos sanitarios.
- **Aviso al administrador por tareas de reasignación** (cuenta o sede desactivada con casos activos).

**Fuera de alcance:**
- **Auditoría de organización** (sedes y cuentas): hoy no tiene tabla y queda pendiente.
- **Indicadores** (RF21/RF27).
- **Alertas para invitados.**
- **Push web.**
- **Edición de reglas de alertas desde el panel** (RF24).

## Capabilities

### New Capabilities
- `alertas/avisos`: creación idempotente de avisos por usuario y hecho desde el Outbox, destinatarios por rol, contenido sin datos privados, lectura por usuario, contador y vencimiento a 90 días.
- `alertas/alertas-preventivas`: preferencias del ciudadano, disparo al publicarse, filtros por distrito, categoría y cercanía con ubicación voluntaria de 24 h, deduplicación y caducidad (grupos B y C).
- `alertas/push`: dispositivos ligados a la sesión, entrega FCM recuperable, retiro de tokens y degradación sin proveedor (grupo C).
- `consultas/resumen-panel`: resumen del Inicio por rol y ámbito, calculado sin cifras de ejemplo (grupo C).
- `consultas/historial-auditoria`: historial de acciones sobre incidentes por rol y ámbito (grupo C).
- `movil/avisos-alertas`: pantallas Avisos y Alertas de la app, contador, preferencias, ubicación expresa y push.

### Modified Capabilities
- `operaciones/atencion-institucional`: cada entrada del historial publica `HechoIncidente` en la misma transacción.
- `web/panel-institucional`: la campana pasa a operativa; el Inicio del operador, el Inicio completo del administrador y el Historial pasan a operativos (grupo C).
- `movil/navegacion-ciudadana`: Alertas deja de ser destino pendiente y se agrega Avisos al Drawer.

## Impact

- **Documentación:** documento 11 §6, documento 09 y RF18/RF19/RF34/RF50, ya actualizados. La guía UI se ajusta para Avisos y Alertas.
- **API:**
  - nuevo módulo `alertas` y la migración aditiva `20261202100000_avisos` (avisos, preferencias, ubicaciones y dispositivos);
  - un decorador del historial en Operaciones;
  - consultas de resumen e historial en Operaciones y Consultas;
  - rutas nuevas, OpenAPI y Jest unitario, de integración y de contrato;
  - dependencia `firebase-admin`, solo en infraestructura (grupo C).
- **Web:** campana en `MarcoInstitucional.tsx`, páginas Inicio e Historial y el cliente de avisos.
- **Móvil:** repositorio de avisos y alertas, pantallas Avisos y Alertas, contador en el Drawer y `firebase_core`/`firebase_messaging` (grupo C).
