# Proposal

## Why

Un ciudadano que reporta está en la calle, con prisa y a veces con mala señal. Elegir una de las 16 categorías y escribir una descripción ordenada le cuesta tiempo. El responsable decidió el 07/12/2026 sumar un **asistente de redacción**: el ciudadano cuenta lo que pasa con sus palabras y recibe una sugerencia de categoría y descripción que revisa antes de enviar. Se descartó un chat porque una conversación libre es lenta en esa situación y podría prometer el despacho de ayuda, algo que AyniSafe tiene prohibido.

## What Changes

- **Recuadro «Cuéntanos qué pasa con tus palabras»** sobre el formulario de reporte de la app, solo para ciudadanos con cuenta. Se escribe o se dicta con el micrófono del teclado del sistema, sin paquetes nuevos de voz.
- **«Ordenar mi reporte»** envía solo ese texto a la API. La API responde con una sugerencia: una categoría activa del catálogo y una descripción de 5 a 1000 caracteres.
- **Tarjeta «Sugerencia: revísala antes de enviar»** con la acción «Aplicar», que rellena la categoría y la descripción existentes. Nunca se envía sola. La categoría sigue siendo una propuesta que después confirma o corrige el operador (RF11).
- **Caso grave.** Si el texto describe un posible peligro inmediato, se destacan los contactos de emergencia **verificados del catálogo** con su botón «Llamar» y el aviso de que AyniSafe no despacha ayuda. Si no hay contactos aprobados, se muestra el aviso vigente sin números. Decisión del 08/12/2026 que resuelve el conflicto con el documento 09: no se muestran 105 ni 116 fijos en la app.
- **El asistente nunca bloquea.** Si falla, tarda, responde algo inválido o no hay red, el formulario funciona igual.
- **Endpoint nuevo `POST /incidentes/sugerencia`** en el módulo `reportes` con el caso de uso `SugerirReporte`, el puerto `AsistenteReportePort`, un adaptador del proveedor y un adaptador falso para Jest. Tendrá validación de la salida contra un esquema, espera máxima de 8 s, límite por cuenta y 503 si no hay clave configurada.
- **Privacidad.** Solo se envía el texto libre. La clave vive en la API. Ni la API ni sus logs guardan el texto.
- **Medición.** El envío guarda, cuando se aplicó, la categoría que sugirió la IA. Así se mide la precisión frente a la categoría vigente tras la revisión del operador. Se conserva como la categoría del incidente (documento 11 §7).
- **ADR-012: proveedor de IA.** Se propone Gemini en plan gratuito, pero **no cumple la decisión 2 del responsable**. Sus términos vigentes (en vigor desde el 23/03/2026) dicen que en los servicios no pagados Google usa el contenido para mejorar sus productos, que personas revisoras pueden leerlo y que no se envíe información personal. El ADR presenta cuatro opciones. **El 08/12/2026 el responsable eligió la opción D**: Gemini gratuito, solo con datos ficticios. La clave de Google AI Studio se usa únicamente en el entorno local, con el conjunto de evaluación y en la demostración. El despliegue público queda sin clave, con el asistente desactivado. Una salvaguarda de configuración lo garantiza.
- **Documentación.** Cambian el documento 11 (texto enviado a un tercero y conservación de la categoría sugerida), el doc 03 (RF62), el doc 02 (HU31), el doc 07 (ADR-012) y el doc 08 (EQ-22, precisión de la sugerencia). También `PRODUCT.md`, la matriz de `docs/criterios-entrega-sprint-2.md` y el texto de privacidad.

## Capabilities

### New Capabilities

- `reportes/asistente-redaccion`: cubre la sugerencia de categoría y descripción a partir de un texto libre. Incluye quién la pide, qué se envía al proveedor, la validación de la salida, los límites, los errores, la ausencia de texto en logs y en la base, y la indicación de posible peligro inmediato.

### Modified Capabilities

- `movil/reporte-incidente`: el formulario incorpora el recuadro del asistente sobre la categoría (solo con cuenta), la tarjeta de sugerencia con «Aplicar» y los contactos verificados en el caso grave. El formulario sigue funcionando sin el asistente.
- `reportes/registro-incidentes`: el envío admite el campo opcional `categoriaSugerida`, solo con cuenta, validado contra el catálogo. La API no lo devuelve al operador, al ciudadano ni al público.
- `plataforma/conservacion-datos`: la categoría sugerida sigue el plazo y la eliminación del expediente.

## Impact

- **API:** módulo `reportes`, con caso de uso, puerto, dos adaptadores, ruta y nuevo tipo en el limitador persistente. También cambian `dominio/envio.ts` (campo nuevo), una migración Prisma (columna `categoria_sugerida` en `envios_incidente`), `config/entorno.ts` (clave, modelo y tiempo), `openapi.yaml`, las pruebas Jest y de contrato, y un comando CLI de medición agregada.
- **Móvil:** `reporte_pantalla.dart`, `reporte_controlador.dart` y el repositorio de incidentes. La pantalla recibe los contactos de emergencia que ya carga el shell. Se agregan pruebas de widget y del controlador.
- **Dependencias:** ninguna en la app. En la API, como máximo el cliente HTTP del proveedor dentro del adaptador. Se prefiere `fetch` nativo de Node 24.
- **Costo y operación:** USD 0 (opción D de ADR-012). El asistente funciona solo en el entorno local, con datos ficticios, y queda desactivado en el despliegue público de Render. La cuota gratuita no es contractual. Al agotarse, el asistente deja de sugerir y el formulario sigue igual.
- **Fuera de alcance:** el resumen narrativo del administrador, la ayuda al operador, cualquier otro uso de IA, el asistente para invitados y la sugerencia de heridos, atención, prioridad, ubicación o fotos.
