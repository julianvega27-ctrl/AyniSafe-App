# Spec Delta

## MODIFIED Requirements

### Requirement: Shell por rol
El panel MUST mostrar las secciones de su rol recibidas de la API según la guía UI: operador con Inicio, Incidentes, Mapa, Indicadores e Historial; administrador con Inicio, Instituciones y sedes, Operadores, Coberturas, Categorías, Reglas, Contenido/contactos e Historial. MUST mostrar cuenta y cierre de sesión en cabecera. Un destino no disponible según la API MUST indicar «Aún no disponible» con texto e icono, sin datos de ejemplo.

#### Scenario: Sección disponible
- **WHEN** la API marca disponible una sección del administrador o del operador
- **THEN** la web abre su contenido operativo en lugar del aviso pendiente

#### Scenario: Panel del administrador
- **WHEN** un administrador entra a su panel
- **THEN** ve «Inicio» con el resumen del área y el bloque de enrutamiento pendiente; «Instituciones y sedes», «Operadores», «Coberturas» e «Historial» operativas; el resto de secciones marcadas como no disponibles; y su nombre y rol en la cabecera

#### Scenario: Panel del operador
- **WHEN** un operador entra a su panel
- **THEN** ve «Inicio» con el resumen de su sede, «Incidentes» con su bandeja, «Mapa» con el mapa operativo e «Historial» operativas, e «Indicadores» marcada como no disponible

#### Scenario: Rol ajeno
- **WHEN** un operador navega a la ruta del panel del administrador
- **THEN** la web no muestra sus secciones y la API devuelve 403 a sus consultas

#### Scenario: Cierre de sesión
- **WHEN** la persona pulsa «Cerrar sesión»
- **THEN** la sesión se revoca, la web vuelve a la portada o a `/acceso` y el botón Atrás no reabre contenido privado

#### Scenario: Sección no operativa
- **WHEN** se selecciona Indicadores u otro destino sin implementación operativa
- **THEN** se abre su explicación pendiente sin consultar servicios futuros ni presentar ceros como métricas reales

### Requirement: Cuenta y campana con disponibilidad honesta
La cabecera MUST usar la composición de cuenta y campana del origen. El menú de cuenta MUST ofrecer identidad autorizada y cierre de sesión. La campana MUST:
- mostrar el número de avisos no leídos del usuario;
- consultarlo al cargar, cada 30 s mientras la pestaña está visible (pausa al ocultarse) y al recuperar el foco;
- abrir la lista de no leídos con título, mensaje y fecha;
- al abrir un aviso, marcarlo como leído y navegar al caso si es del operador y tiene incidente;
- ofrecer «Actualizar» y «Marcar todos como leídos»;
- anunciar un aviso nuevo con una región de estado.

Ante un error MUST mostrar un mensaje sin inventar cero avisos. Leer un aviso MUST NOT presentarse como recepción o atención del caso.

#### Scenario: Cuenta accesible
- **WHEN** se abre y cierra el menú de cuenta con teclado
- **THEN** el foco se gestiona de forma operable, se muestran solo datos autorizados y el cierre de sesión conserva su comportamiento vigente

#### Scenario: Campana pendiente
- **WHEN** la campana aún no recibió la primera respuesta de la API de avisos
- **THEN** no afirma que hay cero avisos ni muestra un contador hasta tener datos reales

#### Scenario: Aviso nuevo
- **WHEN** llega un aviso entre dos consultas
- **THEN** el contador aumenta y una región de estado lo anuncia

#### Scenario: Abrir aviso
- **WHEN** el operador abre un aviso de caso nuevo
- **THEN** el aviso desaparece de los no leídos y se abre el resumen del incidente

#### Scenario: Error de consulta
- **WHEN** la API no responde
- **THEN** la campana muestra «No se pudieron actualizar los avisos» y no muestra un contador falso

## ADDED Requirements

### Requirement: Inicio e Historial del panel
El Inicio del operador y el del administrador MUST mostrar las cifras de `GET /panel/resumen` con la composición del Dashboard del origen (accesos rápidos, tarjetas de métricas y recientes), indicando período y ámbito. El Historial MUST reproducir la composición de History del origen con filtros de período, acción, institución y distrito, línea de tiempo y paginación, mostrando solo lo que devuelve `GET /panel/historial`. Ambas vistas MUST mostrar estados de carga, error con reintento y vacío.

#### Scenario: Inicio del operador
- **WHEN** el operador abre Inicio
- **THEN** ve los casos sin tomar, los suyos, los conteos por estado, los cerrados en 7 días y los recientes con enlace a la bandeja

#### Scenario: Historial filtrado
- **WHEN** el administrador filtra por acción «Reasignar»
- **THEN** ve solo esas entradas con la referencia y el tipo de actor, sin identificadores internos
