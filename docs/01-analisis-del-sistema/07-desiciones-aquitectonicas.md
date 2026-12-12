
# 07. Decisiones arquitectónicas

| ID | Decisión arquitectónica | Driver relacionado | Justificación | Resultado |
|---|---|---|---|---|
| ADR-001 | Monolito modular | DA01 – Escalabilidad; DA06 - Mantenibilidad | Organizar las funcionalidades en módulos con responsabilidades definidas dentro de un único backend, facilitando el mantenimiento y permitiendo escalar horizontalmente la aplicación cuando sea necesario. | Backend modular compuesto por Identidad, Reportes, Análisis, Operaciones, Alertas y Consultas. |
| ADR-002 | Clean Architecture | DA06 - Mantenibilidad; DA03 – Seguridad | Separar las reglas de negocio de los detalles tecnológicos, evitando que dependan directamente de frameworks, bases de datos o servicios externos. | Organización interna en Dominio, Aplicación, Presentación e Infraestructura, con dependencias orientadas hacia el núcleo del negocio. |
| ADR-003 | API REST compartida | DA04 – Comunicación entre clientes y backend | Establecer un mecanismo común de comunicación para la aplicación móvil y el panel web, centralizando las operaciones y reglas de negocio. | API REST desarrollada con Node.js, Express y TypeScript, que intercambia información mediante HTTPS y JSON. |
| ADR-004 | Procesamiento asíncrono | DA02 – Rendimiento; DA05 – Recuperación ante fallos | Evitar que las operaciones dependientes de servicios externos retrasen innecesariamente el registro de reportes y permitir el tratamiento de errores y reintentos. | Procesamiento desacoplado de tareas de análisis y notificaciones mediante outbox en PostgreSQL y consumidores dentro de la API; reanudación tras suspensión. Una cola externa solo se evaluará en la evolución. |
| ADR-005 | Estrategia de caché | DA01 – Escalabilidad; DA02 – Rendimiento | Reducir consultas repetitivas a la base de datos y mejorar el acceso a información consultada frecuentemente. | Decisión inicial: sin Redis en el MVP, evaluar caché tras medir. Tras la [medición](../validacion/bd-cache.md), el 02/12/2026 se implementó una caché de aplicación para el resumen del administrador (30 s) e indicadores (60 s), detrás de `CachePort`, con adaptador en memoria o Redis. **Desplegado (04/12/2026): memoria de la única instancia de la API; Redis es opcional y no está instalado.** Sin invalidación por eventos: la antigüedad máxima es el TTL; el resumen del operador no se guarda. |
| ADR-006 | Almacenamiento separado de evidencias | DA03 – Protección de datos; DA01 – Escalabilidad | Evitar almacenar archivos multimedia directamente en la base de datos relacional y facilitar su administración y control de acceso. | Proveedor privado sustituible mediante EvidenciasPort. Cloudinary Free validado el 27/11/2026 por el spike de P5.2 (entrega `authenticated` sin acceso sin firma al original ni a derivados, borrado por `public_id` con invalidación, sin EXIF). Detalle y límites en `docs/validacion/p5-evidencias.md`: cuenta compartida aislada por prefijo/carpeta/etiqueta `aynisafe` y registro previo en BD, key con permisos amplios, firmas de entrega sin caducidad (la API hace de intermediaria). PostgreSQL conserva referencias y metadatos. S3 queda como ejemplo alternativo. |
| ADR-007 | Despliegue en infraestructura cloud | DA01 – Escalabilidad; DA05 – Disponibilidad y recuperación | Contar con una infraestructura que permita ampliar capacidad, supervisar componentes y aplicar mecanismos de recuperación ante fallos. | MVP: Vercel para panel, Render para API y Neon para PostgreSQL, dentro de cuotas gratuitas; recuperación tras suspensión y sin garantía de alta disponibilidad. AWS es evolución opcional. |
| ADR-008 | Flutter/Dart y push móvil FCM | DA08 | Entrega inicial Android y compatibilidad con iPhone; contratos REST compartidos. | FCM mediante firebase_messaging, con APNs configurado en iOS. Sustituye la propuesta React Native/Expo. |
| ADR-009 | Catálogo territorial propio y mapas por cliente | DA07, DA08 | Separar cartografía base, ubicación y jurisdicción; reutilizar el motor web del origen sin delegarle reglas territoriales. | Decisión 23/11/2026: Leaflet/react-leaflet en web. Decisión 26/11/2026 (P4.1, réplica del origen): Flutter usa `flutter_map` en lugar de MapLibre, con teselas ráster configurables (`TILE_URL`; por defecto, la plantilla OSM del origen) y atribución visible; si fallan, el selector dibuja los límites del catálogo. Catálogo GeoJSON versionado y clasificación territorial en backend. Decisión 27/11/2026 (P7): el proveedor por defecto en web y móvil es OSM estándar, configurable (`VITE_TILE_URL`/`TILE_URL`), cumpliendo su política de uso (atribución visible, Referer/User-Agent identificable, sin precarga masiva); su cuota no es contractual y no se midió; para uso institucional se cambia la URL sin modificar código. La web envía Referer de origen solo a las teselas. No cambia PostgreSQL ni las geometrías de negocio. |
| ADR-010 | Organización institucional dentro del monolito | DA07 | Asociar operadores con sedes, competencias y cobertura sin nuevos roles ni microservicios. | Identidad gestiona organización; Operaciones coordina principal y apoyos; Alertas persiste avisos individuales. |
| ADR-011 | Bandeja web persistente y consulta incremental | DA02, DA07 | Avisar a usuarios del panel sin un proveedor adicional de push web. | Polling autenticado visible cada 30 s como propuesta MVP, con lectura por usuario y recuperación de avisos pendientes; sin garantía de inmediatez durante suspensión. |
| ADR-012 | Proveedor de IA del asistente de redacción | DA03 – Protección de datos; DA06 - Mantenibilidad | Sugerir categoría y descripción a partir del texto libre del ciudadano sin acoplar el dominio a un proveedor y sin exponer datos personales a un tercero que los use para entrenar. | **Elegida por el responsable el 08/12/2026: opción D.** Gemini con clave gratuita de Google AI Studio, solo con datos ficticios y en el entorno local. La API pública queda sin clave y una salvaguarda la ignora en producción. Proveedor sustituible mediante `AsistenteReportePort`. Detalle abajo. |

