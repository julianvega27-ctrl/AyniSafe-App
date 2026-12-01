## ADDED Requirements

### Requirement: Seguimiento con contenido eliminado por plazo
Cuando la conservación vació el contenido de un envío propio, el detalle del autor MUST seguir mostrando la referencia, la categoría, la recepción, el estado y el resultado, e indicar que el contenido se eliminó por plazo de conservación. MUST NOT devolver error ni valores inventados en lugar de la descripción, la ocurrencia o las respuestas. El historial del autor MUST seguir listándolo.

#### Scenario: Descarte vencido consultado por el autor
- **WHEN** el autor consulta un incidente propio descartado hace 40 días
- **THEN** ve su referencia, categoría, estado y resultado, y la indicación de contenido eliminado por plazo, sin descripción

#### Scenario: Invitado tras el vaciado
- **WHEN** un invitado consulta con su código un incidente descartado hace 40 días
- **THEN** recibe la misma respuesta que ante un código incorrecto, porque la huella del código ya no existe
