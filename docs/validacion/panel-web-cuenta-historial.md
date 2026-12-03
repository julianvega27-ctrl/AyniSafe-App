# Panel web: cuenta, perfil e Historial

- **Cambio:** `panel-web-cuenta-historial`.
- **Fecha de inicio:** 02/12/2026.

Este informe registra lo ejecutado. Lo que no figura como ejecutado no está validado.

## Decisiones del responsable (02/12/2026)

| # | Decisión |
|---|---|
| 1 | La verificación de correo aplica solo a cuentas institucionales. |
| 2 | El cambio de correo no revoca otras sesiones. |
| 3 | Las mejoras del Historial son las listadas en la propuesta, sin exportación. |
| 4 | **Adición:** la lista del Historial se desplaza dentro de su propia tarjeta y no alarga la página. |
| 5 | **Adición:** el Historial se clasifica (día, distrito, operador o actor, institución, acción; en organización: día, operador, sede, institución, acción) en lugar de una lista plana de cada cambio. |

## Ejecutado

- Historial (tarea 5.1): `panel.test.tsx` y `a11y.test.tsx` de la web, 29 de 29 pruebas, `tsc` sin errores.
- API (tareas 2 y 3): Jest completo con cobertura el 02/12/2026: 115 suites, 1.816 pruebas; la primera corrida tuvo 5 fallos en 2 suites más 3 en `alcance`, todos por contratos anteriores a este cambio, y ya están corregidos y verificados por archivo (`esquema`, `institucional`, `alcance`: 73 de 73). No repetí la corrida completa tras esas correcciones. Cobertura de la corrida: sentencias 90,08 %, ramas 90,6 %. Se ajustó la guarda `alcance.test.ts` («sin verificación de correo») con una excepción acotada: solo rutas bajo `/institucional/perfil` y solo `usuarios.correo_verificado_en`.
- Web (tareas 4 y 5): `tsc` limpio. Pruebas nuevas: `perfil.test.tsx` y `confirmar-correo.test.tsx` (24) y `acceso-ayudas.test.tsx` (6), todas aprobadas. Se actualizó `panel.test.tsx` (el primer Tab del menú de cuenta cae en «Mi perfil»). Suite completa: 304 de 305 en la última pasada. El fallo cambia entre ejecuciones (`atencion.test.tsx`, `correccion-categoria.test.tsx` y otras de tiempos) y cada archivo pasa solo; ocurre con la API corriendo en paralelo. No es una pasada limpia única.

- Rediseño del perfil (02/12/2026, a pedido del responsable): resumen arriba, una tarjeta por acción con formulario plegable y vencimiento de la sesión visible. Web: `tsc` limpio y suite completa de 308 pruebas aprobadas (24 archivos), esta vez sin la API corriendo en paralelo. No se cambió la API: la sesión de 24 horas absolutas ya se informaba en `expiresAt`.

- Perfil con la composición de la captura elegida por el responsable (02/12/2026): `tsc` limpio, `perfil.test.tsx` (17) aprobada y suite web completa de 308 pruebas aprobadas en la última pasada (en una pasada previa fallaron 3 pruebas de tiempos de otros archivos, que pasaron al repetir). Incluye axe con las tarjetas abiertas.

## No verificado

- Matriz usuario × recurso (tarea 3.5): `carga/matriz-permisos.mjs` se actualizó con `/institucional/perfil` (99 operaciones) pero **no se ejecutó** contra la API real (requiere `iniciar-api.sh` en el puerto 3100). Hasta entonces no se declara la matriz completa para las rutas nuevas.
- Pruebas móviles (Flutter): no se ejecutaron; este cambio no toca la app móvil.
- Cambio de correo con un adaptador de correo real o de archivos: no probado manualmente; solo con el adaptador de pruebas.
- `matriz-eq.md`: sin cambios; este cambio no aportó ninguna medida nueva de calidad.

- Renderizado a 1440 y 390 px, texto al 200 % y teclado (tarea 5.2): pendiente de revisión manual.
