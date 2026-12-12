---
name: AyniSafe
description: Réplica visual del proyecto de incidencias de referencia, adaptada a las reglas de AyniSafe.
---

# Design System: AyniSafe

Actualizado: 24 de noviembre de 2026.

Estado: **dirección elegida; P2.1 (portada, acceso, activación) y P2.2 (panel institucional) implementados y comparados en web; tema, formularios y navegación Flutter implementados y comparados en Android real (Samsung, Android 16); TalkBack y CI pendientes**. La petición «Todo debe ser igual a UI del otro proyecto, luego veremos mejoras» sustituye la exploración visual anterior. No abrir otra ronda de estilos ni mezclarla con las maquetas de `.impeccable/mocks/`. La [evidencia P2](docs/validacion/p2-replica-visual.md) distingue pruebas funcionales, comparación renderizada y límites; no se declara igualdad de todo el sistema.

## Overview

La web y la app móvil reproducen la apariencia de sus respectivas superficies en `Proyecto_incidencias_400par`: composición, colores, tipografía, densidad, espacios, bordes, radios, iconos, imágenes, tablas, formularios y estados de interacción. La UI móvil de referencia y la web tienen sus propias variantes; no homogeneizarlas inventando una tercera estética.

Referencia de origen: `D:\UNSCH\2026-II\Arquitectura de Software\Proyectos\Proyecto_incidencias_400par`, commit `efc1bce8c29b3c88487e36e10a324c71ae9c2029`. La captura de la bandeja aportada por el responsable es evidencia visual complementaria. El repositorio fija la referencia completa; una captura aislada no define el resto de pantallas ni el comportamiento del producto.

Fuentes web: `apps/admin/src/App.jsx`, `style.css`, `ui.jsx`, `PriorityBadge.jsx`, páginas y componentes de cuenta/notificaciones; recursos en `apps/admin/public/`. Fuentes móviles: `apps/mobile/lib/app.dart` y `screens/`. No modificar el origen al extraer.

**Límites:** se conservan el nombre AyniSafe, el lema y las decisiones funcionales de los documentos 03/09/11. El aspecto idéntico no importa roles extra, recepción telefónica, siete estados, acceso sanitario ampliado ni datos DEMO. Los controles nuevos requeridos por AyniSafe usan el mismo lenguaje visual de su superficie de referencia. Los textos de estados/prioridad siguen el vocabulario aprobado, dentro de las mismas formas de etiqueta.

Este archivo es la autoridad documental visual. La guía UI describe rutas y flujos; PRODUCT.md resume producto y marca; OpenSpec concreta comportamiento y adaptación técnica. Las observaciones siguientes son extracción del código de origen, no resultados de una revisión renderizada ni una tabla completa de todos sus estilos.

## Colors

Preservar los colores por componente y superficie del origen. Valores observados:

| Uso | Web | Móvil |
|---|---|---|
| Fondo general | `#F4F7F7` | `#EFF6F7` |
| Superficie | Blanco | Blanco |
| Texto/identidad estructural | Texto `#203843`, barra lateral `#133941` | Cabecera `#123B46` |
| Acción/acento | Enlace `#0E7774`, marca `#177571` | Principal `#086C63`, semilla `#087C72` |
| Selección | Navegación `#25525A`, marca activa `#7AD8AB` | Indicador `#C5EFE4`, fila seleccionada `#D8F3EB` |
| Borde de contenedor | `#E3EBEC` | `#DCE9ED` |

Insignias web de prioridad: Normal texto/fondo/borde `#1E40AF / #EFF6FF / #BFDBFE`; Alta `#92400E / #FFFBEB / #FCD34D`; roja del origen `#991B1B / #FEF2F2 / #F87171`; gris `#475569 / #F1F5F9 / #CBD5E1`. Conservar el estilo azul/ámbar/rojo/gris. En AyniSafe, la roja se llama Urgente y la gris Sin evaluar; Baja y Sin evaluar no son equivalentes de negocio. Alta y Urgente conservan símbolo de alerta. El origen de la propuesta/revisión se informa con el mismo estilo de metadatos existente.

La tabla anterior recoge valores base. En las superficies públicas prevalecen las sobrescrituras finales de `style.css`, ya portadas en P2.1: fondo radial verde/crema, cabecera `#143F40` con divisor `#E3B562`, marca clara `#F2F8ED`, acción de cabecera dorada `#E8BC72` y texto `#203D35`; CTA inferior degradado `#174C47 → #226858` con botón `#F0C583`; pie `#153F3B`. Mantener esa cascada: no volver a los valores iniciales al modificar una pantalla pública. Se reutilizan roles centrales de texto para contrastes AA; las diferencias medidas quedan en la evidencia, no son otra paleta propuesta.

La tabla de prioridades por categoría es política del documento 11, no una decisión visual. Conservar FIFO; el color no ordena la bandeja.

## Typography

Web: DM Sans para cuerpo y controles, Manrope para títulos, con los pesos y métricas del origen. La hoja de origen las importa desde Google Fonts; para reproducirlas en destino, preparar recursos locales equivalentes y ajustar la carga conforme a la política de recursos, sin sustituir las familias por otra elección estética.

P2.1 sirve ambas familias desde `apps/web/public/fuentes/` con sus licencias OFL: DM Sans 400–700 y Manrope 400–800, sin síntesis artificial. Sus archivos variables conservan las familias y pesos declarados por la referencia. Las métricas textuales portadas se expresan en rem con equivalencia inicial a 16 px para permitir ampliación; controles de al menos 48 y bordes/estados accesibles conservan el contrato destino.

Móvil: conservar la tipografía Material/plataforma usada por ThemeData del origen, sin inyectar las familias web.

Valores web observados: título principal 2rem, interlineado 1.18 y tracking -.035em; título secundario 1.12rem; tabla 12px; encabezados de tabla 10px, mayúsculas, tracking .08em; botones 12px/700; insignias 12px/700. Son mediciones del CSS, no permiso para reducir el texto del dispositivo. Extraer también las sobrescrituras por pantalla y breakpoint antes de implementar: prevalece el estilo efectivamente aplicado.

## Layout

Web: replicar `app-shell`, sidebar, topbar y área de trabajo del origen. Valores base observados: lateral 248px, cabecera 72px, contenido con máximo 1540px y padding 34px 38px 60px; conservar las variaciones responsive de la hoja, sin reemplazarlas por breakpoints inventados. Portada y acceso replican sus páginas equivalentes, no el marco mínimo actual de AyniSafe.

Tablas: misma anatomía de columnas, encabezado claro, divisores, altura de filas, metadatos e insignias de la referencia, adaptando datos y acciones a permisos reales. El estado y la verificación se muestran separados.

Móvil: reproducir AppBar con acceso a perfil, Drawer y barra inferior del origen. Barra inferior: Inicio, Reportar, Mapa y Contactos; Alertas, información, Perfil y Mis reportes mediante el menú según sesión. Para el código secreto de invitado y flujos de cuenta usar componentes del origen, sin conceder historial privado a quien no tiene cuenta. Esta elección sustituye la barra anterior Inicio/Mapa/Mis reportes/Alertas; no elimina esas capacidades, cambia su ubicación.

## Elevation & Depth

Conservar elevación y gradientes donde existen en el origen. Web: panel base con sombra `0 5px 22px rgba(24,59,67,.035)`; menús/notificaciones mantienen sus sombras y niveles propios. Móvil: tarjetas blancas con elevación cero y Drawer con cabecera degradada de `#123B46` a `#087C72`. No eliminar sombras o gradientes por una preferencia nueva.

## Shapes

Web: panel base radio 14px; botón base 9px; insignia de prioridad 7px con borde de 1px, roja 2px; conservar las variantes de cada componente. Móvil: tarjetas radio 22px, campos y botones radio 16px; botón principal mínimo 52 de alto. No imponer el radio 12 anterior de AyniSafe a la referencia.

## Components

Reutilizar o adaptar los componentes del origen manteniendo apariencia e interacción, con implementación TypeScript en web y Flutter en móvil. Extraer CSS y estados efectivos, no solo los valores base de este resumen.

