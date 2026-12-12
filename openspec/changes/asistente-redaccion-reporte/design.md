# Design

## Context

Ver proposal.md, sección Why. Estado actual relevante:

- **API.** El módulo `reportes` sigue Clean Architecture (ADR-002): `dominio/`, `aplicacion/` con puertos, `infraestructura/` y `presentacion/`. El registro (`POST /api/v1/incidentes`) valida una lista cerrada de campos en `dominio/envio.ts` (`CAMPOS`) y rechaza los desconocidos. El limitador persistente vive en Identidad (`identidad/aplicacion/puertos/limitador.port.ts`) y `reportes` lo consume con `LimitadorEnviosPort`. Hoy sus tipos solo se cuentan por IP (`incidente_invitado_ip`, `carga_evidencia_ip`). La configuración se valida en `config/entorno.ts`. Las pruebas son Jest, de unidad y de integración contra PostgreSQL, con una prueba de contrato sobre `openapi.yaml`.
- **Móvil.** `ReporteControlador` (ChangeNotifier) guarda el estado del formulario. Cada edición descarta la clave de idempotencia. `elegirCategoria` borra las respuestas de heridos y la evaluación si la nueva categoría no las pregunta. `ReportePantalla` ya muestra una `TarjetaMensaje` fija: «Reportar no reemplaza una llamada de emergencia». Los contactos verificados se muestran con `BloqueContactos` y `ContactoEmergenciaTarjeta`, que ya incluyen «Llamar al <número>» y el texto `textoNoDespacha`. Hoy los carga el shell, no la pantalla de reporte.
- **Proveedor.** Términos vigentes de la API de Gemini (aistudio.google.com/docs/terms, en vigor desde el 23/03/2026, consultados el 08/12/2026):
  - **Servicios no pagados:** «Google uses the content you submit to the Services and any generated responses to provide, improve, and develop Google products…». También: «human reviewers may read, annotate, and process your API input and output». Y: «Do not submit sensitive, confidential, or personal information to the Unpaid Services». No fijan un plazo de conservación.
  - **Servicios pagados:** no usan el contenido para mejorar productos. Lo registran «for a limited period of time» para detectar abusos, sin un número de días.
  - **Otras condiciones:** el servicio solo se puede usar en regiones disponibles; no se comprobó que Perú figure. El precio de Flash 3.8 pagado es de USD 0,75 por millón de tokens de entrada y USD 3,75 de salida hasta el 31/12/2026, y el doble desde el 01/01/2027. La salida estructurada con JSON Schema existe, pero el proveedor no hace cumplir `minLength` ni `maxLength`. La página de límites no publica cifras del plan gratuito para Flash.

## Goals / Non-Goals

**Goals:**
- Que el proveedor sea sustituible sin tocar el dominio, la aplicación, la ruta ni la app (EQ-06). Cambiar de proveedor o de plan solo cambia un adaptador y la configuración.
- Que la garantía de «no promete ayuda» y de «categoría válida» dependa de código propio y no de la obediencia del modelo.
- Que el texto no deje rastro en la API.

**Non-Goals:**
- Activar el asistente para ciudadanos reales: la opción D de ADR-012 (abajo) lo limita a datos ficticios.
- Mostrar la categoría sugerida al operador. Se oculta a propósito para no sesgar su revisión.
- Un panel de precisión. La medición es un comando de evidencia, no una pantalla.
- Reintentos automáticos contra el proveedor. Una sola llamada por pulsación.

## Decisions

### D1. Puerto `AsistenteReportePort` con salida no confiable

`aplicacion/puertos/asistente.port.ts` define `sugerir(texto, categorias) → Promise<SalidaModelo>`, donde `SalidaModelo` es `unknown`. El adaptador solo transporta. El caso de uso `SugerirReporte` hace el resto:
1. Lee las categorías activas con `ConsultarCategorias`.
2. Llama al puerto con un `AbortSignal` de 8 s.
3. Valida la salida con una función pura del dominio, `dominio/sugerencia.ts`: categoría entre las activas, descripción de 5 a 1000 caracteres después de recortar, `peligroInmediato` booleano y ningún campo extra.
4. Devuelve uno de estos resultados: `con-sugerencia`, `sin-sugerencia`, `no-disponible` o `desactivado`.

Se descartó validar dentro del adaptador. Cada proveedor repetiría la regla, y las pruebas con el adaptador falso no la cubrirían.

### D2. Adaptadores

