# Design

## Context

`/` la dibuja `Portada.tsx` dentro de `MarcoApp` (cabecera y pie públicos en `Estructura.tsx`), con estilos en `diseno/referencia-publica.css` y `adaptacion-publica.css`. La CSP (`vercel.json`) prohíbe estilos en línea, recursos externos y scripts de terceros; `estatico.test.ts` prohíbe URLs absolutas en `src/`. El correo existe como `CorreoPort` de Identidad (Gmail API en producción). El destino de la API en `vercel.json` sigue siendo un marcador: no hay despliegue.

## Goals / Non-Goals

**Goals:** reproducir el mockup en escritorio y adaptarlo hasta 320 px; contacto funcional sin base de datos nueva.

**Non-Goals:** rediseñar acceso, panel o móvil; analítica; captcha de terceros; publicar la APK; desplegar.

## Decisions

1. **Recursos**: se usan los diez recortes WebP entregados (`01-hero-app-y-panel` a `10-paisaje-decorativo`) en `apps/web/public/portada/`; el 04/12/2026 se sustituyeron por versiones en alta resolución (originales en `branding/portada-hd/`), con el paisaje del hero como capa aparte (`00-fondo-hero`). Los recortes anteriores se guardan en `branding/portada-originales/`. Iconos de botones, flechas y curva se hacen con SVG/CSS; el logo claro se deriva de `logo.svg`.
2. **Estilos**: nuevo `diseno/portada.css` acotado a `.welcome-page`, con colores del mockup como roles en `colores.ts` y sus pares de contraste. Se retiran las reglas públicas que queden sin uso. Fuentes: DM Sans y Manrope locales.
3. **Textos** en la web (no en `/publico/contenido`): es lo elegido y evita que la portada dependa del arranque lento de Render. Reemplazos del ajuste mínimo:

   | Mockup | Portada |
   |---|---|
   | «para una atención coordinada y oportuna» | «para facilitar una atención coordinada» |
   | «Tu reporte llega de inmediato a los operadores.» | «Tu reporte se dirige según tu distrito y el tipo de incidente.» |
   | «Trabajo conjunto con PNP, Bomberos, SAMU y otros.» | «Pensada para coordinar con PNP, Bomberos, SAMU y Serenazgo.» |
   | «Las entidades de emergencia se movilizan y atienden el incidente.» | «El operador registra la atención y el cierre; tú sigues el estado.» |

   El resto queda literal. Las pantallas dibujadas en las imágenes se tratan como ilustración, con texto alternativo que no las presenta como datos reales.
4. **APK**: variable `VITE_APK_URL`, valor previsto `https://github.com/julianvega27-ctrl/AyniSafe-App/releases/latest/download/aynisafe.apk`. Una variable evita URL absoluta en el código y un enlace roto antes del primer release (consultar GitHub desde el navegador lo bloquea la CSP). Solo se admite `https:`. Las insignias de tiendas se sustituyen por una indicación «APK para Android · GitHub Releases».
5. **Contacto en Consultas**: ruta, caso de uso y puerto `AvisoContactoPort` propios; la composición lo conecta con el correo expuesto por la fachada de Identidad, respetando los límites arquitectónicos. Envío síncrono, sin cola ni tabla, para no persistir datos; se descarta reutilizar la cola de envíos de Identidad porque guarda en BD.
6. **Límites** en memoria por instancia (patrón de `LimitadorTerritorial`, IP derivada con HMAC) y tope global diario para proteger la cuota de Gmail compartida con la recuperación de contraseña.
7. **Destino** en `CONTACTO_DESTINO` (en `.env`, no versionado). El correo visible en la portada es el institucional del responsable, autorizado el 04/12/2026; el `mailto:` va en el código. El remitente es la cuenta del sistema y el correo del visitante va en el cuerpo (`MensajeCorreo` no tiene respuesta-a).
8. **Documentos legales**: `contenido-publico.json` versión 7 añade `terminos` (misma forma que `privacidad`) y, en privacidad, responsable, cuentas del panel, formulario, terceros, derechos (Ley 29733) y cambios; se actualizan push y correo. `/privacidad` y `/terminos` reutilizan `GET /publico/contenido`. La app móvil ignora `terminos`.
9. **Marco público**: la cabecera y el pie nuevos se aplican a `/`, `/privacidad` y `/terminos`; el resto de rutas no cambia.

## Risks / Trade-offs

- Los textos legales son un borrador basado en el comportamiento del sistema, sin revisión jurídica → los revisa el responsable antes de publicar.
- Textos literales como «reportes verificados» o «en tiempo real» exceden lo que PRODUCT.md permite prometer → decisión del responsable; se registra en DESIGN.md y PRODUCT.md.
- Los números 105/106/116 se escriben en la web, fuera de los contactos verificados → excepción acordada; anotar en PRODUCT.md.
- Se pierden el alcance del piloto y el aviso de participación no confirmada de la portada → siguen en el contenido público de la app.
- La APK firmada con claves de depuración (`build.gradle.kts`) no permite actualizar entre equipos, y sin `API_BASE_URL` público no funciona → condiciones previas a publicar el release, fuera de este cambio.
- Formulario público abusable → límites, campo trampa, tope diario; el reinicio de la instancia reinicia los contadores.
- Repositorio público: correo y teléfono quedan indexables → autorizado por el responsable.

## Migration Plan

Sin migraciones. Configurar `CONTACTO_DESTINO` y, tras publicar el release, `VITE_APK_URL`. Reversión: revertir el cambio.
