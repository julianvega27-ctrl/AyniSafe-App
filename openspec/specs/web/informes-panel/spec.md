# web/informes-panel Specification

## Purpose

Secciones web del panel para consultar y descargar los informes de sede, generar el informe quincenal, revisar la lista de incidentes del administrador y restituir incidentes archivados.

## Requirements

### Requirement: Sección Informes del operador
La sección «Informes» del operador MUST listar los informes mensuales archivados de su sede, del más reciente al más antiguo, con periodo e instante de generación y la acción «Descargar». MUST ofrecer «Generar informe quincenal» con la elección de quincena. MUST explicar que los incidentes cerrados de meses anteriores se consultan en estos informes.

#### Scenario: Sin informes
- **WHEN** la sede aún no tiene informes archivados
- **THEN** la web lo indica, sin filas de ejemplo

#### Scenario: Generación quincenal
- **WHEN** el operador genera la primera quincena del mes en curso
- **THEN** la web descarga el PDF, avisa que es parcial y no lo agrega a la lista de archivados

#### Scenario: Informe en partes
- **WHEN** el informe tiene más de 2 000 incidentes
- **THEN** la lista rotula cada parte («parte k de n») con su propia descarga, y el quincenal descarga todas las partes una tras otra; si una falla, la web indica cuántas se descargaron

### Requirement: Sección Informes del administrador
La sección «Informes» del administrador MUST listar los informes archivados de todas las sedes, con filtros por periodo, institución y sede, y la acción «Descargar». MUST advertir, antes de la primera descarga de la sesión, que el informe contiene datos personales y que la descarga queda registrada.

#### Scenario: Advertencia de descarga
- **WHEN** el administrador descarga su primer informe en la sesión
- **THEN** la web muestra la advertencia y descarga solo después de que la confirma

### Requirement: Lista de incidentes del administrador en la web
La sección «Incidentes» del administrador MUST mostrar la lista de `GET /panel/admin/incidentes` con sus filtros, rango de fechas, «Cargar más» por cursor y la marca «Archivado» cuando corresponda, sin abrir un resumen con contenido del reporte.

#### Scenario: Filtro por resultado
- **WHEN** el administrador filtra «Cerrado – Atendido»
- **THEN** la web consulta con ese filtro y conserva el orden recibido

### Requirement: Restitución en la web
En una fila archivada, el administrador MUST poder elegir «Restituir al panel» y luego la sede participante, con un motivo obligatorio de 10 a 500 caracteres. MUST enviar una sola solicitud, informar la fecha de fin de la restitución y permitir retirarla con motivo.

#### Scenario: Restitución confirmada
- **WHEN** el administrador restituye con motivo válido
- **THEN** la fila muestra «Restituido en <sede> hasta <fecha>»

### Requirement: Incidente archivado para el operador
Ante 404 `INCIDENTE_ARCHIVADO`, la web del operador MUST explicar que el caso se cerró en un mes anterior y enlazar con el informe mensual que lo contiene.

#### Scenario: Enlace antiguo
- **WHEN** el operador abre un enlace guardado de un incidente archivado
- **THEN** ve la explicación y el enlace al informe, sin datos del caso

### Requirement: Accesibilidad y estados de las secciones de informes
Las secciones MUST mostrar estados de carga, vacío y error con «Reintentar», ser operables con teclado y foco visible, y legibles en pantallas estrechas sin desplazamiento horizontal. MUST reutilizar componentes y tokens del panel.

#### Scenario: Descarga fallida
- **WHEN** falla la descarga de un informe
- **THEN** la web muestra el error con «Reintentar» y no ofrece un archivo incompleto