- Marco, navegación y cuenta: App/Shell, AccountMenu y Notifications del origen.
- Contenedores, campos, mensajes y vacíos: ui.jsx y sus estilos; mismos alineamientos, márgenes y feedback.
- Bandeja y detalle: páginas Incidents, filtros, tabla e insignias; cuatro estados y resultados de cierre de AyniSafe.
- Formulario ciudadano: report.dart, con punto obligatorio, teléfono obligatorio solo para invitado y evaluación de una persona principal.
- Contraseña y sesión: conservar apariencia de los controles, conectados a Identidad destino; no importar JWT/refresh ni reglas de acceso ajenas.
- Historial, resumen, mapa, perfil, alertas y directorio: sus equivalentes del origen, mostrando solo capacidades y datos reales autorizados.
- Recursos: inventariar logo.png, community-hero.png e iconos; adaptar el nombre a AyniSafe y revisar los recursos antes de distribuir. No afirmar que un logotipo de origen ya es una marca oficial de AyniSafe.

El estilo de mensajes, carga, error, vacío, hover, foco, pulsación y deshabilitado también forma parte de la réplica. Si el origen no tiene un flujo necesario, extender sus componentes; no iniciar una dirección gráfica nueva.

Implementación web P2.1: `src/estilos.css` y `src/diseno/colores.ts` mantienen los roles centrales; `src/diseno/referencia-publica.css` conserva la cascada pública extraída, y `adaptacion-publica.css` conecta los componentes destino y sus requisitos accesibles. No introducir variantes de pantalla fuera de esos puntos centrales. Portada usa contenido versionado; acceso y activación conservan sus controles y estados. La ilustración es una copia del origen; su `logo.png` es el símbolo Flutter y no se adoptó como logotipo de AyniSafe (el logotipo propio se describe en «Logotipo»).

Implementación web P2.2: `src/diseno/referencia-institucional.css` contiene la cascada efectiva de `.app-shell`, `.sidebar`, `.topbar`, cuenta, avisos y `.panel` del origen, con sus sobrescrituras finales a 900/700/600 px; `componentes/MarcoInstitucional.tsx` reproduce Shell, AccountMenu y Notifications. Adaptaciones registradas: contenedor de marca blanco con el símbolo de AyniSafe (no el símbolo Flutter), «Aún no disponible» en cada destino del lateral, campana sin contador ni consultas, menú de cuenta con identidad y cierre (sin perfil web), pie lateral con nombre y lema (sin «Datos DEMO»), objetivos de 48 y texto de cabecera/antetítulo en roles centrales por contraste AA.

Implementación móvil P2.3–P2.4: `presentacion/tema.dart` porta el ThemeData del origen (semilla `#087C72`, principal `#086C63`, secundario `#365CC9`, fondo/AppBar `#EFF6F7`/`#123B46`, tarjetas radio 22 y borde `#DCE9ED`, campos y botones radio 16, FilledButton 52, NavigationBar con indicador `#C5EFE4`, ListTile seleccionado `#D8F3EB`). `componentes/tarjeta_mensaje.dart` porta MessageCard/ScreenPadding; `navegacion/shell_ciudadano.dart` porta CitizenShell (AppBar con control de cuenta, Drawer con cabecera degradada y barra Inicio/Reportar/Mapa/Contactos). Adaptaciones medidas: borde de campo `#6B8A92` (el `#C8DCE1` del origen da 1,42:1), degradado del bloque «Reportar» sin el tercer tono `#209B86` bajo texto blanco, cuerpo de 16, etiqueta de campo persistente, control de cuenta de 48 de alto con el aspecto del chip y roles de mensaje con color semántico en el icono. Perfil con la composición de `profile.dart` («Mi perfil», tarjetas con icono, salida con OutlinedButton). El lema de Inicio usa el aspecto del Chip del origen pero ajusta el texto en varias líneas (el Chip recorta con texto ampliado); el botón Mostrar/Ocultar ocupa la posición `suffixIcon`.

## Logotipo

Estado: **elegido el 03/12/2026** por el responsable entre las propuestas generadas con IA. Originales en `branding/`. No cambia paleta, fuentes ni navegación; el verde (`#0B5B51`, fondo del icono `#104B45`) y el dorado (`#E4A632`) pertenecen al símbolo y no son roles de interfaz. El nombre y el lema siguen escritos como texto.

- Web: `public/logo.svg` en el contenedor blanco de 40px y radio 12px (`componentes/Logo.tsx`): lateral del panel, cabecera pública y tarjetas de acceso, activación y confirmación de correo. Pestaña: `public/favicon.png` (símbolo blanco sobre verde).
- Móvil: símbolo a color en un contenedor blanco de 56px en la cabecera del Drawer (`assets/logo.png`). Icono de Android: símbolo blanco sobre verde, también adaptable; nombre visible «AyniSafe».
- El símbolo es decorativo junto al nombre escrito; no sustituye textos ni etiquetas accesibles.

## Ajustes de UI/UX del Sprint 2

Estado: **acordado el 01/12/2026** por el responsable (propuesto y aplicado pantalla por pantalla durante la fase 2 del Sprint 2).

La integración visual (P2) terminó. Esta sección autoriza ajustes acotados sobre la réplica; **no es una dirección nueva** ni abre otra ronda de estilos. Precisa la regla «reproducir la referencia, sin ofrecer mejoras visuales» de Do's and Don'ts y el párrafo de estados de Components: desde ahora se admiten las mejoras listadas aquí, y solo esas.

Se permite:

- **Distribución:** orden, agrupación, alineación y espaciado de botones, tarjetas y secciones dentro de una pantalla, con las medidas de espacio existentes.
- **Jerarquía tipográfica:** corregir textos demasiado grandes o colocados donde no corresponden, eligiendo otro tamaño de la escala ya documentada (Typography en web, tema en Flutter). Cambiar el valor de un tamaño de la escala exige registrarlo antes en esta sección.
- **Errores como tarjeta:** regla de componente descrita abajo.

No cambian: paleta y colores por superficie, familias tipográficas, radios, elevaciones, navegación (Shell web; AppBar, Drawer y barra inferior móvil), insignias de prioridad, textos de negocio, roles, permisos ni capacidades.

### Regla de componente: errores como tarjeta

- Cuando una acción hecha desde la pantalla no se aplica (regla de negocio, permiso, conflicto o falta de conexión), el error se muestra como **tarjeta modal con un único botón «Aceptar»**. Ejemplo: suspender al único operador activo de una sede habilitada. Aceptar o Escape la cierran y el foco vuelve al control que la provocó.
- Web: `componentes/AlertaDialogo.tsx`, sobre el `Dialogo` existente (superficie del panel, radio 14px), ancho máximo 28rem, icono y título con los roles existentes `--color-error-texto` (o `--color-aviso-texto` para requisitos faltantes). No se crea otro rojo.
- Móvil: misma regla con la tarjeta de mensaje existente (`TarjetaMensaje`, lenguaje MessageCard del origen) dentro de un diálogo; pendiente de implementar.
- Siguen en línea: errores dentro de un formulario que ya es un diálogo (no se abre un modal sobre otro), errores de carga con «Reintentar», errores de un campo y resultados de éxito o informativos.
- Contenido: qué pasó y qué puede hacer la persona. Sin códigos técnicos ni datos personales.
- Accesibilidad: `role="alertdialog"` con título y descripción asociados; no depende solo del color.
- Se aplica desde el componente central; no se crean variantes por pantalla.

### Ajustes aplicados (web)

- **Formularios del panel** (`.form-grid` dentro de `.app-shell`): etiqueta de 0.8125rem, peso 700 y `--color-texto-suave` (la misma adaptación que el acceso); campo con borde de 1px y texto de 0.875rem, sin bajar la altura mínima de 48px; el botón de envío (`.form-grid__acciones`) toma el ancho de su texto en lugar de ocupar la fila. Los ejemplos van dentro del campo como texto de relleno (sin «Por ejemplo»), en `--color-texto-suave` y 0.8125rem, en todos los formularios (`estilos.css`). Igual se ven la opción «Elige…» de un selector mientras no se elija nada (`data-vacio` en `CampoSeleccion`) y la fecha sin elegir (`Campo` la marca sola). Las opciones que son una elección real («Todas», «Todo el piloto», «Sin ubicación registrada») conservan el color normal. Las reglas (longitud, quién lo ve) siguen como ayuda bajo la etiqueta.- **Inicio del administrador:** no se muestra la métrica «Tiempo hasta la asignación» (el dato sigue en Indicadores); la primera fila usa `.metric-grid--tres`; los paneles Enrutamiento pendiente y Responsables activos se separan con el espacio de `.page-stack`, y su texto explicativo usa `.campo__ayuda`.
- **Rejilla de tarjetas** (`.cards--rejilla`, primer uso en Reglas → Destinatarios y prioridad por categoría): columnas iguales de al menos 15rem, tarjetas alineadas arriba y cabecera `.mini-card__cabecera` con la insignia arriba a la izquierda (misma posición en todas) y el nombre debajo. La insignia Urgente conserva su borde de 2px y compensa 1px de relleno para medir igual que Normal y Alta. Reutilizable en otras listas de `.mini-card`. El contenido usa filas etiqueta/valor (`.kv--tarjeta`) iguales en todas las tarjetas; un valor ausente se muestra como «Ninguna» en `--color-texto-suave`. Segundo uso: Contactos de emergencia, con `.cards--rejilla-ancha` (columnas de al menos 20rem por la fuente), estado arriba, filas Institución/Número/Fuente/Verificado (fecha dd/mm/aaaa) y acciones al pie (`.mini-card__acciones`).

