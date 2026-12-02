# Matriz de permisos usuario × recurso

- **Fecha:** 01/12/2026.
- **Escenarios:** EQ-04 (seguridad y privacidad) y EQ-09 (aislamiento territorial). Criterio de la [rúbrica](../criterios-entrega-sprint-2.md): «Matriz de usuarios/recursos, rechazos y respuestas públicas sin información restringida».
- **Versión probada:** código de la etiqueta `sprint2-entrega`, compilado (`dist`), en la API de carga (puerto 3100) sobre la copia aislada `ayni_safe_carga`. No se tocó `ayni_safe_dev` ni se modificó el producto.
- **Script:** [matriz-permisos.mjs](../../apps/api/carga/matriz-permisos.mjs). **Resultados completos:** [resultados.json](matriz-permisos/resultados.json) y [detalle.md](matriz-permisos/detalle.md) (una fila por operación, con la expectativa y el estado HTTP observado de cada actor).

## Resultado

| Nivel | Qué se comprobó | Resultado |
|---|---|---|
| 1. Rol × operación | 94 operaciones del OpenAPI (0.18.0) × 4 actores = 376 celdas; 368 con expectativa | **368 de 368 cumplen**, 0 desviaciones |
| 2. Objeto concreto | 14 casos de alcance, propiedad y privacidad | **14 de 14 cumplen** |

Ninguna respuesta fue un error 5xx. Toda celda rechazada devolvió 401 (sin sesión) o 403 (rol equivocado): ninguna rechazada devolvió 200, y no hubo 404 que oculte un rechazo en las celdas de rol.

## Cómo se construyó

1. **Operaciones:** se leen de `openapi.yaml`, no de una lista a mano. Cada operación hereda su esquema de seguridad (`ninguna`, `bearerAuth`, `cookieAuth` o combinaciones).
2. **Actores:** anónimo; ciudadano (cuenta creada y sesión abierta por la API real); operador PNP de Ayacucho; administrador. Las cuentas institucionales usan una contraseña de medición fijada solo en la copia (`preparar-medicion-bd.mjs`).
3. **Solicitud:** identificadores ficticios (`00000000-0000-4000-8000-000000000001`, `INC-ZZZZZ-ZZZZZ`), cuerpo `{}`, cabecera `Origin` para las mutaciones con cookie y una IP simulada distinta por solicitud. Para los dos cierres de sesión se abre una sesión nueva por actor.
4. **Criterio de «permitido»:** la respuesta **no es** 401 ni 403. Una operación permitida puede responder 400 (cuerpo vacío) o 404 (identificador ficticio); eso prueba que la autorización la dejó pasar, no que el caso de uso funcione (eso lo prueban los tests de cada módulo).
5. **Expectativa derivada del esquema de seguridad:**

| Esquema en el OpenAPI | Quién debe pasar |
|---|---|
| `ninguna` | Todos |
| `POST /incidentes` (sesión opcional de ciudadano) | Anónimo (invitado) y ciudadano. Las sesiones institucionales reciben 403 **por diseño** (quien atiende no reporta). |
| `bearerAuth` y `bearerAuth` + permiso de evidencias | Solo ciudadano |
| `bearerAuth` o `cookieAuth` (avisos) | Ciudadano, operador y administrador; no el anónimo |
| `cookieAuth`, rutas `/operador*` | Solo operador |
| `cookieAuth`, rutas `/administrador*` y `/admin/*` | Solo administrador |
| `cookieAuth`, `/panel*` y la sesión institucional | Operador y administrador |
| Dos cierres de sesión (`DELETE`) | Informativo: responden 204 a cualquiera; no se juzgan |

## Matriz por grupos de operaciones

Cada celda indica cuántas operaciones del grupo debían ser permitidas (P) y cuántas rechazadas (R), y cuántas cumplieron.

| Grupo (operaciones) | Anónimo | Ciudadano | Operador | Administrador |
|---|---|---|---|---|
| Públicas, sin sesión (14) | 14 P · 14/14 | 14 P · 14/14 | 14 P · 14/14 | 14 P · 14/14 |
| Reporte de incidentes y sus fotos (2) | 1 P, 1 R · 2/2 | 2 P · 2/2 | 2 R · 2/2 | 2 R · 2/2 |
| Ciudadano con cuenta (13) | 13 R · 13/13 | 13 P · 13/13 | 13 R · 13/13 | 13 R · 13/13 |
| Cierre de sesión (2) | informativo | informativo | informativo | informativo |
| Avisos, cualquier sesión (4) | 4 R · 4/4 | 4 P · 4/4 | 4 P · 4/4 | 4 P · 4/4 |
| Operador `/operador/…` (20) | 20 R · 20/20 | 20 R · 20/20 | 20 P · 20/20 | 20 R · 20/20 |
| Panel institucional (4) | 4 R · 4/4 | 4 R · 4/4 | 4 P · 4/4 | 4 P · 4/4 |
| Administrador `/administrador/…` y `/admin/…` (35) | 35 R · 35/35 | 35 R · 35/35 | 35 R · 35/35 | 35 P · 35/35 |

Lectura: el administrador **no** accede a las operaciones de atención (`/operador/…`), y el operador **no** accede a la administración. Un ciudadano no entra a ninguna ruta institucional y un operador no entra a las rutas del ciudadano.

### Distribución de estados observados