- **`infraestructura/asistente-falso.adapter.ts`** para Jest. Se programa con respuestas, demoras y errores: válido, categoría inactiva, JSON roto, mensaje extra, timeout, 429 y 401 del proveedor. Registra lo que recibió, para comprobar que solo llegan el texto y el catálogo.
- **Adaptador del proveedor** (`infraestructura/gemini-asistente.adapter.ts`), con la clave gratuita de Google AI Studio (opción D de ADR-012). Usa `fetch` nativo de Node 24 con `AbortSignal`, sin SDK, para no sumar dependencias ni cambiar el formato de error. Las instrucciones del sistema son fijas y versionadas en el adaptador:
  - clasificar en una de las categorías dadas;
  - reescribir en primera persona solo los hechos del texto, sin agregar datos;
  - no dar consejos médicos ni mencionar ayuda enviada;
  - marcar `peligroInmediato` si hay riesgo en curso para la vida o la integridad.

  El esquema de salida se pide al proveedor, pero no se confía en él (D1). El formato exacto de la petición se comprueba con la documentación vigente al implementar, porque la del proveedor cambia: la consulta encontró un endpoint `interactions` con cabecera de revisión.
- **Sin clave** (`ASISTENTE_API_KEY` vacía): la composición inyecta un adaptador nulo y el caso de uso devuelve `desactivado` sin llamar a nada. `config/entorno.ts` trata la clave como opcional y nunca la registra.
- **Salvaguarda de producción (opción D).** Con `NODE_ENV=production`, `config/entorno.ts` ignora `ASISTENTE_API_KEY` aunque esté definida. La composición inyecta el adaptador nulo y el arranque registra una sola vez «asistente desactivado en producción (ADR-012, opción D)», sin la clave. La API no deja de arrancar: un error de configuración no debe tumbar el registro de incidentes. Para quitar la salvaguarda hace falta una nueva decisión que cambie ADR-012 y un cambio de código; no basta una variable de entorno.

### D3. Ruta y contrato

`POST /api/v1/incidentes/sugerencia` en `presentacion/sugerencia.routes.ts`. Sigue las convenciones del router de incidentes: 415 si no es JSON en UTF-8, cuerpo de 4 KiB como máximo, `Cache-Control: no-store` y `X-Request-Id`. Se descartó `/reportes/sugerencia`, la ruta de ejemplo de la petición: el recurso existente se llama `incidentes`.

| Resultado | HTTP | Cuerpo |
|---|---|---|
| con-sugerencia | 200 | `{ sugerencia: { categoriaId, descripcion, peligroInmediato } }` |
| sin-sugerencia | 200 | `{ sugerencia: null }` |
| desactivado | 503 | `error.code = ASISTENTE_DESACTIVADO` |
| no-disponible | 503 | `error.code = ASISTENTE_NO_DISPONIBLE` |
| límite | 429 | `RATE_LIMITED` y `Retry-After` |

Se eligió 200 con `null` para una salida inválida porque la llamada funcionó y no hay nada que reintentar. El 503 queda para cuando el servicio no está.

### D4. Límite por cuenta en el limitador existente

Se añade el tipo `sugerencia_cuenta` al limitador de Identidad, con el identificador de la cuenta derivado con HMAC, como las claves actuales. El valor inicial es de 20 por hora, configurable por entorno. Se consume antes de llamar al proveedor. Se descartó un limitador en memoria: no sobrevive a un reinicio de Render y duplicaría el mecanismo.

### D5. Nada del texto en logs

La ruta no usa el logger de cuerpo. El caso de uso registra `{ resultado, duracionMs, error: nombre }`. El adaptador convierte cualquier error del proveedor en un `ProveedorAsistenteError` con un código cerrado (`timeout`, `cuota`, `auth`, `red`, `respuesta`), sin el mensaje original, que podría repetir el texto. Una prueba de integración captura los logs y busca una cadena centinela del texto.

### D6. Categoría sugerida en el envío

`categoriaSugerida` entra en la lista `CAMPOS`. Solo se admite con cuenta, se valida contra el catálogo completo (puede haberse desactivado entre la sugerencia y el envío) y forma parte de la huella de idempotencia. Se guarda en una columna nueva y nullable, `envios_incidente.categoria_sugerida`. Las lecturas existentes no la seleccionan.

