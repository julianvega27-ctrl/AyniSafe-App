# Tasks

## 1. Confirmación de supuestos

- [x] 1.1 Presentar al responsable los supuestos de la propuesta (verificación solo institucional; el cambio de correo no revoca otras sesiones; mejoras del Historial listadas, sin exportación). Registrar la decisión en `docs/validacion/panel-web-cuenta-historial.md` antes de la tarea 2.

## 2. Modelo de datos y correo

- [x] 2.1 Migración Prisma: `correo_verificado_en` en usuarios (rellenada para cuentas institucionales activas con su fecha de activación), propósito de token `cambio_correo` y tabla de cambios de correo pendientes (un pendiente por usuario, correo normalizado). Aplicar a dev y test. Verificar con una prueba de migración sobre una copia con cuentas institucionales.
- [x] 2.2 Marcar el correo como verificado al consumir el token de activación. Verificar con la prueba del caso de uso de activación.
- [x] 2.3 Plantillas de correo: enlace al correo nuevo y aviso al correo anterior, sin contraseña ni token en registros. Verificar con el adaptador de correo de pruebas.

## 3. API

- [x] 3.1 `GET/PATCH /institucional/perfil` (solo nombre). Verificar con pruebas Jest de roles, sesión ciudadana, campos extra y datos propios.
- [x] 3.2 `POST /institucional/perfil/contrasena` con revocación de las demás sesiones y conteo de intentos fallidos. Verificar con pruebas de contraseña incorrecta, política y sesiones.
- [x] 3.3 `POST /institucional/perfil/correo` con 202 uniforme, token a 24 horas, invalidación del pendiente anterior y aviso al correo anterior; y la confirmación del enlace. Verificar con pruebas de correo libre y ocupado, enlace vencido, reutilizado, colisión al confirmar y sesión mantenida.
- [x] 3.4 Incluir el indicador de verificación en la respuesta de la sesión institucional. Actualizar `openapi.yaml` y subir `info.version`. Verificar con la prueba de contrato del OpenAPI.
- [ ] 3.5 Ampliar la matriz usuario × recurso (`matriz-permisos`) con las rutas nuevas y comprobar que sigue completa.

## 4. Web: perfil, acceso y activación

- [x] 4.1 Tipar el cliente (`api/cliente.ts`) y crear `paginas/Perfil.tsx` con las secciones de la especificación, la ruta `/panel/perfil` y el enlace en `MenuCuenta`. Usar los componentes y tokens existentes. Verificar con pruebas de la web: carga, edición de nombre, errores en línea y tarjeta de error.
- [x] 4.2 Pantalla de confirmación del correo con los estados de la especificación. Verificar con pruebas de enlace válido, vencido y usado.
- [x] 4.3 `Acceso.tsx` y `Activar.tsx`: foco en el primer error, textos de espera, ayuda sobre cuentas por invitación y política de contraseña. Verificar con pruebas existentes más casos nuevos y con axe.
- [x] 4.4 Registrar en `DESIGN.md` (Ajustes del Sprint 2) lo aplicado en acceso, perfil e Historial, solo como distribución, jerarquía y errores como tarjeta.

## 5. Web: Historial

- [x] 5.1 Atajos de período, resumen de filtros activos y agrupación por día en `HistorialPanel.tsx` y `HistorialOrganizacion.tsx`, con textos legibles por acción y sin mostrar identificadores internos. Verificar con pruebas de los escenarios de la especificación y de privacidad por rol.
- [x] 5.2 Revisar el renderizado a 1440 y 390 px, con texto al 200 % y con teclado, para operador y administrador.

## 6. Integración y evidencia

- [x] 6.1 Ejecutar Jest de la API con cobertura, Vitest de la web (lanzado desde `D:\`) y las pruebas móviles afectadas. Registrar resultados, capturas y lo no verificado en `docs/validacion/panel-web-cuenta-historial.md`.
- [x] 6.2 Actualizar `docs/trazabilidad-entrega.md` y `docs/validacion/matriz-eq.md` solo con lo ejecutado.

## Workflow follow-up

- Prueba manual del responsable (cambio de correo con el adaptador de correo real o de archivo). Con el PR fusionado: sincronizar las especificaciones y archivar el cambio en `main`.