- **Detalle del incidente** (boceto del responsable, 01/12/2026): tres franjas (`.detalle-incidente`). Arriba resumen (más ancho) | evidencias | resumen de heridos; en medio «Atención» a todo el ancho; abajo «Ubicación y publicación» (mapa del punto y, debajo, la publicación con sus botones y un comentario breve) | posibles duplicados, historial operativo y evaluación SAMU. A ≤1200px el resumen ocupa su fila; a ≤900px una sola columna. El estado se muestra una vez, en el recorrido de la atención.
  - Control del caso: fila de botones siempre visible; la explicación de cada acción es una burbuja (`BotonConAyuda`, `.con-ayuda`) que aparece al pasar el cursor o al enfocar, asociada por `aria-describedby` y ocultable con Escape.
  - Historial operativo en su tarjeta, del más reciente al más antiguo, con altura máxima de 20rem y desplazamiento enfocable.
  - El punto del mapa se toma del mapa operativo de la sede (últimos 30 días); el resumen no trae coordenadas. Fuera de ese periodo la tarjeta lo explica sin mapa.
  - Fotografías en miniaturas de 140px que muestran la imagen completa (`object-fit: contain`).
  - Condición médica: una fila por pregunta (`.filas-respuesta`: pregunta | respuesta, separadas por el divisor), insignias compactas con los mismos colores e iconos, «Ciudadano informó» debajo si difiere y la nota «sin revisión clínica» al pie de la tarjeta. La evaluación de SAMU conserva sus tarjetas.

- **Contraseña (acceso y activación):**
  - Mostrar/Ocultar es un icono de ojo dentro del campo (`.campo__con-icono`, `.campo__icono-accion`, área de 48px), con el nombre accesible «Mostrar contraseña» u «Ocultar contraseña» y `aria-pressed`.
  - Aviso «Bloq Mayús está activado» bajo el campo (`.campo__aviso`, rol de aviso), asociado por `aria-describedby`.
  - En la tarjeta de acceso, el texto de los campos mide 14px y la descripción 15px; en el teléfono (≤600px) los campos vuelven a 16px para que iOS no amplíe la página al enfocarlos.
- **Portada pública** (cambio OpenSpec `portada-pasos-emergencia`, 01/12/2026). Todo el texto sale del contenido público versión 6.
  - Franja de emergencia bajo la presentación (`.franja-emergencia`, roles de aviso): el aviso de la guía y los contactos publicados de todo el piloto como tarjetas `tel:` con institución, número destacado y nombre.
  - «Cómo funciona» en cuatro pasos con las tarjetas de pasos del origen (`.welcome-steps--cuatro`: 4 columnas, 2 hasta 1100px y 1 en móvil, numeradas) y la nota del piloto. «Alcance del piloto» es una línea compacta que sigue indicando «Aún no disponible».
  - «Estado de la plataforma» en rejilla, con «En esta versión» en cada fila.
  - Desarrolladores en una línea junto al pie.
  - El hero tiene una sola acción, «Conocer la plataforma»; el acceso institucional queda en la cabecera y en el bloque final.

- **Perfil, confirmación de correo y ayudas de acceso** (cambio OpenSpec `panel-web-cuenta-historial`, 02/12/2026). Solo distribución, jerarquía y errores como tarjeta; sin colores, radios ni tipografías nuevos.
  - Perfil institucional (`/panel/perfil`, enlace «Mi perfil» en el menú de cuenta). **Composición elegida por el responsable el 02/12/2026** (captura de la página «Mi perfil»), sin botones «Editar» por dato: ruta «Inicio › Mi perfil»; cabecera con avatar de la inicial (`.avatar`, mayor), título, insignia del rol (`.perfil-rol`) y subtítulo; dos columnas (`.perfil-rejilla`, 2fr/1fr; una a ≤900px). Izquierda, «Información personal»: un solo formulario siempre visible con Nombre y Correo electrónico editables, «Tu sesión vence» y «Zona horaria» de solo lectura (hora de Perú, `venceEn` de la API) y «Cancelar» / «Guardar cambios» al pie. «Guardar cambios» guarda el nombre si cambió y, si cambió el correo, pide antes la contraseña actual (el campo aparece solo entonces) y envía el enlace de confirmación; el campo de correo vuelve a mostrar el correo vigente, que no cambia hasta confirmarlo. Derecha: «Seguridad» (formulario de contraseña siempre visible, con su ayuda y «Cambiar contraseña») e «Información de la cuenta» (bloque «Correo verificado» con fecha, rol, institución y sede). Colores, radios y tipografías son los existentes y el trato es el de los demás formularios del panel: tarjetas `.panel` (radio 14px, borde y sombra suaves), campos de 1px y 0.875rem, rol como píldora (`.pill`) con `--color-exito-fondo`, bloque de correo verificado con fondo suave y sin borde, columnas iguales de la misma altura y el mismo espacio (20px) entre tarjetas. **No se reprodujo de la captura**, por salirse de las reglas del producto: la foto de perfil (cámara), el selector de zona horaria (el sistema usa solo hora de Perú), la contraseña como puntos (no se conoce; se cambia con tres campos) y el elemento «Mi perfil» en el lateral (la navegación no cambia). Los errores de campo van en línea y el foco pasa al primer campo con error; un fallo de la acción se muestra como tarjeta de error (`Mensaje`) con un único botón «Aceptar» que devuelve el foco al formulario; no es un modal. Menú de cuenta (`.account-options`, 280px): resumen de identidad (el aviso «Correo sin verificar» como píldora de aviso) y, tras un divisor suave, «Mi perfil» y «Cerrar sesión» como opciones iguales (`.account-item`: icono, misma sangría, 0.875rem, peso 600, 44px de alto; resaltado suave al pasar el cursor, el de cerrar sesión con `--color-error-fondo`). Menú de avisos (`.notification-popover`, hasta 380px, desplazable): misma estructura suave que el de cuenta (padding de 8px, filas redondeadas, divisor bajo la cabecera). Cabecera con el título, el contador como píldora informativa y las acciones «Marcar todos» y «Actualizar»; cada aviso con un punto de «sin leer» y la jerarquía título (0.875rem, 700) > mensaje (0.8125rem, suave) > fecha; el estado vacío con icono. Los textos y el comportamiento no cambian.
  - Confirmación de correo (`/confirmar-correo`): tarjeta de cuenta con el mismo marco que acceso y activación; un mensaje por estado (confirmando, listo, vencido, usado, no válido, correo ocupado, demasiados intentos, sin conexión con «Reintentar»). El código del enlace nunca se muestra.
  - Acceso y activación: el foco va al primer campo con error, se explica que las cuentas se crean por invitación (sin recuperación pública), se muestra la política de contraseña antes de enviar y la espera por demasiados intentos se dice en minutos.
  - Historial (incidentes y cambios de organización): la lista se desplaza dentro de su propia tarjeta (`.historial-desplazable`, región enfocable con nombre) y se clasifica en grupos plegables (`.historial-grupo`) por día, distrito, operador, sede, institución o acción. El formulario de filtros pasa a una rejilla compacta (`.filtros-rejilla`) con atajos de período y un resumen de filtros activos (`.filtros-pie`, `.filtros-resumen`).
  - Movimiento del panel web (02/12/2026): solo `opacity` y `transform` con `--ease-out` y `--dur-rapida`. Los menús de cuenta y de avisos entran con fundido y `scale(0.97→1)` desde su esquina (`@starting-style`) y se cierran sin animación; las filas pulsables cambian de color en 120 ms y se hunden a `scale(0.98)` al pulsar; la lista de Historial entra con un fundido breve y 2 px de desenfoque al llegar resultados; «Marcar todos» funde y colapsa la lista (180 ms) antes del estado vacío. Con `prefers-reduced-motion: reduce` solo queda un fundido de opacidad y no hay movimiento ni espera. No cambia paleta, fuentes, radios ni navegación.
  - Selector de periodo con calendario (03/12/2026, a pedido del responsable; Historial de incidentes y de cambios de organización): un solo control «Periodo» (`SelectorPeriodo`) reemplaza a los dos campos «Desde» y «Hasta». Al pulsarlo se despliega un calendario mensual (semana desde el lunes, hora de Perú); se elige el inicio y luego el final, y el filtro se aplica y el calendario se cierra al elegir el final. Si el segundo día es anterior, los extremos se ordenan; pasados 31 días los días quedan `aria-disabled`; «Quitar periodo» vuelve al valor predeterminado. Teclado: flechas, Inicio/Fin, AvPág/RePág (con Mayús, año), Escape cierra y devuelve el foco. Mismos tokens, radios y movimiento de los menús; los atajos de periodo se mantienen. Las fechas sueltas (fecha de verificación del contacto y fecha del contraste de la sede) usan el mismo calendario en modo de un solo día (`SelectorFecha`): un clic elige la fecha, cierra el calendario y devuelve el foco; el error de campo se muestra junto al control. Escape cierra solo el calendario, sin cerrar el diálogo que lo contiene.
  - Texto del panel y selectores (03/12/2026, a pedido del responsable): dentro de `.app-shell` el texto base baja de 1rem a 0.9375rem; el título de página de 2rem a 1.75rem, los títulos de tarjeta a 1.0625rem, las cifras de métricas a 1.5rem y el título del perfil a 1.5rem. Sigue en rem (el ajuste del navegador sigue funcionando), con las mismas fuentes y los controles de 48 px. Las listas desplegables de los selectores (`CampoSeleccion`) usan `appearance: base-select` donde el navegador lo admite (Chromium): filas de 40 px con radio 8px, la opción elegida con fondo suave y marca, hover suave y la misma entrada animada de los menús; en los demás navegadores se conserva la lista nativa, que no admite estilos.
  - Reglas (parámetros de alertas y de duplicados): los cuatro valores numéricos se eligen de una lista (`CampoSeleccion`) en lugar de escribirse. Antigüedad de 1 a 24 h, una opción por hora; distancias en km (0.1 a 1 km de 0.1 en 0.1 y, hasta 10 km, en pasos mayores); ventana en minutos (5, 10, 15… dentro del rango que informa la API). Siempre se ofrecen los extremos del rango y el valor vigente aunque no esté entre los candidatos. La API sigue recibiendo metros, horas y minutos, y el motivo, el historial y los límites no cambian.

