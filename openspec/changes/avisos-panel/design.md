# Design

## Context

- **Outbox (ADR-004, P4.1):** ya existen `eventos`, `entregas_evento` y `ProcesadorEntregas`, con materialización por consumidor, `FOR UPDATE SKIP LOCKED`, espera creciente, estado `fallida`, el barrido al arrancar y la CLI `eventos:estado|reintentar`.
- **Eventos publicados hoy:**
  - `IncidenteRegistrado` (Reportes);
  - `EnrutamientoResuelto` (Operaciones), con `{incidenteId, resultado, origen}`;
  - la aclaración sanitaria.
- **Atención y publicación (P6, P7):** escriben su historial con `AtencionRepositorio.registrar`, que comparten `ServicioAtencion` y `ServicioPublicacion`.
- **Módulo Alertas:** ADR-001 y ADR-010 lo definen, pero no existe en `src/modules`.
- **Panel:** la web tiene la campana del origen sin consultas (P2.2).
- **App:** Alertas es un destino pendiente.

## Goals / Non-Goals

**Goals**
- Avisos por usuario y hecho, sin pérdida ni duplicados ante reintentos, reinicios o procesadores concurrentes (EQ-07, EQ-10, EQ-14).
- Preventivas por distrito, categoría y cercanía con caducidad verificada al generar y al entregar (EQ-18).
- Push FCM detrás de un puerto, opcional.
- Resumen e historial del panel por ámbito.

**Non-Goals**
- Cola externa.
- Push web.
- Auditoría de organización.
- Indicadores.
- Alertas para invitados.
- Edición de reglas de alertas.

## Decisions

### 1. Un evento por entrada del historial (decorador)
`conEventosDeHecho(repositorio, publicador)` en `operaciones/aplicacion/hechos.ts` envuelve el `AtencionRepositorio`: su `registrar(tx, entrada)` inserta la fila y, con el mismo `tx`, publica `HechoIncidente` v1. La carga es `{incidenteId, accion, institucion, actorTipo, valorAnterior, valorNuevo}`; los valores son enumerados o UUID y no se incluye el motivo. Ambos servicios reciben el repositorio decorado en `crearAtencionConPrisma`.

**Alternativa descartada:** publicar en cada método de los servicios, porque duplica la lógica y es fácil olvidar un hecho.

### 2. Módulo `alertas` con capas
- **`dominio/`:**
  - tipos de aviso;
  - `plantillaAviso` (texto a partir de enumerados);
  - `claveAviso`;
  - validación de preferencias y ubicación;
  - `distanciaMetros` (haversine);
  - `preventivaVigente` (24 h, publicación vigente, caso abierto).
- **`aplicacion/`:**
  - `ServicioAvisos` (lista, contador, lectura);
  - `GeneradorAvisos` (consumidor `alertas.avisos` de `HechoIncidente` y `EnrutamientoResuelto`);
  - `ServicioPreferencias`;
  - `ServicioDispositivos`;
  - `EntregaPush` (consumidor `alertas.push` de `AvisoCreado`);
  - `LimpiezaAlertas`.
- **Puertos:**
  - `AvisosRepositorio`;
  - `DatosIncidentePort`, con autor, referencia, categoría, distrito y estado, implementado en `composicion.ts` sobre las fachadas de Operaciones y Reportes;
  - `DestinatariosPort`, con operadores de sedes participantes, administradores activos y ciudadanos suscritos;
  - `PublicacionVigentePort`;
  - `ProveedorPush`.
- **`infraestructura/`:**
  - `PrismaAvisosAdapter`;
  - `NuloPush`;
  - `FcmPush` (`firebase-admin`, que el verificador de arquitectura solo permite aquí).
- **`presentacion/`:** `avisos.routes.ts` y `alertas.routes.ts`.

### 3. Persistencia (migración `20261202100000_avisos`)
- **`avisos`**, con unicidad `(usuario_id, clave)` e índice `(usuario_id, creado_en DESC) WHERE leido_en IS NULL`. Columnas:
  - `id`, `usuario_id` (FK a usuarios ON DELETE CASCADE), `tipo` (CHECK) y `clave` (≤120);
  - `incidente_id` (nulo en el preventivo de cara a la API, aunque se guarda para la caducidad) y `distrito_id`;
  - `titulo` (≤80) y `mensaje` (≤200);
  - `evento_id`, `creado_en`, `vence_en` (+90 días) y `leido_en`;
  - `push_estado` (`pendiente|enviado|omitido|sin_dispositivo|fallido`).
