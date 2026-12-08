# Tasks

## 1. Reglas de negocio y decisiones

- [x] 1.1 Registrar en el documento 11 (§3 visibilidad y §7 conservación) las decisiones del 07/12/2026: lista de metadatos del administrador, acceso del administrador a los informes de sede (punto exacto, contacto y motivos de la sede), informe mensual archivado 12 meses desde el inicio del periodo, archivo del panel, restitución, descartados sin motivo e informes retroactivos. Añadir que una copia descargada escapa a la conservación. Verificar que el documento y `PRODUCT.md` (sección Users/Administrador) no se contradicen.
- [x] 1.2 Añadir los RF nuevos al documento 03 (indicadores ampliados, lista del administrador, informe de sede, archivo y restitución) con su HU, y anotar su estado en `docs/revision-consolidacion.md`. Verificar que cada requisito nuevo de los specs del cambio tiene un RF que lo traza.

## 2. Persistencia y puerto de PDF

- [x] 2.1 Crear las migraciones Prisma `informes_sede` (único `sede_id, periodo`; bytea; `sha256`; `tamano`; `origen`), `informes_descargas` y `restituciones_panel` (sede, incidente, motivo, `vigente_hasta`, retiro), con sus índices. Aplicarlas a `ayni_safe_dev` y a la base de pruebas. Verificar que `prisma migrate reset` es reproducible.
- [x] 2.2 Definir `GeneradorPdfPort` y su adaptador pdfmake con una fuente de DESIGN.md incrustada, encabezado, pie con la leyenda «Documento interno con datos personales. No difundir.» y tablas. Verificar con una prueba Jest que el adaptador produce un PDF válido (cabecera `%PDF`, número de páginas) a partir de una estructura de ejemplo.

## 3. Indicadores ampliados

- [x] 3.1 Ampliar `indicadores.use-case.ts` con `desde`/`hasta` (hora de Lima, máximo 366 días, exclusión con `periodo`) y el aviso de datos conservados. Verificar con pruebas de límites de Lima, rango invertido, 400 días y combinación prohibida (422).
- [x] 3.2 Agregar los filtros (distrito, categoría, estado, resultado, prioridad; institución y sede solo para el administrador, con 403 para el operador) y las métricas nuevas: prioridad, serie diaria o semanal, tiempo hasta el cierre (promedio y mediana, `null` con menos de 5), abiertos con más de 90 días, duplicados y prioridades corregidas, más institución y sede para el administrador. Verificar con pruebas por métrica y de aislamiento de sedes.
- [x] 3.3 Aplicar el umbral de cinco solo al operador e incluir los filtros y el rango en la clave de caché. Verificar con pruebas: administrador con 3 incidentes ve 3; operador ve oculto; con y sin caché dan el mismo resultado.
- [x] 3.4 Exportación PDF de indicadores (`GET /panel/indicadores/pdf`, solo administrador, `no-store`, historial). Verificar con pruebas de 403 para el operador, de que las cifras coinciden con la consulta JSON y de que la entrada de historial existe.
- [x] 3.5 Actualizar `openapi.yaml` (parámetros, respuestas y nuevo endpoint; subir `info.version`) y la colección de pruebas de API. Verificar con la prueba de contrato OpenAPI existente.

## 4. Lista de incidentes del administrador

- [x] 4.1 Implementar `GET /panel/admin/incidentes` con orden descendente por registro, cursor de 50, rango de hasta 366 días, filtros e indicación de archivado. Verificar con pruebas de campos permitidos (sin descripción, coordenadas, contacto, código, motivos ni nombres), 403 para operador y ciudadano, 401 sin sesión y paginación sin repetidos.
- [x] 4.2 Documentar el endpoint en `openapi.yaml`. Verificar con la prueba de contrato.

## 5. Informe de sede

- [x] 5.1 Armar la estructura del informe para una sede y un periodo: incidentes cerrados en el periodo (principal y sus duplicados debajo), «Siguen abiertos», contenido de los atendidos, descartados mínimos sin motivo, SAMU solo con participación y cantidad de heridos, «N fotografías no incluidas» y solo los motivos de la institución de la sede. Verificar con pruebas Jest sobre la estructura: cada exclusión del spec, un cierre del 2 de noviembre de un incidente registrado en octubre, aislamiento de otra sede y motivos de otra institución.
- [x] 5.2 Implementar la pasada periódica (al arrancar y cada hora, patrón de `compartido/conservacion`): detectar pares (sede, mes) cerrados de los últimos 12 meses sin informe, generar una sede a la vez e insertar con `ON CONFLICT DO NOTHING`, con un interruptor por variable de entorno. Verificar con pruebas de arranque tardío, de dos pasadas concurrentes (queda un solo informe), de sede sin incidentes (sin informe) y de fallo registrado sin datos personales.
- [x] 5.3 Endpoints de listado y descarga (`GET /panel/informes`, `GET /panel/informes/:id`): operador solo de su sede (404 para otra sede), administrador de todas, `no-store` y registro de cada descarga. Verificar con pruebas de acceso por rol y de auditoría.
- [x] 5.4 Informe quincenal a demanda (`POST /panel/informes/quincenal`): quincena terminada o en curso (marcada como parcial), 422 para quincenas futuras o inválidas, sin archivar y con registro de la generación. Verificar con pruebas.
- [x] 5.5 Mostrar en `GET /panel/historial` las entradas de generación, descarga y exportación según las reglas de ámbito. Verificar con pruebas de operador y administrador.
- [x] 5.6 Medir la memoria y el tamaño de un informe de 100 y 500 incidentes sobre `ayni_safe_carga` y fijar el límite por parte del informe. Registrar los valores medidos y la estimación de almacenamiento en `docs/validacion/informes-sede.md`.

