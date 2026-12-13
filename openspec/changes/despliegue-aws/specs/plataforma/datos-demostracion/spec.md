# Spec Delta

## Purpose

Datos de demostración verosímiles para exponer AyniSafe en el entorno desplegado: cuentas, incidentes, evaluaciones, avisos y fotos de personas ficticias, cargados de forma idempotente y reversible y nunca presentados como uso real.

## ADDED Requirements

### Requirement: Personas ficticias
Todas las personas de los datos de demostración MUST ser ficticias: nombres inventados, documentos y teléfonos que no correspondan a personas reales y correos bajo el dominio del proyecto. Los contactos de emergencia MUST seguir siendo los del catálogo verificado.

#### Scenario: Correo de activación
- **WHEN** el sistema envía un correo a una cuenta sembrada
- **THEN** el destinatario pertenece al dominio del proyecto y no es una persona ajena

### Requirement: Contenido verosímil sin rótulos de prueba
Los datos MUST parecer de uso cotidiano: incidentes repartidos entre los distritos del área, categorías, estados, prioridades y fechas de las últimas semanas, con descripciones naturales. Ningún texto visible MUST contener «prueba», «test», «demo», «piloto», «ficticio» ni marcas similares.

#### Scenario: Recorrido de la bandeja
- **WHEN** un operador recorre la bandeja y el mapa
- **THEN** ve incidentes en varios estados y distritos sin ningún rótulo de prueba

### Requirement: Datos coherentes con las reglas del negocio
Los datos sembrados MUST respetar las mismas reglas que los creados por la aplicación: enrutamiento por categoría y sede, responsables activos, estados válidos, evaluaciones solo donde corresponde, publicación expresa y plazos de conservación. Las fechas MUST elegirse para que la conservación automática no los elimine durante la ventana de exposición.

#### Scenario: Incidente sembrado con SAMU
- **WHEN** se abre un accidente con heridos sembrado
- **THEN** figura SAMU como principal y PNP de apoyo, con su evaluación rápida, igual que si se hubiera creado por la app

#### Scenario: Conservación durante la semana
- **WHEN** se ejecuta la conservación periódica durante la ventana
- **THEN** no elimina ningún incidente sembrado

### Requirement: Fotos con derechos
Las fotos de los incidentes sembrados MUST ser propias del equipo o tener una licencia que permita su uso, MUST NOT mostrar rostros ni matrículas identificables y MUST subirse por el mismo flujo de evidencias de la aplicación.

#### Scenario: Evidencia sembrada
- **WHEN** un operador abre la foto de un incidente sembrado
- **THEN** la imagen se entrega por la API con la misma autorización que cualquier evidencia

### Requirement: Siembra idempotente y reversible
La siembra MUST poder ejecutarse varias veces sin duplicar datos y MUST poder retirarse por completo sin tocar los datos creados por personas reales. Las contraseñas de las cuentas sembradas MUST generarse en el momento y MUST NOT versionarse.

#### Scenario: Segunda ejecución
- **WHEN** la siembra se ejecuta dos veces
- **THEN** el número de cuentas e incidentes sembrados no cambia

#### Scenario: Retiro
- **WHEN** se ejecuta el retiro de la siembra
- **THEN** desaparecen solo los datos sembrados

### Requirement: Uso declarado en la documentación
La documentación de la entrega MUST declarar que los incidentes y cuentas visibles son datos de demostración. Las cifras derivadas de ellos MUST NOT presentarse como uso real ni como resultado de una medición.

#### Scenario: Informe final
- **WHEN** el informe muestra capturas de indicadores del panel
- **THEN** indica que proceden de datos de demostración