- **`preferencias_alertas`:**
  - `usuario_id` como PK;
  - `preventivas_activas`, `distritos` (text[] ≤5), `categorias` (text[]), `cercania_activa` y `seguimiento_activo`;
  - `actualizado_en`.
- **`ubicaciones_alerta`:**
  - `usuario_id` como PK;
  - `latitud` y `longitud` con CHECK de rango;
  - `compartida_en` y `vence_en`.
- **`dispositivos_push`:**
  - `id`, `usuario_id` y `sesion_id` (FK a sesiones ON DELETE CASCADE);
  - `token` (UNIQUE, ≤4096), `plataforma` y `creado_en`.

Inserción idempotente: `INSERT … ON CONFLICT (usuario_id, clave) DO NOTHING RETURNING id`. Solo las filas insertadas publican `AvisoCreado`, en la misma transacción.

Ajustes durante la implementación:
- **Fecha del aviso.** `creado_en` toma el `ocurrido_en` del evento, es decir, el instante del hecho. El procesador ordena por `proximo_intento_en` y por el identificador aleatorio del evento, así que no garantiza el orden entre hechos; fechar con el hecho conserva el orden y cuenta las 24 h del push desde el hecho.
- **Referencia del caso.** `referencia` (solo en avisos al autor) permite a la app abrir el detalle de Mis reportes, que se consulta por referencia.
- **Casos reservados.** El preventivo omite los casos reservados, porque no aparecen como punto en el mapa público (P7).
- **Vigencia de sesiones.** La comprueba Identidad con su propio reloj, el mismo que usa al autenticar.
- **Historial sin `hasta`.** Si no se indica `hasta`, el historial no tiene límite superior, porque el reloj de la BD puede ir unos milisegundos por delante del de Node.

### 4. Claves de deduplicación
| Tipo | Clave |
|---|---|
| Autor (estado o vínculo) | `autor:<eventoId>` |
| Operador por enrutamiento | `ruta:<eventoId>` |
| Asignación automática, reasignación o liberación | `asig:<eventoId>` |
| Administrador por designación pendiente | `designa:<incidenteId>`: uno por incidente, aunque se reevalúe |
| Administrador por tarea de reasignación | `reasig:<asignacionId>` |
| Preventivo | `prev:<incidenteId>`: uno por usuario e incidente, aunque se republique o coincida por dos vías |

### 5. Destinatarios
- **`EnrutamientoResuelto`:**
  - **pendiente:** si `resultado` es `pendiente`, avisa a todos los administradores activos;
  - **caso nuevo:** en otro caso, lee las participaciones vigentes de cada institución y avisa a los operadores activos de sus sedes operativas, con su papel; si el origen no es `regla`, el aviso es de incorporación.
- **`HechoIncidente`:**
  - **`transicion`:** autor, si el seguimiento está activo (sin fila de preferencias, activo por defecto);
  - **`vincular`:** autor;
  - **`asumir` con actor `sistema`:** el operador de `valorNuevo`;
  - **`reasignar`:** nuevo y anterior;
  - **`liberar`:** el anterior;
  - **`publicar`:** preventivo.

  Las demás acciones no avisan.
- **Preventivos:** una consulta SQL con las preventivas activas, la categoría en `categorias` y además `distrito = ANY(distritos)` o una ubicación vigente con la cercanía activa y distancia haversine ≤ radio. Excluye al autor y a las cuentas que no son ciudadanas activas.

### 6. Caducidad
- **Al generar:** el preventivo se omite si la publicación no está vigente, el estado es CERRADO o `ahora - ocurrido ≥ 24 h`; la entrega queda procesada y se registra `omitido`.
- **Al entregar el push:** se repiten esas comprobaciones, y además el push se omite si el aviso fue leído o tiene más de 24 h. Así, un reinicio tras una suspensión no envía avisos obsoletos.

### 7. Push
- **Puerto:** `ProveedorPush.enviar(tokens, {titulo, mensaje, datos})` devuelve `{invalidos, exito, transitorio}`.
- **Resultados:**
  - con éxito parcial o total marca `enviado`;
  - sin tokens, `sin_dispositivo`;
  - si es transitorio, lanza para que el Outbox reintente;
  - los tokens inválidos se borran.
- **Tokens:** se envían solo los de sesiones vigentes (`revoked_at IS NULL AND expires_at > now()`).
- **Configuración:** `FCM_PROJECT_ID` y `GOOGLE_APPLICATION_CREDENTIALS` (ruta local, fuera del repo). Sin ellos, el consumidor `alertas.push` no se registra.

  En ese caso los eventos `AvisoCreado` quedan sin entrega. Si después se configura el proveedor, la materialización los toma y el filtro de 24 h evita enviar los antiguos.
