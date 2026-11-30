# alertas/alertas-preventivas Specification

## Purpose

Preferencias de alertas del ciudadano con cuenta y avisos preventivos al publicarse un incidente, por distrito, categoría y cercanía a una ubicación compartida voluntariamente, con deduplicación y caducidad (documento 11 §6, RF18, RF50, EQ-18).

## Requirements

### Requirement: Preferencias del ciudadano
`GET` y `PUT /ciudadano/alertas/preferencias` MUST permitir al ciudadano con cuenta consultar y reemplazar:
- `preventivasActivas`: el interruptor general;
- `distritos`: de cero a cinco distritos del piloto;
- `categorias`: categorías activas del catálogo;
- `cercaniaActiva`;
- `seguimientoActivo`.

Sin preferencias guardadas, MUST responder los valores iniciales:
- preventivas desactivadas;
- sin distritos;
- todas las categorías;
- cercanía desactivada;
- seguimiento activado.

Un distrito o categoría inexistente o repetido MUST rechazarse con 422. El invitado y las cuentas institucionales MUST NOT usar estas rutas. Desactivar las preventivas MUST NOT afectar al seguimiento ni al acceso a los reportes.

#### Scenario: Valores iniciales
- **WHEN** un ciudadano nuevo consulta sus preferencias
- **THEN** ve las preventivas desactivadas, el seguimiento activado y las 16 categorías seleccionadas

#### Scenario: Distrito inválido
- **WHEN** envía un distrito que no es del piloto
- **THEN** recibe 422 y sus preferencias no cambian

#### Scenario: Cuenta institucional
- **WHEN** un operador llama a la ruta de preferencias
- **THEN** recibe 403

### Requirement: Aviso preventivo al publicarse
Al procesar un `HechoIncidente` de acción `publicar`, Alertas MUST:
- leer la instantánea pública vigente (categoría, distrito, punto, ocurrencia);
- avisar a los ciudadanos con las preventivas activas y la categoría seleccionada que coincidan por distrito suscrito o por cercanía (§ Cercanía).

MUST omitir el aviso si se cumple alguna de estas condiciones:
- la publicación ya no está vigente;
- el caso está reservado (no aparece como punto en el mapa público, P7);
- el incidente está cerrado;
- la ocurrencia tiene una antigüedad igual o mayor que la antigüedad máxima vigente de los parámetros de alertas (valor inicial 24 h).

El aviso MUST mostrar categoría, distrito y antigüedad, MUST NOT incluir el identificador interno ni coordenadas, y MUST llevar el distrito para abrir el mapa filtrado. La clave MUST ser única por usuario e incidente: republicar o coincidir por dos modalidades MUST NOT generar otro aviso. El autor del incidente MUST NOT recibir el preventivo de su propio caso.

#### Scenario: Suscripción por distrito
- **WHEN** se publica un Robo ocurrido hace 2 h en un distrito al que la persona está suscrita, con Robo seleccionado
- **THEN** recibe un aviso «Robo en <distrito>» con su antigüedad

#### Scenario: Categoría no seleccionada o preventivas desactivadas
- **WHEN** la categoría no está seleccionada o el interruptor general está desactivado
- **THEN** no se crea aviso preventivo

#### Scenario: Ocurrencia antigua
- **WHEN** se publica un incidente ocurrido hace 30 h
- **THEN** no se crea ningún aviso preventivo

#### Scenario: Retiro antes de procesar
- **WHEN** la publicación se retira antes de que el consumidor procese el evento, por ejemplo tras una suspensión
- **THEN** no se crea aviso preventivo y la entrega se marca procesada

#### Scenario: Republicación
- **WHEN** un incidente ya avisado se retira y se vuelve a publicar
- **THEN** la persona conserva un solo aviso preventivo de ese incidente

#### Scenario: Antigüedad configurada
- **WHEN** la antigüedad máxima vigente es 6 h y se publica un incidente ocurrido hace 8 h
- **THEN** no se genera aviso preventivo

#### Scenario: Valor inicial
- **WHEN** no se cambiaron los parámetros y se publica un incidente ocurrido hace 23 h
- **THEN** se genera el aviso preventivo a los suscriptores que coinciden

### Requirement: Cercanía con ubicación voluntaria
`PUT /ciudadano/alertas/ubicacion` MUST guardar una única lectura (latitud, longitud) del ciudadano, válida 24 h desde su envío, sustituyendo la anterior. `DELETE` MUST borrarla de inmediato. La respuesta de preferencias MUST informar solo `actualizadaEn` y `venceEn`, no las coordenadas. Una ubicación vencida o borrada MUST NOT usarse para nuevos avisos, y una limpieza MUST eliminar las vencidas. La distancia MUST calcularse en el backend con el radio de la versión vigente de los parámetros de alertas (valor inicial 1 km), leído en cada evaluación. Las suscripciones por distrito MUST seguir activas aunque la ubicación venza (EQ-18).

#### Scenario: Distrito y cercanía coinciden
- **WHEN** la persona está suscrita al distrito y su ubicación vigente está a 500 m del punto publicado
- **THEN** recibe un solo aviso preventivo

#### Scenario: Ubicación vencida
- **WHEN** la ubicación tiene más de 24 h y la persona no está suscrita al distrito
- **THEN** no recibe aviso aunque el punto esté a 200 m

#### Scenario: Borrar ubicación
- **WHEN** la persona pulsa «Borrar»
- **THEN** la fila desaparece del backend y la cercanía deja de aplicarse hasta que comparta otra lectura

#### Scenario: Coordenadas fuera de rango
- **WHEN** se envía una latitud fuera de [-90, 90]
- **THEN** recibe 422 y no se guarda nada

#### Scenario: Radio cambiado
- **WHEN** el radio vigente pasa a 2.000 m y la ubicación vigente está a 1.500 m del punto publicado
- **THEN** la persona recibe el aviso por cercanía sin reiniciar la API
