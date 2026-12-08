# Informes de sede, archivo del panel y lista del administrador

- **Cambio:** [panel-admin-reportes-periodo](../../openspec/changes/panel-admin-reportes-periodo) (en curso, sin archivar).
- **Fecha:** 07/12/2026; medición de tamaño y memoria, 08/12/2026.
- **Requisitos:** RF58 a RF61 ([requisitos funcionales](../01-analisis-del-sistema/03-requisitos-funcionales.md)).

Este informe separa lo implementado y probado de lo que falta medir o recorrer. Ninguna cifra de esta página proviene de una meta. Lo que no se midió figura como «sin medir».

## 1. Qué se verificó con pruebas automáticas

| Alcance | Pruebas | Resultado (07/12/2026) |
|---|---|---|
| Estructura del informe: exclusiones, duplicados, descartados mínimos, SAMU, fotografías, motivos de otra institución, quincena parcial | `apps/api/test/unidad/informe-sede.test.ts` | Aprobadas |
| Pasada mensual (arranque tardío, dos pasadas concurrentes, sede sin incidentes, fallo sin datos personales), lista, descarga, quincenal e historial | `apps/api/test/integracion/informes-sede.test.ts` | Aprobadas |
| Archivo del panel y restitución (alta, vencimiento, retiro, errores, permisos) | `apps/api/test/integracion/archivo-panel.test.ts` | Aprobadas |
| Lista de incidentes del administrador | `apps/api/test/integracion/incidentes-administrador.test.ts` | Aprobadas |
| Contrato OpenAPI de los endpoints nuevos | `apps/api/test/integracion/contrato.test.ts`, `npm run contrato:validar` | Aprobadas |
| Secciones web Informes, Incidentes del administrador y caso archivado | `apps/web/test/informes.test.tsx` (16 pruebas, axe incluido) | Aprobadas |
| Indicadores ampliados: rango, filtros, métricas, gráficos con tabla equivalente, 422 y exportación PDF | `apps/web/test/indicadores.test.tsx` (16 pruebas, axe incluido) | Suite web: 364 de 364 aprobadas |
| División en partes de 2 000 incidentes (08/12/2026): orden, rótulos, continuación, duplicados, pasada con todas las partes, parte pedida del quincenal y 422 | `apps/api/test/unidad/informe-sede.test.ts`, `apps/api/test/unidad/informes-sede-partes.test.ts` (con un límite de 2 o 3 para no crear miles de incidentes) | Aprobadas. Suite de unidad: 1 103 de 1 103 |
| Partes guardadas con PostgreSQL: todas o ninguna, inserción concurrente, lista por parte, nombre de la descarga, mes archivado una vez, cabeceras del quincenal | `apps/api/test/integracion/informes-sede.test.ts` (bloque 5.6), con `archivo-panel` y `esquema` | 65 de 65 aprobadas |
| Partes en la web: rótulo y descarga por parte, quincenal en varias partes y fallo a mitad | `apps/web/test/informes.test.tsx` (19 pruebas) | Suite web: 370 de 370 aprobadas |
| Arquitectura modular | `npm run arquitectura:verificar` | 0 infracciones |

Las pruebas web usan un doble de la API. Comprueban la web, no la generación real de los PDF.

## 2. Límites conocidos

- **Vencimiento de la restitución:** se probó moviendo las fechas en la base de datos, no con un reloj controlado.
- **Referencia de ubicación:** el informe no la incluye porque el producto no tiene ese campo. Sí incluye el punto exacto.
- **Teléfono del informante:** respeta la opción `compartirTelefono` de la cuenta ciudadana. El invitado siempre lo comparte.
- **Informes grandes:** se dividen en partes de 2 000 incidentes como máximo (sección 5.4). La pasada sigue reuniendo los datos de todo el mes de una sede antes de generar las partes una a una: la memoria de los PDF queda acotada, la de los datos no. Con 4 500 incidentes se midieron 3 partes en 3 s (sección 5.4).
- **Enlace desde un caso archivado:** lleva a la sección Informes, no al informe de un mes concreto. La respuesta `INCIDENTE_ARCHIVADO` no incluye el mes.

## 3. Sin medir ni recorrer