- **Rechazos:** el anónimo recibe 401 en todas las rutas con sesión; los actores con un rol equivocado reciben 403 (ciudadano en rutas de cookie: 38 con 403 y 21 con 401 por carecer de cookie; operador y administrador en rutas del otro rol: 55 con 403).
- **Permitidos:** además de 200/201/204, aparecen 400 (cuerpo vacío) y 404 (24 casos con identificador ficticio). Ninguno es 401 ni 403.
- **Cierres de sesión:** 204 en las dos operaciones, como se esperaba.

## Casos por objeto concreto

El nivel 1 prueba el rol; este nivel prueba que un rol permitido **no alcance** objetos ajenos. Los casos O usan un incidente existente de la bandeja del operador (de preferencia de la categoría robo); los casos C crean incidentes de prueba para los ciudadanos A y B en la copia.

| Caso | Qué se comprobó | Esperado | Observado | Cumple |
|---|---|---|---|---|
| O-01 | El operador de la sede en alcance ve el detalle de un incidente de su bandeja | 200 | 200 | Sí |
| O-02 | Un operador PNP de otra sede no ve el detalle de ese incidente | 403 o 404 sin datos | 404 | Sí |
| O-03 | Bomberos, sin competencia en la categoría, no ve el detalle | 403 o 404 sin datos | 404 | Sí |
| O-04 | El administrador no ve el detalle operativo del incidente | 401 o 403 | 403 | Sí |
| O-05 | Una institución sin acceso sanitario (PNP) no lee la evaluación de heridos | 403 o 404 | 404 | Sí |
| O-06 | Un operador de otra sede no accede al teléfono del invitado | 403 o 404 | 404 | Sí |
| O-07 | Un operador de apoyo (Serenazgo) no accede al teléfono del invitado | 403 o 404 | 404 | Sí |
| C-01 | El ciudadano A ve su propio incidente | 200 | 200 | Sí |
| C-02 | El ciudadano B no ve el incidente del ciudadano A | 403 o 404 | 404 | Sí |
| C-03 | Sin sesión no se ve un incidente de ciudadano | 401 | 401 | Sí |
| C-04 | La lista del ciudadano B no contiene el incidente del ciudadano A | 200 sin la referencia | 200 | Sí |
| C-05 | El ciudadano B no lee una evidencia de un incidente ajeno | 403 o 404 | 404 | Sí |
| P-01 | El mapa público no incluye descripción, teléfono, referencia, identificadores internos, evidencias ni institución | 200 sin esos campos | 200 | Sí |
| P-02 | Una consulta de seguimiento con referencia y código ajenos no revela si el incidente existe | 404 o 400 sin datos | 404 | Sí |

**Respuesta pública del mapa (P-01).** Los únicos campos devueltos son: `antiguedadHoras`, `categoria`, `distrito`, `elementos`, `estado`, `filtros`, `generadoEn`, `id`, `lat`, `lon`, `nombre`, `ocurridoEn`, `periodo`, `reservados` y `ubicacion`. No hay descripción, teléfono, referencia, evidencias ni institución.

**Los 404 de los casos O-02 a O-07, C-02 y C-05 son deliberados:** ocultan la existencia del recurso (no se distingue «no existe» de «no es tuyo»).

## Corrección hecha durante la ejecución

La primera expectativa de `POST /incidentes` suponía que cualquier sesión institucional podía reportar. La API las rechaza con 403 y la especificación lo define así (quien atiende no reporta). Se verificó contra `openapi.yaml` y el código antes de cambiar la **expectativa**; el comportamiento del producto no se modificó. Se anota aquí para que la matriz no parezca ajustada a conveniencia.

## Limitaciones

- **No es una revisión de seguridad independiente.** Es una verificación del contrato de autorización por quien construyó el sistema.
- **Nivel 1 por rol, con identificadores ficticios y cuerpo vacío.** «Permitido» significa «no 401/403». No prueba que la operación funcione con datos reales; eso lo cubren las pruebas de integración de cada módulo.
- **Un solo actor por rol** y una sola ejecución. No se comparan operadores de distintas sedes dentro del nivel 1; ese ángulo lo cubren los casos O-02 a O-07 y `integracion/alcance.test.ts`.
- **Cobertura por objeto acotada:** 14 casos. El resto de la protección por objeto (alcance por sede, categoría y cobertura; lecturas sanitarias; evidencias; seguimiento; contacto; publicación) se apoya en las pruebas Jest de los módulos, listadas en la [matriz EQ](matriz-eq.md).
- **Fuera de la suite Jest:** el script se ejecuta a mano contra la API compilada y la copia de la base; no corre en la integración continua. Los resultados se conservan en `matriz-permisos/`.
- **Entorno:** HTTP local, cookie `ayni_inst` (la variante `__Host-` solo existe con HTTPS); los límites por IP no se ejercitan (se simulan IP distintas).
- **No cubre:** fuerza bruta, inyección, cabeceras de seguridad ni la configuración de Render.

## Cómo repetirla

Con la API de carga levantada (`bash apps/api/carga/iniciar-api.sh`) y la copia preparada (`node carga/preparar-medicion-bd.mjs`, desde `apps/api`):

`cd apps/api && node carga/matriz-permisos.mjs ../../docs/validacion/matriz-permisos`

El script imprime las desviaciones, si las hay, y vuelve a escribir `resultados.json` y `detalle.md`.