- **Informes e Incidentes del administrador** (cambio `panel-admin-reportes-periodo`, 07/12/2026). Solo componentes y clases existentes; no hay colores, radios ni tipografías nuevos.
  - Ambas secciones usan `.panel`, la tabla del panel, `.filtros-rejilla`, `CampoSeleccion`, `SelectorPeriodo` (hasta 366 días), `Dialogo` y `Mensaje`.
  - La advertencia antes de la primera descarga del administrador es un `alertdialog` con «Entiendo, descargar» y «Cancelar».
  - Una descarga fallida se muestra en línea con «Reintentar».
  - Restituir y retirar piden el motivo en un diálogo, igual que las demás acciones auditadas.
  - Las sedes de cada fila van en `.lista-sedes`, una lista sin viñetas con el espacio de 8px de `.lista-faltantes`.
  - El caso archivado del operador es un `Mensaje` informativo con el enlace a Informes.
  - Símbolo del lateral para Informes: `▧`.
  - Pendiente de verificación renderizada: teclado, 390 px y texto al 200 %.

- **Dashboard del administrador** (decisión del responsable, 07/12/2026). Navegación del administrador; el operador no cambia.
  - «Inicio» pasa a llamarse «Dashboard» (sigue en `/panel/administrador`, id `inicio`) y reúne el resumen y los indicadores.
  - Composición (propuesta elegida por el responsable el 07/12/2026, sustituye a las siete tarjetas del resumen): ver «Composición del Dashboard» más abajo.
  - La sección «Indicadores» desaparece del lateral del administrador; `/panel/administrador/indicadores` lleva al Dashboard.
  - Los bloques «Enrutamiento pendiente» y «Responsables activos» pasan a Incidentes, debajo de los filtros y de la lista «Incidentes registrados». Los avisos de designar o reasignar abren Incidentes.
  - **Composición del Dashboard** (imagen de propuesta del responsable, 07/12/2026). Solo el contenido del Dashboard: marca AyniSafe, lateral, cabecera y secciones no cambian.
    - **Cuatro tarjetas** (`TarjetaIndicador`, `.kpi`): Incidentes registrados, Atendidos y En revisión del periodo elegido, con «x % del total» como nota, y Operadores activos (del resumen). Icono decorativo en un recuadro de 12px con `--color-info-fondo` (En revisión: `--color-aviso-fondo`). Cifra en Manrope 800 a 1.75rem.
    - **Variación** frente al periodo anterior de igual duración (la calcula la API, solo para el administrador): insignia de 99px con signo y porcentaje escritos; sube en los colores de éxito, baja en los de aviso, sin cambio en `--color-fondo`. El color no dice si es bueno o malo; el texto para lectores dice «frente al periodo anterior (n)». Si el anterior no tuvo casos: «Sin base».
    - **Análisis de incidentes**: título con icono en recuadro, «Exportar PDF» a la derecha; Periodo, Distrito y Categoría a la vista; Estado, Prioridad, Institución y Sede tras «Más filtros» (`aria-expanded`, dice cuántos están activos); «Limpiar» como enlace.
    - **Gráficos** en rejilla de hasta tres columnas, con icono en el título y «Ver como tabla» en la cabecera (ver el rol de gráfico).
    - **Indicadores complementarios**: un panel con Descartados, Tiempos hasta la asignación y el cierre, Abiertos más de 90 días, Duplicados y Prioridad corregida, en tarjetas compactas.
    - «Cómo leer estos indicadores» pasa al final. La sección Indicadores del operador usa el mismo componente: tres tarjetas sin variación ni operadores, y los mismos gráficos y filtros.
    - Iconos nuevos en `iconos.tsx` (trazo de 2px, decorativos). No hay colores ni fuentes nuevos; los radios son los existentes (12px, 13px y 99px).

- **Listas de incidentes en tarjetas** (imagen de propuesta del responsable, 08/12/2026; Incidentes del administrador y, a su pedido, bandeja del operador). Solo distribución y presentación: sin capacidades nuevas.
  - Cada fila de la tabla se ve como una tarjeta (`.tabla-tarjetas`, `.fila-tarjeta`: superficie, borde `--color-divisor`, radio 13px y la sombra del panel, como `.kpi`). La tabla conserva su semántica: cabecera solo para lectores y, en cada celda, un rótulo visible con icono (Distrito, Sedes o Tu institución, Estado, Registro) oculto a lectores porque repite la cabecera.
  - Primera celda: icono de la categoría en un recuadro de 12px que toma el tono de la prioridad (roles `--color-prioridad-*`); nombre, referencia e insignias debajo. El icono es decorativo y se elige por familia de categoría (`FilaTarjeta.tsx`); una categoría nueva usa el de aviso.
  - Estado como chip de 99px (`.estado-chip`) con icono y texto: En revisión en los roles de información; Registrado y En atención en los de éxito; Cerrado neutro sobre `--color-fondo`. El resultado va en el texto («Cerrado – Atendido») y el cierre debajo.
  - Encima de las filas, la cuenta de incidentes cargados («6 incidentes registrados», o «… cargados · hay más con «Cargar más»»).
  - Administrador: los filtros pasan dentro de la tarjeta «Incidentes registrados» como grupo con nombre «Periodo y filtros». A la vista: Periodo, Distrito, Sede participante, Estado y Prioridad; Categoría e Institución principal tras «Más filtros» (el mismo patrón del Dashboard). «Actualizar» con icono en la cabecera. «Restituir al panel» y «Retirar» siguen en la celda de sedes.
  - **No se reprodujo de la imagen**, por salirse de las reglas o de la API: la búsqueda por texto, «Exportar», el orden «Más reciente» (la lista ya va del más reciente al más antiguo), «Ver detalle» y el menú ⋮ (el administrador solo ve metadatos y no abre el caso).
  - Distribución: cinco columnas desde 1100px; dos columnas (la del incidente a todo el ancho) hasta 600px; una columna en el teléfono. Las insignias y el chip pueden partir su texto para no salirse de la tarjeta.
  - Iconos nuevos en `iconos.tsx` (trazo de 2px, decorativos): lupa, llama, pulso, máscara, cruz, auto, gota, escudo y montaña. No hay colores, fuentes ni radios nuevos.