- **App:** `Firebase.initializeApp(options: FirebaseOptions(...))` con valores de `--dart-define`, sin plugin de Gradle ni `google-services.json` en el repo.

### 8. Rutas y autorización
- **Identificación:** con `identificarSolicitante` de Identidad. El panel usa cookie y CSRF en las mutaciones, igual que la bandeja; la app usa Bearer.
- **Rutas:**

  | Ruta | Acceso |
  |---|---|
  | `GET /avisos?noLeidos=&limite=` | cualquier cuenta |
  | `GET /avisos/contador` | cualquier cuenta |
  | `POST /avisos/{id}/lectura` | cualquier cuenta |
  | `POST /avisos/lectura` | cualquier cuenta |
  | `GET\|PUT /ciudadano/alertas/preferencias` | solo ciudadano |
  | `PUT\|DELETE /ciudadano/alertas/ubicacion` | solo ciudadano |
  | `POST\|DELETE /dispositivos` | solo ciudadano |
  | `GET /panel/resumen`, `GET /panel/historial` | operador o administrador (Consultas) |

### 9. Resumen e historial
- **Consultas:** las nuevas consultas de lectura viven en `PrismaAtencionAdapter` o en un adaptador de lectura de Operaciones y se exponen por la fachada (`resumenOperador(ambito)`, `resumenAdministrador()` e `historial(filtro, ambito)`). Consultas compone la vista y la ruta, como la bandeja.
- **Ámbito del operador:** es el mismo `AmbitoBandeja` de la bandeja (sede, institución y coberturas vigentes).
- **Tiempo promedio:** `avg(primera asignacion.asignada_en - incidentes.creado_en)` en minutos, para los incidentes creados en los últimos 7 días que tienen asignación.
- **Paginación:** por cursor `(creado_en, id)`.
- **Nombres de actores:** se resuelven con `OperadoresPort` según la regla de la spec.
- **Secciones:** `paneles.ts` marca disponibles el Inicio del operador y el Historial de ambos roles.

### 10. Limpieza
`LimpiezaAlertas.ejecutar()` borra por lotes:
- avisos vencidos;
- ubicaciones vencidas;
- dispositivos con la sesión revocada o vencida.

Corre al arrancar y cada 6 h con un temporizador `unref`, el mismo patrón que la limpieza de evidencias. La lectura ya filtra `vence_en > now()`.

### 11. Clientes
- **Web:**
  - `componentes/Campana.tsx`: el Notifications del origen, sondeo de 30 s con `visibilitychange` y `focus`;
  - `paginas/inicio/InicioOperador.tsx` e `InicioAdministrador.tsx`: el Dashboard del origen; el bloque de enrutamiento pendiente actual se conserva;
  - `paginas/historial/Historial.tsx`: el History del origen.

  No se introducen tokens nuevos; se reutilizan las clases `.notification-*`, `.metric-grid` y `.timeline` portadas.
- **Flutter:**
  - `datos/avisos_repositorio.dart` y `datos/alertas_repositorio.dart`;
  - `aplicacion/avisos_controlador.dart`: un `ChangeNotifier` con el contador, que se refresca al abrir y en `AppLifecycleState.resumed`;
  - `pantallas/avisos_pantalla.dart` y `pantallas/alertas_pantalla.dart`, con la composición de `alerts.dart` del origen y tarjetas `MessageCard`;
  - `datos/push.dart`, opcional.

## Risks / Trade-offs

- **Volumen de preventivos** si hay muchos suscriptores. En el piloto son pocos; la inserción es por lote en una transacción. Las mediciones de carga quedan en P9.
- **Eventos `AvisoCreado` sin consumidor** mientras no haya push: ocupan filas en `eventos`. La limpieza de eventos procesados no existe hoy y queda como pendiente de P9 (conservación).
- **El nombre del distrito o de la categoría cambia después del aviso:** el texto queda congelado, y es aceptable.
- **Push con respuesta incierta:** puede repetirse; la app deduplica por `avisoId`, como admite EQ-07.

## Migration Plan

La migración es aditiva y no toca datos existentes. Se aplica a la base de pruebas y a `ayni_safe_dev` (`npm run db:migrar`). Para revertir, basta con borrar las cuatro tablas; no hay columnas nuevas en tablas existentes.

## Open Questions

- Proyecto Firebase del responsable: hacen falta los valores `--dart-define` y la ruta local de la cuenta de servicio para validar el push (grupo C). Sin ellos, el push queda pendiente en la evidencia.
