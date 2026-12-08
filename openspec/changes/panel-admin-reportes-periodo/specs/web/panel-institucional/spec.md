# Spec Delta

## MODIFIED Requirements

### Requirement: Sección Indicadores
La sección «Indicadores» MUST consultar `GET /panel/indicadores` y mostrar el ámbito («tu sede» o «el área del piloto»), periodo de 7, 30 o 90 días (30 por defecto) o rango personalizado, los filtros del rol, el total, atendidos y descartados por separado, los tiempos y las distribuciones, legibles sin desplazamiento horizontal en pantallas estrechas. MUST reutilizar componentes y tokens del panel, sin colores locales.

#### Scenario: Cambio de periodo
- **WHEN** la persona elige «Últimos 7 días»
- **THEN** la web vuelve a consultar con `periodo=7` y muestra el periodo aplicado que devuelve la API

#### Scenario: Rango personalizado
- **WHEN** el administrador elige del 1 de enero al 30 de junio
- **THEN** la web consulta con `desde` y `hasta` y muestra los límites devueltos por la API

#### Scenario: Rango rechazado
- **WHEN** la API responde 422 por un rango mayor de 366 días
- **THEN** la web explica el límite junto al selector, sin mostrar cifras anteriores como si fueran del nuevo rango

#### Scenario: Grupo oculto
- **WHEN** la API devuelve un grupo o una cifra oculta
- **THEN** la web muestra «Menos de 5» en lugar de la cifra y explica que se ocultan los grupos pequeños para proteger a las personas

#### Scenario: Tiempo sin datos suficientes
- **WHEN** un tiempo es `null`
- **THEN** la web muestra «Sin datos suficientes» en lugar de un número

#### Scenario: Sin incidentes en el periodo
- **WHEN** el total es cero
- **THEN** la web indica que no hay incidentes en el periodo y no muestra gráficos vacíos ni cifras de ejemplo

#### Scenario: Error de consulta
- **WHEN** la consulta falla por red o servicio
- **THEN** la web muestra el error con «Reintentar» y no presenta ceros como datos reales

#### Scenario: Teclado
- **WHEN** la persona usa solo el teclado
- **THEN** puede elegir periodo, rango y filtros con foco visible, y cada cifra queda asociada a su grupo en la tabla equivalente

## ADDED Requirements

### Requirement: Gráficos de los indicadores
Las distribuciones y la serie temporal de la sección Indicadores MUST mostrarse como gráficos de la función visual registrada en DESIGN.md, siempre acompañados de su tabla equivalente.

#### Scenario: Tabla equivalente
- **WHEN** se muestra el gráfico de distribución por distrito
- **THEN** la misma información está disponible como tabla accesible por teclado y lector de pantalla

### Requirement: Exportación desde Indicadores
Para el administrador, la sección Indicadores MUST ofrecer «Exportar PDF» con el periodo y los filtros vigentes.

#### Scenario: Exportación
- **WHEN** el administrador pulsa «Exportar PDF»
- **THEN** la web descarga el documento con los filtros vigentes e indica el progreso y el error si falla
