# Proposal

## Why

La portada web pública muestra «Funcionamiento» como un párrafo de unas quince líneas, con la advertencia de que AyniSafe no despacha emergencias escondida al final. Los números de emergencia ya los publica el administrador, pero la portada no los muestra. La especificación vigente prohíbe expresamente mostrar números de emergencia en la portada y usar textos propios. El responsable decidió el 01/12/2026 cambiar ese acuerdo: la portada de un servicio de seguridad ciudadana debe dejar claro, desde el principio, qué hacer en una urgencia y cómo funciona el reporte.

## What Changes

- **Contenido público, versión 6:** nueva sección `guia`, con su propio estado de aprobación, que contiene:
  - el aviso de emergencia;
  - cuatro pasos de «Cómo funciona» (título y texto de cada uno);
  - una nota del piloto.

  Los textos propuestos quedan pendientes de la aprobación del responsable; mientras tanto, la sección figura como `pendiente`. Se conservan `app.finalidad` y `app.funcionamiento`, que la app móvil sigue usando.
- **Franja de emergencia en la portada web**, debajo de la portada principal:
  - el aviso de `guia`;
  - los contactos publicados de cobertura «Todo el piloto», cada uno con institución, nombre y número, y un enlace `tel:` para llamar;
  - sin contactos publicados, solo el aviso; si `guia` está pendiente y no hay contactos, no hay franja.
- **«Cómo funciona» en cuatro pasos** cuando `guia` está aprobada, con la nota del piloto al final. Si está pendiente, la portada sigue mostrando el párrafo `app.funcionamiento` aprobado.
- **Ajustes de disposición** dentro de las reglas vigentes:
  - «Alcance del piloto» como línea compacta que sigue indicando «Aún no disponible»;
  - «Estado de la plataforma» en rejilla compacta, conservando «En esta versión»;
  - desarrolladores junto al pie;
  - el hero con «Conocer la plataforma» como acción principal, y el acceso institucional en la cabecera y en el bloque final.
- **BREAKING (solo de especificación):** se elimina la prohibición de mostrar números de emergencia en la portada. La regla «sin textos propios» se mantiene: todo texto nuevo viene del contenido público.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `consultas/contenido-publico`:
  - nueva sección `guia` con aprobación explícita y versión 6;
  - la web puede mostrar los contactos publicados.
- `web/portada-publica`:
  - la portada muestra la franja de emergencia con los contactos publicados y «Cómo funciona» en pasos desde `guia`;
  - el estado de contactos deja de exigir que no se muestren números.

## Impact

- **API:**
  - `apps/api/src/modules/consultas/contenido/contenido-publico.json` (versión 6, sección `guia`);
  - el validador `apps/api/src/modules/consultas/dominio/contenido.ts`;
  - su prueba `apps/api/test/unidad/contenido-publico.test.ts`.
- **OpenAPI:** `apps/api/openapi.yaml`, esquema `ContenidoPublico` con `guia`; versión 0.17.0 → 0.18.0.
- **Web:**
  - `apps/web/src/paginas/Portada.tsx`;
  - el tipo `ContenidoPublico` en `apps/web/src/api/cliente.ts`;
  - estilos de la portada;
  - `apps/web/test/portada.test.tsx`.
- **App móvil:** sin cambios. Ignora la sección nueva y sigue usando `app.funcionamiento` (debe comprobarse con su prueba).
- **Documentación:**
  - `DESIGN.md`, sección de ajustes del Sprint 2;
  - la evidencia `docs/validacion/consolidacion-portada-pasos-emergencia.md`.
