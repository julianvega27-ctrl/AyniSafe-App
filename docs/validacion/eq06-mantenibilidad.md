# Evidencia EQ-06: mantenibilidad (cambio sin afectar otras funciones)

- **Fecha:** 01/12/2026.
- **Escenario:** [doc 08, EQ-06](../01-analisis-del-sistema/08-escenarios-atributos-calidad.md). Se solicita modificar una regla de negocio o sustituir el proveedor de notificaciones.
- **Medida del escenario:** para los dos cambios de prueba, aprobar el 100 % de las pruebas acordadas del módulo afectado, de contrato y de regresión. La sustitución del proveedor no debe exigir cambios en el dominio ni en los clientes móvil y web; toda modificación fuera del módulo responsable debe justificarse.
- **Base de las pruebas:** commit `21f8c13` (`main` tras el PR #31), con solo documentación sin confirmar. Cada cambio se hizo **por separado** sobre esa base y se **revirtió** después, sin dejarlo en el producto. Los dos diffs completos están en esta carpeta.

## Línea base

| Comprobación | Resultado |
|---|---|
| `node scripts/verificar-arquitectura.cjs` | 201 archivos, 0 infracciones estáticas |
| API, suite completa (Jest, BD de prueba) | 111 suites, 1762 pruebas aprobadas |

## Cambio de prueba 1: sustituir el proveedor push (FCM → Expo Push)

[Diff completo](eq06/cambio-1-sustituir-proveedor-push.patch).

**Qué se hizo:** un adaptador alternativo, `expo-push.ts`, que implementa el mismo puerto `ProveedorPush` sobre HTTP (`fetch`, sin dependencias nuevas). Se elige con `PUSH_PROVEEDOR=expo`. Se exportó desde la fachada del módulo y se enlazó en la raíz de composición.

| Archivo | Cambio | Capa |
|---|---|---|
| `alertas/infraestructura/expo-push.ts` | nuevo, 38 líneas | Infraestructura del módulo responsable |
| `alertas/index.ts` | +1 línea (exportar el adaptador) | Fachada del módulo |
| `main.ts` | 2 líneas (elegir proveedor por configuración) | Raíz de composición |
| `test/unidad/proveedor-expo.test.ts` | nuevo, 4 pruebas del contrato del puerto | Pruebas |

Total: 4 archivos, +78 −2.

**Qué no cambió:**
- 0 archivos en `alertas/dominio` y 0 en `alertas/aplicacion`.
- 0 archivos en la web, la app móvil, el OpenAPI y las migraciones.
- 0 dependencias nuevas (`package.json` y `package-lock.json` intactos).

| Comprobación | Resultado |
|---|---|
| `tsc` y `test:tipos` | sin errores |
| Verificador de arquitectura | 202 archivos, **0 infracciones** |
| Contrato del puerto con el adaptador nuevo (4 pruebas) | éxito, índice de token inválido, 503/429/red como transitorios y solo `avisoId` y `tipo` en `data` |
| Regresión completa de la API | **112 suites, 1766 pruebas aprobadas** (1762 existentes sin tocar + 4 nuevas) |

**Justificación de lo modificado fuera del adaptador:** `index.ts` y `main.ts` son la fachada del módulo y la raíz de composición. Elegir el proveedor por configuración exige tocar ahí; no hay lógica de negocio en esas líneas.

## Cambio de prueba 2: modificar una regla (caducidad del push de 24 h a 12 h)

[Diff completo](eq06/cambio-2-modificar-regla-caducidad-push.patch).

**Qué se hizo:** la regla «ningún push se envía pasadas 24 h desde la creación del aviso» (`EDAD_MAXIMA_PUSH_MS`) pasó a 12 h.

| Archivo | Cambio |
|---|---|
| `alertas/dominio/avisos.ts` | la constante: 24 h → 12 h (y su comentario) |
| `alertas/aplicacion/entrega-push.ts` | solo el comentario que citaba «24 h» |
| `test/integracion/push.test.ts` | título y desfase de la prueba de caducidad: 25 h → 13 h |

Total: 3 archivos, +6 −6, todos en el módulo `alertas`.

**Qué no cambió:** 0 archivos fuera de `alertas` (ninguno en Operaciones, Consultas, la web, la app móvil, el OpenAPI ni las migraciones).

| Comprobación | Resultado |
|---|---|
| La prueba detecta la regla | con la prueba ajustada a 13 h y la regla **vieja** (24 h), la prueba **falla** (1 de 4); con la regla nueva, pasa |
| `tsc`, `test:tipos` y verificador de arquitectura | sin errores; 201 archivos, 0 infracciones |
| Regresión completa de la API, primera corrida | 110 de 111 suites; 1761 de 1762 pruebas. Falló una prueba **sin relación**: `argon2id.test.ts` («la verificación ficticia cuesta un tiempo comparable a una real», que mide una razón de tiempos). |
| Esa prueba, sola, 3 corridas seguidas | 9 de 9 aprobadas cada vez |
| Regresión completa de la API, segunda corrida | **111 suites, 1762 pruebas aprobadas** |

El fallo de la primera corrida es una aserción de tiempos sensible a la carga de la laptop (se corrían otras tareas a la vez). Se declara aquí y no se oculta.

## Resultado frente a la medida

| Criterio de la medida | Cambio 1 | Cambio 2 |
|---|---|---|
| El cambio se concentra en el módulo responsable, su adaptador y la configuración | Sí (módulo `alertas` + composición) | Sí (solo `alertas`) |
| Sin cambios en el dominio ni en los clientes móvil y web | Sí (0 y 0) | No aplica: la regla vive en el dominio, que es lo que se pide cambiar |
| Pruebas del módulo afectado, de contrato y de regresión aprobadas | Sí (1766/1766) | Sí (1762/1762, tras repetir una prueba ajena de tiempos) |
| Módulos no relacionados conservan su comportamiento | Sí: sus pruebas no cambiaron y pasan | Sí |

## Límites

- Los dos cambios son **de prueba**: se revirtieron y no forman parte del producto. El adaptador de Expo se probó con un doble de `fetch`; **no se validó contra el servicio real de Expo**, y el push con FCM real sigue sin validarse (cambio 13 aplazado).
- Las pruebas de **web y de la app móvil** no se volvieron a ejecutar para estos cambios, porque no se modificó ningún archivo de esas aplicaciones.
- No se hizo lo que el plan lista como complemento de EQ-06: una regla de **tablas ajenas** en `arquitectura:verificar`, reemplazar `PrismaPublicacionAdapter` por un puerto en la fachada de Operaciones y vigilar la concentración de `composicion.ts`. Quedan pendientes y no se presentan como hechos.
- La medición es de un solo equipo (laptop del responsable), con la BD local de prueba.
