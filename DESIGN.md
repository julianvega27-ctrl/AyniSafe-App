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

Cada ajuste se verifica renderizado en pantalla estrecha, con teclado y con texto ampliado, y se declara qué se verificó.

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
