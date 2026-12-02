# Tasks

## 1. Índice de asignaciones

- [x] 1.1 Crear la migración Prisma `asignaciones_incidente (incidente_id, asignada_en)`, sin bloquear escrituras en producción (`CREATE INDEX` simple es aceptable al volumen del piloto; declararlo). Aplicarla a `ayni_safe_dev` y a la base de pruebas. Verificar que `prisma migrate` es reproducible desde cero.
- [x] 1.2 Repetir en `ayni_safe_carga` el `EXPLAIN (ANALYZE, BUFFERS)` del resumen del administrador y de los indicadores con el índice y guardar los planes en `docs/validacion/bd-cache/`. Comprobar que la bandeja no empeora.

## 2. Puerto y adaptadores de caché

- [x] 2.1 Definir `CachePort` (leer, escribir con TTL, borrar por prefijo, cargar si falta con una ejecución por clave) en la capa de plataforma de la API y el adaptador en memoria con vencimiento. Verificar con pruebas unitarias: vencimiento con reloj controlado, concurrencia de 20 llamadas y aislamiento de claves.
- [x] 2.2 Adaptador Redis con el cliente elegido, tiempo de espera de 200 ms, versión de esquema en el valor y serialización JSON. Verificar con una prueba de integración contra un Redis local o en contenedor, marcada como opcional si no hay servicio.
- [x] 2.3 Configuración en `config/entorno.ts`: `REDIS_URL`, `CACHE_ADAPTADOR` (`memoria` por defecto, `redis`), TTL del resumen y de indicadores con límites. Validar sin registrar la URL. Cerrar el cliente en el apagado de `main.ts`.
- [x] 2.4 Registro estructurado de aciertos, fallos y errores por tipo de entrada. Verificar con una prueba que el registro no incluye claves completas ni datos personales.

## 3. Uso en el resumen y los indicadores

- [x] 3.1 Aplicar la caché en `panel.use-case.ts` con la clave por rol y ámbito, manteniendo fuera de ella las cifras «míos» o con clave por operador. Añadir el instante de cálculo a la respuesta y actualizar `openapi.yaml` (subir `info.version`). Verificar con pruebas de aislamiento: dos sedes, dos operadores y administrador.
- [x] 3.2 Aplicar la caché en `indicadores.use-case.ts` con clave por rol, ámbito y período, guardando el resultado ya filtrado por el umbral. Verificar con pruebas de periodo, umbral y datos excluidos con y sin caché (mismo resultado).
- [x] 3.3 Probar la degradación: adaptador que falla o expira, y comprobar que la respuesta es la misma y no hay error. Verificar con una prueba de contrato.
- [x] 3.4 Mostrar en el Inicio y en Indicadores del panel el instante de cálculo, con la tipografía existente y sin otros cambios visuales. Verificar con pruebas de la web y el renderizado a 390 px. **Verificado:** pruebas de la web (Vitest). **No verificado:** el renderizado a 390 px y con texto al 200 % queda para la prueba manual del responsable.

## 4. Evidencia

- [x] 4.1 Medir con el arnés de `apps/api/carga` el resumen y los indicadores sobre `ayni_safe_carga`: sin índice, con índice, con índice y caché. Guardar los datos en bruto y declarar solo lo medido.
- [x] 4.2 Actualizar `docs/validacion/bd-cache.md`: nueva decisión de caché (revierte «sin Redis», con el motivo y la fecha), tabla antes/después con valores medidos y salvedades. Actualizar `docs/validacion/matriz-eq.md` y `docs/trazabilidad-entrega.md`. **Hecho:** `bd-cache.md` y `trazabilidad-entrega.md`. `matriz-eq.md` no se tocó: no cita la caché ni este cambio mide un escenario EQ.
- [x] 4.3 Documentar en `apps/api/README.md` la configuración de Redis y de los TTL, y en Render el uso de Key Value con una sola instancia.

## Workflow follow-up

- Prueba manual del responsable. Con el PR fusionado: sincronizar las especificaciones y archivar el cambio en `main`.
