# Tasks

- **Suites:** durante la implementación solo se ejecutan las afectadas. Las suites completas, OpenAPI y la verificación de arquitectura se ejecutan una vez, en el grupo 6.
- **Evidencia:** se registra en `docs/validacion/consolidacion-telefono-contacto.md`.

## 0. Reglas antes de implementar

- [x] 0.1 Documento 11 §1 y RF51: registrar las decisiones del 29/11/2026, incluidas «solo abiertos» y «sin duplicados». Verificación: hecho en el cambio 2 y en la precisión de este cambio.

## 1. API: Identidad y Reportes

- [x] 1.1 Identidad: añadir `telefonoAutorizado(usuarioId)` a la fachada. Devuelve el número de una cuenta ciudadana activa con teléfono y autorización vigente, y `null` en otro caso. Verificación: prueba de integración con cuatro casos (autorizado, sin autorización, sin teléfono y cuenta suspendida) y una prueba de que una revocación posterior devuelve `null`.
- [x] 1.2 Migración aditiva `20261203100000_accesos_contacto` y `schema.prisma`. Verificación: `esquema.test.ts` incluye la tabla en la lista cerrada y comprueba el CHECK de `modalidad`, la FK y que no hay columna para el número.
- [x] 1.3 Reportes: puerto `TelefonoAutorizadoPort`, `LecturaContacto` y adaptador Prisma (lectura del envío e inserción del acceso). Verificación: pruebas unitarias de invitado, cuenta autorizada, cuenta sin autorización (sin registro de acceso) y fallo de la inserción (error, sin número).

## 2. API: Consultas, ruta y contrato

- [x] 2.1 `BandejaInstitucional.contacto` con la autorización de `design.md` (decisión 1) y la ruta `GET /operador/incidentes/:id/contacto` con `no-store`. Los rechazos responden 403 `CONTACTO_RESTRINGIDO` con su motivo. Se conecta en `composicion.ts` y en el arnés de pruebas. Verificación: `integracion/contacto.test.ts` con PostgreSQL:
  - invitado;
  - cuenta autorizada y cuenta revocada;
  - apoyo, otro operador de la principal, cerrado y vinculado (403 con su motivo);
  - no participante e inexistente (404 idéntico);
  - administrador y ciudadano (403);
  - dos consultas generan dos registros sin el número;
  - el resumen, la bandeja y los logs capturados no contienen el número.
- [x] 2.2 `openapi.yaml`: operación `consultarContactoInformante` con los esquemas `ContactoInformante` y `ContactoRestringido`; la versión sube a 0.11.0. Verificación: `npm run contrato:validar` y `contrato.test.ts`, que ejercita 200, 401, 403 (los dos tipos), 404 y 503.

## 3. Panel web

- [x] 3.1 `api/cliente.ts` (`consultarContacto`) y la fila `FilaTelefonoInformante` en los datos principales del resumen de `Bandeja.tsx` (enmascarada, con un control solo de icono para mostrar u ocultar), visible según `design.md` (decisión 6), con región de estado y los componentes de DESIGN.md. Verificación: pruebas Vitest:
  - el responsable ve el número y el aviso de registro;
  - `no_compartido`;
  - sin botón para apoyo, cerrado y vinculado, sin llamada a la API;
  - 403 y 503 con mensaje, sin número;
  - nada en `localStorage` ni en la URL;
  - teclado y axe.

## 4. App

- [x] 4.1 `perfil_pantalla.dart` (nota del teléfono) y `editar_perfil_pantalla.dart` (subtítulo de la autorización) con el texto honesto de la spec. Verificación: se actualiza la prueba «el aviso del consentimiento dice que aún no se comparte con nadie» y se añade la aserción del nuevo texto, sin «no se comparte con ninguna institución».

## 5. Contenido, guía y evidencia

- [x] 5.1 `contenido-publico.json` versión 4: «Tu teléfono» y «Quién ve tu reporte» según `design.md` (decisión 7). Se registra la huella. Verificación: `npm run test:unidad -- contenido-publico`.
- [x] 5.2 Guía UI: actualizar la regla del teléfono (sección 2.x, «por ahora no se comparte…») y añadir el bloque del resumen del operador. Verificación: el texto coincide con las specs delta.
- [x] 5.3 Crear `docs/validacion/consolidacion-telefono-contacto.md` con las decisiones, la implementación, los comandos, los resultados y lo no verificado. Verificación: el informe enlaza las pruebas de los grupos 1 a 4.

## 6. Verificación integrada

- [x] 6.1 API: `npm run typecheck`, `npm run test:tipos`, `npm run arquitectura:verificar`, `npm run contrato:validar` y `npm run test:cobertura`. Verificación: todo aprobado y registrado en la evidencia.
- [x] 6.2 Web (`vitest`, lint, typecheck y build) y Flutter (`analyze` y `test`). Verificación: aprobados y registrados.
- [x] 6.3 Aplicar la migración en `ayni_safe_dev` (`npm run db:migrar`) para la prueba manual. Verificación: migración listada como aplicada.
- [x] 6.4 Prueba manual del responsable. En el panel: como responsable de la principal, ver el teléfono de un reporte de invitado; como operador de apoyo, no ver el botón. En Android: el texto del perfil. Verificación: resultado anotado en la evidencia; si no se hace, queda como no verificado.

## Workflow follow-up

- Commits separados: especificación, API, web y app, y evidencia; después PR y CI.
- Tras la aceptación, sincronizar las specs y archivar el cambio.
