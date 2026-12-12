# Tasks

## 1. Registro previo y base compartida

- [x] 1.1 Registrar en `DESIGN.md` («Ajustes de UI/UX del Sprint 2», estado «acordado el 12/12/2026») los ajustes que exceden la sección: reporte en dos pasos, burbuja «Reporte IA» y pantalla del asistente, rol «icono por servicio», tonos de estado de reporte, banner con paisaje y contenido versión 9. Indicar lo que queda fuera. No cambiar paleta, fuentes, radios ni navegación.
- [x] 1.2 Actualizar `docs/05-diseno-ui/guia-ui.md` con los flujos nuevos (reporte en dos pasos, asistente, Contactos, Avisos, Alertas, Mis reportes, Conoce AyniSafe) y sus estados.
- [x] 1.3 Revisar `Colores` en `tema.dart` y los roles de DESIGN.md: confirmar el ámbar de «En atención» y los fondos suaves de azul, verde y naranja. Si falta alguno, detener la tarea y consultar al responsable en lugar de crear un color.
- [x] 1.4 Crear el componente `MarcaAyniSafe` (símbolo `assets/logo.png` en contenedor blanco + «AyniSafe» escrito, decorativo para el lector de pantalla) y el parámetro `conMarca` de `EstructuraPantalla`. Prueba de widget con texto al 200 %.
- [x] 1.5 Crear la función pura `iniciales(nombre)` y el widget del avatar, con pruebas de nombre vacío, una palabra, dos o más palabras, acentos y espacios.
- [x] 1.6 Crear la función `servicioDeContacto(...)` y el cuadro de icono con color, con pruebas de cada palabra clave, del respaldo de teléfono y de la normalización de acentos. Verificar el contraste de cada par icono/fondo.

## 2. Contenido público versión 9 (API)

- [x] 2.1 Ampliar el esquema de la sección de aplicación en `contenido-publico.json` con los campos opcionales del diseño (pasos, destinatario, mapa, viñetas de «Importante», descripciones de enlaces), con los textos aprobados el 12/12/2026, y subir la versión a 7 conservando `funcionamiento`.
- [x] 2.2 Actualizar `apps/api/openapi.yaml` y las pruebas: `contenido-publico.test.ts` (esquema, versión, viñetas vacías, compatibilidad con `funcionamiento`) y la prueba de contrato. Ejecutar `npm run test:unidad` y `npm run contrato:validar` en `apps/api`.
- [x] 2.3 Comprobar que la web pública sigue leyendo el contenido sin cambios (prueba existente de la portada o verificación manual del responsable).

## 3. Pantallas de bajo riesgo

- [x] 3.1 Activar `conMarca` en inicio de sesión, registro, recuperar contraseña y nueva contraseña. Verificar en pantalla estrecha y con texto al 200 %.
- [x] 3.2 Inicio: reemplazar el icono de escudo con cruz por el logo en su contenedor blanco, a la izquierda del título y el texto.
- [x] 3.3 Perfil: «Mi cuenta» con subtítulo, tarjeta de usuario con avatar de iniciales, nombre, correo e insignia «Cuenta registrada», secciones «Mis datos», «Preferencias» e «Información» con descripciones. Conservar acciones y textos de negocio.
- [x] 3.4 Editar datos: correo como aviso informativo corto y teléfono compartido en su tarjeta «Compartir mi teléfono» con el texto vigente. Pruebas de widget del perfil y de la edición.
- [x] 3.5 Contactos: encabezado, tarjeta de alerta sin número, tarjetas con nombre, institución, número en etiqueta, «Llamar» y el icono de color por servicio; agrupación por cobertura y aviso al pie; sin catálogo aprobado, solo el aviso. Ajustar el botón del caso grave del asistente, que reutiliza el componente. Pruebas con contactos de prueba y sin contactos.
- [x] 3.6 Avisos: encabezado con icono, filtro Todos/Sin leer con contadores, «Marcar todo como leído», agrupación Hoy/Anteriores y tarjetas con punto y texto «Sin leer». Pruebas de filtro, agrupación y lector de pantalla.
- [x] 3.7 Alertas: franja resumen, tarjetas con icono, fichas con marca, «Seleccionar todo/Limpiar», tarjeta de cercanía con las etiquetas «Actualizar mi ubicación» y «Dejar de compartir», nota informativa, «Guardar preferencias» y «Restablecer cambios». Pruebas de restablecer, selección y etiquetas según haya o no ubicación vigente.
- [x] 3.8 Mapa: cabecera con contadores calculados, filtros en tarjeta plegable con «Limpiar» y «Aplicar filtros», y lista «Incidentes en el área» con «Ver todos». Conservar la frase de privacidad de la ubicación. Pruebas de contadores y de aplicar/limpiar.
- [x] 3.9 Mis reportes: subtítulo, buscador por referencia y categoría, pestañas con contadores sobre lo cargado, tarjetas con icono de categoría y estado con color, tarjeta informativa al pie y «Cargar más». Pruebas de búsqueda, pestañas y estados sin depender del color.

