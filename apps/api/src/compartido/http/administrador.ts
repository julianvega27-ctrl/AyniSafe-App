import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import type { Logger } from '../logger';
import { ConflictoError, DatosInvalidosError, NoEncontradoError } from '../errores-administracion';

/**
 * Consolidacion 11 (design.md D2): presentacion comun de las rutas `/administrador/...` de cada
 * modulo. La identificacion y la proteccion CSRF de Identidad llegan inyectadas por la composicion;
 * ningun modulo importa a Identidad.
 */
export type IdentificarSolicitud = (cabeceras: { readonly authorization?: string; readonly cookie?: string }) => Promise<
  | { readonly tipo: 'anonimo' }
  | { readonly tipo: 'ciudadano'; readonly usuarioId: string }
  | { readonly tipo: 'institucional'; readonly usuarioId: string; readonly rol: 'operador' | 'administrador' }
  | { readonly tipo: 'invalido' }
>;

export interface AccesoAdministrador {
  readonly identificar: IdentificarSolicitud;
  readonly origenWebPermitido: (origin: string | undefined, secFetchSite: string | undefined) => boolean;
}

export function requestId(res: Response): string {
  const actual = res.locals.requestId;
  if (typeof actual === 'string') return actual;
  const id = randomUUID();
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  return id;
}

export function responderError(res: Response, estado: number, code: string, message: string, extra: Record<string, unknown> = {}): void {
  res.status(estado).json({ error: { code, message, ...extra, requestId: requestId(res) } });
}

/** Sesion institucional de administrador; en mutaciones, ademas, el origen web del panel. */
export function soloAdministrador(acceso: AccesoAdministrador, mutacion: boolean): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    requestId(res);
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    try {
      const quien = await acceso.identificar({
        ...(req.get('authorization') !== undefined ? { authorization: req.get('authorization')! } : {}),
        ...(req.get('cookie') !== undefined ? { cookie: req.get('cookie')! } : {}),
      });
      if (quien.tipo === 'anonimo' || quien.tipo === 'invalido') {
        return responderError(res, 401, 'UNAUTHENTICATED', 'Tu sesión no es válida. Inicia sesión de nuevo.');
      }
      if (quien.tipo !== 'institucional' || quien.rol !== 'administrador') {
        return responderError(res, 403, 'FORBIDDEN', 'No tienes permiso para esta acción.');
      }
      if (mutacion && !acceso.origenWebPermitido(req.get('origin'), req.get('sec-fetch-site'))) {
        return responderError(res, 403, 'FORBIDDEN_ORIGIN', 'Solicitud no admitida desde este origen.');
      }
      res.locals.actorUsuarioId = quien.usuarioId;
      next();
    } catch (e) {
      next(e);
    }
  };
}

export const actorDe = (res: Response): string => res.locals.actorUsuarioId as string;

/** Cuerpo JSON en UTF-8 con limite de tamano. */
export function cuerpoJson(limite: string): RequestHandler[] {
  return [
    (req: Request, res: Response, next: NextFunction) => {
      const charset = /charset=("?)([^";\s]+)\1/i.exec(req.get('content-type') ?? '')?.[2]?.toLowerCase();
      if (!req.is('application/json') || (charset !== undefined && charset !== 'utf-8')) {
        return responderError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'El contenido debe enviarse como application/json en UTF-8.');
      }
      next();
    },
    express.json({ limit: limite, type: 'application/json', strict: false }),
  ];
}

export function noPermitido(permitidos: string): RequestHandler {
  return (_req, res) => {
    res.set({ Allow: permitidos, 'Cache-Control': 'no-store' });
    responderError(res, 405, 'METHOD_NOT_ALLOWED', 'Método no admitido en este recurso.');
  };
}

/** Traduce los errores comunes; cualquier otro fallo es 503 sin detalles internos. */
export function manejarErroresAdministrador(logger: Logger, contexto: string): ErrorRequestHandler {
  return (e: unknown, _req, res, next) => {
    if (res.headersSent) return next(e);
    res.set({ 'Cache-Control': 'no-store' });
    const lectura = e as { type?: string } | null;
    if (lectura?.type === 'entity.too.large') return responderError(res, 413, 'PAYLOAD_TOO_LARGE', 'El cuerpo es demasiado grande.');
    if (lectura?.type === 'entity.parse.failed') {
      return responderError(res, 422, 'VALIDATION_ERROR', 'Revisa los datos ingresados.', { fields: { cuerpo: 'El cuerpo no es un JSON válido.' } });
    }
    if (e instanceof DatosInvalidosError) return responderError(res, 422, 'VALIDATION_ERROR', 'Revisa los datos ingresados.', { fields: e.campos });
    if (e instanceof NoEncontradoError) return responderError(res, 404, 'NOT_FOUND', 'El recurso no existe.');
    if (e instanceof ConflictoError) return responderError(res, 409, e.codigo, e.mensaje, e.detalles ?? {});
    logger.registrar({ evento: 'error_interno', requestId: requestId(res), resultado: contexto, error: e instanceof Error ? e.name : 'desconocido' });
    return responderError(res, 503, 'SERVICE_UNAVAILABLE', 'No pudimos completar la acción. Inténtalo de nuevo.');
  };
}
