# Evidencia: portada con pasos y franja de emergencia

- **Cambio OpenSpec:** `portada-pasos-emergencia`.
- **Fecha:** 01/12/2026.
- **Decisión del responsable (01/12/2026):** cambiar el acuerdo de la portada pública, que prohibía números de emergencia y mostraba «Funcionamiento» como un único párrafo. Se eligió el camino de cambiar la especificación frente a mejorar solo la disposición.

## Aprobación de textos

El responsable **aprobó el 01/12/2026** estos textos de la sección `guia` del contenido público. Se publican en la versión 6.

| Elemento | Texto aprobado |
|---|---|
| Aviso | AyniSafe no despacha emergencias. En una situación urgente, comunícate con los servicios de emergencia de tu localidad. |
| Paso 1 · Reporta desde la app | Con tu cuenta o como invitado: eliges la categoría, describes lo que pasa, marcas el punto en el mapa y, si quieres, adjuntas hasta tres fotos. |
| Paso 2 · Llega a quien corresponde | El reporte se dirige a la institución según la categoría y el distrito (PNP, Bomberos, SAMU o Serenazgo). |
| Paso 3 · Un operador lo revisa | Los incidentes verificados se muestran en el mapa de la app. |
| Paso 4 · Sigue tu reporte y recibe alertas | En «Mis reportes» o, como invitado, con tu código. Con cuenta, recibes alertas de tu zona dentro de la app. |
| Nota del piloto | Durante el piloto no está confirmada la participación de las instituciones: registrar un reporte no garantiza que una institución lo atienda. |

`app.finalidad` y `app.funcionamiento` (versión 5, aprobados) no cambian: la app móvil los sigue usando.

## Qué se implementó

| Parte | Cambio |
|---|---|
| Contenido público | Versión 6 (01/12/2026) con la sección `guia` aprobada. El validador exige el aviso, exactamente 4 pasos con título y texto, y la nota del piloto; pendiente, sin texto. Huella de la versión 6 registrada en la prueba de la fuente. |
| OpenAPI | `openapi.yaml` 0.18.0: `ContenidoPublico.guia` (pasos con `minItems`/`maxItems` 4). Validado con `npm run contrato:validar`. |
| Portada web | Franja de emergencia con el aviso y los contactos publicados de todo el piloto, como enlaces `tel:` («Llamar a PNP al 105…»). «Cómo funciona» en 4 pasos (lista ordenada) y la nota del piloto; con `guia` pendiente, el párrafo de funcionamiento. Alcance del piloto compacto, estado en rejilla, desarrolladores junto al pie y el hero con «Conocer la plataforma». |
| App móvil | Sin cambios de código: ignora `guia` y sigue usando `app.funcionamiento`. |

## Pruebas y verificación (01/12/2026)

| Verificación | Resultado |
|---|---|
| API, suite completa (Jest, BD de prueba) | 111 suites, **1762/1762** aprobadas. Incluye 2 casos nuevos de `guia` en `contenido-publico.test.ts` y las pruebas de integración del contenido, el contrato y los contactos. |
| Contrato OpenAPI | Válido (OpenAPI 3.1.0). |
| Web (Vitest, desde `D:\`) | 21 archivos, **273/273** aprobadas. Hay 6 nuevas: los cuatro escenarios de la franja, los pasos y axe sin violaciones con la franja y los pasos. `tsc` y ESLint sin errores. |
| App móvil (`flutter test`) | `contenido_v2_test.dart` (caso nuevo con `guia` aprobada), `acceso_pantalla_test.dart` y `navegacion_perfil_test.dart`: **59/59** aprobadas. |
| API local | Arranca con la versión 6 y `GET /publico/contenido` responde 200 con `guia` aprobada y los 4 contactos de `ayni_safe_dev`. |
| Renderizado (Chrome sin interfaz, contra la API y la base de datos locales) | Capturas en [capturas-portada/](capturas-portada/): antes y después a 1440 px y 390 px, y a 390 px con el texto al 200 %. Con el texto al 200 % no hay desplazamiento horizontal (ancho del documento 390 = ancho de la vista). |

## Límites

- El contraste y el foco se apoyan en roles existentes de la portada. No se midieron con una herramienta de contraste sobre el render ni con lector de pantalla (TalkBack o NVDA).
- Los enlaces `tel:` en escritorio dependen del sistema; el número queda visible como texto.
- En Render los contactos se crean desde el panel. Sin contactos de todo el piloto, la franja muestra solo el aviso.
- Falta la prueba manual del responsable.