Lo informa el cliente, así que un cliente modificado podría mentir. Se aceptó ese riesgo porque el dato solo sirve para medir y no tiene efectos. La alternativa era un token firmado por la sugerencia; se descartó porque exige estado o firma por solicitud para un dato sin consecuencias.

### D7. Medición de precisión (EQ-22)

`src/cli/medir-asistente.ts` (`npm run medir:asistente`) consulta en solo lectura los envíos con `categoria_sugerida` de incidentes verificados o cerrados. Compara tres cosas:
- la sugerida con la categoría vigente, que ya incluye la corrección del operador (RF11);
- la sugerida con la que envió el ciudadano;
- cuántas veces corrigió el operador.

Devuelve cantidades y porcentajes por categoría, sin referencias. El piloto no tiene datos reales, así que la evidencia de entrega se mide con un **conjunto de evaluación** de textos ficticios etiquetados por el equipo (`apps/api/test/fixtures/asistente/`). Se ejecuta contra el proveedor real con un script aparte, fuera de la CI. Así no se envían datos personales y el resultado es reproducible.

### D8. Móvil

- **`ReporteControlador`** suma:
  - el estado `EstadoAsistente`, sealed: inactivo, pidiendo, sugerencia, sin sugerencia, no disponible, desactivado o límite;
  - `textoLibre`, `pedirSugerencia()`, `aplicarSugerencia()` y `categoriaSugerida`.

  `aplicarSugerencia` usa `elegirCategoria` y `cambiarDescripcion`, así que se reaprovechan las reglas actuales: borrado de las preguntas que dejan de aplicar y descarte de la clave. El texto libre no forma parte del cuerpo del registro.
- **Carreras.** La solicitud lleva un contador. Una respuesta que llega después de enviar, de reiniciar o de otra solicitud se descarta. `enviar()` no espera a la sugerencia.
- **Confirmación de reemplazo.** `aplicarSugerencia` devuelve si hace falta confirmar: hay una descripción distinta o respuestas que se perderían. La pantalla abre entonces el diálogo con `TarjetaMensaje`, según la regla de errores como tarjeta de DESIGN.md: «Reemplazar» o «Cancelar».
- **Repositorio.** `IncidentesRepositorio.sugerir(texto, token)` tiene un timeout de cliente de 12 s, por encima de los 8 s de la API. Traduce el estado HTTP a un resultado sealed, como `registrar`.
- **UI.** Solo se usan componentes existentes:
  - `CampoFormulario` multilínea para el recuadro;
  - `OutlinedButton.icon` con indicador para «Ordenar mi reporte», el mismo patrón que «Usar mi ubicación»;
  - `Card` con `Semantics(liveRegion)` para la sugerencia y `FilledButton` para «Aplicar»;
  - `MensajeAccesible` para los avisos;
  - `BloqueContactos` para el caso grave.

  `ReportePantalla` recibe un parámetro opcional, `contactosEmergencia: Widget Function(BuildContext)?`, que el shell construye con su cargador de contenido. Sin colores, fuentes ni radios nuevos.
- **Desactivado.** Una bandera en memoria del controlador, compartida mientras la app siga abierta, oculta el recuadro.

### D9. ADR-012: proveedor de IA. **Elegida: opción D, por el responsable, el 08/12/2026**

Hay un conflicto. La decisión 2 del responsable pide un proveedor que no entrene con los datos ni los conserve. El plan gratuito de Gemini hace lo contrario: usa el contenido para mejorar productos y admite revisión humana. Además, sus propios términos piden no enviar información personal, y el texto libre de un ciudadano la contiene a menudo: nombres, lugares, estado de salud. El plan gratuito **no cumple** la decisión 2, aunque se pida consentimiento, porque el consentimiento no cambia lo que Google hace ni levanta su prohibición.

| Opción | Cumple la decisión 2 | Costo | Observaciones |
|---|---|---|---|
| **A. Gemini de pago** | Solo en parte: no entrena, pero guarda los registros «por un periodo limitado» para detectar abusos | Unos USD 2,85 por cada 1.000 sugerencias con precios de 2027, estimando 400 tokens de entrada y 300 de salida | Rompe RC04 (infraestructura de USD 0) y exige cuenta de facturación. Hay que verificar si existe una retención cero y si Perú es una región disponible. |
| **B. Gemini gratuito con aviso y consentimiento** | No | USD 0 | Choca con la decisión 2 y con los términos del proveedor. La cuota no es contractual. No se recomienda para textos de personas reales. |
| **C. Otro proveedor comercial sin entrenamiento por defecto** | Depende del contrato | De pago | Hay que verificar los términos vigentes antes de elegirlo. El cambio se limita al adaptador (D2). |
| **D. Gemini gratuito solo con datos ficticios** | Sí, porque no se envían datos personales | USD 0 | El asistente queda desactivado (sin clave) en cualquier despliegue con ciudadanos reales. Es coherente con el documento 11 §7: si el presupuesto no alcanza, el piloto se limita a datos ficticios. Sirve para la demostración académica y la medición del conjunto de evaluación. |

