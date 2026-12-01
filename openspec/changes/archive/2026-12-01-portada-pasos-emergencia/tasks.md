# Tasks

## 1. Textos para aprobación

- [x] 1.1 Presentar al responsable los textos propuestos de `guia` (los del final de este archivo). Registrar en `docs/validacion/consolidacion-portada-pasos-emergencia.md` si los aprueba (con la fecha) o si quedan pendientes. Verificar que la decisión quede escrita antes de la tarea 2.3.

## 2. API: sección `guia` en el contenido público

- [x] 2.1 Extender el tipo y el validador del dominio de contenido (`apps/api/src/modules/consultas/dominio/contenido.ts`) con `guia`:
  - claves permitidas;
  - aprobada exige aviso, exactamente 4 pasos con título y texto no vacíos, y nota del piloto;
  - pendiente, sin texto.

  Verificar con casos nuevos en `apps/api/test/unidad/contenido-publico.test.ts`: aprobada válida, 3 pasos, paso vacío, sin aviso y pendiente con texto.
- [x] 2.2 Añadir `guia` al esquema `ContenidoPublico` de `apps/api/openapi.yaml` y subir `info.version` a 0.18.0. Verificar con la validación del OpenAPI y la prueba de contrato del contenido.
- [x] 2.3 Incorporar `guia` a `contenido-publico.json`, en la versión 6, con fecha 01/12/2026:
  - aprobada con los textos de la tarea 1.1 si el responsable los aprobó;
  - pendiente en caso contrario.

  Verificar con la prueba de la fuente y con `GET /publico/contenido` en local.
- [x] 2.4 Comprobar que la app móvil sigue funcionando con la respuesta ampliada: ejecutar `flutter test test/contenido_v2_test.dart` y añadir un caso con `guia` si la prueba no cubre claves desconocidas.

## 3. Web: franja de emergencia y pasos

- [x] 3.1 Tipar en `apps/web/src/api/cliente.ts` la sección `guia` y los campos de `contactos.items` que usa la portada. Verificar con `tsc`.
- [x] 3.2 Franja de emergencia en `Portada.tsx`:
  - aviso de `guia` si está aprobada;
  - contactos con `distritoId` nulo, con institución, nombre y número;
  - un enlace `tel:` con el nombre «Llamar a <institución> al <número>»;
  - sin aviso ni contactos, sin franja.

  Verificar con pruebas en `apps/web/test/portada.test.tsx` para los cuatro escenarios de la especificación.
- [x] 3.3 «Cómo funciona» en cuatro pasos (lista ordenada) con la nota del piloto si `guia` está aprobada; si no, el párrafo de `app.funcionamiento`. Verificar con pruebas de ambos casos y con axe en la prueba de accesibilidad de la portada.
- [x] 3.4 Ajustes de disposición, con los estilos centrales de la portada y sin colores nuevos:
  - «Alcance del piloto» como línea compacta con «Aún no disponible»;
  - «Estado de la plataforma» en rejilla, conservando «En esta versión»;
  - desarrolladores junto al pie;
  - el hero con «Conocer la plataforma» como acción principal.

  Verificar que las pruebas de estado de la plataforma siguen pasando y revisar el renderizado a 1440 px y 390 px, y con texto al 200 %.
- [x] 3.5 Registrar en `DESIGN.md` (Ajustes del Sprint 2) la franja, los pasos y la rejilla. Verificar que el texto describe lo implementado.

## 4. Integración

- [x] 4.1 Ejecutar las pruebas de la API (Jest), la web (Vitest, lanzada desde `D:\`) y la app móvil afectada. Comprobar la portada en local con contactos y con `guia` pendiente y aprobada. Guardar los resultados y las capturas en la evidencia de validación.

## Textos propuestos (pendientes de aprobación)

- **Aviso:** «AyniSafe no despacha emergencias. En una situación urgente, comunícate con los servicios de emergencia de tu localidad.»
- **Paso 1 · Reporta desde la app:** «Con tu cuenta o como invitado: eliges la categoría, describes lo que pasa, marcas el punto en el mapa y, si quieres, adjuntas hasta tres fotos.»
- **Paso 2 · Llega a quien corresponde:** «El reporte se dirige a la institución según la categoría y el distrito (PNP, Bomberos, SAMU o Serenazgo).»
- **Paso 3 · Un operador lo revisa:** «Los incidentes verificados se muestran en el mapa de la app.»
- **Paso 4 · Sigue tu reporte y recibe alertas:** «En «Mis reportes» o, como invitado, con tu código. Con cuenta, recibes alertas de tu zona dentro de la app.»
- **Nota del piloto:** «Durante el piloto no está confirmada la participación de las instituciones: registrar un reporte no garantiza que una institución lo atienda.»

## Workflow follow-up

- Prueba manual del responsable en la portada local.
- Con el PR fusionado: sincronizar las especificaciones y archivar el cambio en `main`.
