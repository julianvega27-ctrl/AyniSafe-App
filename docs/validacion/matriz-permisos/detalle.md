# Detalle de la matriz de permisos (94 operaciones × 4 actores)

Generado por `apps/api/carga/matriz-permisos.mjs` el 2026-12-02T00:50:50.640Z. Cada celda: expectativa (✔ permitido, ✖ rechazado con 401/403, · informativo) y el estado HTTP observado; ⚠ marca una diferencia con la expectativa.

## 1. Públicas, sin sesión

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `POST /auth/ciudadanos/registro` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /auth/ciudadanos/sesiones` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /auth/recuperaciones` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /auth/tokens/consulta` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /auth/contrasena/restablecer` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /auth/activaciones` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /auth/institucional/sesiones` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |
| `GET /publico/contenido` | ninguna | ✔ 200 | ✔ 200 | ✔ 200 | ✔ 200 |
| `GET /publico/mapa` | ninguna | ✔ 200 | ✔ 200 | ✔ 200 | ✔ 200 |
| `GET /publico/territorio/distritos` | ninguna | ✔ 200 | ✔ 200 | ✔ 200 | ✔ 200 |
| `GET /publico/territorio/limites` | ninguna | ✔ 200 | ✔ 200 | ✔ 200 | ✔ 200 |
| `POST /publico/territorio/resolver` | ninguna | ✔ 422 | ✔ 422 | ✔ 422 | ✔ 422 |
| `GET /publico/categorias` | ninguna | ✔ 200 | ✔ 200 | ✔ 200 | ✔ 200 |
| `POST /publico/seguimiento` | ninguna | ✔ 400 | ✔ 400 | ✔ 400 | ✔ 400 |

## 2. Reporte de incidentes y sus fotos

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `POST /incidentes` | |bearerAuth | ✔ 400 | ✔ 400 | ✖ 403 | ✖ 403 |
| `POST /incidentes/{referencia}/evidencias` | bearerAuth|permisoEvidencias | ✖ 401 | ✔ 404 | ✖ 403 | ✖ 403 |

## 3. Ciudadano con cuenta

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `GET /auth/sesion` | bearerAuth | ✖ 401 | ✔ 200 | ✖ 401 | ✖ 401 |
| `GET /perfil` | bearerAuth | ✖ 401 | ✔ 200 | ✖ 401 | ✖ 401 |
| `PATCH /perfil` | bearerAuth | ✖ 401 | ✔ 400 | ✖ 401 | ✖ 401 |
| `GET /ciudadano/incidentes` | bearerAuth | ✖ 401 | ✔ 200 | ✖ 403 | ✖ 403 |
| `GET /ciudadano/incidentes/{referencia}` | bearerAuth | ✖ 401 | ✔ 404 | ✖ 403 | ✖ 403 |
| `GET /ciudadano/incidentes/{referencia}/evidencias/{evidenciaId}/contenido` | bearerAuth | ✖ 401 | ✔ 404 | ✖ 403 | ✖ 403 |
| `POST /ciudadano/incidentes/{referencia}/evaluacion` | bearerAuth | ✖ 401 | ✔ 404 | ✖ 403 | ✖ 403 |
| `GET /ciudadano/alertas/preferencias` | bearerAuth | ✖ 401 | ✔ 200 | ✖ 403 | ✖ 403 |
| `PUT /ciudadano/alertas/preferencias` | bearerAuth | ✖ 401 | ✔ 422 | ✖ 403 | ✖ 403 |
| `PUT /ciudadano/alertas/ubicacion` | bearerAuth | ✖ 401 | ✔ 422 | ✖ 403 | ✖ 403 |
| `DELETE /ciudadano/alertas/ubicacion` | bearerAuth | ✖ 401 | ✔ 204 | ✖ 403 | ✖ 403 |
| `POST /dispositivos` | bearerAuth | ✖ 401 | ✔ 422 | ✖ 403 | ✖ 403 |
| `DELETE /dispositivos` | bearerAuth | ✖ 401 | ✔ 415 | ✖ 403 | ✖ 403 |

## 4. Cierre de sesión

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `DELETE /auth/sesion` | bearerAuth| | · 204 | · 204 | · 204 | · 204 |
| `DELETE /auth/institucional/sesion` | cookieAuth| | · 204 | · 204 | · 204 | · 204 |

