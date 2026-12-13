# Spec Delta

## Purpose

Publicación automática de la API y la web en el entorno de nube desde la rama principal, después de que la integración continua termine con éxito, con identidad federada y sin cortes.

## ADDED Requirements

### Requirement: Despliegue solo tras la CI en verde
El despliegue MUST iniciarse solo para la rama principal y solo cuando la integración continua del mismo commit haya terminado con éxito. También MUST poder iniciarse a mano sobre un commit de la rama principal.

#### Scenario: CI fallida
- **WHEN** la CI de un commit de la rama principal falla
- **THEN** no se inicia el despliegue de ese commit

#### Scenario: Rama distinta
- **WHEN** se empuja a otra rama o se abre una solicitud de cambios
- **THEN** no se despliega nada

### Requirement: Identidad federada sin claves
El flujo de despliegue MUST autenticarse en la nube mediante identidad federada de corta duración, limitada a la rama principal de este repositorio y a los permisos necesarios para desplegar. MUST NOT usar claves de acceso de larga duración guardadas como secretos.

#### Scenario: Ejecución desde otra rama
- **WHEN** un flujo de otra rama o de un repositorio bifurcado intenta asumir el rol de despliegue
- **THEN** la nube rechaza la identidad

### Requirement: Imagen trazable
Cada despliegue de la API MUST construir una imagen etiquetada con el identificador del commit y publicarla en el registro privado. Las instancias MUST ejecutar exactamente esa imagen.

#### Scenario: Versión en ejecución
- **WHEN** se consulta qué versión ejecutan las instancias tras un despliegue
- **THEN** coincide con el commit desplegado

### Requirement: Renovación sin corte
La sustitución de instancias por la nueva versión MUST mantener en todo momento al menos el mínimo de instancias sanas y MUST esperar a que las nuevas pasen la comprobación de salud antes de retirar las anteriores.

#### Scenario: Despliegue durante el uso
- **WHEN** se despliega una versión mientras se usa la web
- **THEN** las solicitudes siguen respondiendo sin errores 5xx atribuibles al despliegue

#### Scenario: Versión que no arranca
- **WHEN** las nuevas instancias no superan la comprobación de salud
- **THEN** la renovación se cancela, las instancias anteriores siguen en servicio y el despliegue se marca como fallido

### Requirement: Publicación de la web
El despliegue de la web MUST compilarla con la configuración pública del entorno, subir sus archivos y invalidar la caché de borde del documento HTML.

#### Scenario: Web actualizada
- **WHEN** termina el despliegue de la web
- **THEN** el dominio sirve la nueva versión

### Requirement: Vuelta atrás
MUST poder volver a desplegarse una versión anterior de la API indicando su commit, sin reconstruirla.

#### Scenario: Error tras desplegar
- **WHEN** el responsable lanza el despliegue manual con el commit anterior
- **THEN** las instancias vuelven a esa imagen mediante una renovación sin corte

### Requirement: Registro del despliegue sin secretos
El flujo MUST registrar el commit, la imagen, el resultado de la migración y el de la renovación. MUST NOT imprimir secretos, cadenas de conexión ni el entorno de ejecución.

#### Scenario: Revisión del registro
- **WHEN** se lee el registro de un despliegue
- **THEN** muestra cada etapa con su resultado y ningún valor secreto