| Tarea | Qué falta | Estado |
|---|---|---|
| 5.6 | Memoria y tamaño de un informe de 100 y 500 incidentes sobre `ayni_safe_carga`, y estimación de almacenamiento | Medido e implementado el 08/12/2026 (sección 5): límite de 2 000 incidentes por parte |
| 7.6 | Secciones nuevas con teclado, a 390 px y con texto al 200 %, renderizadas | Sin verificar: queda para la prueba manual del responsable |
| 8.1 | Recorrido sobre `ayni_safe_dev` con dos meses de datos: informes retroactivos, archivo en la bandeja, descargas, restitución y exportación | Sin recorrer |
| 8.2 | Indicadores con rango de 366 días sobre `ayni_safe_carga` | Sin medir |

## 5. Tamaño, memoria y almacenamiento (08/12/2026)

### 5.1 Tabla `informes_sede` en `ayni_safe_dev`

Medido con `psql` (`pg_total_relation_size`, `pg_column_size`).

| Medida | Valor |
|---|---|
| Informes guardados | 6 (6 sedes, todos de 2026-11) |
| Tamaño total de la tabla | 224 kB: 168 kB de TOAST (los PDF) y 48 kB de índices |
| PDF guardados | 110 kB en total. Promedio 18 kB, mínimo 15 kB (informe sin casos), máximo 21 kB |
| Incidentes por informe | Promedio 0,7, máximo 1 |
| Base completa | 12 MB |

Estos datos de desarrollo son demasiado escasos para estimar. Solo dan el tamaño de un informe casi vacío: unos 15 kB.

### 5.2 Informe de N incidentes sobre una copia de `ayni_safe_carga` (tarea 5.6)

**Cómo se midió:**

- **Base:** `ayni_safe_carga_informes_test`, copia de `ayni_safe_carga` creada con `CREATE DATABASE … TEMPLATE` y con las migraciones aplicadas. La base de carga original no se modificó.
- **Generador:** el caso de uso real, `InformesSede.generar`, con los adaptadores Prisma y pdfmake.
- **Selección de N incidentes:** en la sede con más incidentes se retiraron temporalmente las participaciones de todos los incidentes salvo los N primeros. Al terminar se restituyeron; se comprobó que no quedó ninguna marcada.
- **Periodo:** primera quincena de diciembre de 2026.
- **Ejecución:** cada N tuvo una pasada de calentamiento y una medida. La memoria se muestreó cada 10 ms después de forzar la recolección de basura.
- **Script:** [`apps/api/scripts/medicion/informe-sede.medicion.ts`](../../apps/api/scripts/medicion/informe-sede.medicion.ts).
- **Salida:** [`medicion-informe-sede.json`](medicion-informe-sede.json).
- **Equipo:** Node 24.21, Windows 11, i7-14650HX, 16 GB.

| Incidentes | Tamaño del PDF | kB por incidente | Tiempo de generación | Aumento de heap | RSS pico del proceso |
|---:|---:|---:|---:|---:|---:|
| 100 | 34 kB | 0,34 | 0,43 s | 55 MB | 657 MB |
| 500 | 106 kB | 0,21 | 1,78 s | 53 MB | 677 MB |
| 1 000 | 194 kB | 0,19 | 1,12 s | 69 MB | 702 MB |
| 2 000 | 374 kB | 0,19 | 2,03 s | 73 MB | 736 MB |

**Cómo leer la tabla:**

- **Tamaño:** crece de forma casi lineal, unos 16 kB fijos más unos 0,18 kB por incidente.
- **Tiempo:** es de una sola medida por N, así que tiene ruido. El valor de 500 supera al de 1 000.
- **Memoria:** el aumento de heap durante la generación es la cifra útil. El RSS y el heap base (unos 410 MB) son del proceso de Jest con ts-jest, no de la API en producción.

**Lo que esta medición no cubre:**

- Los incidentes de la base de carga están abiertos (en revisión). Entran al informe como «abiertos al cierre», y el informe cuenta 0 casos cerrados.
- Un incidente cerrado añade datos de cierre a su fila. Por eso el tamaño por incidente puede ser algo mayor.
- Las fotografías no influyen: el informe solo indica cuántas hay, no las incluye.

### 5.3 Estimación de almacenamiento