Las principales de la matriz están acordadas: accidentes con heridos/necesidad médica tienen SAMU principal y PNP de apoyo; sin condición médica, PNP sin aviso SAMU. Otra emergencia corresponde a Serenazgo. Hay un responsable activo por institución mediante «Asumir caso»; reglas y aceptación en [alcance territorial e institucional](09-alcance-territorial-e-institucional.md).

### Límites de las decisiones

ADR-005 no exige instalar Redis; correspondería activarlo si la API pasara a más de una instancia. El estado desplegado de ADR-006, ADR-007 y ADR-009 se describe en [despliegue](../despliegue.md). S3 en los ejemplos de código es una implementación ilustrativa de EvidenciasPort; ADR-006 registra Cloudinary validado por el spike de P5.2 con las limitaciones de `docs/validacion/p5-evidencias.md`. Los estados, canal de recuperación y políticas se concretan en el documento 11; falta completar contratos técnicos, geometrías y proveedores antes de implementar los flujos afectados. La interfaz de evaluación rápida se rige por RF41–RF44 y no agrega un servicio clínico externo.

ADR-004 usa eventos de registro del incidente único con entregas persistidas por consumidor para enrutamiento, correlación y avisos. El evento ReporteRegistrado de ejemplos anteriores no implica crear una entidad con ciclo separado; concretar su contrato al adaptar el registro. La prioridad inicial procede de configuración versionada por categoría, no de triaje automático. La bandeja no espera correlación ni publicación.

### ADR-012: proveedor de IA del asistente de redacción

