# Portada pública según maqueta

> **Aviso (17/12/2026):** las capturas y archivos JSON/SQL de `docs/validacion/portada-landing/` citados abajo se retiraron del árbol de trabajo para aligerar el repositorio. Siguen en el historial de Git (commit `fc180d5` de `main`: `git show fc180d5:docs/validacion/portada-landing/<archivo>`). Los enlaces relativos a esa carpeta ya no resuelven.

Cambio OpenSpec `portada-landing-descarga-apk`. Verificado el 04/12/2026 en la PC de desarrollo (Windows).

| Comprobación | Resultado |
|---|---|
| Web: `lint`, `typecheck`, `test` | Sin errores; 339 pruebas correctas |
| Web: `build` y `verificar:dist` | Correctos |
| API: unidad | 50 suites, 1062 pruebas correctas |
| API: integración `contrato`, `contenido-publico`, `contactos-emergencia` | Correctas (no se ejecutó la integración completa) |
| API: `typecheck`, `test:tipos`, `arquitectura:verificar`, `contrato:validar` | Sin errores |
| Renderizado (`apps/web/e2e/publica-visual.mjs`, Chromium, API interceptada) | 132 comprobaciones: 1440, 768, 360 y 320 px, texto al 200 %, sin desborde horizontal, fuentes locales, axe sin violaciones, teclado del formulario y anclas |
| Formulario en local con `EMAIL_ADAPTER=archivo` y la base de pruebas | 202 y correo escrito en archivo; el registro solo anota el evento |

Muestra de capturas en [portada-landing/capturas/](portada-landing/capturas/).

## Diferencias con la maqueta

- Textos de despacho y convenio corregidos, aviso con 105/106/116 y línea de privacidad bajo el formulario.
- Sin insignias de Google Play ni App Store; la descarga figura «Aún no disponible» hasta configurar `VITE_APK_URL`.
- Sin redes sociales (no hay cuentas). Datos de contacto reales en lugar de los de ejemplo.
- Pie con el lema «Cuidarnos es tarea de todos» y enlaces a términos y privacidad.
- Imágenes en alta resolución del responsable (04/12/2026) en lugar de los recortes de la maqueta; el paisaje del hero es una capa aparte que se funde hacia el texto. Con ellas se repitieron `lint`, 339 pruebas, `build`, `verificar:dist` y las 132 comprobaciones de renderizado (una prueba del panel falló una vez y pasó al repetir la suite).
- Las ondas decorativas se simplificaron a una curva en CSS.

## Pendiente

- Publicar la APK, configurar `VITE_APK_URL` y `CONTACTO_DESTINO`, y probar el envío real tras desplegar.
- Revisión de los textos legales por el responsable (no han pasado revisión jurídica).
- Lector de pantalla y navegadores distintos de Chromium.
- A 320 px con texto al 200 % algunas palabras de los títulos se parten a mitad (sin desborde). Se añadió `hyphens: auto`, pero en el Chromium sin interfaz usado aquí no cambió el corte.


## Vista móvil (04/12/2026)

Ajuste para pantallas de hasta 560 px. Capturas antes y después a 1440, 768 y 561 px: 0 píxeles distintos. A 360 px la cabecera pasa de 237 a 64 px y la página de 4798 a unos 3950 px de alto. Menú probado con toque y teclado (prueba unitaria) y axe sin violaciones con el menú abierto; 132 comprobaciones de renderizado aprobadas. En la suite completa, una prueba del panel («asume el caso…») falla por tiempo en esta PC y pasa al ejecutar su archivo solo. Falta probar en teléfonos reales y con lector de pantalla.
