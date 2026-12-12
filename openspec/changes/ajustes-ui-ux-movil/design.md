# Design

## Context

Ver `proposal.md` para el motivo y el alcance. Estado de partida, observado en el código:

- La app Flutter ya replica la referencia visual. `EstructuraPantalla` es la base de las pantallas; los colores salen de `Colores` y las medidas de `Espaciado` y `Radios` (`presentacion/tema.dart`).
- El formulario de reporte es una sola pantalla con `ReporteControlador`; el asistente está dentro como recuadro (`reporte_pantalla.dart`, `asistente_*` en datos, aplicación y pruebas).
- Los contactos (`bloque_contactos.dart`, `contacto_emergencia.dart`) solo muestran los del catálogo aprobado. El catálogo está en estado «pendiente» y vacío.
- «Conoce AyniSafe» muestra dos textos de `GET /publico/contenido` (`finalidad`, `funcionamiento`). La web consume el mismo contenido (versión vigente: 8).
- Los avisos (`Aviso`) traen título, mensaje, referencia, fecha y si están leídos; el resumen de «Mis reportes» trae referencia, categoría, estado y fecha; la lista se pagina con cursor. El mapa público no trae prioridad ni referencia.
- Las capturas del responsable son maquetas de referencia. Donde difieren del código o de las reglas de negocio, mandan las reglas (por ejemplo, no se muestran números de contacto no aprobados).
- DESIGN.md solo autoriza distribución, jerarquía tipográfica con la escala existente y errores como tarjeta. Los puntos 3, 6, 9 y 10 exceden esa sección y deben registrarse antes de implementarse.

## Goals / Non-Goals

**Goals:**
- Cada ajuste usa componentes y tokens centrales; no hay colores, radios ni tipografías locales.
- Los cambios funcionales se limitan a lo local en la app (filtros, selección, pasos) y al contenido público versión 9. Nada nuevo en base de datos ni en endpoints.
- Las reglas de negocio, privacidad, roles y permisos quedan como están.
- Cada pantalla cambiada se verifica renderizada, con estados, escala de texto al 200 %, teclado y pantalla estrecha.

**Non-Goals:**
- Foto de perfil real, vista «Tu cuenta en AyniSafe», momento sugerido, prioridad en el mapa, Satélite, «Mi institución», «Guía de emergencias», botón «Filtros» de Mis reportes, estado en Avisos.
- Cambiar navegación, paleta, familias tipográficas o radios.
- Contadores reales de Mis reportes desde el servidor.

## Decisions

**D1. Marca en acceso: parámetro opt-in en `EstructuraPantalla`.** Un componente `MarcaAyniSafe` (símbolo en contenedor blanco + nombre escrito) y un parámetro `conMarca` que las cuatro pantallas de acceso activan. *Alternativa:* mostrarla en todas las pantallas que usan la estructura; se descarta porque Perfil, Alertas y otras no deben llevarla.

**D2. Reporte en dos pasos dentro del mismo estado.** El `ReporteControlador` sigue siendo uno solo y gana un `paso` (1 o 2) y una validación separada del paso 1. Los dos pasos son vistas de la misma pantalla, no rutas, de modo que nada se pierde al volver. Android «atrás» en el paso 2 vuelve al paso 1 (`PopScope`). Un error del servidor sobre un campo del paso 1 devuelve al paso 1. La carga del envío y la idempotencia no cambian. *Alternativa:* dos rutas con paso de argumentos; se descarta por el riesgo de perder estado y duplicar la validación.

**D3. Burbuja y pantalla del asistente.** La burbuja es un botón flotante extendido «Reporte IA» sobre el contenido del paso 1, con margen inferior para no tapar «Continuar» ni la barra, y con relleno extra en el desplazamiento para que, con texto al 200 %, nada quede oculto. La pantalla del asistente es una ruta que reutiliza el controlador y el repositorio actuales del asistente y devuelve la sugerencia elegida al formulario. Se conservan el límite de 12 s, el descarte de respuestas tardías, el 503/429/401, la categoría sugerida en el envío y los contactos del caso grave. Hay que ajustar las pruebas del asistente (`asistente_*_test.dart`), no rehacerlas.

**D4. «Editar» en la tarjeta de sugerencia** abre la descripción sugerida como campo editable dentro de la propia tarjeta; «Usar sugerencia» toma el texto resultante. Es una interpretación mía del botón «Editar» de la maqueta y está escrita en el spec.

**D5. Avatar de iniciales** como función pura (`iniciales(nombre)`: primera letra de las dos primeras palabras, en mayúscula; una inicial o icono si falta) y un widget con el tono de superficie suave ya existente. Se prueba con casos de nombre vacío, una palabra, acentos y espacios.