- **Instituciones y sedes en tarjetas** (pedido del responsable, 08/12/2026; misma línea que las listas de incidentes). Solo distribución y jerarquía; mismas acciones y textos.
  - Cabecera de cada institución: título con icono en recuadro (`.titulo-con-icono`; escudo PNP, llama Bomberos, cruz SAMU, bandera Serenazgo) y, debajo, una fila de datos (`.institucion-datos`): estado como chip («Activa» en los roles de éxito, «Inactiva» neutro), contacto y cantidad de sedes. «Editar nombre y contacto» sigue a la derecha.
  - Sedes en una rejilla de columnas iguales de al menos 20rem (`.cards--sedes`), que llena el ancho. Cada sede (`.sede-tarjeta`) es una tarjeta blanca de radio 13px con la sombra del panel: icono de sede en recuadro de 12px (`--color-info-fondo`; aviso si está suspendida), nombre, distrito con icono, insignias de estado y, al pie tras un divisor, «Operadores de la sede» (con icono, ya no a todo el ancho) y «Suspender/Reactivar sede».
  - El formulario «Agregar sede con su operador inicial» no cambia. No hay colores, fuentes ni radios nuevos.

- **Operadores en tarjetas** (pedido del responsable, 08/12/2026; misma línea que las listas de incidentes). Solo distribución y jerarquía; mismas acciones, permisos y textos de negocio.
  - Barra de la sede elegida (`.barra-sede`, tarjeta blanca de 13px): icono de sede, selector «Sede», institución y distrito con icono, y «Gestionar sedes», que enlaza a la sección ya existente «Instituciones y sedes».
  - Cifras de la sede elegida con la tarjeta compacta del Dashboard (`TarjetaIndicador compacta`): total (con cuántos son de demostración), activos, pendientes de activación y suspendidos. Se cuentan sobre la lista ya cargada de esa sede; no son totales de la organización.
  - Lista como tabla en tarjetas (`.fila-tarjeta--operador`): iniciales decorativas en un círculo (`--color-info-fondo`, radio de chip), nombre, correo, estado como chip (Activo en éxito, Pendiente de activación en información, Suspendido neutro; Demostración como chip neutro) y las mismas acciones de texto según el estado. La tabla conserva su semántica (encabezados para lectores y rótulos visibles ocultos a ellos).
  - «Agregar operador», junto a la cuenta de operadores, abre el alta en un diálogo modal (`Dialogo`, el mismo de «Restablecer contraseña»): título «Agregar operador a esta sede», Nombre, Correo, «Agregar e invitar» y «Cancelar». Los errores de campo y de servicio quedan dentro del diálogo; al agregar se cierra, la lista se recarga y la confirmación de la invitación aparece en la página. Escape o «Cancelar» lo cierran y descartan lo escrito; el foco vuelve al botón.
  - Distribución: cuatro columnas desde 1100px; por debajo, columnas de al menos 16rem que se reacomodan con el tamaño del texto (una sola con texto al 200 %).
  - **No se reprodujo de la imagen**, por falta de datos o por ser funciones nuevas: la ruta de navegación, la búsqueda, «Filtros», el orden por columnas, la paginación, el lápiz de edición, el menú ⋮ y las columnas «Rol» (todas las cuentas son operadores) y «Registro» (la API no entrega la fecha de alta). No hay colores, fuentes ni radios nuevos.

- **Categorías en tarjetas** (pedido del responsable, 08/12/2026; misma línea que las listas de incidentes). Solo distribución y jerarquía; el cambio sigue exigiendo motivo y los textos de negocio no cambian.
  - Junto al título «Categorías de incidentes», el resumen del catálogo en chips (`.resumen-categorias`): total (neutro), activas (éxito) e inactivas (aviso, `.estado-chip--aviso` sobre `--color-aviso-*`).
  - Rejilla de tarjetas de al menos 16rem (`.categorias-rejilla`). Cada tarjeta (`.categoria-tarjeta`, 13px) lleva el icono de la familia de la categoría en recuadro de 12px (el mismo de las listas de incidentes), nombre, estado como chip y la disponibilidad en texto («Disponible / No disponible para nuevos reportes.»). Una inactiva va sobre `--color-fondo`, sin sombra y con el icono en gris.
  - Al pie, el botón «Desactivar» o «Activar» (nombre accesible con la categoría) abre el diálogo con motivo de siempre. El interruptor que lo acompaña es decorativo (`aria-hidden`): refleja el estado, pero no cambia nada por sí mismo, porque el cambio siempre pasa por el motivo.
  - **No se reprodujo de la imagen**: «Ver impacto» (la API no entrega el impacto por categoría), la búsqueda y el filtro por estado (funciones nuevas). No hay colores, fuentes ni radios nuevos.

- **Reglas en tarjetas** (pedido del responsable, 08/12/2026). Solo los bloques «Radio y antigüedad para alertar» y «Posibles duplicados»; la matriz de destinatarios no cambia. Los cambios siguen pidiendo motivo, dentro de los límites, y quedan en el historial.
  - Cabecera (`.parametros-cabecera`): icono en recuadro de 12px (campana para alertas, capas para duplicados), eyebrow, título y descripción. A la derecha, los valores vigentes en recuadros (`.parametros-vigentes`): «Radio actual», «Antigüedad actual», «Distancia actual» y «Ventana actual», con la cifra en Manrope 800 verde.
  - Los dos campos y el botón van en una fila (`.parametros-form`). La ayuda de cada campo dice qué mide, y los límites pasan a una nota «Rangos válidos» con los roles de información. El botón sigue diciendo «Cambiar», ahora con icono, porque primero abre el diálogo de motivo y no guarda directamente.
  - El historial pasa a una línea de tiempo (`.historial-linea`), con el título «Historial de cambios» a la izquierda. Cada cambio muestra los valores, el motivo, la fecha y quién lo hizo (o «Valor inicial»). La versión vigente lleva el punto relleno y el chip «Vigente»; las anteriores, el punto vacío. Sin historial se lee «Todavía no hay cambios registrados.»
  - Icono nuevo `campana` en `iconos.tsx`. No hay colores, fuentes ni radios nuevos. **No se reprodujo**: «Guardar cambios» como texto del botón (ver arriba) ni la etiqueta «Actualización» (se marca la versión vigente, que es lo que se puede afirmar con los datos de la API).

- **Contactos en tarjetas** (pedido del responsable, 08/12/2026). Solo distribución y jerarquía; los contactos se siguen publicando al guardar, sin motivo, agrupados por cobertura como en la app.
  - Arriba, cuatro cifras con la tarjeta compacta del Dashboard: contactos registrados, activos, inactivos y última actualización (la fecha como cifra y la hora en la nota). Se cuentan sobre la lista cargada.
  - «Agregar contacto», «Contactos de emergencia» e «Historial de cambios» llevan título con icono (`.titulo-con-icono`). El formulario no cambia.
  - Cada contacto es una tarjeta (`.contacto-tarjeta`, 13px): icono de la institución en recuadro de 12px (escudo PNP, llama Bomberos, cruz SAMU, bandera Serenazgo, teléfono para otra), nombre con el estado como chip, filas etiqueta/valor con el número destacado en Manrope 800 verde, y al pie «Editar» y «Desactivar/Reactivar» como botones de texto. Un contacto inactivo va sobre `--color-fondo`, sin sombra.
  - El historial pasa a una tabla (`.table-wrap`, desplazable en su marco en pantallas estrechas) con fecha y hora, acción como chip (Creación y Reactivación en éxito, Edición en información, Desactivación en aviso), contacto, detalle en texto y usuario.
  - Icono nuevo `telefono`. No hay colores, fuentes ni radios nuevos. **No se reprodujo de la imagen**: la búsqueda y «Filtros» (funciones nuevas), el lápiz y el menú ⋮ (las mismas acciones quedan como texto), los escudos o logotipos de las instituciones (serían marcas de terceros), los iconos dentro de los campos y el botón «Cancelar» en el alta (ya existe al editar).

