# Proposal

## Why

El diagnóstico de consolidación (`docs/revision-consolidacion.md`, contradicción D1) encontró que el teléfono de contacto se pide, pero nadie puede usarlo:
- la app exige el teléfono al invitado y le explica que «solo lo verá el personal competente de tu caso»;
- las specs de la bandeja prohíben exponerlo y ninguna vista lo muestra (`envio.ts:57`, `prisma-envios.adapter.ts:75`);
- la autorización de compartir el teléfono del perfil se guarda, pero ningún proceso la consume.

El responsable decidió el 29/11/2026 (documento 11 §1 y RF51) que el responsable asignado de la institución principal puede ver ese teléfono:
- solo mientras el incidente está abierto;
- solo el del propio incidente, nunca el de un duplicado vinculado;
- con cada consulta auditada.

Es el cambio 3 del plan de consolidación (prioridad A).

## What Changes

- **API (Consultas): `GET /operador/incidentes/{id}/contacto`.** Devuelve el teléfono de contacto solo al operador que cumple todas estas condiciones:
  - es el responsable activo de la institución principal;
  - su sede participa dentro de su ámbito vigente;
  - el incidente está abierto y no está vinculado como duplicado.

  La respuesta depende de la modalidad del envío:
  - **invitado:** su teléfono de contacto;
  - **con cuenta:** el teléfono del perfil, solo si su titular lo autorizó en ese momento.

  Si no hay teléfono que mostrar, se informa el motivo sin el número.
- **Auditoría (Reportes).** Cada entrega del número registra el incidente, el operador, la modalidad y el instante. No se guarda el número en la auditoría.
- **Identidad.** Nuevo contrato interno que devuelve el teléfono de una cuenta ciudadana solo si su autorización está vigente.
- **Panel web.** El resumen del incidente muestra el bloque «Teléfono de contacto» con la acción «Ver teléfono» solo al responsable de la principal de un incidente abierto y no vinculado. Cada pulsación hace una consulta, que queda auditada; el número no se guarda en el navegador.
- **App.** El Perfil y la edición del perfil dejan de decir que el teléfono «no se comparte con ninguna institución» y explican quién puede verlo si se autoriza. La ayuda del teléfono del invitado ya es exacta y no cambia.
- **Contenido público v4.** Se actualizan las secciones de privacidad «Tu teléfono» y «Quién ve tu reporte».

**Fuera de alcance:**
- mostrar el teléfono en la bandeja, el mapa, los avisos o el push;
- llamar desde el panel: se muestra el número como texto;
- la conservación de la auditoría por plazos, que corresponde al cambio 10.

## Capabilities

### New Capabilities

- `consultas/contacto-informante`: entrega autorizada y auditada del teléfono de contacto del informante al responsable de la principal.

### Modified Capabilities

- `identidad/perfil-ciudadano`: la autorización deja de ser solo una preferencia. Permite que el responsable de la principal vea el teléfono, y el aviso de la app lo explica.
- `web/bandeja-incidentes`: bloque «Teléfono de contacto» en el resumen del incidente.

## Impact

- **API:**
  - Consultas: caso de uso y ruta;
  - Reportes: lectura y auditoría, más una migración aditiva con la tabla `accesos_contacto`;
  - Identidad: contrato de teléfono autorizado;
  - `composicion.ts`, `openapi.yaml` y pruebas Jest de unidad, integración y contrato.
- **Web:**
  - `paginas/incidentes/Bandeja.tsx` y un componente nuevo;
  - `api/cliente.ts`;
  - pruebas de Vitest.
- **App:** `perfil_pantalla.dart`, `editar_perfil_pantalla.dart` y sus pruebas.
- **Contenido:** `contenido-publico.json` pasa a la versión 4, con su huella.
- **Privacidad:** el teléfono sigue excluido de la bandeja, los logs, los avisos y las respuestas ajenas. Es una nueva exposición controlada a una sola persona por caso.
