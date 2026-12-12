# Spec Delta

## ADDED Requirements

### Requirement: Mis reportes con búsqueda y pestañas por estado
«Mis reportes» MUST mostrar el subtítulo «Consulta y da seguimiento a los incidentes que registraste con tu cuenta.», un buscador por referencia y categoría y pestañas por estado con contador: Todos, Registrados, En revisión, En atención y Cerrados. La búsqueda y los contadores MUST calcularse sobre los reportes ya cargados, sin cambiar la API, y «Cargar más» MUST seguir disponible. Cada tarjeta MUST mostrar el icono de la categoría, la referencia, la categoría y la fecha, y la etiqueta de estado con icono, texto y color de la paleta existente (nunca el rojo de error para un estado). Al pie MUST figurar «Solo ves los reportes que registraste con tu cuenta.». La pantalla MUST NOT mostrar un botón «Filtros».

#### Scenario: Filtrar por estado
- **WHEN** el ciudadano elige la pestaña «En atención»
- **THEN** la lista muestra solo los reportes cargados en ese estado y el contador coincide con ellos

#### Scenario: Buscar
- **WHEN** escribe parte de una referencia o de una categoría
- **THEN** la lista muestra solo los reportes cargados que coinciden y, sin coincidencias, un estado vacío explicativo

#### Scenario: Más reportes que la primera página
- **WHEN** existen más reportes en el servidor que los cargados
- **THEN** «Cargar más» sigue disponible y los contadores incluyen los reportes que se vayan cargando

#### Scenario: Estado sin depender del color
- **WHEN** se recorre la lista con lector de pantalla
- **THEN** cada tarjeta anuncia referencia, categoría, fecha y estado con su texto