- **Cuentas en tarjetas** (pedido del responsable, 08/12/2026). Solo distribución y jerarquía sobre lo que existe: buscar una cuenta ciudadana por correo exacto, suspenderla o reactivarla con motivo e invitar administradores.
  - Títulos con icono («Buscar por correo» con usuarios, «Invitar administrador» con escudo) y la aclaración de la búsqueda como nota con icono (`.nota-con-icono`).
  - Campo y botón en una fila (`.busqueda-cuenta`, `.invitar-administrador`), con icono en el botón (lupa, enlace). Por debajo de 760px pasan a una columna.
  - La cuenta encontrada es una tarjeta (`.cuenta-resultado`, 13px): avatar con icono de persona, nombre y correo, estado como chip (Activa en éxito, Suspendida en aviso), fecha de creación y «Suspender/Reactivar» con icono. Su historial pasa a una tabla (`.table-wrap`, desplazable en su marco) con fecha y hora, acción como chip, motivo y quién lo hizo.
  - **No se reprodujo de la imagen**, porque la API no lo ofrece y sería una capacidad nueva: las cifras de cuentas ciudadanas, suspendidas, administradores e invitaciones; la lista de administradores con estado, rol, último acceso, «Desactivar» y «Reenviar invitación»; el último acceso de una cuenta; «Ver historial» y el menú ⋮; y el historial reciente de todas las cuentas. Un listado o un conteo de ciudadanos tampoco encaja con la búsqueda por correo exacto, que no expone un directorio. No hay colores, fuentes ni radios nuevos.

- **Informes en tarjetas** (pedido del responsable, 08/12/2026; vale para administrador y operador). Solo distribución y jerarquía. La advertencia de datos personales antes de la primera descarga, los filtros y el quincenal del operador no cambian.
  - Arriba, cifras de la lista cargada con la tarjeta compacta del Dashboard: informes listados, sedes con informes (solo el administrador; el operador consulta únicamente su sede), casos en los informes y último periodo («nov. 2026»). Cambian con los filtros.
  - «Informes mensuales» lleva título con icono, y «Actualizar» lleva icono.
  - La tabla (`.tabla-informes`, desplazable en su marco con un mínimo de 54rem) muestra el periodo con el icono de documento en recuadro de 12px. Tamaño y casos pasan a columnas propias: los casos van como chip (éxito si hay casos, neutro si es 0). «Descargar» lleva icono, y la cuenta de informes va encima de la tabla.
  - Icono nuevo `descarga`. No hay colores, fuentes ni radios nuevos. **No se reprodujo de la imagen**: «Subir informe» (los informes los genera el sistema al cerrar cada mes; no se cargan a mano), «Exportar», la búsqueda, «Filtros», el orden por columnas, la paginación, «Ver» y el menú ⋮ (funciones nuevas), ni la columna «Estado» (todo informe listado está archivado, así que diría siempre lo mismo).
  - Las tablas en `.table-wrap` heredan de `referencia-institucional.css`, que se carga después, un mínimo de 44rem. Por eso los mínimos propios (informes, historial de contactos y de cuentas) se escriben como `.table-wrap.<clase> table`.
- **Historial en tarjetas** (pedido del responsable, 08/12/2026; vale para administrador y operador). Solo distribución y jerarquía. Los filtros, los atajos de periodo, «Agrupar por», el resumen de filtros, la paginación por cursor y lo que muestra cada entrada no cambian.
  - El administrador ve dos pestañas subrayadas (`.pestanas`, `role="tablist"`): «Actividad de incidentes» y «Cambios de organización». Antes iban una debajo de la otra. Las flechas, Inicio y Fin mueven entre pestañas. Los dos paneles siguen montados y el inactivo se oculta con `hidden`, así que cada vista conserva su periodo, sus filtros y su página. El operador no tiene pestañas: solo ve la actividad de su sede.
  - Arriba de la actividad hay cifras con la tarjeta compacta del Dashboard: acciones mostradas, personas involucradas, tipos de acción y periodo consultado («1 dic. – 7 dic. 2026», tomado del periodo que devuelve la API). La API pagina por cursor y no entrega totales, así que las tres primeras cuentan **la página cargada** y se rotulan así («En esta página; hay más con «Siguiente»»). No se presentan como totales del periodo.
  - «Periodo y filtros», «Cambios realizados» y «Cambios de organización» llevan título con icono. Cada grupo lleva icono de calendario (o de capas, si no se agrupa por día) y una línea divisoria, y conserva el texto «… · N acciones/cambios».
  - Cada entrada es una fila (`.actividad-item`, en lugar de la línea de tiempo `.timeline`), con este orden:
    - la hora, o la fecha si no se agrupa por día;
    - un recuadro de 12px con un icono decorativo por tipo de acción, en tono de aviso para «Prioridad»;
    - el texto de siempre;
    - el autor, con el icono de usuario.
  - Por debajo de 900px la hora pasa arriba y el autor bajo el texto. «Anterior» y «Siguiente» llevan chevrones.
  - Iconos nuevos: `anterior` y `siguiente`. No hay colores, fuentes ni radios nuevos. **No se reprodujo de la imagen**:
    - la pestaña «Exportaciones» y el botón «Exportar» (no existen);
    - los filtros «Módulo», «Sede» y la búsqueda por usuario (la API no los admite);
    - el conmutador «Cronológica / Por usuario» («Agrupar por» ya cubre día, distrito, actor, institución y acción);
    - el menú ⋮, la paginación numerada (la API pagina por cursor) y los chips valor anterior → valor nuevo (el texto ya dice «Registrado → En revisión»);
    - el total «142 acciones (7 días)», porque no hay conteo del periodo en la API.
- **Inicio del operador en tarjetas** («Centro de operaciones», pedido del responsable, 08/12/2026). Solo distribución y jerarquía; las cifras, su cálculo y el ámbito de la sede no cambian.
  - Arriba a la derecha, el periodo fijo del resumen como chip («Últimos 7 días») con la hora de cálculo. No es un selector: `GET /panel/resumen` calcula siempre los últimos siete días.
  - Las cuatro cifras (sin tomar, asignados a ti, en atención, cerrados) usan la tarjeta compacta del Dashboard con sus notas de siempre.
  - «Bandeja de incidentes» muestra los casos recientes en filas-tarjeta (`.fila-tarjeta--inicio`, columnas fijas), con estas celdas:
    - el icono de categoría y el enlace al caso;
    - el distrito;
    - la prioridad como insignia;
    - el estado como chip;
    - la fecha de registro.
  - El resumen no trae distrito ni identificador de categoría, así que se toman del mapa de la sede (últimos 7 días) cuando el caso aparece en él. Si no aparece, la celda dice «Sin dato».
  - Desde 1480px, a la derecha:
    - «Incidentes en el mapa»: el mismo lienzo Leaflet de Mapa, con la consulta de 7 días, dentro de su límite de error;
    - «Acciones rápidas», con enlaces a Incidentes, Indicadores e Informes.
  - Por debajo de 1480px, el mapa y las acciones rápidas pasan bajo la bandeja, en dos columnas.
  - Abajo, «Actividad reciente»: las 4 primeras entradas de `GET /panel/historial`, con la misma fila de Historial (fecha, icono por acción, texto y autor) y «Ver historial completo →».
  - Si el mapa o la actividad fallan, se muestra un aviso en su tarjeta y el resto del inicio sigue disponible.
  - No hay colores, fuentes ni radios nuevos. **No se reprodujo de la imagen**:
    - «Registrar incidente», «Asignar incidentes» y «Generar informe»: el operador no registra reportes (lo hace la ciudadanía), no asigna a otros y los informes los genera el sistema;
    - la búsqueda, «Filtros», el orden por columnas y la paginación numerada de la bandeja (están en Incidentes);
    - el ojo y el menú ⋮ por fila (la fila entera ya enlaza al caso);
    - el selector de periodo (el resumen es fijo de 7 días).
