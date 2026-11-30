# Proposal

## Why

RF22–RF25 y RF36 piden que el administrador gestione categorías, reglas, contactos de emergencia y cuentas desde el panel. Hoy «Categorías», «Reglas» y «Contenido y contactos» están marcadas «Aún no disponible» (`identidad/dominio/paneles.ts`), «Cuentas» no existe, los contactos de emergencia solo cambian con un commit del JSON, el radio de cercanía solo se fija por la variable `ALERTAS_RADIO_M` y el segundo administrador solo puede crearse por la CLI. El diagnóstico de consolidación lo registra como huecos (`docs/revision-consolidacion.md`, sección 2: RF23, RF24 y RF25 en «Pe»; RF22 parcial).

El responsable fijó el alcance el 29/11/2026 (decisión 6; documento 03, RF01 y RF22–RF25; documento 11 §4 y §6):
- **Categorías:** activar y desactivar con motivo, sin crear, renombrar ni borrar.
- **Reglas:** consultar la matriz de enrutamiento y la tabla de prioridad vigentes, sin editarlas; editar con motivo, dentro de límites y con historial el radio de cercanía, la antigüedad máxima para alertar y los parámetros de duplicados.
- **Contactos:** el administrador crea los números de contacto que muestra la app; un contacto solo se publica con fuente y fecha de verificación.
- **Cuentas:** suspender o reactivar ciudadanos con motivo e invitar a otro administrador, sin editar datos personales ajenos.
- La supervisión de la conservación no entra.

El 29/11/2026 el responsable precisó además:
- **Límites:** antigüedad para alertar de 1 a 24 h; distancia de duplicados de 100 a 1.000 m; ventana de duplicados de 30 min a 6 h. El radio sigue entre 100 m y 10 km (documento 11 §6).
- **Cuentas:** el administrador busca una cuenta ciudadana por su correo exacto; no hay listado de ciudadanos.
- **Contactos (precisión del 29/11/2026, sustituye a la edición del contenido):**
  - el panel solo gestiona números de contacto (por ejemplo, el 105 de la PNP o el teléfono fijo del Serenazgo de cada distrito); los textos públicos (finalidad, funcionamiento, alcance, desarrolladores y privacidad) siguen en el JSON del repositorio y cambian con cada versión del software;
  - cada contacto lleva institución, nombre visible, número, cobertura (todo el piloto o un distrito), fuente y fecha de verificación;
  - crear, editar, desactivar o reactivar un contacto se publica al guardar, **sin motivo**; el historial registra quién y cuándo. Categorías, reglas y cuentas mantienen el motivo;
  - la app los muestra agrupados: primero los de todo el piloto y luego los de cada distrito. El botón «Llamar al <número>» abre el marcador con el número cargado, sin iniciar la llamada.

Es el cambio 11 del plan de consolidación (prioridad B/C), el siguiente en el orden acordado del 29/11/2026.

## What Changes

- **Categorías (Reportes).** Activar y desactivar una categoría con motivo, desde el panel, con historial de cambios. Una categoría inactiva deja de ofrecerse y de aceptarse en nuevos reportes y en la corrección de categoría. Los incidentes, competencias, preferencias e indicadores que ya la usan no cambian. No se puede desactivar la última categoría activa.
- **Parámetros de alertas (Alertas).** El radio de cercanía y la antigüedad máxima para alertar pasan a ser una configuración versionada en la base de datos, con motivo, actor y fecha. Los valores iniciales son 1.000 m y 24 h. Cada evaluación usa la versión vigente. **BREAKING (operación):** se retira la variable de entorno `ALERTAS_RADIO_M`.
- **Parámetros de duplicados (Análisis).** El administrador registra una versión nueva de la distancia y la ventana dentro de los límites. «Misma categoría» sigue fija. La tabla versionada ya existe.
- **Consulta de reglas (Operaciones).** Lectura, solo para el administrador, de la matriz de enrutamiento (`matriz-09-v1`) y de la tabla de prioridad (`prioridad-categoria-v1`) vigentes, sin edición.
- **Contactos de emergencia (Consultas).** Tabla propia de contactos con historial. El administrador los crea, edita, desactiva y reactiva; no se borran. `GET /publico/contenido` sigue sirviendo los textos del JSON y compone `contactos` con los contactos activos, ordenados para agruparlos (RF25, RF36). Los campos que la app ya lee se mantienen y se añaden `nombre` y `distritoId`.
- **Cuentas (Identidad).**
  - **Búsqueda:** por correo exacto de una cuenta ciudadana.
  - **Suspensión y reactivación:** con motivo e historial; la suspensión revoca las sesiones de la cuenta.
  - **Invitación de administradores:** el administrador activo invita a otro con nombre y correo, reutilizando la activación por correo de los operadores. Un correo ya registrado se rechaza sin revelar a quién pertenece.
