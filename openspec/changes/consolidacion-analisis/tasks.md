# Tasks

## 1. Datos del módulo Análisis

- [x] 1.1 Crear la migración `20261205100000_analisis_duplicados` con `parametros_duplicados` (semilla `dup-2026-11-29`: misma categoría, 300 m, 120 min; CHECK de límites y de `misma_categoria = true`), `hechos_analisis` (índice por categoría, abierto y ocurrencia) y `sugerencias_duplicado` (par canónico único, estados y CHECK de coherencia), y los modelos en `schema.prisma`; verificar con `prisma migrate deploy` sobre la BD de pruebas y `prisma generate` sin errores.

## 2. Dominio y aplicación

- [x] 2.1 Crear `src/modules/analisis/dominio`: haversine propia, par canónico, regla de coincidencia con parámetros y transiciones de estado de la sugerencia; verificar con pruebas unitarias Jest de límites (300 m y 120 min exactos, uno más), orden del par y transiciones admitidas.
- [x] 2.2 Definir los puertos en `aplicacion/puertos.ts` (incidentes de Operaciones: estado actual, categoría vigente, vinculación, visibles por sede y responsable de la principal; envíos de Reportes: ubicación y ocurrencia) y el repositorio propio; verificar que `arquitectura:verificar` no reporta infracciones.
- [x] 2.3 Implementar el consumidor `analisis.duplicados` según design D4 (refrescar instantánea por fachadas, evaluar, confirmar, dejar obsoletas y reactivar obsoletas); verificar con pruebas unitarias con dobles: reentrega del mismo evento, evento antiguo con estado actual cerrado, vinculación, cierre y corrección de categoría.
- [x] 2.4 Implementar los casos de uso de consulta (filtro por visibilidad de la sede, distancia redondeada a 10 m y minutos enteros) y descarte (responsable de la principal, motivo de 10 a 500 caracteres, 409 `SUGERENCIA_NO_PENDIENTE`); verificar con pruebas unitarias de autorización y de campos expuestos (sin coordenadas ni datos del informante).

## 3. Infraestructura, rutas y composición

- [x] 3.1 Implementar el adaptador Prisma de Análisis (búsqueda con caja delimitadora y haversine en SQL, inserción `ON CONFLICT DO NOTHING`, bloqueo `FOR UPDATE` del descarte) y verificar con pruebas de integración contra PostgreSQL, incluidas dos evaluaciones simultáneas del mismo par que dejan una sola sugerencia.
- [x] 3.2 Crear las rutas `GET /operador/incidentes/{id}/posibles-duplicados` y `POST /operador/incidentes/{id}/posibles-duplicados/{sugerenciaId}/descartar` con los middlewares de sesión, rol y CSRF de las demás rutas del operador; verificar con pruebas HTTP de 200, 400, 403, 404 y 409.
- [x] 3.3 Exponer la fachada `src/modules/analisis/index.ts`, conectar los puertos en `composicion.ts` y registrar el consumidor en `main.ts`; verificar con una prueba de integración de extremo a extremo: registrar dos robos cercanos, procesar entregas, consultar la sugerencia, vincular y comprobar que queda confirmada.
- [x] 3.4 Documentar las dos operaciones y sus esquemas en `openapi.yaml` (versión menor nueva) y verificar con `contrato.test.ts` y la validación del contrato.

## 4. Panel web

- [x] 4.1 Añadir `posiblesDuplicados` y `descartarSugerencia` a `api/cliente.ts`; verificar con pruebas Vitest del cliente.
- [x] 4.2 Añadir el bloque «Posibles duplicados» al resumen en `Atencion.tsx` (carga, vacío, error con reintento), «Vincular a este caso» con `DialogoVinculo` y referencia inicial, y el diálogo «No es el mismo hecho», reutilizando componentes y tokens de DESIGN.md; verificar con pruebas Vitest de los escenarios de la spec, incluido el operador sin la acción y el teclado.

## 5. Integración y evidencia

- [x] 5.1 Ejecutar en `apps/api` `npm test` con cobertura, `arquitectura:verificar` y `typecheck`, y en `apps/web` las pruebas y el build; registrar los resultados en `docs/validacion/consolidacion-analisis.md`.
- [x] 5.2 Actualizar la documentación de estado: `docs/revision-consolidacion.md` (R2 y D6 resueltos, avance del cambio 5), la arquitectura del documento 07 si cita cinco módulos, y la guía UI con el bloque nuevo; verificar que ninguna fuente siga diciendo que Análisis no existe (`grep`).
- [x] 5.3 Aplicar la migración a `ayni_safe_dev` y dejar la prueba manual del responsable descrita en la evidencia (dos reportes cercanos, ver la sugerencia, descartar y vincular).

## Workflow follow-up

- Prueba manual del responsable sobre `ayni_safe_dev`.
- Commit, PR y CI por el responsable.
- Sincronizar specs y archivar en `docs/archivar-consolidacion-analisis` tras fusionar el PR.
