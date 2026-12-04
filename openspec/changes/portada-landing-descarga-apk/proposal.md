# Proposal

## Why

La portada web actual (`/`) es una réplica sobria que no presenta bien el producto ni ofrece cómo obtener la app. El responsable aportó el 04/12/2026 un mockup de página de inicio que debe reproducirse; la app todavía no está en Google Play ni en App Store, así que la descarga será una APK publicada en GitHub Releases.

## What Changes

- **BREAKING** La portada `/` se sustituye por la composición del mockup: cabecera con navegación (Inicio, Cómo funciona, Beneficios, Panel Operador, Contacto, Descargar app), hero, «¿Por qué usar AyniSafe?», «¿Cómo funciona?» en tres pasos, «Panel web para operadores», «Contáctanos» y pie.
- Textos literales del mockup, escritos en la web. Excepción acordada («ajuste mínimo»): se corrigen las frases de despacho y de convenio y se añade «AyniSafe no reemplaza al 105, 106 ni 116. En una emergencia, llama».
- **BREAKING** Se retiran de la portada la franja de emergencia, «Estado de la plataforma», «Alcance del piloto» y «Desarrolladores»; la portada deja de leer `GET /publico/contenido`.
- Descarga de la APK desde GitHub Releases con enlace configurable; sin enlace configurado se declara «Aún no disponible». No se muestran insignias de Google Play ni App Store.
- Formulario de contacto con un endpoint público nuevo que envía un correo, con límites de abuso y sin guardar el mensaje.
- Datos de contacto visibles: correo institucional del responsable, +51 989 755 849 y Ayacucho, Perú. Sin iconos de redes sociales (no hay cuentas).
- Páginas públicas `/privacidad` y `/terminos` desde el contenido público (versión 7): privacidad revisada y ampliada, y términos y condiciones nuevos (pedido del responsable el 04/12/2026).
- Recursos gráficos entregados por el responsable en `apps/web/public/portada/`.

Fuera de alcance: publicar el release o la APK, firmar la APK con clave propia, desplegar web o API, tiendas de apps y cambios en la app móvil o el panel.

## Capabilities

### New Capabilities
- `consultas/contacto-publico`: recepción pública de mensajes de contacto y su envío por correo, con validación, límites y privacidad.

### Modified Capabilities
- `web/portada-publica`: nueva composición, textos propios, descarga de APK, formulario, privacidad y retiro de las secciones anteriores.
- `plataforma/fidelidad-visual`: la portada deja de reproducir la referencia del origen y sigue el mockup aprobado.

## Impact

- Web: `Portada.tsx`, `App.tsx`, `Estructura.tsx` (cabecera y pie públicos), `api/cliente.ts`, estilos y tokens, pruebas (`portada`, `a11y`, `diseno`, `estatico`) y `e2e/publica-visual.mjs`.
- API: módulo Consultas (endpoint nuevo), composición con el puerto de correo de Identidad, `config/entorno.ts`, `openapi.yaml`, `contenido-publico.json` (versión 7) y su validador (sección `terminos`), pruebas.
- Configuración: `VITE_APK_URL` (web) y `CONTACTO_DESTINO` (API). Sin migraciones ni dependencias nuevas.
- Documentación: `DESIGN.md`, `PRODUCT.md`, `docs/05-diseno-ui/guia-ui.md`.
