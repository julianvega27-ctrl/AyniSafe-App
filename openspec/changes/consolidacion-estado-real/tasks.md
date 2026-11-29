# Tasks

- **Suites:** durante la implementación solo se ejecutan las afectadas. Las suites completas de la web, Flutter y la API se ejecutan una vez, en el grupo 5.
- **Evidencia:** se registra en `docs/validacion/consolidacion-estado-real.md`.

## 1. Contenido público v3 (API)

- [x] 1.1 Revisión del responsable de los borradores de `design.md` («Borrador de textos para revisión»). Verificación: aprobación registrada en la evidencia, con la fecha y los cambios pedidos.
- [x] 1.2 `contenido-publico.json` pasa a la versión 3, con `actualizadoAt` de la aprobación, el `app.funcionamiento` aprobado y las secciones de privacidad aprobadas. `piloto` y `contactos` siguen pendientes. Se registra la huella de la versión 3 en `test/unidad/contenido-publico.test.ts`. Verificación: `npm run test:unidad -- contenido-publico` y la prueba de integración `contenido-publico.test.ts` aprobadas.

## 2. Portada web

- [x] 2.1 Añadir `contactos` (estado e items, de solo lectura) al tipo `ContenidoPublico` de `src/api/cliente.ts`, sin mostrar números. Verificación: `npm run typecheck` en `apps/web`.
- [x] 2.2 Actualizar `ESTADO_ACTUAL` en `Portada.tsx` con las seis capacidades implementadas y derivar «Contactos de emergencia» del contenido cargado (se omite mientras carga o si falla). Actualizar el comentario para que cada cambio con una capacidad ciudadana nueva revise la lista. Verificación: pruebas nuevas en `test/portada.test.tsx`:
  - lista exacta «En esta versión»;
  - contactos «Aún no disponible» con `items` vacío;
  - contactos disponibles con un contacto, sin mostrar el número;
  - fila omitida durante la carga y tras un fallo.
- [x] 2.3 Revisar si `e2e/local.mjs` comprueba el bloque de estado y ajustarlo si lo hace. Verificación: búsqueda en `e2e/` documentada en la evidencia; el e2e real queda para la prueba manual del responsable.

## 3. App: Inicio y Perfil

- [x] 3.1 Cambiar en `inicio_pantalla.dart` el `detalle` de los accesos rápidos: Mapa, «Incidentes publicados»; Alertas, «Elige qué alertas recibir». Verificación: prueba de widget en `navegacion_perfil_test.dart` que comprueba que Inicio, con y sin sesión, no muestra «Aún no disponible» y que cada acceso abre su destino.
- [x] 3.2 `PerfilPantalla` recibe `alAbrirAlertas`. Preferencias muestra un acceso «Alertas» en lugar del aviso. El shell cierra el Perfil y navega a `Destino.alertas`. Verificación:
  - se sustituye la aserción de `navegacion_perfil_test.dart:308` («aquí podrás elegir…») por la ausencia de «Aún no disponible» y la presencia del acceso;
  - prueba nueva: tocar el acceso cierra el Perfil, abre Alertas y consulta las preferencias una vez, sin pedir permisos.
- [x] 3.3 Eliminar `componentes/destino_pendiente.dart`. Verificación: `flutter analyze` sin problemas; la búsqueda de `DestinoPendiente` en `lib` y `test` no encuentra nada.

## 4. Coherencia de la guía y la evidencia

- [x] 4.1 Guía UI: actualizar solo las filas de esta superficie (`guia-ui.md:129-131`: Inicio, destinos y Perfil). El resto lo actualiza el cambio 2. Verificación: las filas citan el comportamiento de las specs delta.
- [x] 4.2 Crear `docs/validacion/consolidacion-estado-real.md` con las decisiones, la aprobación de los textos, los comandos, los resultados y lo no verificado. Verificación: el informe enlaza las pruebas de los grupos 1 a 3.

## 5. Verificación integrada

- [x] 5.1 Web: `npx vitest run`, `npm run lint`, `npm run typecheck` y `npm run build`. Verificación: todo aprobado y registrado en la evidencia.
- [x] 5.2 Flutter: `flutter analyze` y `flutter test`. Verificación: todo aprobado y registrado.
- [x] 5.3 API: `npm run test:cobertura` (con PostgreSQL de pruebas) y `npm run contrato:validar`, para confirmar que el contrato no cambia. Verificación: aprobados y registrados.
- [x] 5.4 Prueba manual del responsable: portada en escritorio y a 390 px; Inicio y Perfil → Alertas en Android. Verificación: resultado anotado en la evidencia; sin esa prueba, queda como no verificado.

## Workflow follow-up

- Commits separados: especificación, implementación (API, web y app) y evidencia; PR y CI.
- Tras la aceptación, sincronizar las specs y archivar el cambio con el flujo de OpenSpec.
