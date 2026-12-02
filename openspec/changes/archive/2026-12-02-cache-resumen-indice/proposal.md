# Proposal

## Why

El informe `docs/validacion/bd-cache.md` midió que, con 21.393 incidentes, el resumen del administrador y los indicadores tardan 11,7–21 s por un barrido de `asignaciones_incidente` por cada incidente, y que la corrección es un índice. Ese informe decidió «sin Redis ni caché de aplicación en el MVP». El responsable revierte esa decisión (01/12/2026): la primera entrega ya ocurrió, la rúbrica pide una estrategia de caché implementada y el resumen se consulta con frecuencia desde varias sesiones. El despliegue previsto es una sola instancia en Render.

## What Changes

- **Migración del índice** `asignaciones_incidente (incidente_id, asignada_en)`, probado solo en copia en el informe de BD; aquí se aplica a la base de desarrollo y de pruebas y se mide de nuevo.
- **Puerto de caché** (`CachePort`) con dos adaptadores: **Redis** (activado con `REDIS_URL`, por ejemplo Render Key Value) y **memoria en proceso** (valor por defecto y para pruebas). Operaciones: leer, escribir con TTL, borrar por prefijo y «cargar si falta» con una sola ejecución concurrente por clave.
- **Caché del resumen del panel** (`GET /panel/resumen`) y de los **indicadores** (`GET /panel/indicadores`), con clave por rol, ámbito y período y un TTL corto declarado. El resumen y los indicadores nunca se sirven a otro ámbito.
- **Degradación segura:** si Redis no responde, se calcula la consulta directamente y se registra el fallo; la API no devuelve error por la caché.
- **Observabilidad:** aciertos y fallos de caché en el registro estructurado, sin claves con datos personales.
- **Evidencia:** medición antes y después con el arnés existente, y actualización de `docs/validacion/bd-cache.md` con la nueva decisión (se anota que revierte la anterior y por qué).
- Las respuestas siguen con `Cache-Control: no-store`; la caché es de servidor.

## Capabilities

### New Capabilities

- `plataforma/cache-aplicacion`: contrato de la caché de aplicación (aislamiento de claves, TTL, degradación y configuración).

### Modified Capabilities

- `consultas/resumen-panel`: el resumen puede servirse desde caché con antigüedad máxima declarada.
- `consultas/indicadores`: ídem para los indicadores.

## Impact

- API: nuevo puerto y adaptadores (`apps/api/src/compartido/cache/` o el módulo de plataforma existente), `composicion.ts`, `config/entorno.ts`, casos de uso `panel.use-case.ts` e `indicadores.use-case.ts`, migración Prisma, pruebas Jest y OpenAPI (cabecera/documentación de frescura).
- Dependencia nueva: cliente Redis para Node. Servicio externo opcional en Render.
- Límite declarado: con una instancia la caché en memoria bastaría; Redis aporta persistencia entre reinicios y es la opción para escalar. No se medirá la mejora hasta ejecutarla.
- No cambia roles, permisos ni cifras: solo su antigüedad, que se muestra en la interfaz si procede.
