# Design

## Context

Ver `proposal.md` (Why). Estado actual relevante:

- **Categorías (Reportes).**
  - `categorias` ya tiene la columna `activa`, y `ConsultarCategorias.idsActivos()` ya filtra el registro (`registrar-incidente.use-case.ts:119`) y la corrección de categoría (`composicion.ts:318`, `categorias.activa`).
  - La app ya oculta las inactivas (`incidentes_repositorio.dart:508`).
  - Lo que falta es una escritura auditada; hoy no existe ninguna.
- **Alertas.**
  - El radio llega por `ALERTAS_RADIO_M` en `main.ts:65` al construir el módulo (`radioCercaniaM`, con 1 km por defecto).
  - La antigüedad es la constante `VENTANA_PREVENTIVA_MS` (24 h) en `alertas/dominio/avisos.ts:35`, usada por `preventivaVigente` (línea 195).
  - `EDAD_MAXIMA_PUSH_MS` es otra regla: el push no se envía después de 24 h de creado el aviso (documento 11 §6). No es el parámetro editable y no cambia.
- **Análisis.** `parametros_duplicados` ya está versionada, con motivo y actor; la vigente es la de `vigente_desde` más reciente. Solo falta la escritura del administrador.
- **Operaciones.** La matriz (`MATRIZ_V1`, `VERSION_MATRIZ`) y la tabla de prioridad (`TABLA_PRIORIDAD`, `VERSION_PRIORIDAD`) son constantes de dominio puras. No hay tablas.
- **Contenido (Consultas).**
  - `consultas/index.ts` importa `contenido-publico.json` (versión 4), lo valida con `exigirContenidoValido` al arrancar y lo sirve con `public, max-age=300`. Sus `contactos` están pendientes y vacíos.
  - La app ya abre el marcador con el número (`contacto_emergencia.dart`) e ignora los campos que no conoce.
- **Identidad.**
  - El estado `suspendido` ya bloquea el inicio de sesión y la consulta de sesión (spec `acceso-ciudadano`).
  - La suspensión de operadores (`prisma-organizacion.adapter.ts:376-395`) ya muestra el patrón: bloqueo de la fila, revocación de sesiones e invalidación de la activación pendiente.
  - `InvitarCuentaUseCase` encola la activación dentro de la transacción del llamador.
- **Autenticación en otros módulos.** Las rutas de Operaciones y Análisis reciben una función `identificar` inyectada por la composición (`IdentificarAdministrador` en `enrutamiento.routes.ts:14`) y comprueban rol y origen web en un middleware propio.
- **Nombres de actores.** El Historial del panel resuelve nombres con `identidad.operadoresAtencion.describir(ids)`, que solo conoce operadores.

## Goals / Non-Goals

**Goals:**
- Cada módulo guarda y audita su propia configuración. Ninguno escribe ni lee tablas ajenas, y `arquitectura:verificar` sigue en 0.
- Todo cambio deja motivo, actor y fecha, y ninguna versión o historial se edita ni se borra.
- Las lecturas de configuración vigente no usan caché: un cambio se aplica en la siguiente evaluación sin reiniciar.
- Orden de implementación compatible con el recorte acordado: Contactos → Categorías y Cuentas → Reglas.

**Non-Goals:**
- Un módulo «Administración» o una tabla de auditoría común: rompería la propiedad de los datos por módulo (ADR-001).
- Edición de la matriz o de la tabla de prioridad, creación o renombre de categorías.
- Avisos de Identidad al suspender (cambio 12).

## Decisions

### D1. Una tabla de historial o de versiones por módulo
Se añaden cuatro tablas en una sola migración:

| Módulo | Tabla | Contenido |
|---|---|---|
| Reportes | `historial_categorias` | categoría, `activa` nueva, motivo, actor, fecha |
| Alertas | `parametros_alertas` | versión, `radio_m`, `antiguedad_h`, `vigente_desde` único, motivo, actor; CHECK de los rangos; se inserta la versión inicial `alertas-v1` (1.000 m, 24 h) |
| Consultas | `contactos_emergencia`, `historial_contactos` | contacto: institución, nombre, número, distrito (nulo = todo el piloto), fuente, fecha de verificación, activo, actor y fechas; historial: contacto, acción (`crear`, `editar`, `desactivar`, `reactivar`), actor y fecha, sin motivo |
| Identidad | `historial_estado_cuentas` | cuenta, estado anterior y nuevo, motivo, actor, fecha |

Los parámetros de duplicados reutilizan `parametros_duplicados`. Se añade un CHECK de rangos `NOT VALID` para no invalidar la fila inicial, que está dentro de los rangos de todas formas.
- **Por qué:** sigue el patrón de `parametros_duplicados` y de `cambios_enrutamiento`. Cada fachada expone solo sus casos de uso.
- **Alternativa descartada:** una tabla `auditoria_administracion` en Identidad, escrita por todos. Es más simple de consultar, pero obliga a Reportes, Alertas y Consultas a escribir en una tabla de Identidad.