## 4. Conoce AyniSafe

- [x] 4.1 Copiar `apps/web/public/portada/10-paisaje-decorativo.webp` a los assets móviles, listarlo en `pubspec.yaml` y anotar su procedencia (imagen ilustrativa generada con IA).
- [x] 4.2 Extender el modelo `ContenidoPublico` con los campos opcionales y construir la pantalla: banner con logo y paisaje, «Finalidad», «¿Cómo funciona?» con los cuatro pasos, «¿A quién se dirige?», «¿Qué verás en el mapa?», «Importante» y los enlaces. Con contenido anterior, mostrar los dos textos previos sin tarjetas vacías.
- [x] 4.3 Pruebas de widget: contenido versión 9, contenido anterior, sin conexión con «Reintentar», lector de pantalla y texto al 200 %.

## 5. Reporte en dos pasos y asistente

- [x] 5.1 Confirmar con el responsable el nombre de la burbuja: confirmado «Reporte IA» el 12/12/2026.
- [x] 5.2 Controlador: añadir el paso actual y la validación del paso 1, y volver al paso 1 ante un error de campo del servidor. Conservar la carga del envío y la idempotencia. Pruebas de continuar con errores, volver sin perder datos y envío desde el paso 2.
- [x] 5.3 Pantalla de reporte: paso 1 con indicador, aviso «Importante», categoría, descripción, momento, preguntas de heridos y evaluación de SAMU, y «Continuar»; paso 2 con ubicación, fotos con la nota de privacidad en tarjeta, teléfono del invitado y «Enviar reporte». Retroceso de Android del paso 2 al paso 1.
- [x] 5.4 Retirar el recuadro del asistente del formulario y crear la burbuja flotante, visible solo en el paso 1, con sesión y con el asistente activo, con relleno para no tapar «Continuar» al 200 %.
- [x] 5.5 Pantalla «Asistente IA para reportar»: descripción, campo con contador (5–1500), «Analizar con IA», aviso de servicio externo, tarjeta «Sugerencia de la IA» con «Editar» y «Usar sugerencia», confirmación de reemplazo y devolución al formulario. Sin «Momento sugerido». Conservar contactos del caso grave, 503/429/401, límite de 12 s y descarte de respuestas tardías.
- [x] 5.6 Ajustar las pruebas existentes del asistente (`asistente_controlador_test.dart`, `asistente_datos_test.dart`, `asistente_pantalla_test.dart`) y del formulario al nuevo flujo; añadir las del paso a paso y la burbuja. Confirmar que `categoriaSugerida` sigue yendo en el envío cuando se usa la sugerencia.

## 6. Cierre y verificación

- [x] 6.1 Ejecutar `flutter analyze` y `flutter test` en `apps/mobile`, y `npm run typecheck` y `npm run test:unidad` en `apps/api`. Informar cuántas pruebas pasaron y cuáles se omitieron, sin ocultar fallos.
- [x] 6.2 Verificar cada pantalla renderizada en el emulador o el dispositivo: estados (carga, vacío, error, sin sesión), teclado, texto al 200 %, pantalla estrecha y TalkBack en las acciones nuevas. Anotar lo verificado y lo que quedó pendiente en la guía UI o la trazabilidad. Las pruebas de contraste no sustituyen la aprobación visual.
- [x] 6.3 Dejar al responsable la prueba manual en el teléfono con la API local: un reporte completo de principio a fin con y sin asistente, el caso grave, Contactos con datos de prueba, Conoce AyniSafe con la versión 9 y sin ella, y Mis reportes con más de una página. No aplicar migraciones: este cambio no tiene.
- [x] 6.4 Actualizar `docs/trazabilidad-entrega.md` con lo implementado y verificado. No hacer commit, despliegue ni archivado de OpenSpec.