**D6. Iconos por servicio.** Función `servicioDeContacto(nombre, institucion)` que normaliza (minúsculas, sin acentos) y busca palabras clave: policía/PNP, bomberos, SAMU/médica/salud, defensa civil/INDECI; si no coincide, teléfono. Colores solo de `Colores` (azul `acentoMapa`, `error`/`fondoError`, `exito`/`fondoExito`, `acentoAyuda`, `principal`); si algún texto sobre fondo suave no llega a 4,5:1, se oscurece el icono, no el fondo. *Alternativa:* campo `tipo` en el catálogo; se difiere porque toca API y contrato para un catálogo aún vacío.

**D7. Estados de reporte con color.** Registrar en DESIGN.md los tonos de estado: Registrado neutro, En revisión azul, En atención ámbar, Cerrado verde, tomando colores ya definidos. Si el ámbar no existe en `Colores` pero sí como rol de aviso en DESIGN.md, se reutiliza ese rol; si no existe en ninguno, se detiene la tarea y se consulta al responsable. El rojo de error no se usa para estados.

**D8. Mis reportes, Avisos, Mapa y Alertas: lógica local.** Buscador, pestañas, filtro Todos/Sin leer, agrupación Hoy/Anteriores, contadores del mapa, «Seleccionar todo/Limpiar» y «Restablecer cambios» se calculan en la app con los datos cargados. Los contadores de Mis reportes reflejan solo lo cargado (paginación); el spec lo dice y «Cargar más» se conserva.

**D9. Contenido público versión 9.** Nuevos campos opcionales en la sección de aplicación, por ejemplo `pasos` (título y descripción), `destinatario`, `mapa`, `importante` (lista) y las descripciones de enlaces, validados por el esquema existente. Se sube la versión, se conserva `funcionamiento` y se actualizan `openapi.yaml`, la prueba de contenido y la de contrato. La app trata los campos nuevos como opcionales y cae a `finalidad`/`funcionamiento` si faltan. Los textos son los que aprobó el responsable el 12/12/2026, derivados del párrafo vigente. El banner no lleva lema.

**D10. Banner con paisaje.** Se copia `apps/web/public/portada/10-paisaje-decorativo.webp` a `apps/mobile/assets/` y se lista en `pubspec.yaml`. Es una imagen ilustrativa generada con IA, con procedencia en `PROCEDENCIA.md`; se registra en DESIGN.md como recurso decorativo cambiable por reemplazo de un solo archivo.

**D11. Contactos sin números inventados.** La tarjeta de alerta no escribe ningún número. «Llamar» es el texto visible y el número va en la etiqueta de la tarjeta; el nombre accesible conserva el número. El caso grave del asistente reutiliza el mismo componente, así que adopta el mismo botón.

**D12. Orden de trabajo.** (1) Registrar en DESIGN.md y en la guía UI. (2) Contenido versión 9 en la API. (3) Componentes compartidos. (4) Pantallas, de menor a mayor riesgo, y el reporte en dos pasos al final. (5) Pruebas y verificación en dispositivo.

## Risks / Trade-offs

- **[Las maquetas inducen a copiar lo que no existe]** (prioridad, números de contacto, estado en avisos) → el spec lista lo excluido; cada tarea cita su límite.
- **[Dividir el formulario puede romper el envío o el estado]** → un solo controlador, pruebas del paso a paso, de volver, del error de campo y de la carga idéntica; verificación manual de un envío real contra la API local.
- **[La burbuja puede tapar controles con texto grande]** → relleno extra, verificación al 200 % y en teléfono estrecho; si estorba, se baja a una acción en la cabecera sin cambiar el spec de comportamiento.
- **[Contadores de «Mis reportes» parciales]** → se documenta; no se presentan como total real.
- **[Contraste de iconos de color sobre fondos suaves]** → verificar cada par; ajustar el tono del icono.
- **[Contenido versión 9 afecta a la web y a versiones anteriores]** → `funcionamiento` se conserva y se prueba la compatibilidad.
- **[El catálogo de contactos vacío impide ver las tarjetas]** → datos de prueba solo en el entorno de verificación, nunca versionados como contactos reales.
- **[Muchas pantallas en un solo cambio]** → tareas por pantalla y verificación por grupo; cada una puede revertirse sin afectar a las demás.

## Migration Plan

Sin migraciones de base de datos. El contenido versión 9 se despliega con la API; la app que no lo entiende usa el texto anterior. Revertir una pantalla es revertir sus archivos; revertir el contenido es volver a la versión 6 sin perder `funcionamiento`. No hay despliegue ni commit dentro de este cambio.

## Open Questions

- Resuelto el 12/12/2026: el nombre de la burbuja es «Reporte IA».