## 6. Archivo del panel y restitución

- [x] 6.1 Aplicar la condición de archivo derivada (D1) en la bandeja, los recientes del inicio y el mapa operativo, y devolver 404 `INCIDENTE_ARCHIVADO` en el resumen, el contacto, las fotos y la evaluación. Verificar con pruebas: informe pendiente (visible), informe generado (oculto), dos sedes con informes en distinto momento, FIFO y cursor estables, conteos de 7 días intactos y seguimiento ciudadano sin cambios.
- [x] 6.2 Implementar la restitución (`POST` y retiro, solo administrador, motivo de 10 a 500 caracteres, 30 días, sede participante o 422, historial). Verificar con pruebas de alta, vencimiento con reloj controlado, retiro anticipado y ausencia de permisos de atención para el administrador.
- [x] 6.3 Registrar los informes como participante de la conservación: eliminación a los 12 meses del inicio del periodo, auditoría de descargas a los 12 meses del evento y restituciones sin efecto sobre los plazos. Verificar con pruebas del coordinador y con `npm run arquitectura:verificar` sin infracciones.
- [x] 6.4 Documentar los endpoints en `openapi.yaml`. Verificar con la prueba de contrato.

## 7. Web

- [x] 7.1 Proponer en DESIGN.md la función visual «gráfico de barras y serie» con tokens existentes (sin colores, radios ni fuentes nuevas), con su tabla equivalente. **Bloquea 7.2:** el responsable elige y se registra la elección en DESIGN.md.
- [x] 7.2 Ampliar la sección Indicadores: rango personalizado, filtros por rol, métricas nuevas, gráficos con su tabla equivalente, «Menos de 5» solo para el operador, error 422 de rango y «Exportar PDF» para el administrador. Verificar con pruebas de la web (Vitest) por cada escenario del spec.
- [x] 7.2b Dashboard del administrador según la propuesta del 07/12/2026: cuatro tarjetas con variación frente al periodo anterior (API: `enRevision` y `comparacion`), «Más filtros», gráficos con eje y «Ver como tabla» en la cabecera, e indicadores complementarios. Verificar con pruebas de la API y de la web.
- [x] 7.3 Crear la sección Informes del operador (lista, descarga y quincenal parcial) y la del administrador (filtros, advertencia antes de la primera descarga de la sesión). Verificar con pruebas de la web de los estados vacío, error y descarga fallida.
- [x] 7.4 Crear la sección Incidentes del administrador con filtros, cursor, marca «Archivado» y restitución con motivo y retiro. Verificar con pruebas de la web.
- [x] 7.5 Ante `INCIDENTE_ARCHIVADO`, mostrar la explicación y el enlace al informe del mes. Mostrar «Restituido hasta» en la bandeja. Verificar con pruebas de la web.
- [ ] 7.6 Verificar las secciones nuevas con teclado, a 390 px y con texto al 200 %. Si toma demasiado tiempo, dejarlo para la prueba manual del responsable y declararlo como no verificado.

## 8. Integración y evidencia

- [ ] 8.1 Recorrido completo sobre `ayni_safe_dev` con datos de dos meses: generar los informes retroactivos, comprobar el archivo en la bandeja, descargar como operador y como administrador, restituir y exportar indicadores. Registrar en `docs/validacion/informes-sede.md` qué se verificó y qué no.
- [ ] 8.2 Medir los indicadores con un rango de 366 días sobre `ayni_safe_carga` con el arnés existente y registrar los valores en `docs/validacion/bd-cache.md`, declarando solo lo medido.
- [x] 8.3 Actualizar `docs/trazabilidad-entrega.md` y el aviso de despliegue a los operadores (efecto del archivo retroactivo).

## Workflow follow-up

- Prueba manual del responsable sobre la base de desarrollo migrada.
- Con el PR fusionado: sincronizar las especificaciones y archivar el cambio en `main`.
- Planificar como cambio aparte la reapertura de incidentes cerrados y el asistente de IA.
