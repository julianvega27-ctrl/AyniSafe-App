// Respaldo SPA (viewer-request del comportamiento por defecto): toda ruta sin extensión sirve
// index.html. /api/* y /.well-known/* tienen su propio comportamiento y no pasan por aquí.
function handler(event) {
  var request = event.request;
  var ultimo = request.uri.split('/').pop();
  if (ultimo.indexOf('.') === -1) {
    request.uri = '/index.html';
  }
  return request;
}