- **Panel web.**
  - **Secciones nuevas:** «Categorías» y «Reglas» pasan a estar disponibles; «Contenido y contactos» se sustituye por «Contactos», y se añade «Cuentas».
  - **Componentes:** se usan los existentes (`Campo`, `Boton`, `Dialogo`, `Mensaje`), sin tokens nuevos.
  - **Acciones:** categorías, reglas y cuentas piden el motivo en un diálogo de confirmación; los contactos se guardan sin motivo.

**Fuera de alcance:**
- crear, renombrar o borrar categorías, y editar la matriz o la tabla de prioridad (documento 11 §4);
- cambiar «misma categoría» en los duplicados;
- listar o editar datos de ciudadanos, suspender operadores o administradores desde «Cuentas» (los operadores ya tienen su flujo en «Operadores»), y retirar administradores;
- la supervisión de la conservación (cambio 10);
- avisos a los ciudadanos suspendidos y el evento de Identidad de desactivación (cambio 12);
- el editor de texto enriquecido y la vista previa de la app desde la web.

## Capabilities

### New Capabilities

- `alertas/parametros-alertas`: radio de cercanía y antigüedad máxima para alertar como configuración versionada, editable por el administrador con motivo y dentro de límites.
- `operaciones/consulta-reglas`: lectura, solo para el administrador, de la matriz de enrutamiento y de la tabla de prioridad vigentes.
- `consultas/contactos-emergencia`: alta, edición y activación de los contactos de emergencia por el administrador, con historial, y su publicación inmediata.
- `identidad/administracion-cuentas`: búsqueda por correo, suspensión y reactivación auditadas de cuentas ciudadanas, e invitación de administradores.
- `web/administracion-configuracion`: secciones «Categorías», «Reglas», «Contactos» y «Cuentas» del panel del administrador.

### Modified Capabilities

- `reportes/categorias`: activación y desactivación auditadas por el administrador; la categoría inactiva no se acepta en nuevos usos.
- `consultas/contenido-publico`: los contactos salen de los gestionados por el administrador y la app los muestra agrupados con «Llamar al <número>».
- `alertas/alertas-preventivas`: la antigüedad máxima y el radio se leen de la versión vigente de los parámetros, no de constantes ni del entorno.
- `analisis/sugerencia-duplicados`: el administrador registra versiones nuevas dentro de los límites.
- `web/panel-institucional`: las secciones del administrador pasan a estar todas disponibles y se añade «Cuentas».

## Impact

- **API:**
  - **Reportes:** casos de uso, puerto y ruta de activación de categorías; tabla de historial de categorías.
  - **Alertas:** tabla `parametros_alertas`, lectura de la versión vigente en el generador de avisos y ruta de administración; se retira `ALERTAS_RADIO_M` de `main.ts`.
  - **Análisis:** ruta de administración de los parámetros de duplicados.
  - **Operaciones:** ruta de solo lectura de la matriz y la tabla de prioridad.
  - **Consultas:** tablas `contactos_emergencia` e `historial_contactos`, casos de uso de gestión y composición de los contactos en el contenido público.
  - **Identidad:** búsqueda por correo, cambio de estado con historial, invitación de administradores y `paneles.ts`.
  - `openapi.yaml` con las rutas nuevas, y pruebas Jest de dominio, casos de uso, integración con PostgreSQL y HTTP.
- **BD:** una migración con `historial_categorias`, `parametros_alertas` (con la versión inicial), `contactos_emergencia`, `historial_contactos` e `historial_estado_cuentas`. Hay que aplicarla a `ayni_safe_dev` antes de la prueba manual.
- **Arquitectura:** sin módulos nuevos. Cada módulo guarda sus propias tablas y la autenticación del administrador llega por la composición, como en las rutas existentes. `arquitectura:verificar` debe seguir en 0 infracciones.
- **Web:** `api/cliente.ts`, cuatro páginas nuevas en `paginas/administracion/`, `Panel.tsx` y pruebas Vitest.
- **App:** la app ya filtra las categorías inactivas y abre el marcador con el número. Cambia la presentación de los contactos: agrupados por cobertura, con el nombre visible y «Llamar al <número>».
- **Despliegue:** retirar `ALERTAS_RADIO_M` de la configuración de Render si existe.
