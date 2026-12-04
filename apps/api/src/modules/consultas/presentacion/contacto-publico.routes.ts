import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler, type Response, type Router } from 'express';
import type { Logger } from '../../../compartido/logger';
import type { EnviarContactoPublico } from '../aplicacion/contacto-publico.use-case';

const RUTA = '/publico/contacto';
/** Margen para 2000 caracteres de mensaje con acentos, nombre y correo. */
const LIMITE_CUERPO = '16kb';

function error(res: Response, estado: number, code: string, message: string, fields?: Readonly<Record<string, string>>): void {
  res.status(estado).json({ error: { code, message, requestId: randomUUID(), ...(fields ? { fields } : {}) } });
}

/** Formulario de contacto de la portada: sin sesion, sin persistencia y sin datos en los registros. */
export function crearRouterContactoPublico(enviar: EnviarContactoPublico, logger: Logger): Router {
  const router = express.Router();
  router.use(RUTA, (_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });
  router
    .route(RUTA)
    .post(
      (req, res, next) => {
        // Exigir JSON obliga a una verificacion previa en peticiones de otro origen (la API no concede CORS).
        if (!req.is('application/json')) {
          error(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'Envía un cuerpo JSON.');
          return;
        }
        next();
      },
      express.json({ limit: LIMITE_CUERPO }),
      async (req, res) => {
        const r = await enviar.ejecutar(req.body, req.ip ?? 'sin-ip');
        if (r.tipo === 'invalido') return error(res, 422, 'VALIDATION_ERROR', 'Revisa los datos del formulario.', r.campos);
        if (r.tipo === 'limite') {
          res.set('Retry-After', String(r.segundos));
          return error(res, 429, 'RATE_LIMITED', 'Has enviado varios mensajes. Espera antes de volver a intentarlo.');
        }
        if (r.tipo === 'no_disponible') {
          logger.registrar({ evento: 'contacto_publico', resultado: r.causa });
          return error(res, 503, 'SERVICE_UNAVAILABLE', 'No pudimos enviar tu mensaje en este momento.');
        }
        logger.registrar({ evento: 'contacto_publico', resultado: r.tipo });
        res.status(202).json({ recibido: true });
      },
    )
    .all((_req, res) => {
      res.set('Allow', 'POST');
      error(res, 405, 'METHOD_NOT_ALLOWED', 'Este recurso solo admite POST.');
    });
  const manejarError: ErrorRequestHandler = (e: unknown, _req, res, _next) => {
    const tipo = typeof e === 'object' && e !== null && 'type' in e ? e.type : undefined;
    if (tipo === 'entity.too.large') return error(res, 413, 'PAYLOAD_TOO_LARGE', 'El mensaje es demasiado grande.');
    if (tipo === 'entity.parse.failed') return error(res, 400, 'VALIDATION_ERROR', 'El cuerpo JSON no es válido.');
    if (typeof e === 'object' && e !== null && 'status' in e && e.status === 415) {
      return error(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'El formato del cuerpo no está admitido.');
    }
    logger.registrar({ evento: 'error_interno', resultado: 'contacto_publico', error: e instanceof Error ? e.name : 'desconocido' });
    error(res, 503, 'SERVICE_UNAVAILABLE', 'No pudimos enviar tu mensaje en este momento.');
  };
  router.use(RUTA, manejarError);
  return router;
}