Fórmula: sedes × 12 meses conservados × (16 kB + 0,18 kB × incidentes del mes en la sede). Los PDF ya van comprimidos, así que TOAST apenas los reduce. Es una estimación a partir de la tabla anterior, no una medida.

| Incidentes por sede y mes | 6 sedes | 20 sedes |
|---:|---:|---:|
| 100 | unos 2,5 MB | unos 8 MB |
| 500 | unos 7,6 MB | unos 25 MB |
| 2 000 | unos 27 MB | unos 90 MB |

Con estos volúmenes, guardar los informes en PostgreSQL no requiere un servicio de almacenamiento aparte.

### 5.4 Límite por parte: 2 000 incidentes (elegido el 08/12/2026)

El responsable eligió **2 000 incidentes por parte**, el mayor tamaño medido: unos 375 kB, unos 2 s y unos 75 MB de heap adicional.

**Qué se implementó:**

- **Qué cuenta:** los casos atendidos, los descartados y los que siguen abiertos. Los duplicados vinculados van con su principal y no suman.
- **Orden y rótulos:** las partes siguen el orden atendidos, descartados y siguen abiertos. Cada una repite los datos del periodo y los totales, se rotula «parte k de n» y marca «(continuación)» la sección que viene de la parte anterior. Con 2 000 o menos, el documento es el de siempre.
- **Mensual:** la pasada genera las partes una a una y las guarda juntas en una transacción (`informes_sede.parte` y `partes`, migración `20261213100000_informes_sede_partes`). Si otra pasada ya guardó el mes, no agrega ninguna.
- **Lista y descarga:** cada parte es un elemento con `parte` y `partes`; el archivo termina en `-parte-k-de-n.pdf`.
- **Quincenal:** acepta `parte` (por omisión 1), genera solo esa parte y responde `X-Informe-Partes`. La web descarga las demás una tras otra y, si una falla, dice cuántas se descargaron.

**Verificación con datos de carga (08/12/2026):** el mismo script, ya con la división, generó todas las partes sobre la copia de `ayni_safe_carga`. Salida en [`medicion-informe-sede-partes.json`](medicion-informe-sede-partes.json).

| Incidentes | Partes | kB por parte | Tiempo total | Aumento de heap | RSS pico del proceso |
|---:|---:|---|---:|---:|---:|
| 2 000 | 1 | 374 | 1,32 s | 107 MB | 860 MB |
| 4 500 | 3 | 377 · 376 · 106 | 2,99 s | 134 MB | 899 MB |

- **Tamaño:** cada parte queda por debajo de unos 380 kB, como se esperaba.
- **Memoria:** el aumento de heap de 2 000 incidentes salió mayor que en la primera medición (107 MB frente a 73 MB). Es una sola medida por tamaño y depende del momento en que actúa la recolección de basura. Con 4 500, el aumento (134 MB) no se triplica: los PDF se generan de a uno, pero los datos del periodo se reúnen completos.
- **Lo que no cubre:** la inserción de las partes en `informes_sede` con datos de carga. Se probó solo en integración, con PDF pequeños.

## 6. Aviso a los operadores antes del despliegue

Propuesta de texto. La envía el responsable; no se ha enviado.

> **Cambio en el panel de AyniSafe**
>
> Desde esta versión, el panel genera cada mes un informe PDF por sede con los incidentes cerrados del mes.
>
> - **Dónde encontrarlo:** en la nueva sección **Informes**. Los informes se conservan 12 meses.
> - **Qué sale del panel:** cuando existe el informe de un mes, los incidentes cerrados ese mes dejan de aparecer en la bandeja y en el mapa. No se borran: se consultan en el informe.
> - **Al actualizar:** se generarán de una vez los informes de los últimos 12 meses. Los incidentes cerrados en esos meses saldrán del panel en las horas siguientes: se generan hasta 24 informes por hora.
> - **Si necesitas ver un caso en el panel:** pide al administrador que lo restituya. Volverá a tu panel por 30 días, sin reabrirse.
> - **Informe quincenal:** puedes generarlo cuando quieras desde Informes. La quincena en curso sale marcada como parcial y no se archiva.
>
> Los informes contienen datos personales: no los difundas. Cada descarga queda registrada.