Cambio [`asistente-redaccion-reporte`](../../openspec/changes/asistente-redaccion-reporte). El responsable fijó el 07/12/2026 dos condiciones. Solo se envía el texto libre. El proveedor no debe entrenar con los datos ni conservarlos.

**Conflicto.** Los términos de la API de Gemini (en vigor desde el 23/03/2026, consultados el 08/12/2026) dicen tres cosas de los servicios no pagados:
- Google usa el contenido enviado y las respuestas para mejorar sus productos.
- Personas revisoras pueden leerlos.
- No debe enviarse información personal.

El texto de un ciudadano suele tenerla: nombres, lugares, estado de salud. El plan gratuito no cumple las condiciones del responsable, aunque se pida consentimiento. Los servicios pagados no entrenan con el contenido, pero lo registran «por un periodo limitado» para detectar abusos.

| Opción | Cumple las condiciones | Costo | Observaciones |
|---|---|---|---|
| A. Gemini de pago | En parte: no entrena, pero conserva registros por un tiempo limitado | Unos USD 2,85 por cada 1.000 sugerencias con precios de 2027 (400 tokens de entrada y 300 de salida) | Rompe RC04 (USD 0) y exige facturación. Falta verificar la retención cero y si Perú es una región disponible. |
| B. Gemini gratuito con aviso y consentimiento | No | USD 0 | Choca con las condiciones y con los términos del proveedor. |
| C. Otro proveedor sin entrenamiento por defecto | Según su contrato | De pago | Verificar sus términos antes de elegirlo; el cambio se limita al adaptador. |
| **D. Gemini gratuito solo con datos ficticios** | Sí, porque no se envían datos personales | USD 0 | **Elegida.** Coherente con el documento 11 §7: sin presupuesto, el piloto se limita a datos ficticios. |

**Alcance de la opción D:**
- La clave se crea en un proyecto de Google Cloud dedicado a AyniSafe.
- Vive solo en `apps/api/.env` local, que Git ignora.
- Recibe solo los textos ficticios del conjunto de evaluación y los de la demostración.
- La API de Render no tiene clave. Con `NODE_ENV=production`, la API ignora la clave aunque esté definida y registra «asistente desactivado en producción (ADR-012, opción D)». La APK pública muestra el asistente como no disponible.
- Usarlo con ciudadanos reales exige pasar a A o C con una nueva decisión registrada y un cambio de código.

**Límites y cuota.** La documentación pública no publica las cifras del nivel gratuito para Flash. Los límites se aplican por proyecto y el diario se reinicia a medianoche del Pacífico. Las cifras que muestre AI Studio se anotan aquí con fecha al crear la clave. Si la cuota se agota, la API responde 503 `ASISTENTE_NO_DISPONIBLE` y el formulario sigue funcionando. La alternativa es cambiar el adaptador, o vaciar la clave para apagar el asistente.

### Decisiones operativas derivadas

La política vigente es [Operación, publicación y conservación](11-operacion-publicacion-y-conservacion.md): FIFO con prioridad propuesta por categoría y revisión humana; publicación expresa y datos mínimos; ambas modalidades de alertas; envío invitado o con cuenta; incidente único con estados Registrado, En revisión, En atención y Cerrado; tres fotos y conservación limitada. Las decisiones del 23/11/2026 se implementaron entre P4 y P8 (26–28/11/2026); el estado por requisito está en `docs/revision-consolidacion.md`. ADR-001 conserva el módulo Análisis, implementado el 29/11/2026 por el cambio `consolidacion-analisis` (sugerencia de posibles duplicados, RF13). El [catálogo territorial y sedes](10-catalogo-territorial-y-sedes.md) separa distrito, municipalidad, ubicación de sede y cobertura.

Reportes conserva las decisiones de revisión recibidas mediante su API pública; Operaciones gestiona incidente, asignación, cierre y participaciones. Alertas resuelve preferencias y deduplicación; Consultas entrega el seguimiento permitido. Las tareas de conservación se ejecutan en infraestructura con contratos de cada módulo, sin borrar tablas ajenas directamente.
