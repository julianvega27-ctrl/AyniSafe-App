import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler, type NextFunction, type Request, type Response } from 'express';
import type { Logger } from '../../../compartido/logger';
import { ValidacionAnalisisError } from '../dominio/duplicados';
import {
  NoResponsableAnalisisError,
  SinAmbitoAnalisisError,
  SugerenciaNoDisponibleError,
  SugerenciaNoPendienteError,
  type ServicioSugerencias,
} from '../aplicacion/sugerencias';

/** Solicitante resuelto por Identidad (cookie institucional). */
export type IdentificarSolicitanteAnalisis = (cabeceras: { readonly authorization?: string; readonly cookie?: string }) => Promise<
  | { readonly tipo: 'anonimo' }
  | { readonly tipo: 'invalido' }
  | { readonly tipo: 'ciudadano'; readonly usuarioId: string }
  | { readonly tipo: 'institucional'; readonly usuarioId: string; readonly rol: 'operador' | 'administrador' }
>;

export interface OpcionesRutasAnalisis {
  readonly identificar: IdentificarSolicitanteAnalisis;
  readonly origenWebPermitido: (origin: string | undefined, secFetchSite: string | undefined) => boolean;
  readonly sugerencias: ServicioSugerencias;
  readonly logger: Logger;
}

const NO_DISPONIBLE = 'Incidente no disponible.';

function requestId(res: Response): string {
  const actual = res.locals.requestId;
  if (typeof actual === 'string') return actual;
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  return id;
}

function responderError(res: Response, estado: number, code: string, message: string, extra: Record<string, unknown> = {}): void {
  res.status(estado).json({ error: { code, message, ...extra, requestId: requestId(res) } });
}

/**
 * Posibles duplicados del operador (consolidacion 5, RF13). Sesion institucional por cookie; el
 * descarte exige el origen web (CSRF). Fuera de ambito responde el mismo 404 que un inexistente. El
 * motivo nunca se registra en logs.
 */
export function crearRouterAnalisis(o: OpcionesRutasAnalisis) {
  const router = express.Router();
  const BASE = '/operador/incidentes/:id/posibles-duplicados';

  const sinCache = (_req: Request, res: Response, next: NextFunction) => {
    requestId(res);
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  };

  const operador = (mutacion: boolean) => async (req: Request, res: Response, next: NextFunction) => {
    const quien = await o.identificar({
      ...(req.get('authorization') !== undefined ? { authorization: req.get('authorization')! } : {}),
      ...(req.get('cookie') !== undefined ? { cookie: req.get('cookie')! } : {}),
    });
    if (quien.tipo === 'anonimo' || quien.tipo === 'invalido') {
      return responderError(res, 401, 'UNAUTHENTICATED', 'Tu sesión no es válida. Inicia sesión de nuevo.');
    }
    if (quien.tipo !== 'institucional' || quien.rol !== 'operador') {
      return responderError(res, 403, 'FORBIDDEN', 'No tienes permiso para esta acción.');
    }
    if (mutacion && !o.origenWebPermitido(req.get('origin'), req.get('sec-fetch-site'))) {
      return responderError(res, 403, 'FORBIDDEN_ORIGIN', 'Solicitud no admitida desde este origen.');
    }
    res.locals.usuarioId = quien.usuarioId;
    next();
  };

  const json = [
    (req: Request, res: Response, next: NextFunction) => {
      const charset = /charset=("?)([^";\s]+)\1/i.exec(req.get('content-type') ?? '')?.[2]?.toLowerCase();
      if (!req.is('application/json') || (charset !== undefined && charset !== 'utf-8')) {
        return responderError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'El contenido debe enviarse como application/json en UTF-8.');
      }
      next();
    },
    express.json({ limit: '4kb', type: 'application/json', strict: false }),
  ];

  router.get(BASE, sinCache, operador(false), async (req, res) => {
    const sugerencias = await o.sugerencias.consultar(res.locals.usuarioId as string, String(req.params.id ?? ''));
    res.json({ sugerencias });
  });

  router.post(`${BASE}/:sugerenciaId/descartar`, sinCache, operador(true), ...json, async (req, res) => {
    const r = await o.sugerencias.descartar(
      res.locals.usuarioId as string,
      String(req.params.id ?? ''),
      String(req.params.sugerenciaId ?? ''),
      req.body,
    );
    o.logger.registrar({ evento: 'solicitud', requestId: requestId(res), resultado: 'sugerencia_descartada' });
    res.json(r);
  });

  const manejarError: ErrorRequestHandler = (e: unknown, _req, res, next) => {
    if (res.headersSent) return next(e);
    res.set({ 'Cache-Control': 'no-store' });
    const lectura = e as { type?: string } | null;
    if (lectura?.type === 'entity.too.large') return responderError(res, 413, 'PAYLOAD_TOO_LARGE', 'El cuerpo supera 4 KiB.');
    if (lectura?.type === 'entity.parse.failed') {
      return responderError(res, 400, 'VALIDATION_ERROR', 'Revisa los datos ingresados.', { fields: { cuerpo: 'El cuerpo no es un JSON válido.' } });
    }
    if (e instanceof ValidacionAnalisisError) return responderError(res, 400, 'VALIDATION_ERROR', 'Revisa los datos ingresados.', { fields: e.campos });
    if (e instanceof SinAmbitoAnalisisError) return responderError(res, 403, 'SIN_AMBITO', 'Tu sede no está habilitada para atender incidentes.');
    if (e instanceof SugerenciaNoDisponibleError) return responderError(res, 404, 'NOT_FOUND', NO_DISPONIBLE);
    if (e instanceof NoResponsableAnalisisError) {
      return responderError(res, 403, 'NO_RESPONSABLE', 'Solo el responsable de la institución principal puede descartar la sugerencia.');
    }
    if (e instanceof SugerenciaNoPendienteError) {
      return responderError(res, 409, 'SUGERENCIA_NO_PENDIENTE', 'La sugerencia ya fue revisada o dejó de aplicar.');
    }
    o.logger.registrar({ evento: 'error_interno', requestId: requestId(res), resultado: 'analisis', error: e instanceof Error ? e.name : 'desconocido' });
    return responderError(res, 503, 'SERVICE_UNAVAILABLE', 'No pudimos completar la acción. Inténtalo de nuevo.');
  };
  router.use(BASE, manejarError);
  return router;
}
