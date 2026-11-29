# Tasks

Grupos verticales por prioridad.
- **Suites:** durante la implementación solo se ejecutan las afectadas. La suite completa con cobertura, OpenAPI y arquitectura se ejecuta una vez, al final (grupo Z).
- **Pendientes:** lo que no se complete de B o C queda como pendiente explícito en `docs/validacion/p8-avisos.md`.

## 0. Reglas de negocio antes de implementar
- [x] 0.1 Documento 11 §6 («Precisiones de P8»), documento 09 (paso 4) y RF18/RF19/RF34/RF50: registrar las decisiones del 28/11/2026.
- [x] 0.2 Guía UI: Avisos y Alertas en la app; campana, Inicio e Historial en el panel.

## A. Núcleo obligatorio: avisos recuperables

### A1. Hechos y persistencia
- [x] A1.1 Migración `20261202100000_avisos`: las cuatro tablas, CHECK e índices, y `schema.prisma`. Lista cerrada de tablas en `esquema.test.ts`.
- [x] A1.2 Decorador `conEventosDeHecho` en Operaciones, cableado en `crearAtencionConPrisma`. Pruebas:
  - evento en la misma transacción;
  - reversión sin evento;
  - carga sin motivo.

### A2. Módulo Alertas
- [x] A2.1 Dominio: tipos, plantillas, claves y validaciones. Pruebas unitarias de las plantillas, incluida la lista cerrada de datos, sin motivo ni descripción.
- [x] A2.2 `PrismaAvisosAdapter`: inserción idempotente con `AvisoCreado`, lista, contador, lectura propia y de todos.
- [x] A2.3 `GeneradorAvisos`, el consumidor `alertas.avisos`:
  - autor con transiciones, cierre y vínculo;
  - operadores por enrutamiento;
  - asignación automática, reasignación y liberación;
  - administradores por pendiente.

  Puertos en `composicion.ts` y registro en `main.ts` y en el arnés.
- [x] A2.4 Pruebas de integración con PostgreSQL:
  - EQ-10: SAMU principal y PNP de apoyo, con un aviso por operador;
  - entrega repetida sin duplicados;
  - reinicio con avisos pendientes (EQ-14);
  - fallo transitorio y reintento (EQ-07);
  - seguimiento desactivado e invitado sin aviso;
  - lectura independiente.
- [x] A2.5 `LimpiezaAlertas` (avisos vencidos) al arrancar y cada 6 h; la lectura filtra los vencidos.

### A3. API y contrato
- [x] A3.1 Rutas `/avisos`, `/avisos/contador`, `/avisos/{id}/lectura` y `/avisos/lectura`, con sesión de cookie y CSRF o Bearer.
- [x] A3.2 OpenAPI: rutas, esquemas y ejemplos.
- [x] A3.3 Pruebas HTTP y de contrato: 401, 404 ajeno, CSRF, lista cerrada de campos y no leídos.

### A4. Clientes
- [x] A4.1 Web: `Campana` en `MarcoInstitucional`, con contador, sondeo de 30 s visible y al recuperar el foco, lista, abrir y marcar, marcar todos, región de estado y error.
- [x] A4.2 Pruebas web de la campana.
- [x] A4.3 Flutter: repositorio y controlador de avisos, pantalla Avisos, contador en el Drawer, refresco al abrir y al volver a primer plano, y navegación al detalle de Mis reportes.
- [x] A4.4 Pruebas Flutter: lista, abrir, vacío, error y contador.

## B. Alertas preventivas por distrito y categoría
- [x] B1 Dominio y servicio de preferencias, y `GET`/`PUT /ciudadano/alertas/preferencias` (valores iniciales, 422 y 403). OpenAPI y pruebas.
- [x] B2 Preventivo al publicarse:
  - destinatarios por distrito y categoría;
  - sin el autor;
  - clave `prev:` y omisión por caducidad.

  Puerto de publicación vigente.
- [x] B3 Pruebas de integración:
  - por distrito;
  - categoría no seleccionada;
  - interruptor apagado;
  - más de 24 h;
  - retirado antes de procesar;
  - republicación con un solo aviso.
- [x] B4 Flutter: pantalla Alertas (preferencias); el aviso preventivo abre el mapa filtrado por distrito; Alertas deja de ser destino pendiente. Pruebas de widget.

## C. Si alcanza
- [x] C1 Cercanía:
  - `PUT`/`DELETE /ciudadano/alertas/ubicacion`;
  - haversine en SQL con radio configurable;
  - limpieza de ubicaciones vencidas.

  Pruebas EQ-18: coincidencia doble con un solo aviso, ubicación vencida y borrado. App: compartir, borrar y sugerir la actualización.
- [x] C2 Resumen del panel: `GET /panel/resumen` por rol, con el promedio hasta la asignación. Pruebas de aislamiento. Web: Inicio del operador y del administrador. Inicio del operador disponible en `paneles.ts`.
- [x] C3 Historial: `GET /panel/historial` por rol y ámbito, con filtros, cursor, 422 y valores internos ocultos. Web: Historial con aviso de alcance. Historial disponible en `paneles.ts`.
- [x] C4 Push:
  - puerto, `NuloPush` y `FcmPush`;
  - consumidor `alertas.push` con caducidad;
  - `/dispositivos`;
  - limpieza de tokens.

  Pruebas con un proveedor doble. App: `firebase_messaging` configurado con `--dart-define`. Validación real solo con el proyecto Firebase del responsable (**pendiente**: falta la configuración).
- [ ] C5 Aviso al administrador por tareas de reasignación (cuenta o sede desactivada con asignaciones activas). **Pendiente:** requiere que Identidad publique un evento al desactivar cuentas o sedes. Hoy la tarea se ve en el Inicio del administrador («Reasignaciones pendientes») y en Responsables activos, sin aviso.

## Z. Cierre
- [x] Z1 API: `npm run test:cobertura`, `npm run contrato:validar`, `npm run arquitectura:verificar`, `npm run typecheck` y `npm run test:tipos`.
- [x] Z2 Web: vitest, lint, build y `verificar:dist`. Flutter: `flutter test` y `flutter analyze`.
- [ ] Z3 `npm run db:migrar` en `ayni_safe_dev` (hecho); comprobar `adb reverse tcp:3000 tcp:3000` en el teléfono (pendiente: no hay dispositivo conectado).
- [x] Z4 Evidencia en `docs/validacion/p8-avisos.md`, con lo implementado, lo verificado, los EQ y los pendientes explícitos.
- [x] Z5 Prueba manual en Android y en el panel, por el responsable.