- **Mapa del operador en tarjetas** (pedido del responsable, 08/12/2026). Solo distribución y jerarquía. La consulta, los filtros (tipo, distrito y período), el lienzo Leaflet con sus marcadores, la leyenda por tipo, los avisos de truncado y de teselas y el límite de error no cambian.
  - Arriba van cuatro cifras con la tarjeta compacta: incidentes visibles, en seguimiento, publicados en el mapa ciudadano y período consultado. Antes eran chips de resumen.
  - «Filtros» va en su propia tarjeta, con título con icono, y suma «Limpiar», que vuelve a todos los tipos y distritos de los últimos 7 días. Los filtros se siguen aplicando al elegirlos, así que no hay «Aplicar filtros».
  - Desde 1280px, el mapa («Explorar territorio») queda a la izquierda y «Incidentes del período» a la derecha. Por debajo de 1280px, la lista pasa bajo el mapa.
  - La lista reemplaza a la tabla. Cada caso es una tarjeta enlazada (`.mapa-lista`) con:
    - el icono de categoría con el tono de su prioridad;
    - la categoría;
    - la referencia y la fecha;
    - el distrito, el estado y la publicación;
    - la prioridad como insignia;
    - un chevrón.
  - Junto al mapa, la lista se desplaza en su tarjeta a la altura del mapa. En una sola columna crece con la página.
  - No hay colores, fuentes ni radios nuevos. **No se reprodujo de la imagen**:
    - el filtro «Estado» (la API del mapa no lo admite);
    - «Mapa / Satélite» (no hay proveedor de imágenes satelitales configurado);
    - el botón de ubicarme;
    - la escala;
    - los marcadores coloreados por prioridad con su leyenda (el marcador distingue lo publicado, y cambiar su significado es otra decisión);
    - el rango de fechas exacto del período (la API devuelve solo «24h / 7d / 30d»).

Cada ajuste se verifica renderizado en pantalla estrecha, con teclado y con texto ampliado, y se declara qué se verificó.

### Rol visual «gráfico de barras y serie» (cambio `panel-admin-reportes-periodo`, tarea 7.1)

Estado: **elegida la variante B por el responsable el 07/12/2026**. La variante A queda descrita porque B la incluye; no es una alternativa vigente.

Alcance: los indicadores del panel web (sección Indicadores del operador y Dashboard del administrador). No hay paleta nueva, ni fuentes, radios o sombras nuevos. El gráfico va dentro de un `.panel` existente (radio 14px, borde y sombra del panel).

Reglas comunes:

- **Tabla equivalente siempre presente:** cada gráfico lleva debajo un control «Ver como tabla». Usa la tabla existente del panel, con encabezados de 10px en mayúsculas. La tabla tiene los mismos datos y unidades, y la cifra exacta solo se garantiza en ella.
- **Accesibilidad del gráfico:** el SVG lleva `role="img"` y un título que resume el dato principal, por ejemplo «Incidentes registrados por semana; máximo 42 en la semana del 16/11». Los lectores de pantalla usan la tabla. El gráfico no recibe foco por barra.
- **Valores visibles:** cada barra muestra su valor escrito al extremo. El color nunca es la única señal.
- **Ejes y rejilla:** rejilla horizontal en `--color-divisor` (decorativa). Etiquetas de eje en `--color-texto-suave`, a 0.75rem, el tamaño menor de la escala. La línea base va en `--color-borde`.
- **Pantalla estrecha:**
  - a 600px o menos, las barras pasan a horizontales;
  - con texto al 200 %, las etiquetas se ajustan y no se superponen;
  - si no caben, se oculta el gráfico y queda la tabla.
- **Sin animación de entrada.** Con `prefers-reduced-motion` no cambia nada.
- **Sin datos o periodo vacío:** se muestra el vacío existente del panel. No se dibujan ejes vacíos.

**Base (variante A): un solo tono por gráfico.**

