# Proposal

## Why

La app móvil terminó la integración visual (P2) y el responsable pidió, con capturas de referencia, mejorar la composición de diez pantallas y reunir el logo propio en acceso e Inicio. Las capturas son maquetas de composición, no lo implementado. Parte de lo que muestran cabe en la sección «Ajustes de UI/UX del Sprint 2» de DESIGN.md (distribución, jerarquía tipográfica con la escala existente, errores como tarjeta), pero otra parte la excede y debe acordarse y registrarse antes de implementarse: el reporte en dos pasos, la burbuja del asistente, los iconos de color por servicio y por estado, el contenido público versión 9 y el banner con paisaje.

## What Changes

1. **Acceso:** el símbolo propio con «AyniSafe» escrito en todas las pantallas de acceso (inicio de sesión, registro, recuperar y nueva contraseña), desde un único componente.
2. **Perfil y Editar datos:** «Mi cuenta», tarjeta de usuario con avatar de iniciales (sin imagen subida), secciones con descripción, correo como aviso corto y teléfono compartido en su tarjeta.
3. **Reporte en dos pasos:** el formulario se parte en «Nuevo reporte» (paso 1) y «Ubicación y evidencia» (paso 2). El recuadro inline del asistente se **reemplaza** por la burbuja «Reporte IA» (solo paso 1) que abre la pantalla «Asistente IA para reportar». No se añade «Momento sugerido».
4. **Inicio:** el logo propio sustituye al icono de escudo con cruz en «¿Necesitas reportar?».
5. **Mapa:** cabecera, tres contadores calculados, filtros en tarjeta colapsable y lista «Incidentes en el área».
6. **Contactos:** cabecera, tarjeta de alerta sin número escrito a mano, tarjetas con «Llamar» e iconos de color por servicio. Sin catálogo aprobado sigue mostrándose el aviso, nunca números de la maqueta.
7. **Avisos:** filtro Todos/Sin leer, agrupación Hoy/Anteriores y tarjetas con campana.
8. **Alertas:** franja resumen, tarjetas con icono, selección rápida, cercanía en tarjeta y «Restablecer cambios».
9. **Conoce AyniSafe:** banner con logo y paisaje, pasos, destinatario, mapa y viñetas de «Importante». Pasa por **contenido público versión 9** (API, OpenAPI y pruebas), con el párrafo `funcionamiento` conservado.
10. **Mis reportes:** buscador, pestañas por estado, tarjetas con icono de categoría y estado con color de la paleta existente.

Fuera de este cambio: foto de perfil real, vista «Tu cuenta en AyniSafe», momento sugerido, prioridad en el mapa, Satélite, escala y contorno del mapa, «Mi institución» y «Guía de emergencias», botón «Filtros» de Mis reportes, insignia de estado en Avisos y cualquier cambio de navegación, paleta, fuentes o radios.

## Capabilities

### New Capabilities
<!-- Ninguna: todo el comportamiento pertenece a capacidades existentes. -->

### Modified Capabilities
- `movil/reporte-incidente`: formulario en dos pasos; el recuadro del asistente pasa a burbuja y pantalla propia, con la tarjeta «Sugerencia de la IA»; «Llamar» en el caso grave.
- `movil/navegacion-ciudadana`: logo en Inicio, perfil con avatar de iniciales, Editar datos y pantalla Contactos.
- `movil/mapa-publico`: cabecera con contadores, filtros en tarjeta y lista «Incidentes en el área».
- `movil/avisos-alertas`: composición de Avisos con filtro y agrupación; Alertas con resumen, selección rápida y etiquetas de ubicación.
- `movil/seguimiento-incidentes`: Mis reportes con buscador, pestañas por estado e iconos.
- `consultas/contenido-publico`: estructura de «Conoce AyniSafe» (versión 9) y botón «Llamar» de los contactos.
- `plataforma/fidelidad-visual`: logo en acceso, iconos por servicio y por estado con la paleta existente, y registro previo en DESIGN.md.

## Impact

- **App Flutter (`apps/mobile`):** `EstructuraPantalla`, `reporte_pantalla.dart` y su controlador, pantalla del asistente nueva, `inicio_pantalla.dart`, `perfil_pantalla.dart`, `editar_perfil_pantalla.dart`, contactos en `shell_ciudadano.dart` y `bloque_contactos.dart`, `mapa_pantalla.dart`, `avisos_pantalla.dart`, `alertas_pantalla.dart`, `seguimiento_pantallas.dart`, `contenido_publico_pantalla.dart`, `assets/` (paisaje) y `pubspec.yaml`. Pruebas de widget nuevas o ajustadas.
- **API (`apps/api`):** solo el ajuste 9: `contenido-publico.json` versión 9, su esquema, `openapi.yaml` y las pruebas de contenido. Ningún otro ajuste toca la API ni la base de datos.
- **Web:** debe seguir funcionando con la versión 9 (se conserva `funcionamiento`).
- **Documentos:** `DESIGN.md` (registrar antes de implementar), `docs/05-diseno-ui/guia-ui.md` y, si cambian los flujos, `docs/trazabilidad-entrega.md`.
- **Specs archivadas:** `asistente-redaccion-reporte` ya está archivada. Aquí solo se modifican los requisitos vigentes de `movil/reporte-incidente` mediante deltas; la spec archivada no se reescribe.
- **Sin dependencias nuevas.** No hay migraciones.
