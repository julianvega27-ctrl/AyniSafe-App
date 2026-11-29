# Tasks

- **Suites:** durante la implementación solo se ejecutan las afectadas. Las suites completas, OpenAPI y la verificación de arquitectura se ejecutan una vez, en el grupo 5.
- **Evidencia:** se registra en `docs/validacion/consolidacion-categoria.md`.

## 0. Reglas antes de implementar

- [x] 0.1 Documento 11 §2, documento 09 paso 8 y RF11: registrar las decisiones del 29/11/2026. Verificación: hecho en el cambio 2.

## 1. API: persistencia y dominio

- [x] 1.1 Migración aditiva `20261204100000_correccion_categoria` y `schema.prisma`: `retirada_en` y `causa_retiro` en `participaciones_incidente`; CHECK de `origen` con `reclasificacion`; CHECK de `historial_incidente.accion` con `categoria`; `cambios_enrutamiento.origen` con `reclasificacion` y `version_evaluacion` opcional solo para ese origen. Verificación: `esquema.test.ts` comprueba las columnas y los CHECK.
- [x] 1.2 Filtro `retirada_en IS NULL` en todas las lecturas de acceso: enrutamientos (bandeja, mapa, `participacionDe`, `participaciones`, `participantes`, `principales`, otras instituciones), atención (`papel`, `sedesParticipantes`, `principalUnica`) y panel. `insertarParticipaciones` reactiva una fila retirada. Verificación: pruebas de integración existentes en verde y una nueva de reactivación.
- [x] 1.3 Dominio: función pura `planificarReclasificacion` (participaciones vigentes, elegibles por institución y objetivo → incorporar, cambiar papel, retirar y faltantes). Verificación: pruebas unitarias de cambio de principal, institución que sigue como apoyo, sin sede elegible, sin distrito, designación conservada y reactivación.

## 2. API: caso de uso, ruta y contrato

- [x] 2.1 `ServicioEnrutamiento.reclasificar` según `design.md` (decisiones 1 a 8), `ServicioAtencion.autorizarResponsablePrincipal`, liberación de asignaciones, prioridad, publicación y `categoriaActiva` de Reportes. Verificación: la validación y la planificación tienen pruebas unitarias; la autorización y el orden de las escrituras se verifican con PostgreSQL en la tarea 2.2 en lugar de dobles (desviación registrada en la evidencia).
- [x] 2.2 Ruta `POST /operador/incidentes/:id/categoria` con `no-store`, acción `corregir_categoria` en `accionesPermitidas`, y categoría vigente en avisos, publicación y seguimiento (`categorias(ids)` en la composición). Verificación: `integracion/correccion-categoria.test.ts` con PostgreSQL:
  - Robo → Asalto (misma principal), Incendio → Robo (cambia la principal) y Robo → Vandalismo (incorpora Serenazgo);
  - la sede retirada: bandeja, resumen, fotos, evaluación, teléfono y mapa operativo sin acceso;
  - asignación liberada, asignación automática y responsable conservado como apoyo;
  - prioridad propuesta recalculada y revisada conservada;
  - historial, auditoría y original intacto;
  - avisos solo a la sede incorporada;
  - publicación vigente con la categoría nueva y seguimiento con la vigente;
  - 400, 403 (apoyo y no responsable), 404, 409 (cerrado, vinculado y sin cambio), administrador y ciudadano.
- [x] 2.3 `openapi.yaml`: operación `corregirCategoriaIncidente`, esquemas de entrada y respuesta, acción `corregir_categoria` y acción de historial `categoria`; la versión sube a 0.12.0. Verificación: `npm run contrato:validar` y `contrato.test.ts` con 200, 400, 401, 403, 404 y 409.

## 3. Panel web

- [x] 3.1 `api/cliente.ts` (`corregirCategoria`), `DialogoCategoria` en `Atencion.tsx` y la acción en el control del caso, según `design.md` (decisión 11); historial con los nombres de las categorías. Verificación: pruebas Vitest:
  - corrección aceptada con aviso y resumen actualizado;
  - `conservaAcceso` falso devuelve a la bandeja con aviso;
  - sin acción para apoyo, cerrado y vinculado;
  - 400, 403 y 409 con mensaje y lo escrito conservado;
  - una sola solicitud, teclado y axe.

## 4. Guía y evidencia

- [x] 4.1 Guía UI: la reclasificación deja de figurar como no entregada y se describe la acción del control del caso. Verificación: el texto coincide con las specs delta.
- [x] 4.2 Crear `docs/validacion/consolidacion-categoria.md` con las decisiones, la implementación, los comandos, los resultados y lo no verificado. Verificación: el informe enlaza las pruebas de los grupos 1 a 3.

## 5. Verificación integrada

- [x] 5.1 API: `npm run typecheck`, `npm run test:tipos`, `npm run arquitectura:verificar`, `npm run contrato:validar` y `npm run test:cobertura`. Verificación: todo aprobado y registrado en la evidencia.
- [x] 5.2 Web: `vitest`, lint, typecheck y build. Verificación: aprobados y registrados.
- [x] 5.3 Aplicar la migración en `ayni_safe_dev` (`npm run db:migrar`) para la prueba manual. Verificación: migración listada como aplicada.
- [x] 5.4 Prueba manual del responsable en el panel: como responsable de la principal, corregir la categoría de un incidente y ver el historial; con la sede que perdió la competencia, comprobar que el caso desaparece de la bandeja; con la sede incorporada, ver el aviso. Verificación: resultado anotado en la evidencia; si no se hace, queda como no verificado.

## Workflow follow-up

- Commits separados: especificación, API, web y evidencia; después PR y CI.
- Tras la aceptación, sincronizar las specs y archivar el cambio.
