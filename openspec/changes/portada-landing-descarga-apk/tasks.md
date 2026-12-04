# Tasks

## 1. Acuerdos y recursos

- [x] 1.1 Registrar en `DESIGN.md` la portada según mockup (composición, colores, textos corregidos, excepción a la réplica) y guardar el mockup en `docs/05-diseno-ui/`; verificar que no altera panel, acceso ni móvil
- [x] 1.2 Comprobar las imágenes en `apps/web/public/portada/` según design.md, optimizarlas y registrar su procedencia; verificar nombres, transparencia y peso

## 2. API de contacto

- [x] 2.1 Implementar validación, caso de uso, puerto y límites en Consultas; verificar con pruebas unitarias (campos, saltos de línea, campo trampa, 3/h, 50/día)
- [x] 2.2 Exponer `POST /publico/contacto`, conectar el correo en la composición y leer `CONTACTO_DESTINO`; verificar integración (202, 422, 429, 503, registros sin datos) y límites arquitectónicos
- [x] 2.3 Actualizar `openapi.yaml`, `.env.example` y README de la API; verificar `npm run contrato:validar`
- [x] 2.4 Añadir la sección de privacidad del formulario y subir el contenido a versión 7; verificar las pruebas de contenido

## 3. Portada web

- [x] 3.1 Crear cabecera, pie, tokens y `diseno/portada.css`; verificar pruebas de contraste y que acceso y panel no cambian
- [x] 3.2 Reescribir `Portada.tsx` con hero, beneficios, pasos, sección del panel y aviso de emergencia; retirar secciones antiguas; verificar pruebas nuevas en `portada.test.tsx` (orden, textos corregidos, sin llamadas a la API, sesión)
- [x] 3.3 Implementar la descarga con `VITE_APK_URL`; verificar pruebas con y sin enlace y documentarlo en el README de la web
- [x] 3.4 Implementar el formulario y los datos de contacto; verificar pruebas de éxito, 422, 429, fallo y campo trampa
- [x] 3.5 Crear `/privacidad` y `/terminos` con su contenido (versión 7) y los enlaces del pie; verificar pruebas de validación, carga, error y reintento
- [x] 3.6 Actualizar `a11y`, `estatico` y `e2e/publica-visual.mjs`; verificar `npm run lint`, `typecheck`, `test`, `build` y `verificar:dist` (este último con el destino pendiente documentado)

## 4. Documentación e integración

- [x] 4.1 Actualizar `PRODUCT.md` (excepciones acordadas) y `guia-ui.md` (portada y `/privacidad`); verificar coherencia con las specs
- [x] 4.2 Verificar renderizado a 1440, 768, 360 y 320 px, teclado y texto al 200 %, comparando con el mockup; anotar evidencia y diferencias en `docs/validacion/`
- [x] 4.3 Probar en local el formulario con `EMAIL_ADAPTER=archivo`; verificar el correo generado en `.correos-dev/`

## Workflow follow-up

- Publicar la APK (con `API_BASE_URL` público y firma propia) en GitHub Releases como `aynisafe.apk` y configurar `VITE_APK_URL`.
- Probar el envío real por correo cuando la API esté desplegada.
- Al sincronizar specs, actualizar el Purpose de `web/portada-publica`.