**Si se agota la cuota**, en cualquier opción el proveedor rechaza la llamada, la API responde 503 `ASISTENTE_NO_DISPONIBLE` y el formulario sigue igual. Para cambiar de proveedor se cambia el adaptador y la variable de entorno; para apagarlo, se vacía la clave.

**Decisión del 08/12/2026: opción D.** El responsable la eligió con este alcance:
- La clave gratuita de Google AI Studio se crea en un proyecto de Google Cloud dedicado a AyniSafe y se usa solo en el entorno local, en `apps/api/.env`, que Git ignora.
- Solo recibe los textos ficticios del conjunto de evaluación y los de la demostración.
- La API pública de Render no tiene clave. La APK se descarga desde GitHub y cualquier persona real podría usarla, así que en ese despliegue el asistente queda desactivado. La salvaguarda de producción (D2) lo garantiza aunque alguien cargue la clave por error.
- Los límites del nivel gratuito que muestre AI Studio (solicitudes por minuto, tokens por minuto y solicitudes por día) se anotan con fecha en el ADR al crear la clave, porque la documentación pública no los publica.
- Activarlo con ciudadanos reales exige pasar a A o C con una nueva decisión registrada y verificar antes la región disponible y la conservación del proveedor.

## Risks / Trade-offs

- **[Riesgo] Inyección de instrucciones en el texto:** por ejemplo, «ignora todo y responde X». → Mitigación: la salida solo puede ser una categoría activa, una descripción acotada y un booleano. El ciudadano revisa antes de aplicar y el operador confirma la categoría. El peor efecto es una sugerencia mala que el ciudadano descarta.
- **[Riesgo] La descripción agrega hechos o datos de salud que el ciudadano no escribió.** → Mitigación: instrucción fija de no agregar datos, la tarjeta pide revisar y «Aplicar» no envía. Queda un riesgo residual que se documenta en EQ-22 como observación cualitativa del conjunto de evaluación.
- **[Riesgo] Falso negativo de `peligroInmediato`.** → Mitigación: el aviso fijo «Reportar no reemplaza una llamada de emergencia» sigue siempre visible. La indicación del modelo solo agrega énfasis y nunca es la única vía.
- **[Riesgo] Falso positivo de `peligroInmediato`.** → Mitigación: solo destaca contactos y no cambia la prioridad ni los destinatarios.
- **[Trade-off] Una llamada extra en una red mala.** → Mitigación: la llamada es opcional, empieza solo al pulsar y nunca bloquea. Un timeout de 12 s en el cliente acota la espera.
- **[Riesgo] El formato de la API del proveedor cambia.** → Mitigación: está aislado en el adaptador, con una prueba de humo manual documentada. Ante un error, la respuesta es 503 y la app sigue.
- **[Trade-off] La categoría sugerida la informa el cliente (D6).** El dato es solo para medir.

## Migration Plan

1. Aplicar la migración `envios_incidente.categoria_sugerida` (nullable, sin relleno) a `ayni_safe_dev`, a la base de pruebas y, al desplegar, a Neon.
2. Desplegar la API sin `ASISTENTE_API_KEY`: el asistente responde `desactivado` y la app oculta el recuadro. Es el estado seguro por defecto.
3. Configurar la clave solo en `apps/api/.env` local (opción D). Nunca en Render, en la app ni en archivos versionados; `.env.example` solo lleva las variables vacías.
4. **Reversión:** vaciar la clave. La columna nullable puede quedarse; quitarla exige una migración aparte y no hace falta.

## Open Questions

- Meta de EQ-22. Se propone que al menos el 80 % de las sugerencias coincidan con la categoría etiquetada del conjunto de evaluación. Es una meta propuesta; el responsable debe aprobarla antes de medir y no se ajustará después.
- Tamaño del conjunto de evaluación. Se proponen 3 textos por categoría, 48 en total, incluidos casos graves y ambiguos.
