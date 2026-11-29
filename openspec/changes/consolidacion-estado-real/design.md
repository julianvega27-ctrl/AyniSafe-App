# Design

## Context

El motivo y el alcance están en `proposal.md`. Puntos de partida observados en el código:

- **Portada web.** `apps/web/src/paginas/Portada.tsx:28-34` define `ESTADO_ACTUAL` como una lista fija, y `EstadoActual` se muestra siempre (línea 170), cargue o no el contenido. El comentario de las líneas 24-27 ya advierte que «hay que actualizarlo cuando se incorpore cada función», y eso no se hizo en P4–P8. El tipo `ContenidoPublico` de la web (`src/api/cliente.ts:325-333`) no declara `contactos`.
- **App, Inicio.** `inicio_pantalla.dart:188-218` define los accesos rápidos con `detalle` fijo. Mapa y Alertas dicen «Aún no disponible», aunque `shell_ciudadano.dart:252-269` los construye operativos.
- **App, Perfil.** `perfil_pantalla.dart:112-122` muestra un `MensajeAccesible` fijo para Preferencias. El shell abre el Perfil con `Navigator.push` (`shell_ciudadano.dart:205-212`) y le pasa solo el controlador y la sesión: no tiene cómo pedir al shell que cambie de destino.
- **Contenido público.** Es la fuente versionada `contenido-publico.json`, validada por `dominio/contenido.ts`. Su prueba `test/unidad/contenido-publico.test.ts:17-42` exige registrar la huella de cada versión: cambiar el texto sin subir la versión falla.
- **Alertas sin sesión.** Ya explica que requiere una cuenta (`alertas_pantalla.dart:211-221`). No hace falta tocarla.

## Goals / Non-Goals

**Goals:**
- Que ningún texto de estado contradiga una capacidad existente, con una prueba por superficie que lo impida.
- Que la portada no vuelva a desincronizarse para los contactos, el único estado que depende de datos.

**Non-Goals:**
- Derivar todo el estado de la portada desde la API. Ver la decisión 1.
- Cambiar el texto del teléfono en el Perfil. Corresponde al cambio 3.
- Modificar el panel: sus secciones «Aún no disponible» son reales.

## Decisions

1. **Estado de la portada: lista fija actualizada, más los contactos derivados del contenido.**
   - **Alternativa descartada:** un endpoint de «capacidades» en la API. Añade contrato, OpenAPI y pruebas para algo que cambia solo con un despliegue.
   - **Decisión:** se mantiene la lista fija para las capacidades de código, que solo cambian con un despliegue de la web. Los contactos, que dependen de un dato publicable, se derivan de `contactos.items` cuando el contenido cargó; mientras carga o si falla, esa fila se omite.
   - **Tipo web:** se añade `contactos: { estado; items: readonly unknown[] }`, de solo lectura. La portada usa solo el número de contactos: nunca muestra números de teléfono (spec existente).
   - **Prueba:** fija la lista exacta, para que el próximo cambio la revise de forma explícita.
2. **Acceso a Alertas desde el Perfil mediante un callback.**
   - `PerfilPantalla` recibe `alAbrirAlertas`. El shell lo implementa con `Navigator.pop` del Perfil seguido de `_navegar(Destino.alertas)`, igual que otros destinos del Drawer.
   - **Alternativa descartada:** empujar `AlertasPantalla` sobre el Perfil. Duplicaría la instancia del destino y rompería la regla de que cada destino conserva su estado en el shell.
3. **Accesos rápidos de Inicio:** solo cambia el `detalle`.
   - Mapa: «Incidentes publicados».
   - Alertas: «Elige qué alertas recibir».

   El destino y el icono no cambian. Sin sesión, Alertas ya explica que requiere una cuenta.
4. **Contenido v3: borrador para aprobación.** Los textos se publican con estado `aprobado` solo después de que el responsable los revise (tarea 1.1). Hasta entonces la versión 2 sigue vigente. Se mantienen sin cambios:
   - `finalidad`, `desarrolladores`, `piloto` (pendiente) y `contactos` (pendiente, vacío);
   - la sección de conservación, porque sigue siendo exacta hasta el cambio 10.

   La fecha `actualizadoAt` es la de la aprobación.
5. **Se borra `DestinoPendiente`.** No tiene usos en `lib` ni en `test`. Si un destino futuro lo necesitara, la spec «Destinos no construidos» se cumple con `TarjetaMensaje`.

### Borrador de textos para revisión (contenido v3)

