# fidelidad-visual Specification

## Purpose

Mantener fidelidad verificable de las interfaces web y móvil a la referencia elegida, conservando las reglas y disponibilidad reales de AyniSafe durante la integración incremental.

## Requirements

### Requirement: Referencia visual única
Las superficies entregadas MUST reproducir su equivalente del origen fijado en DESIGN.md, incluyendo composición, tipografía, color, densidad, formas y estados de interacción. La portada pública es la excepción: MUST seguir el mockup aprobado y registrado en DESIGN.md. Web y móvil MUST conservar sus variantes propias. MUST NOT adoptar otra exploración visual ni sustituir familias tipográficas por preferencia del implementador.

#### Scenario: Superficie con equivalente
- **WHEN** se revisan acceso o marco principal de una superficie entregada
- **THEN** su apariencia corresponde a la referencia fijada y no a la interfaz anterior ni a una maqueta exploratoria

#### Scenario: Portada según mockup
- **WHEN** se revisa la portada pública
- **THEN** su apariencia corresponde al mockup registrado en DESIGN.md

#### Scenario: Flujo propio de AyniSafe
- **WHEN** una pantalla necesaria de cuenta no tiene equivalente directo en el origen
- **THEN** utiliza los mismos componentes y composición de su superficie, conservando su contrato funcional y documentando la adaptación

### Requirement: Identidad y recursos propios
La UI MUST conservar el nombre AyniSafe y su lema. Los recursos visuales y tipográficos web MUST poder cargarse desde el origen propio sin dependencias de estilos o fuentes remotas. La incorporación MUST registrar la procedencia de imágenes, iconos y fuentes, sin presentar la marca del proyecto donante como identidad oficial de AyniSafe.

#### Scenario: Fuente y seguridad
- **WHEN** se carga la web compilada con su política de seguridad vigente
- **THEN** las familias elegidas se cargan desde recursos propios sin solicitudes a proveedores externos de fuentes ni relajación de la política para copiarlas

#### Scenario: Recurso sin adaptar
- **WHEN** un recurso contiene el nombre o una marca exclusiva del donante
- **THEN** no se publica como marca oficial de AyniSafe y se registra la adaptación necesaria antes de declarar completa la reproducción

### Requirement: Disponibilidad y permisos reales
La reproducción MUST conservar las reglas de producto y la disponibilidad de cada capacidad. MUST NOT mostrar datos DEMO, métricas, mapas, avisos o acciones operativas simuladas como reales. Los destinos futuros MUST tener texto e icono de no disponibilidad y no originar solicitudes de capacidades aún no implementadas.

#### Scenario: Destino futuro
- **WHEN** se abre una sección de incidentes, mapa, alertas o gestión todavía no implementada
- **THEN** se muestra su estado pendiente con el estilo de referencia, sin datos de ejemplo ni simulación de una respuesta operativa

#### Scenario: Contenido y permisos del destino
- **WHEN** el origen contiene roles, contactos o textos incompatibles con AyniSafe
- **THEN** la réplica utiliza los roles, contenido publicado y permisos del destino, registrando la diferencia funcional sin importar esas reglas ajenas

### Requirement: Evidencia renderizada de fidelidad
Cada superficie entregada MUST contar con comparación renderizada origen/destino bajo viewport, escala y estado equivalentes, identificando revisión y recursos cargados. El informe MUST separar diferencias de contenido autorizado, desviaciones visuales y controles de accesibilidad. Una prueba funcional o captura aislada MUST NOT declararse demostración de igualdad de toda la UI.

#### Scenario: Comparación reproducible
- **WHEN** se presenta una pantalla como reproducida
- **THEN** existen capturas comparables y una ficha con superficie, estado, dimensiones, escala, referencia, revisión destino y diferencias revisadas

#### Scenario: Conflicto con accesibilidad
- **WHEN** una medida observada del origen impide cumplir un requisito de accesibilidad de AyniSafe
- **THEN** se registra el conflicto concreto y su resolución antes de aceptar la pantalla, sin rediseño silencioso ni declaración de equivalencia por contraste solamente

#### Scenario: Superficie no validada
- **WHEN** una pantalla o plataforma aún no tiene comparación ejecutada
- **THEN** el informe la identifica como pendiente y no extiende a ella la validación de otra pantalla o plataforma

### Requirement: Logo propio en las pantallas de acceso
Todas las pantallas de acceso de la app (inicio de sesión, registro, recuperar contraseña y nueva contraseña) MUST mostrar el símbolo propio de AyniSafe con «AyniSafe» escrito como texto a su lado, sobre el título de la pantalla, desde un único componente compartido. El símbolo MUST ser decorativo para el lector de pantalla. MUST NOT añadirse fondos, ondas ni variantes de color por pantalla.

#### Scenario: Pantallas de acceso
- **WHEN** se abre cualquiera de las cuatro pantallas de acceso
- **THEN** muestra el símbolo y «AyniSafe» sobre el título, con la misma composición

#### Scenario: Pantalla estrecha y texto ampliado
- **WHEN** se abre una pantalla de acceso en un teléfono estrecho con texto al 200 %
- **THEN** el símbolo y el nombre no recortan el título ni los campos

### Requirement: Iconos por servicio y por estado con la paleta existente
Los iconos de servicio de los contactos y los estados de los reportes MUST usar solo colores ya definidos en DESIGN.md y MUST acompañarse siempre de texto. Los iconos de servicio MUST decidirse por palabras clave del nombre de la institución (policía, bomberos, atención médica, defensa civil) y usar un icono de teléfono si ninguna coincide. MUST ser iconos genéricos, nunca logos oficiales. El rojo de error MUST NOT representar un estado de reporte. El rol «icono por servicio» y los colores de estado MUST registrarse en DESIGN.md antes de implementarse, y su contraste MUST verificarse.

#### Scenario: Servicio sin coincidencia
- **WHEN** el nombre de la institución no contiene ninguna palabra clave
- **THEN** la tarjeta muestra el icono de teléfono

#### Scenario: Estado de reporte
- **WHEN** un reporte está en atención
- **THEN** su etiqueta usa el icono y el texto del estado con un tono de la paleta distinto del rojo de error

### Requirement: Registro previo de lo que excede los ajustes del Sprint 2
Lo que excede la sección «Ajustes de UI/UX del Sprint 2» de DESIGN.md (formulario de reporte en dos pasos, burbuja del asistente, iconos por servicio y por estado, contenido versión 9 y el banner con paisaje) MUST registrarse en DESIGN.md y, para flujos, en `docs/05-diseno-ui/guia-ui.md` antes de implementarse. El registro MUST distinguir lo acordado de lo implementado y verificado. Las capturas de referencia MUST NOT presentarse como evidencia de implementación.

#### Scenario: Antes de implementar
- **WHEN** se va a implementar un ajuste que excede la sección vigente
- **THEN** su registro en DESIGN.md existe y nombra el ajuste, su alcance y lo que queda fuera

#### Scenario: Declaración final
- **WHEN** se cierra el cambio
- **THEN** el informe declara qué se implementó, qué se verificó en dispositivo y qué quedó sin verificar