- Barras en `--color-verde` (#177571, 5,5:1 sobre blanco, mayor que el 3:1 que exige un elemento gráfico).
- La serie temporal es una línea de 2px en `--color-verde` con puntos de 7px y el área bajo la línea en `--color-info-fondo` (Dashboard, 07/12/2026; antes `--color-azul`). Eje con 0, la mitad y el tope redondeado; primera y última fecha debajo.
- Cuando hay dos series en el mismo gráfico (por ejemplo, registrados y cerrados), la segunda va en `--color-azul` con trazo discontinuo, y la leyenda está escrita junto al gráfico.
- Cada gráfico se lee igual: más alto es más.

**Variante B (elegida): colores de prioridad en la distribución por prioridad.**

- Igual que la base.
- La única diferencia es el gráfico «por prioridad»: sus barras usan los bordes de las insignias. Normal en `--color-prioridad-normal-texto`, Alta en `--color-prioridad-alta-borde`, Urgente en `--color-prioridad-urgente-borde` y Sin evaluar en `--color-prioridad-pendiente-borde`.
- La etiqueta escrita es la de la insignia.
- Inconveniente: los bordes Alta (1,4:1), Urgente (2,8:1) y Sin evaluar (1,5:1) no alcanzan 3:1 sobre blanco. Hace falta un contorno de 1px en `--color-borde`, y el color pasa a ser decorativo.

**Implementación web (07/12/2026):** `componentes/Grafico.tsx` y la sección final de `estilos.css` (`.grafico`, `.grafico-serie`, `.grafico__tabla`, `.grafico-rejilla`).

Precisiones respecto de la regla anterior:
- **Barras en HTML, no en SVG.** Cada gráfico tiene `role="img"` y un resumen escrito. Así las etiquetas se ajustan con el texto ampliado. La serie sí es SVG, con puntos en HTML.
- **Más de 8 grupos:** el gráfico usa barras horizontales en cualquier ancho. Por ejemplo, en distritos o sedes.
- **Tabla equivalente:** se abre con el botón «Ver como tabla» de la cabecera (`aria-expanded`, 07/12/2026; antes un `<details>` debajo). Usa los encabezados de la tabla del panel, sin el fondo local de `.table-wrap`.
- **Detalle de la serie** (pedido del responsable, 07/12/2026): no se despliega dentro de la tarjeta. «Ver calendario» abre una ventana emergente (`Dialogo`) con un calendario por mes, semana desde el lunes: la fecha pequeña arriba a la izquierda y la cifra grande en `--color-verde` (Manrope 800); un cero va pequeño en `--color-texto-suave`; los días fuera del periodo quedan sin cifra sobre `--color-fondo`; cabecera de días en `--color-azul`. Cada celda se lee completa («28 de noviembre: 7 incidentes»). Con la serie por semana, la ventana muestra la tabla.
- **Eje vertical de las barras** (07/12/2026): tope redondeado con paso de 1, 2 o 5 por potencia de 10 y rejilla en cada paso; la cifra de cada barra sigue escrita. En barras horizontales no hay eje.
- **Esquinas:** el extremo libre de cada barra se redondea a 4px (arriba en columnas, a la derecha en horizontales); la base queda recta sobre la línea base (07/12/2026).
- **Categorías y sedes** van siempre en barras horizontales (nombres largos). El día de la semana se rotula abreviado (Lun…Dom) bajo la barra; la tabla conserva el nombre completo.
- **Medidas:** las longitudes llegan como variables CSS fijadas por CSSOM. La CSP `style-src 'self'` impide el atributo `style`.
- **Cifra oculta del operador:** se escribe «Menos de 5» sin barra y corta la línea de la serie.

### Ajustes acordados (móvil, cambio `ajustes-ui-ux-movil`, 12/12/2026)

Estado: **acordados el 12/12/2026** por el responsable, con capturas de referencia que son **maquetas de composición, no evidencia de lo implementado**. Lo que sigue amplía la sección anterior solo para estos diez puntos. No cambia paleta, familias tipográficas, radios, navegación (AppBar, Drawer, barra inferior), textos de negocio, roles ni permisos. Donde la maqueta difiere de las reglas de negocio manda la regla. Estado de implementación y verificación: ver `docs/trazabilidad-entrega.md`.

- **Marca en acceso e Inicio.** Los cuatro accesos (inicio de sesión, registro, recuperar y nueva contraseña) muestran el símbolo (`assets/logo.png`, contenedor blanco) con «AyniSafe» escrito al lado, sobre el título, desde un componente único (`MarcaAyniSafe`, parámetro `conMarca` de `EstructuraPantalla`). En Inicio, el mismo símbolo sustituye al icono de escudo con cruz del bloque «¿Necesitas reportar?», a la izquierda del texto. Decorativo para el lector de pantalla.
- **Perfil y Editar datos.** «Mi cuenta» con subtítulo; tarjeta de usuario con **avatar de iniciales** (sin imagen subida; fondo `Colores.seleccion`), nombre, correo e insignia «Cuenta registrada»; secciones «Mis datos», «Preferencias», «Información» con descripción por opción. En Editar datos el correo es un aviso informativo corto y el teléfono compartido va en su tarjeta, con el texto de negocio vigente. Fuera: foto de perfil real y la vista «Tu cuenta en AyniSafe».
- **Reporte en dos pasos** (excede la sección anterior: cambia el flujo, no el negocio). Paso 1 «Nuevo reporte» (aviso «Importante», categoría, descripción, cuándo, preguntas de heridos y evaluación de SAMU, «Continuar») y paso 2 «Ubicación y evidencia» (ubicación, fotos con la nota de privacidad en tarjeta, teléfono del invitado, «Enviar reporte»), con indicador «Paso n de 2» en texto. Un solo estado: volver conserva todo.
- **Asistente.** El recuadro inline se sustituye por la burbuja flotante «Reporte IA» (solo paso 1, solo con cuenta y asistente activo), que abre «Asistente IA para reportar» con la tarjeta «Sugerencia de la IA» («Editar», «Usar sugerencia»). Sin «Momento sugerido».
- **Mapa.** Cabecera «Mapa de incidencias», tres contadores calculados de los datos cargados, filtros en tarjeta plegable con «Limpiar» y «Aplicar filtros», lista «Incidentes en el área». Fuera: prioridad, referencias, Satélite, escala y contorno.
- **Contactos.** Cabecera con icono, tarjeta de alerta sin número escrito, tarjetas con nombre, institución, número en etiqueta y «Llamar». Sin catálogo aprobado solo se muestra el aviso: **no se muestran números no aprobados**. Fuera: «Mi institución» y «Guía de emergencias».
- **Rol «icono por servicio».** Cuadro redondeado con icono Material genérico (nunca logotipos oficiales) y tinte del color: Policía escudo `acentoMapa`; Bomberos llama `error`/`fondoError`; SAMU cruz médica `exito`/`fondoExito`; Defensa Civil alerta `acentoAyuda`; otro, teléfono `principal`. El servicio se decide por palabras clave del nombre de la institución; sin coincidencia, teléfono. El tinte es el mismo color al 12 % sobre blanco. El icono acompaña siempre al texto.
- **Tonos de estado de reporte.** Registrado neutro (`textoSecundario`), En revisión `acentoMapa`, En atención `aviso` y Cerrado `exito`, siempre con icono y texto. El rojo de error nunca representa un estado. `aviso` (`#92400E` sobre `#FFF4E3`) es el rol de aviso que ya definen la web y este documento; en Flutter se incorpora a `Colores` como `aviso`/`fondoAviso` sin crear un color nuevo.
- **Avisos, Alertas y Mis reportes.** Avisos: filtro Todos/Sin leer, agrupación Hoy/Anteriores, tarjeta con campana, punto y texto «Sin leer». Alertas: franja resumen, tarjetas con icono, «Seleccionar todo / Limpiar» (solo selección en pantalla), cercanía en tarjeta, «Restablecer cambios». Mis reportes: buscador, pestañas con contador sobre lo cargado (la lista se pagina), icono de categoría en un solo tono (`Colores.seleccion`), tarjeta informativa al pie. Fuera: botón «Filtros», estado en Avisos.
- **Conoce AyniSafe (contenido público versión 9).** Banner con el símbolo propio y «AyniSafe» escrito, sin lema, sobre `assets/portada/paisaje.webp` (copia de `apps/web/public/portada/10-paisaje-decorativo.webp`, imagen ilustrativa generada con IA, decorativa y reemplazable por otro archivo sin tocar código; procedencia en `apps/web/public/portada/PROCEDENCIA.md`). Tarjetas «Finalidad», «¿Cómo funciona?» (cuatro pasos), «¿A quién se dirige?», «¿Qué verás en el mapa?», «Importante» y enlaces. Los textos los aprobó el responsable; sin contenido versión 9 la pantalla usa `finalidad` y `funcionamiento`.

## Portada pública

Estado: **elegida por el responsable el 04/12/2026** con la maqueta [mockup-portada.png](docs/05-diseno-ui/mockup-portada.png) (cambio OpenSpec `portada-landing-descarga-apk`). Es la excepción a la réplica del origen y solo alcanza a `/`, `/privacidad` y `/terminos`; panel, acceso y móvil no cambian.

- Composición: cabecera verde, hero con imagen, cuatro beneficios, tres pasos, panel para operadores, contacto y pie. Estilos en `apps/web/src/diseno/portada.css`, acotados a `.sitio`.
- Color (roles `--color-sitio-*` en `colores.ts`): verde `#0F4F3E`, títulos `#0E3B30`, dorado `#E4A632`, fondo crema `#FAF8F2`, menta `#DCEBE1`. Fuentes DM Sans y Manrope locales.
- Textos de la maqueta, salvo las frases de despacho y convenio, más «AyniSafe no reemplaza al 105, 106 ni 116. En una emergencia, llama». «En tiempo real» y «verificados» quedan literales por decisión del responsable.
- Descarga: APK desde GitHub Releases; sin enlace, «Aún no disponible». Sin insignias de tiendas ni redes sociales.
- Imágenes ilustrativas en `apps/web/public/portada/` (alta resolución del 04/12/2026; el paisaje del hero se funde hacia el texto); logo claro `public/logo-blanco.svg`.
- Vista móvil (hasta 560 px), aprobada por el responsable el 04/12/2026: cabecera en una fila con «Menú» desplegable y sin el botón de descarga repetido; hero centrado con la imagen tras el título; beneficios en dos columnas (una con texto ampliado); ilustraciones de pasos menores y pie centrado. Por encima de 560 px no cambia nada.
- Las descripciones anteriores de la portada (franja de emergencia, estado de la plataforma, alcance del piloto y desarrolladores) quedan sin efecto.

## Do's and Don'ts

- Reproducir la referencia, sin ofrecer mejoras visuales en esta primera integración.
- Comparar capturas origen/destino con igual viewport, escala, tipografía cargada y estado; documentar diferencias de contenido funcional y separar esas diferencias de desviaciones visuales.
- Verificar web, móvil y las superficies públicas, no solo la tabla de la captura. La fidelidad se comprueba al renderizar; esta documentación no demuestra igualdad ya alcanzada.
- Conservar las reglas de permisos, privacidad, estados y disponibilidad de AyniSafe. No importar datos ficticios, secretos ni roles extra para que una captura parezca completa.
- Mantener accesibilidad funcional, foco, etiquetas, escalado y movimiento reducido. Registrar problemas observados de contraste o tamaño; no introducir silenciosamente un rediseño ni declarar accesibilidad validada por copiar CSS.
- Centralizar los estilos extraídos y sus adaptadores sin crear otro documento global de diseño. Al terminar la reproducción, actualizar este inventario a los tokens/componentes realmente implementados.

**Ronda de fidelidad a las referencias (12/12/2026, decisión expresa del responsable).** Se priorizó parecerse a las imágenes de referencia sobre cumplir estrictamente este documento y se recortó texto explicativo. Cambios en la app móvil: tarjeta de contacto en una fila con botón «Llamar» sólido; banner de marca (símbolo, «AyniSafe», «Cuidarnos es tarea de todos» sobre el paisaje) y tarjeta «Importante» en tono menta en Nuevo reporte; Mapa con Distrito y Categoría lado a lado y Período como desplegable; Avisos con filtro en píldora y tarjeta no leída en menta; Alertas con la franja en tres columnas y «Seleccionar todo | Limpiar» en la fila del título; Conoce AyniSafe con iconos en títulos y pasos en cuadrícula; color por categoría en Mis reportes. Los iconos ilustrados se cargan de `apps/mobile/assets/iconos/` con respaldo Material. Queda pendiente la verificación visual en dispositivo.
