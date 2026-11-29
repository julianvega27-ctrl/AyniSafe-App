# Proposal

## Why

El diagnóstico de consolidación (`docs/revision-consolidacion.md`, secciones 4.2 y 5) encontró que la web y la app siguen declarando como «Aún no disponible» capacidades que existen desde P4, P7 y P8:
- la portada web dice que el reporte, el mapa, las alertas y el seguimiento no están disponibles;
- el contenido público dice que «se incorporarán en próximas entregas»;
- en Inicio de la app, «Ver el mapa» y «Ver alertas» dicen «Aún no disponible»;
- el Perfil declara las preferencias «no disponibles», aunque la pantalla Alertas existe.

Esto contradice el principio «Declarar el estado real» de `PRODUCT.md` y la «primera versión funcional» que exige la rúbrica del Sprint 2. Es el cambio 1 del plan de consolidación (prioridad A). Lo aprobó el responsable el 29/11/2026, junto con la redacción de los nuevos textos de funcionamiento y privacidad para su revisión.

## What Changes

- **Portada web.** El bloque «Estado de la plataforma» refleja las capacidades implementadas:
  - cuenta y perfil;
  - reporte desde la app;
  - seguimiento;
  - mapa en la app;
  - alertas y avisos en la app;
  - acceso institucional y panel.

  «Contactos de emergencia» se deriva del contenido público: solo figura disponible si hay contactos publicados.
- **App, Inicio.** Los accesos rápidos «Ver el mapa» y «Ver alertas» describen su función en lugar de «Aún no disponible».
- **App, Perfil.** La sección Preferencias deja de decir «Aún no disponible» y ofrece un acceso a Alertas, que abre ese destino del shell.
- **Contenido público v3.** Nuevos textos de `app.funcionamiento` y de privacidad, redactados para la revisión del responsable:
  - el funcionamiento describe lo que hace hoy la app, sin prometer despacho ni participación institucional confirmada;
  - la privacidad describe los datos del reporte, de la ubicación, de las fotos, del teléfono del invitado, de las alertas y del mapa público, tal como funcionan hoy.

  Se mantienen el estado «pendiente» de `piloto` y de `contactos`, y el aviso de que la conservación aún no se aplica.
- **Código muerto.** Se elimina `DestinoPendiente`, que ya no usa ningún destino.
- **Pruebas.** Se actualizan las que fijaban los textos obsoletos (`navegacion_perfil_test.dart`, pruebas de la portada y huella del contenido) y se añaden pruebas que impiden volver a declarar no disponible una capacidad existente.

**Fuera de alcance:**
- el texto del teléfono del perfil («por ahora no se comparte con ninguna institución») sigue siendo exacto hasta el cambio 3 (`consolidacion-telefono-contacto`), que lo actualizará;
- los documentos de negocio, `PRODUCT.md` y la guía UI se actualizan en el cambio 2 (`consolidacion-documental`);
- las secciones del panel aún no construidas siguen declarándose «Aún no disponible», porque es su estado real.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `web/portada-publica`: nuevo requisito para que el estado de la plataforma corresponda a las capacidades implementadas, con los contactos derivados del contenido.
- `movil/navegacion-ciudadana`:
  - el Perfil ofrece acceso a Alertas en lugar de preferencias «no disponibles»;
  - Inicio no declara pendientes los destinos operativos;
  - el escenario de navegación sin cuenta describe Alertas con el aviso de que requiere cuenta, no como pendiente.

## Impact

- **Web:**
  - `apps/web/src/paginas/Portada.tsx`;
  - `apps/web/test/portada.test.tsx`;
  - posible ajuste de `apps/web/e2e/local.mjs`, si comprueba el bloque de estado.
- **App:**
  - `lib/presentacion/pantallas/inicio_pantalla.dart`, `perfil_pantalla.dart` y `navegacion/shell_ciudadano.dart`, que pasa el acceso a Alertas al Perfil;
  - se elimina `componentes/destino_pendiente.dart`;
  - `test/navegacion_perfil_test.dart`.
- **API:**
  - `src/modules/consultas/contenido/contenido-publico.json`, que pasa a la versión 3;
  - la huella de la versión 3 en `test/unidad/contenido-publico.test.ts`.

  No cambian el esquema, los endpoints ni OpenAPI.
- **Dependencia:** el responsable aprueba los textos de funcionamiento y privacidad antes de publicarlos como «aprobado».
