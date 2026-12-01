## ADDED Requirements

### Requirement: Cambios de organización en el Historial
Para el administrador, el Historial MUST añadir la sección «Cambios de organización» con lo que devuelve `GET /administrador/organizacion/historial`: acción, sede u operador, campos cambiados, quién actuó y cuándo. MUST tener su propio periodo, línea de tiempo, paginación y estados de carga, error con reintento, periodo inválido y vacío, con los componentes del panel y sin estilos nuevos. El aviso de alcance MUST dejar de declarar la auditoría de organización como pendiente. El operador MUST NOT ver esta sección.

#### Scenario: Cambios de organización
- **WHEN** el administrador abre Historial
- **THEN** ve la sección «Cambios de organización» con sus entradas y ya no ve el aviso de auditoría pendiente

#### Scenario: Operador sin la sección
- **WHEN** el operador abre Historial
- **THEN** no ve «Cambios de organización»
