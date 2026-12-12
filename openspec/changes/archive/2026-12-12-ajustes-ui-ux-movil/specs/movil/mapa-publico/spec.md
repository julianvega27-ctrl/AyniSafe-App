# Spec Delta

## ADDED Requirements

### Requirement: Cabecera, contadores y filtros en tarjeta
La pantalla Mapa MUST titularse «Mapa de incidencias» con un subtítulo breve y MUST conservar la indicación de que la ubicación del usuario no se envía ni se guarda. MUST mostrar tres contadores calculados de las publicaciones visibles: incidentes, verificados y período. Los filtros de distrito, categoría y período MUST agruparse en una tarjeta «Filtros» que se pueda plegar, con «Limpiar» y «Aplicar filtros». La lista MUST titularse «Incidentes en el área», conservar el orden por cercanía cuando hay ubicación y ofrecer «Ver todos». La pantalla MUST NOT mostrar prioridad, referencias de incidente, interruptor de satélite, escala ni contorno del área.

#### Scenario: Contadores
- **WHEN** hay siete publicaciones vigentes en el período elegido
- **THEN** los contadores muestran 7 incidentes, 7 verificados y el período, calculados de esas publicaciones

#### Scenario: Aplicar filtros
- **WHEN** el ciudadano elige un distrito y pulsa «Aplicar filtros»
- **THEN** el mapa, los contadores y la lista muestran solo sus publicaciones

#### Scenario: Limpiar
- **WHEN** pulsa «Limpiar»
- **THEN** los filtros vuelven a «Todos los distritos», «Todas las categorías» y el período por defecto

#### Scenario: Tarjeta plegada
- **WHEN** pliega la tarjeta «Filtros»
- **THEN** los filtros aplicados siguen vigentes y el estado plegado o desplegado se anuncia al lector de pantalla
