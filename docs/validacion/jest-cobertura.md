# Pruebas automatizadas con Jest y reporte de cobertura

Evidencia del entregable 4 y del criterio 7 de los [criterios del Sprint 2](../criterios-entrega-sprint-2.md). Fecha de ejecución: 01/12/2026, America/Lima. Alcance: API de AyniSafe.

## Revisión y ambiente

- Revisión probada: `fd3256c7c79cad47d5377f3c54852e855275b3f1`, con cambios locales de documentación y materiales de entrega sin confirmar. No se modificó código de producto ni pruebas para generar este reporte.
- Windows, Node.js 24.21.0, npm 11.19.0, Jest 30.5.2, ts-jest 29.4.15 y TypeScript 5.9.3.
- PostgreSQL 18.1 local, base aislada indicada mediante `TEST_DATABASE_URL`. La preparación recrea su esquema `public` y aplica las migraciones; los datos de prueba los preparan las suites. No se utiliza la base de desarrollo ni se conservan credenciales en la evidencia.
- Configuración: [jest.config.cjs](../../apps/api/jest.config.cjs), proveedor de cobertura V8, ejecución secuencial con `--runInBand`.

## Reproducción

Desde `apps/api`, con las dependencias instaladas y PostgreSQL disponible:

```powershell
npm.cmd run test:cobertura -- --json --outputFile=coverage/jest-results.json
```

En Linux se utiliza `npm` en lugar de `npm.cmd`. El lanzador lee `TEST_DATABASE_URL` del entorno o de `.env`, exige un nombre terminado en `_test` y rechaza una configuración inválida antes de conectar. Usar exclusivamente una base de pruebas cuyos datos se puedan borrar. No ejecutar dos suites contra la misma base al mismo tiempo.

## Resultados de esta ejecución

**111/111 suites y 1762/1762 pruebas aprobadas; 0 fallidas y 0 omitidas.** Estado global Jest: aprobado.

Inicio: 01/12/2026 a las 18:47:30. Fin de las suites: 01/12/2026 a las 19:07:25 (America/Lima; instantes UTC en el resumen JSON). Tiempo total informado por Jest: **1197,118 s**, aproximadamente 19 min 57 s.

| Métrica global | Cubierto / total | Porcentaje |
|---|---|---|
| Sentencias | 22704 / 25169 | 90,2 % |
| Ramas | 6315 / 6955 | 90,79 % |
| Funciones | 1476 / 1588 | 92,94 % |
| Líneas | 22704 / 25169 | 90,2 % |

Desglose agregado por módulo y área, sumando contadores de archivos antes de calcular porcentajes (sin promediar porcentajes):

| Área | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|
| alertas | 87,79 % | 90,94 % | 87,69 % | 87,79 % |
| analisis | 89,35 % | 88,41 % | 95,38 % | 89,35 % |
| Arranque y código compartido | 90,71 % | 88,18 % | 96,95 % | 90,71 % |
| Comandos scripts/ | 31,2 % | 76,76 % | 52,27 % | 31,2 % |
| consultas | 98,9 % | 90,8 % | 94,73 % | 98,9 % |
| identidad | 91,85 % | 92,95 % | 96 % | 91,85 % |
| operaciones | 99,4 % | 91,2 % | 92,6 % | 99,4 % |
| reportes | 95,36 % | 92,15 % | 92,85 % | 95,36 % |

La mayor brecha está en los comandos de `scripts/`, con 31,20 % de líneas cubiertas. El HTML permite identificar los archivos y las líneas pendientes; aprobar la suite no implica haber ejecutado todos los comandos operativos.

## Artefactos para revisión

- [Resumen procesable de esta ejecución](jest/resumen.json): ambiente, revisión, resultados, métricas globales y por archivo, y listado de suites. Se conservan rutas relativas y no se incluyen variables de entorno.
- [Reporte HTML local](../../apps/api/coverage/index.html): abrir en un navegador para recorrer módulos y ver las líneas ejecutadas y pendientes.
- [LCOV local](../../apps/api/coverage/lcov.info) y [resumen JSON original](../../apps/api/coverage/coverage-summary.json).
- Resultado detallado Jest local: apps/api/coverage/jest-results.json. Log de ejecución: .cache/jest-cobertura-2026-12-01.log.
- Copia del HTML completo, LCOV y resumen JSON: [ZIP local](../../.cache/jest-cobertura-2026-12-01.zip). Extraer y abrir index.html; conservar el ZIP con los materiales de entrega. Los reportes completos y el ZIP son archivos locales ignorados por Git; el resumen de esta carpeta y este informe sí pueden versionarse. Una nueva ejecución sobrescribe apps/api/coverage/.

ZIP verificado: 1.078.212 bytes. SHA-256: `619c958a981cd89b75f0fcd392e9547b1e83396f98fe84234459dbb4ea3c3fe4`.

## Alcance e interpretación

La suite incluye pruebas unitarias y de integración de reglas de negocio, casos de uso, adaptadores, rutas HTTP y contrato OpenAPI. Las pruebas de integración utilizan PostgreSQL real; otras dependencias se sustituyen según cada escenario. La trazabilidad por requisito y archivo de prueba está en el [índice de entrega](../trazabilidad-entrega.md).

La cobertura incluye `src/**/*.ts` y los comandos propios `scripts/**/*.{ts,cjs,mjs}`, incluso cuando no se ejecutan. Excluye Prisma generado, declaraciones de tipos, archivos de prueba y el experimento `scripts/spike-render/`. Una cifra menor en comandos operativos o en el arranque se conserva; no se excluyen archivos para elevar el porcentaje.

Sentencias mide instrucciones ejecutadas; ramas, alternativas de decisión; funciones, funciones invocadas; líneas, líneas ejecutables recorridas. Son indicadores de ejecución y no prueban por sí solos la corrección de todas las reglas. La consigna no fija un porcentaje mínimo y este informe no introduce uno.

Esta evidencia corresponde a Jest en la API. No representa cobertura de Vitest en web ni de Flutter, carga, disponibilidad, usabilidad o proveedores externos en producción. Tampoco acredita una ejecución nueva de GitHub Actions. La CI existente ejecuta `npm run test:cobertura` con Node 22 y PostgreSQL 17 y conserva `apps/api/coverage/` como artefacto `api-cobertura-<sha>` durante 14 días: [workflow](../../.github/workflows/ci.yml).

El antecedente de una aserción de tiempos intermitente de Argon2 está declarado en [EQ-06](eq06-mantenibilidad.md); sus resultados históricos no se suman a esta ejecución.
