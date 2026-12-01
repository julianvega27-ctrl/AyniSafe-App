# Tasks

## 1. Migración y reglas puras

- [x] 1.1 Crear la migración `20261207100000_conservacion` según el Migration Plan del diseño:
  - `tareas_conservacion` con sus CHECK, el UNIQUE y el índice de pendientes;
  - en `envios_incidente`, columnas anulables, `contenido_eliminado_en`, su CHECK y los CHECK de modalidad relajados;
  - quitar la clave `accesos_evaluacion → evaluaciones_incidente`;
  - índice parcial de `cerrado_en`.

  Actualizar `schema.prisma` y regenerar el cliente. Verificar con `npm run db:migrar` en `ayni_safe_dev` y `ayni_safe_test` y con `npm run typecheck`, corrigiendo los tipos que ahora admiten NULL.
- [x] 1.2 Crear `src/compartido/conservacion/plazos.ts` (D1) con los cinco plazos, la base por la principal y los meses de calendario en UTC. Verificar con pruebas unitarias Jest en los límites (29/30/31 días, 89/90, 12 meses menos un minuto y exactos, 29 de febrero), DESCARTADO frente a ATENDIDO y principal abierta.

## 2. Coordinador, tareas y participantes de cada módulo

- [x] 2.1 Crear el contrato `ParticipanteConservacion`, el repositorio Prisma de `tareas_conservacion` (planificar con `ON CONFLICT`, tomar con arriendo y `SKIP LOCKED`, completar paso, reprogramar y purgar completadas) y el ejecutor con el orden de D4. Verificar con pruebas unitarias con dobles: fallo a mitad que solo reintenta los pasos pendientes, idempotencia y espera creciente. Verificar con integración contra PostgreSQL: dos ejecutores concurrentes, cada tarea tomada por uno solo, y el arriendo vencido retomado.
- [x] 2.2 Añadir en Operaciones `vencimientosConservacion` (D2) y su participante: `descartado` (publicación y marca de motivos, D6) y `expediente` (con `DuplicadosPendientesError`, D7). Verificar con integración: base heredada de la principal, principal abierta que excluye al duplicado, marca dentro del CHECK y orden de borrado con duplicados.
- [x] 2.3 Añadir el participante de Reportes:
  - `sanitario`: evaluación, versiones y respuestas del envío;
  - `fotos` y `descartado`: vaciado de D5 y marcado con `plazo`;
  - `expediente`: con `FotosPendientesError`, conservando los accesos al contacto hasta el expediente.

  Verificar con integración por plazo (filas restantes en cada tabla) y con la prueba de que repetir cada paso no cambia nada.
- [x] 2.4 Añadir los participantes de Análisis (hechos y sugerencias), Alertas (avisos del incidente) y Eventos (`olvidarAgregado`). Ejecutar el paso `eventos` primero en el expediente (D9), para que ningún consumidor procese un incidente sin datos. Verificar con pruebas de integración de cada paso y con una entrega pendiente que se elimina antes que los datos.
- [x] 2.5 Añadir `purgarAuditoria` en Reportes, Consultas e Identidad (D8, conservando la fila más reciente de cada categoría y cuenta) y `purgarProcesados` en `compartido/eventos`. Verificar con integración: acceso de 12 meses borrado con el incidente abierto, último cambio de una cuenta conservado, evento procesado de 8 días borrado, evento con entrega fallida y evento de 2 días conservados.
- [x] 2.6 Componer el coordinador en `composicion.ts` y programarlo en `main.ts` (D11): pasada al arrancar y cada hora, `CONSERVACION_DESHABILITADA`, log `conservacion` con cantidades y `abiertos90`. Ejecutar `npm run arquitectura:verificar` y comprobar que da 0 infracciones. Verificar con una prueba de que el log no contiene referencias, identificadores ni contenido.
- [x] 2.7 Escribir la prueba de integración de extremo a extremo con reloj inyectado. Un incidente atendido y uno descartado (con fotos en el almacén de memoria, evaluación y un duplicado) recorren 31 días, 91 días y 12 meses. Comprobar las filas de cada tabla en cada etapa y la reaplicación tras reinsertar datos vencidos (restauración simulada). Esta prueba es la evidencia de EQ-17.

## 3. Lecturas, contrato y clientes

- [x] 3.1 Hacer que `LecturaEnvios` y las lecturas de Consultas devuelvan `contenidoEliminado` (D10): resumen del operador, detalle y historial del autor, e invitado sin huella con la respuesta uniforme. Verificar con pruebas HTTP de cada escenario de los deltas de `consultas/seguimiento-ciudadano` y `consultas/bandeja-institucional`, incluido el 404 tras el expediente.
- [x] 3.2 Documentar `contenidoEliminado` en `openapi.yaml` con una versión menor nueva. Verificar con `contrato.test.ts` y `npm run contrato:validar`.
- [x] 3.3 Mostrar «Contenido eliminado por plazo de conservación» en el resumen del panel web y en el detalle de la app, con los componentes existentes. Verificar con pruebas Vitest (desde `D:\`) y con pruebas de widget de Flutter.
- [x] 3.4 Redactar el texto nuevo de «Conservación y eliminación» (versión 5 del contenido público) con los plazos aplicados y sus límites, y presentarlo al responsable para su aprobación. Aplicarlo solo si lo aprueba. Verificar con las pruebas de contenido público que fijan el texto.

## 4. Integración y evidencia

- [x] 4.1 Ejecutar en `apps/api` `npm test` con cobertura, `typecheck`, `arquitectura:verificar` y `contrato:validar`, y en web y app sus pruebas. Registrar los resultados, el EXPLAIN de `vencimientosConservacion` y los límites declarados (backups, ventana de una hora, fotos bloqueadas por el proveedor) en `docs/validacion/consolidacion-conservacion.md`.
- [x] 4.2 Actualizar la documentación de estado:
  - `docs/revision-consolidacion.md`: RF53 y EQ-17, avance del cambio 10 y R10 resuelto;
  - la fila de EQ-17 de la matriz de entrega;
  - `PRODUCT.md`, si declara la conservación pendiente.

  Verificar con `grep` que ninguna fuente siga diciendo que los plazos «aún no se aplican», salvo el contenido público si su texto no se aprobó.
- [x] 4.3 Describir en la evidencia la prueba manual del responsable sobre una **copia** de `ayni_safe_dev` con `cerrado_en` retrocedido (nunca la base real): pasada manual, comprobación en el panel y en la app del contenido eliminado, y log sin datos personales.

## Workflow follow-up

- Prueba manual del responsable sobre la copia de la base de desarrollo.
- Commit, PR y CI por el responsable.
- Sincronizar specs y archivar en `main` tras fusionar el PR.
