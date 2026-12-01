// Visor del contrato OpenAPI para la demostracion (criterio 4 de la rubrica). No forma parte del producto:
// sirve apps/api/openapi.yaml y una pagina con Swagger UI. Swagger UI se carga desde un CDN con version fija,
// asi que hace falta conexion para abrir la pagina.
// Uso (desde la raiz del repositorio):  node apps/api/scripts/visor-openapi.mjs [puerto=4010]
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const puerto = Number(process.argv[2] ?? 4010);
const contrato = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'openapi.yaml');
const SWAGGER = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14';

const pagina = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Contrato de la API de AyniSafe</title>
  <link rel="stylesheet" href="${SWAGGER}/swagger-ui.css">
</head>
<body>
  <div id="ui"></div>
  <script src="${SWAGGER}/swagger-ui-bundle.js"></script>
  <script>
    SwaggerUIBundle({ url: '/openapi.yaml', dom_id: '#ui', docExpansion: 'list', tagsSorter: 'alpha' });
  </script>
</body>
</html>`;

createServer((req, res) => {
  if (req.url === '/openapi.yaml') {
    // Se lee en cada solicitud: el visor muestra siempre el contrato vigente del repositorio.
    res.writeHead(200, { 'Content-Type': 'application/yaml; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(readFileSync(contrato));
    return;
  }
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(pagina);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('No encontrado');
}).listen(puerto, '127.0.0.1', () => {
  console.log(`Contrato OpenAPI en http://localhost:${puerto}  (Ctrl+C para detener)`);
});
