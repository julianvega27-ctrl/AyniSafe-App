# Spec Delta

## MODIFIED Requirements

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