### D2. Rutas `/administrador/...` en cada módulo, con el `identificar` inyectado
Cada módulo monta sus rutas con un middleware `administrador(mutacion)` igual al `operador(...)` de Análisis:
- 401 sin sesión, 403 con otro rol;
- en las mutaciones, `FORBIDDEN_ORIGIN` si el origen web no está permitido;
- `no-store` en todas las respuestas.

Rutas:

| Módulo | Rutas |
|---|---|
| Reportes | `GET /administrador/categorias`, `PATCH /administrador/categorias/{id}` |
| Alertas | `GET` y `PUT /administrador/reglas/alertas` |
| Análisis | `GET` y `PUT /administrador/reglas/duplicados` |
| Operaciones | `GET /administrador/reglas/enrutamiento` |
| Consultas | `GET` y `POST /administrador/contactos`, `PATCH /administrador/contactos/{id}` |
| Identidad | `GET /administrador/cuentas`, `PATCH /administrador/cuentas/{id}`, `POST /administrador/administradores` |

Se extrae el middleware a `compartido/http` solo si queda idéntico en tres o más routers. Si no, se duplica, como hoy.

### D3. Nombres de actores por una fachada nueva de Identidad
`identidad.cuentasInstitucionales.nombres(ids)` devuelve `Map<id, nombre>` de operadores y administradores, sin correo. La composición lo inyecta en los casos de uso que listan historial (categorías, parámetros, contactos). Identidad resuelve sus propios nombres.

### D4. Parámetros de alertas leídos en cada evaluación
- **Puerto:** `ParametrosAlertasPort.vigentes()` en Alertas. El generador lo llama una vez por hecho procesado; no hay caché, porque el volumen es de un hecho por publicación.
- **Antigüedad:** `preventivaVigente` recibe la ventana como argumento, y `VENTANA_PREVENTIVA_MS` queda solo como valor inicial en las pruebas.
- **Radio:** se elimina `radioCercaniaM` de las dependencias del módulo y la lectura de `ALERTAS_RADIO_M` en `main.ts`.
- **Fallo:** si la lectura falla, el procesamiento del hecho falla y el Outbox lo reintenta (ADR-004), como cualquier otro fallo de BD. No se usa un valor por defecto en silencio.

### D5. Contactos en una tabla propia; los textos siguen en el JSON
- **Precisión del responsable (29/11/2026):** el panel no edita los textos públicos, que cambian con cada versión del software. Solo gestiona números de contacto.
- **Lectura pública:** `GET /publico/contenido` valida el JSON al arrancar, como antes, y en cada petición sustituye `contactos` por los activos de la tabla: `aprobado` con la lista si hay alguno, `pendiente` y vacía si no. Conserva `public, max-age=300`.
- **Forma de cada contacto:** se mantienen `institucion` (nombre visible de la institución), `numero`, `cobertura` (nombre del distrito o «Todo el piloto»), `fuente` y `verificadoAt`, que la app instalada ya lee, y se añaden `nombre` y `distritoId`. Una versión anterior de la app ignora los campos nuevos.
- **Orden:** todo el piloto primero; después los distritos en el orden del catálogo; dentro, por institución (PNP, Bomberos, SAMU, Serenazgo, otra) y nombre.
- **Escritura:** `POST` crea y `PATCH` cambia campos o `activo`, sin motivo y sin borrador. Cada escritura inserta su fila de historial en la misma transacción. Un `PATCH` sin cambios responde 409 `SIN_CAMBIOS`.
- **Límite:** como máximo 50 contactos activos, para que la lista de la app siga siendo usable (409 `LIMITE_CONTACTOS`).
- **Por qué no editar el JSON desde la API:** el sistema de archivos de Render es efímero, y el contenido sería distinto en cada instancia.

### D6. Categorías: escritura con bloqueo y regla de la última activa
`PATCH /administrador/categorias/{id}` ejecuta en una transacción:
1. `SELECT ... FOR UPDATE` de la fila;
2. si se desactiva, cuenta las otras activas (409 `ULTIMA_CATEGORIA_ACTIVA` si son 0);
3. actualiza `activa`;
4. inserta en `historial_categorias`.

Ningún otro módulo se modifica, porque ya consultan `idsActivos()` en cada uso. Las preferencias de alertas conservan las categorías seleccionadas aunque estén inactivas; no reciben avisos porque no habrá incidentes nuevos de esa categoría.
- **Sobre «desacoplar las categorías de Operaciones»:** el plan lo listaba como dependencia del cambio 11. Con solo activar y desactivar no hace falta: la matriz y la tabla siguen cubriendo las 16, y una inactiva simplemente no recibe incidentes nuevos. El desacople solo sería necesario para crear categorías, que está fuera de alcance.

