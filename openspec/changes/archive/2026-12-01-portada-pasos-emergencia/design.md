# Design

## Context

- **Fuente del contenido.** El contenido público sale de `contenido-publico.json` (versión 5), que el dominio de Consultas valida al arrancar y en pruebas.
  - Los contactos no están en el JSON: la API los compone desde los contactos activos que gestiona el administrador.
  - Cada contacto llega con `institucion` (texto para mostrar), `nombre`, `numero`, `cobertura`, `distritoId` (`null` = todo el piloto), `fuente` y `verificadoAt`.
- **Esquema.** El OpenAPI declara `ContenidoPublico` con `additionalProperties: false`.
- **App móvil.** Lee `app.funcionamiento` para «Cómo funciona» e ignora las claves que no conoce.
- **Web.** La portada tipa `contactos.items` como `unknown[]`, porque hoy solo cuenta cuántos hay.

## Goals / Non-Goals

**Goals:**
- Una sola fuente aprobada para los textos nuevos, con su propio estado de aprobación, para poder publicar el código antes que los textos.
- Compatibilidad con la app móvil sin tocarla.

**Non-Goals:**
- Mostrar en la portada los contactos de distrito: siguen en la app, agrupados.
- Cambiar textos aprobados de la versión 5.
- Portar la guía a la app móvil.

## Decisions

1. **Sección `guia` separada de `app`.** `guia = { estado, aviso?, pasos?: [{ titulo, texto }] ×4, notaPiloto? }`.
   - Alternativa descartada: añadir campos a `app`. Obligaría a aprobar la guía junto con la finalidad y el funcionamiento, y una guía pendiente dejaría pendiente toda la sección `app` también para la app móvil.
   - Con su propio estado, el código se puede publicar mientras los textos esperan aprobación.
2. **Exactamente cuatro pasos cuando está aprobada.** El validador los exige. Así la composición en cuatro columnas es estable y un error de edición se detecta en pruebas, no en la pantalla.
3. **Versión 6 al incorporar la sección.** Como la sección se incorpora pendiente, la versión 6 no publica textos nuevos. Al aprobar los textos se publicará la 7. Así cada versión corresponde a un único estado de aprobación, que es la regla existente.
   - Si el responsable aprueba los textos antes de publicar, se incorporan directamente aprobados en la versión 6.
4. **Contactos de la franja: solo los de todo el piloto** (`distritoId === null`), en el orden que entrega la API.
   - Alternativa descartada: todos los contactos. Con varios distritos la franja se volvería una lista larga, y la portada no conoce el distrito de quien la visita.
5. **Enlace `tel:` por contacto**, con el nombre accesible «Llamar a <institución> al <número>». En escritorio puede no abrir nada; el número sigue visible como texto.
6. **Tipos en la web.** `ContenidoPublico.contactos.items` pasa a un tipo con los campos usados (`institucion`, `nombre`, `numero`, `distritoId`), y se agrega `guia`. Los campos que la web no usa no se tipan.
7. **Disposición** con las clases centrales de la portada (`referencia-publica.css` y `adaptacion-publica.css`):
   - franja de una fila con fondo de aviso;
   - pasos en una lista ordenada de cuatro columnas, que pasan a una sola en móvil;
   - estado en rejilla;
   - alcance como línea compacta.

   Sin colores nuevos: se usan los roles de aviso y de portada existentes.

## Risks / Trade-offs

- [Los textos no se aprueban antes de la demostración] → `guia` queda pendiente: no hay aviso, y la portada muestra el párrafo de funcionamiento y la franja solo con los contactos. Es el comportamiento especificado.
- [El responsable ajusta la redacción] → Basta con editar el JSON y subir la versión; no hay cambios de código.
- [`tel:` en escritorio] → El número queda visible como texto y el enlace no es la única forma de obtenerlo.
- [La app móvil falla con la clave nueva] → La prueba existente del repositorio de contenido con la respuesta ampliada lo verifica antes de publicar.

## Migration Plan

Publicar la API y la web juntas.

- **Si se despliega primero la web:** la API vieja no trae `guia` y la web la trata como pendiente.
- **Si se despliega primero la API:** la web vieja ignora `guia`, pero sigue sin mostrar números.
- **Reversión:** volver a la versión anterior de ambos. La fuente con `guia` pendiente no publica texto nuevo.