Se describe lo que el sistema hace hoy. No se promete despacho ni la participación confirmada de las instituciones. El teléfono figura como «no lo ve ningún operador», que es exacto hasta el cambio 3.

**`app.funcionamiento`:**

> AyniSafe es un proyecto académico en desarrollo. Desde la app puedes reportar un incidente con tu cuenta o como invitado: eliges la categoría, describes lo que pasa, marcas el punto en el mapa y, si quieres, adjuntas hasta tres fotos. El reporte se dirige a la institución que corresponde según la categoría y el distrito (PNP, Bomberos, SAMU o Serenazgo), y un operador lo revisa. Puedes seguir su estado en «Mis reportes» o, como invitado, con tu código. Los incidentes verificados se muestran en el mapa de la app y, con cuenta, puedes recibir alertas de tu zona dentro de la app. Durante el piloto no está confirmada la participación de las instituciones: registrar un reporte no garantiza que una institución lo atienda. AyniSafe no despacha emergencias: en una situación urgente comunícate con los servicios de emergencia de tu localidad.

**`privacidad.secciones`.** Se modifican o añaden las secciones 2, 3, 5, 6 y 7. Las secciones 1, 4 y 8 conservan su texto.

1. **Qué datos guardamos.** Sin cambios: nombre, correo, contraseña protegida, sesión y teléfono opcional.
2. **Lo que guardamos de un reporte** (nueva):
   > Guardamos la categoría, la descripción, la fecha y la hora, el punto que marcaste, tus respuestas sobre heridos y, si las adjuntas, hasta tres fotos, a las que quitamos los datos de ubicación y del dispositivo. Si reportas como invitado, también guardamos el teléfono de contacto y una versión protegida de tu código secreto, que solo sirve para consultar el estado de tu caso.
3. **Quién ve tu reporte** (nueva):
   > Lo ven los operadores de las sedes que participan en el caso según la categoría y el distrito; cada vez que abren una foto queda registrado. No ven tu nombre, tu correo ni tu teléfono. La evaluación rápida para el SAMU solo la ven los operadores del SAMU que participan en el caso y tú. El administrador no ve el contenido de los reportes.
4. **Tu teléfono.** Sin cambios. El cambio 3 lo actualizará.
5. **Mapa público** (nueva):
   > Cuando un operador verifica un incidente, puede mostrarse en el mapa de la app durante un máximo de siete días o hasta su cierre, con su categoría, distrito, punto exacto, estado y antigüedad. Nunca se muestran la descripción, las fotos, tu identidad, tu teléfono, tu código ni datos de salud. El punto exacto puede señalar un lugar como un domicilio; el operador puede reservar un caso para que no aparezca como punto.
6. **Alertas y ubicación** (nueva):
   > Las alertas requieren una cuenta y empiezan desactivadas. Si compartes tu ubicación para alertas de cercanía, guardamos una sola lectura durante 24 horas y puedes borrarla cuando quieras. Las alertas muestran categoría, distrito y antigüedad, sin coordenadas. «Mi ubicación» en el mapa calcula distancias solo en tu teléfono y no la envía. Las notificaciones push aún no están activas: los avisos se consultan dentro de la app.
7. **Lo que no pedimos** (modificada):
   > No pedimos DNI. Solo pedimos tu ubicación cuando pulsas «Usar mi ubicación» al reportar, «Mi ubicación» en el mapa o «Compartir mi ubicación para alertas».
8. **Conservación y eliminación.** Sin cambios.

## Risks / Trade-offs

- **[Riesgo] La lista fija de la portada vuelve a quedar atrás en otro cambio.** → La prueba fija la lista exacta, y la tarea de cierre de cada cambio que añada una capacidad ciudadana debe revisarla. Se deja anotado en el comentario de `ESTADO_ACTUAL`.
- **[Riesgo] Los textos de privacidad describen el estado de hoy y caducan con los cambios 3, 10 y 13** (teléfono, conservación y push). → Cada uno de esos cambios incluye en sus tareas actualizar la sección afectada y subir la versión del contenido.
- **[Compromiso] Contenido v3 sin aprobación.** Si el responsable no aprueba los textos, se entregan la portada y la app corregidas, y el contenido sigue en v2 con el párrafo obsoleto. Queda como pendiente explícito.

## Migration Plan

No hay migración de BD ni cambio de contrato. Despliegue normal de la API, la web y la app. Para volver atrás, se revierte el commit; la versión 2 del contenido sigue siendo válida para los clientes.