### D7. Cuentas
- **Búsqueda:**
  - normaliza el correo (recortar y pasar a minúsculas);
  - exige formato de correo completo (422 si no lo es);
  - busca solo `rol = 'ciudadano'`;
  - 404 idéntico para inexistente y para otro rol.
- **Cambio de estado:** sigue el patrón de los operadores, en una transacción:
  1. `FOR UPDATE`;
  2. 409 si no hay cambio;
  3. `UPDATE usuarios`;
  4. revocar sesiones al suspender;
  5. insertar en `historial_estado_cuentas`.
- **Efectos de la suspensión:** ya se comprueba que los suspendidos no reciben avisos (`organizacion.use-case.ts:313`). Los tokens push se asocian a la sesión (documento 11 §6); la implementación verifica que una sesión revocada por el administrador también los retira y, si no, los retira en la misma transacción.
- **Invitación:**
  1. crea un `usuario` con rol `administrador` y estado `pendiente_activacion`;
  2. llama a `InvitarCuentaUseCase` en la misma transacción;
  3. despierta los envíos tras el commit.

  Un correo duplicado (violación de la clave única) da 409 `CORREO_NO_DISPONIBLE`, con el mismo mensaje para cualquier rol. La activación reutiliza `/activar` sin cambios.

### D8. Web: cuatro páginas en `paginas/administracion/`
- **Páginas:** `CategoriasPanel`, `ReglasPanel`, `ContactosPanel` y `CuentasPanel`.
- **Componentes:** `Campo`, `Boton`, `Dialogo` (motivo y confirmación), `Mensaje` y las clases de tabla y lista `.kv` del sistema de diseño (`DESIGN.md`), sin tokens nuevos.
- **Prioridad:** usa la etiqueta existente de la bandeja (texto, icono y color).
- **Contactos:** formulario de alta y edición en el mismo bloque, tarjetas agrupadas por cobertura y acción «Desactivar» o «Reactivar» sin diálogo de motivo.
- **Montaje:** `Panel.tsx` monta las páginas por `seccion.id`. `paneles.ts` marca las secciones disponibles, sustituye `contenido-contactos` por `contactos` y añade `cuentas` después.

### D9. OpenAPI y errores
Las rutas nuevas se documentan con una versión menor nueva de `openapi.yaml`. Errores:
- 401, 403, 404 y 405;
- 409 con `code`: `SIN_CAMBIOS`, `ULTIMA_CATEGORIA_ACTIVA`, `CORREO_NO_DISPONIBLE`;
- 422 `VALIDATION_ERROR`, con `fields` por campo;
- 503 si falla la BD.

## Risks / Trade-offs

- **[Alcance M–L con dos días de plazo]** → Las tareas siguen el orden de recorte acordado. Cada grupo deja su sección operativa y probada antes de empezar el siguiente. Si se recorta, `paneles.ts` mantiene «Aún no disponible» en las secciones no hechas, y la evidencia lo declara.
- **[Lectura de los contactos en BD en cada petición pública]** → Una consulta pequeña por petición; afecta a la carga medida en la fase 4. Lo mitiga `max-age=300`. Se mide antes de añadir una caché.
- **[Se retira `ALERTAS_RADIO_M`]** → Si Render la define, deja de tener efecto. La tarea de despliegue lo verifica, y la evidencia indica el valor vigente en BD.
- **[El administrador ve nombre y correo de un ciudadano al buscarlo]** → Ya conoce el correo exacto, y no hay listado. Lo que ve queda limitado a lo necesario para confirmar a quién suspende.
- **[Un contacto mal escrito se publica al guardar]** → Sin borrador por decisión del responsable. Lo mitigan la validación de cada campo, la fuente y la fecha obligatorias y el historial; corregirlo también es inmediato.

## Migration Plan

1. Migración `20261206100000_panel_administrador`: las cuatro tablas, la versión inicial de alertas y el CHECK de duplicados.
3. Aplicar la migración a `ayni_safe_dev` antes de la prueba manual.
4. Retirar `ALERTAS_RADIO_M` del entorno de Render, si existe.
5. **Vuelta atrás:** revertir el código. Las tablas nuevas no rompen la versión anterior. Los contactos volverían a los del JSON (ninguno), y los creados desde el panel no se perderían en la BD.

## Open Questions

- Ninguna que bloquee. «Misma categoría» queda fija porque el documento 11 §4 la fija y el responsable no la incluyó entre los parámetros editables; si se quisiera editarla, sería un cambio posterior.