## 5. Avisos (cualquier sesión)

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `GET /avisos` | bearerAuth|cookieAuth | ✖ 401 | ✔ 200 | ✔ 200 | ✔ 200 |
| `GET /avisos/contador` | bearerAuth|cookieAuth | ✖ 401 | ✔ 200 | ✔ 200 | ✔ 200 |
| `POST /avisos/lectura` | bearerAuth|cookieAuth | ✖ 401 | ✔ 400 | ✔ 400 | ✔ 400 |
| `POST /avisos/{id}/lectura` | bearerAuth|cookieAuth | ✖ 401 | ✔ 400 | ✔ 400 | ✔ 400 |

## 6. Operador (/operador/…)

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `GET /operador/panel` | cookieAuth | ✖ 401 | ✖ 401 | ✔ 200 | ✖ 403 |
| `GET /operador/ambito` | cookieAuth | ✖ 401 | ✖ 401 | ✔ 200 | ✖ 403 |
| `GET /operador/mapa` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 200 | ✖ 403 |
| `GET /operador/incidentes` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 200 | ✖ 403 |
| `GET /operador/incidentes/{id}` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `GET /operador/incidentes/{id}/evidencias/{evidenciaId}/contenido` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `GET /operador/incidentes/{id}/evaluacion` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/evaluacion` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `GET /operador/incidentes/{id}/contacto` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/asumir` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 400 | ✖ 403 |
| `POST /operador/incidentes/{id}/transiciones` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/verificacion` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/prioridad` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/categoria` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/publicacion` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/publicacion/retiro` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/publicacion/reserva` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/vinculo` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `GET /operador/incidentes/{id}/posibles-duplicados` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 404 | ✖ 403 |
| `POST /operador/incidentes/{id}/posibles-duplicados/{sugerenciaId}/descartar` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 400 | ✖ 403 |

## 7. Panel institucional (operador y administrador)

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `GET /auth/institucional/sesion` | cookieAuth | ✖ 401 | ✖ 401 | ✔ 200 | ✔ 200 |
| `GET /panel/resumen` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 200 | ✔ 200 |
| `GET /panel/historial` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 200 | ✔ 200 |
| `GET /panel/indicadores` | cookieAuth | ✖ 401 | ✖ 403 | ✔ 200 | ✔ 200 |

## 8. Administrador (/administrador/…, /admin/…)

| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|---|
| `GET /administrador/panel` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 200 |
| `GET /administrador/organizacion/instituciones` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 200 |
| `PATCH /administrador/organizacion/instituciones/{id}` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 404 |
| `GET /administrador/organizacion/sedes` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 200 |
| `POST /administrador/organizacion/sedes` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 400 |
| `PATCH /administrador/organizacion/sedes/{id}` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 400 |
| `PUT /administrador/organizacion/sedes/{id}/cobertura` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 400 |
| `PUT /administrador/organizacion/sedes/{id}/competencias` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 400 |
| `POST /administrador/organizacion/sedes/{id}/habilitacion` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 404 |
| `DELETE /administrador/organizacion/sedes/{id}/habilitacion` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 404 |
| `GET /administrador/organizacion/sedes/{id}/operadores` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 404 |
| `POST /administrador/organizacion/sedes/{id}/operadores` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 400 |
| `PATCH /administrador/organizacion/operadores/{id}` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 400 |
| `POST /administrador/organizacion/operadores/{id}/invitacion` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 404 |
| `GET /administrador/organizacion/historial` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 200 |
| `GET /admin/asignaciones` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `GET /admin/asignaciones/{id}/candidatos` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 404 |
| `POST /admin/asignaciones/{id}/liberar` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 400 |
| `POST /admin/asignaciones/{id}/reasignar` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 400 |
| `GET /admin/enrutamientos-pendientes` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `POST /admin/enrutamientos-pendientes/{incidenteId}/designaciones` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 400 |
| `POST /admin/enrutamientos-pendientes/{incidenteId}/reevaluar` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 400 |
| `GET /administrador/contactos` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `POST /administrador/contactos` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 422 |
| `PATCH /administrador/contactos/{id}` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 422 |
| `GET /administrador/categorias` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `PATCH /administrador/categorias/{id}` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 422 |
| `GET /administrador/reglas/alertas` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `PUT /administrador/reglas/alertas` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 422 |
| `GET /administrador/reglas/duplicados` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `PUT /administrador/reglas/duplicados` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 422 |
| `GET /administrador/reglas/enrutamiento` | cookieAuth | ✖ 401 | ✖ 403 | ✖ 403 | ✔ 200 |
| `GET /administrador/cuentas` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 422 |
| `PATCH /administrador/cuentas/{id}` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 422 |
| `POST /administrador/administradores` | cookieAuth | ✖ 401 | ✖ 401 | ✖ 403 | ✔ 422 |
