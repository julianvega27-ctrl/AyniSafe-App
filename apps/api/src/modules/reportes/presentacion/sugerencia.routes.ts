import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import type { Logger } from '../../../compartido/logger';
import type { SugerirReporte } from '../aplicacion/sugerir-reporte.use-case';
import { ValidacionSugerenciaError } from '../dominio/sugerencia';
import type { IdentificarSolicitante } from './incidentes.routes';

/** 1500 caracteres pueden ocupar hasta 6 KB en UTF-8: el limite deja margen al JSON. */
const LIMITE_CUERPO = '8kb';

function requestId(res: Response): string {
  const actual = res.locals.requestId;
  if (typeof actual === 'string') return actual;
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  return id;
}

function responderError(res: Response, estado: number, code: string, message: string, fields?: Record<string, string>): void {
  res.status(estado).json({ error: { code, message, ...(fields ? { fields } : {}), requestId: requestId(res) } });
}

/**
 * `POST /incidentes/sugerencia`: asistente de redaccion para el ciudadano con cuenta (spec
 * `reportes/asistente-redaccion`). El cuerpo nunca se registra; el log del caso de uso lleva solo el
 * resultado, la duracion y el nombre del error.
 */
export function crearRouterSugerencia(sugerir: SugerirReporte, identificar: IdentificarSolicitante, logger: Logger) {
  const router = express.Router();
  router
    .route('/incidentes/sugerencia')
    .post(
      (req, res, next) => {
        requestId(res);
        res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        const charset = /charset=("?)([^";\s]+)\1/i.exec(req.get('content-type') ?? '')?.[2]?.toLowerCase();
        if (!req.is('application/json') || (charset !== undefined && charset !== 'utf-8')) {
          responderError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'El contenido debe enviarse como application/json en UTF-8.');
          return;
        }
        next();
      },
      express.json({ limit: LIMITE_CUERPO, type: 'application/json', strict: false }),
      async (req: Request, res: Response) => {
        const quien = await identificar({
          ...(req.get('authorization') !== undefined ? { authorization: req.get('authorization')! } : {}),
          ...(req.get('cookie') !== undefined ? { cookie: req.get('cookie')! } : {}),
        });
        if (quien.tipo === 'anonimo' || quien.tipo === 'invalido') {
          responderError(res, 401, 'UNAUTHENTICATED', 'Inicia sesión con tu cuenta para usar el asistente.');
          return;
        }
        if (quien.tipo === 'institucional') {
          responderError(res, 403, 'FORBIDDEN', 'El asistente es solo para ciudadanos.');
          return;
        }
        const r = await sugerir.ejecutar(quien.usuarioId, req.body);
        switch (r.tipo) {
          case 'con-sugerencia':
            res.status(200).json({ sugerencia: r.sugerencia });
            return;
          case 'sin-sugerencia':
            res.status(200).json({ sugerencia: null });
            return;
          case 'limite':
            res.set('Retry-After', String(r.reintentarEnSegundos));
            responderError(res, 429, 'RATE_LIMITED', 'Pediste muchas sugerencias seguidas. Intenta más tarde.');
            return;
          case 'desactivado':
            responderError(res, 503, 'ASISTENTE_DESACTIVADO', 'El asistente no está disponible en esta versión.');
            return;
          case 'no-disponible':
            responderError(res, 503, 'ASISTENTE_NO_DISPONIBLE', 'No pudimos ordenar tu texto ahora. Completa el formulario.');
            return;
        }
      },
    )
    .all((_req, res) => {
      res.set('Allow', 'POST');
      responderError(res, 405, 'METHOD_NOT_ALLOWED', 'Este recurso solo admite POST.');
    });

  const manejarError: ErrorRequestHandler = (e: unknown, _req, res, _next) => {
    res.set('Cache-Control', 'no-store');
    if (e instanceof ValidacionSugerenciaError) return responderError(res, 400, 'VALIDATION_ERROR', 'Revisa los datos ingresados.', { ...e.campos });
    const lectura = e as { type?: string } | null;
    if (lectura?.type === 'entity.too.large') return responderError(res, 413, 'PAYLOAD_TOO_LARGE', 'El cuerpo supera 8 KiB.');
    if (lectura?.type === 'entity.parse.failed' || lectura?.type === 'request.aborted') {
      return responderError(res, 400, 'VALIDATION_ERROR', 'Revisa los datos ingresados.', { cuerpo: 'El cuerpo de la solicitud no es un JSON válido.' });
    }
    logger.registrar({ evento: 'error_interno', requestId: requestId(res), resultado: 'sugerencia', error: e instanceof Error ? e.name : 'desconocido' });
    return responderError(res, 503, 'ASISTENTE_NO_DISPONIBLE', 'No pudimos ordenar tu texto ahora. Completa el formulario.');
  };
  router.use(manejarError);
  return router;
}
