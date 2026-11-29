# Spec Delta

## MODIFIED Requirements

### Requirement: Shell por rol
El panel MUST mostrar las secciones de su rol recibidas de la API según la guía UI: operador con Inicio, Incidentes, Mapa, Indicadores e Historial; administrador con Inicio, Instituciones y sedes, Operadores, Coberturas, Categorías, Reglas, Contenido/contactos, Indicadores e Historial. MUST mostrar cuenta y cierre de sesión en cabecera. Un destino no disponible según la API MUST indicar «Aún no disponible» con texto e icono, sin datos de ejemplo.

#### Scenario: Sección disponible
- **WHEN** la API marca disponible una sección del administrador o del operador
- **THEN** la web abre su contenido operativo en lugar del aviso pendiente

#### Scenario: Panel del administrador
- **WHEN** un administrador entra a su panel
- **THEN** ve «Inicio» con el resumen del área y el bloque de enrutamiento pendiente; «Instituciones y sedes», «Operadores», «Coberturas», «Indicadores» e «Historial» operativas; el resto de secciones marcadas como no disponibles; y su nombre y rol en la cabecera

#### Scenario: Panel del operador
- **WHEN** un operador entra a su panel
- **THEN** ve «Inicio» con el resumen de su sede, «Incidentes» con su bandeja, «Mapa» con el mapa operativo, «Indicadores» e «Historial» operativas

#### Scenario: Rol ajeno
- **WHEN** un operador navega a la ruta del panel del administrador
- **THEN** la web no muestra sus secciones y la API devuelve 403 a sus consultas

#### Scenario: Cierre de sesión
- **WHEN** la persona pulsa «Cerrar sesión»
- **THEN** la sesión se revoca, la web vuelve a la portada o a `/acceso` y el botón Atrás no reabre contenido privado

#### Scenario: Sección no operativa
- **WHEN** se selecciona Categorías u otro destino sin implementación operativa
- **THEN** se abre su explicación pendiente sin consultar servicios futuros ni presentar ceros como métricas reales

## ADDED Requirements

### Requirement: Sección Indicadores
La sección «Indicadores» MUST consultar `GET /panel/indicadores` y mostrar el ámbito («tu sede» o «el área del piloto»), un selector de periodo de 7, 30 y 90 días (30 por defecto), el total, atendidos y descartados por separado, el tiempo hasta la asignación y una lista de pares nombre–cifra por distrito, categoría, día de la semana y franja horaria, legible sin desplazamiento horizontal en pantallas estrechas. MUST reutilizar los componentes y tokens del panel, sin gráficos ni colores locales.

#### Scenario: Cambio de periodo
- **WHEN** la persona elige «Últimos 7 días»
- **THEN** la web vuelve a consultar con `periodo=7` y muestra el periodo aplicado que devuelve la API

#### Scenario: Grupo oculto
- **WHEN** la API devuelve un grupo o una cifra oculta
- **THEN** la web muestra «Menos de 5» en lugar de la cifra y explica que se ocultan los grupos pequeños para proteger a las personas

#### Scenario: Tiempo sin datos suficientes
- **WHEN** el tiempo hasta la asignación es `null`
- **THEN** la web muestra «Sin datos suficientes» en lugar de un número

#### Scenario: Sin incidentes en el periodo
- **WHEN** el total es cero
- **THEN** la web indica que no hay incidentes en el periodo y no muestra listas vacías ni cifras de ejemplo

#### Scenario: Error de consulta
- **WHEN** la consulta falla por red o servicio
- **THEN** la web muestra el error con «Reintentar» y no presenta ceros como datos reales

#### Scenario: Teclado
- **WHEN** la persona usa solo el teclado
- **THEN** puede elegir el periodo con foco visible, y cada cifra queda asociada a su grupo como par término–definición
