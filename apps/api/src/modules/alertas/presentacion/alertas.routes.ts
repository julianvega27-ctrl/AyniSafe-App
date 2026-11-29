import { randomUUID } from 'node:crypto';
import express, { type ErrorRequestHandler, type NextFunction, type Request, type Response } from 'express';
import type { Logger } from '../../../compartido/logger';
import { ValidacionAlertasError } from '../dominio/preferencias';
import { AvisoNoEncontradoError, type ServicioAvisos, type ServicioDispositivos, type ServicioPreferencias } from '../aplicacion/servicios';

/** Solicitante resuelto por Identidad (Bearer ciudadano o cookie institucional). */
export type SolicitanteAlertas =
  | { readonly tipo: 'anonimo' }
  | { readonly tipo: 'invalido' }
  | { readonly tipo: 'ciudadano'; readonly usuarioId: string; readonly sesionId?: string }
  | { readonly tipo: 'institucional'; readonly usuarioId: string; readonly rol: 'operador' | 'administrador' };

export interface OpcionesRutasAlertas {
  readonly identificar: (c: { readonly authorization?: string; readonly cookie?: string }) => Promise<SolicitanteAlertas>;
  readonly origenWebPermitido: (origin: string | undefined, secFetchSite: string | undefined) => boolean;
  readonly avisos: ServicioAvisos;
  readonly preferencias: ServicioPreferencias;
  readonly dispositivos: ServicioDispositivos;
  readonly logger: Logger;
}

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
 * Avisos por usuario, preferencias de alertas, ubicacion compartida y dispositivos push (P8).
 * - **Avisos:** cualquier cuenta (ciudadano por Bearer, panel por cookie con CSRF en mutaciones).
 * - **Preferencias, ubicacion y dispositivos:** solo ciudadanos.
 *
 * Nunca registra cuerpos, coordenadas ni tokens.
 */
export function crearRouterAlertas(o: OpcionesRutasAlertas) {
  const router = express.Router();

  const sinCache = (_req: Request, res: Response, next: NextFunction) => {
    requestId(res);
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  };

  const sesion = (soloCiudadano: boolean, mutacion: boolean) => async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quien = await o.identificar({
        ...(req.get('authorization') !== undefined ? { authorization: req.get('authorization')! } : {}),
        ...(req.get('cookie') !== undefined ? { cookie: req.get('cookie')! } : {}),
      });
      if (quien.tipo === 'anonimo' || quien.tipo === 'invalido') {
        return responderError(res, 401, 'UNAUTHENTICATED', 'Tu sesión no es válida. Inicia sesión de nuevo.');
      }
      if (soloCiudadano && quien.tipo !== 'ciudadano') {
        return responderError(res, 403, 'FORBIDDEN', 'Las alertas preventivas son para cuentas ciudadanas.');
      }
      if (mutacion && quien.tipo === 'institucional' && !o.origenWebPermitido(req.get('origin'), req.get('sec-fetch-site'))) {
        return responderError(res, 403, 'FORBIDDEN_ORIGIN', 'Solicitud no admitida desde este origen.');
      }
      res.locals.usuarioId = quien.usuarioId;
      res.locals.sesionId = quien.tipo === 'ciudadano' ? quien.sesionId : undefined;
      next();
    } catch (e) {
      next(e);
    }
  };

  const json = [
    (req: Request, res: Response, next: NextFunction) => {
      const charset = /charset=("?)([^";\s]+)\1/i.exec(req.get('content-type') ?? '')?.[2]?.toLowerCase();
      if (!req.is('application/json') || (charset !== undefined && charset !== 'utf-8')) {
        return responderError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'El contenido debe enviarse como application/json en UTF-8.');
      }
      next();
    },
    express.json({ limit: '8kb', type: 'application/json', strict: false }),
  ];

  const sinCuerpo = (req: Request, res: Response, next: NextFunction) => {
    if (Number(req.get('content-length') ?? '0') > 0 || req.get('transfer-encoding')) {
      return responderError(res, 400, 'VALIDATION_ERROR', 'Esta acción no admite cuerpo.');
    }
    next();
  };

  const usuario = (res: Response) => res.locals.usuarioId as string;
  const envolver = (fn: (req: Request, res: Response) => Promise<void>) => (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

  router.get('/avisos', sinCache, sesion(false, false), envolver(async (req, res) => {
    const noLeidos = req.query.noLeidos;
    const limite = req.query.limite;
    if ((noLeidos !== undefined && noLeidos !== 'true' && noLeidos !== 'false') ||
        (limite !== undefined && (typeof limite !== 'string' || !/^[1-9][0-9]?$/.test(limite)))) {
      return responderError(res, 400, 'VALIDATION_ERROR', 'Los filtros de avisos no son válidos.');
    }
    const datos = await o.avisos.listar(usuario(res), { noLeidos: noLeidos === 'true', ...(limite ? { limite: Number(limite) } : {}) });
    res.status(200).json({ datos });
  }));

  router.get('/avisos/contador', sinCache, sesion(false, false), envolver(async (_req, res) => {
    res.status(200).json({ noLeidos: await o.avisos.contador(usuario(res)) });
  }));

  router.post('/avisos/lectura', sinCache, sesion(false, true), sinCuerpo, envolver(async (_req, res) => {
    res.status(200).json({ marcados: await o.avisos.marcarTodos(usuario(res)) });
  }));

  router.post('/avisos/:id/lectura', sinCache, sesion(false, true), sinCuerpo, envolver(async (req, res) => {
    await o.avisos.marcarLeido(usuario(res), String(req.params.id ?? ''));
    res.status(204).end();
  }));

  router.get('/ciudadano/alertas/preferencias', sinCache, sesion(true, false), envolver(async (_req, res) => {
    res.status(200).json(await o.preferencias.consultar(usuario(res)));
  }));

  router.put('/ciudadano/alertas/preferencias', sinCache, sesion(true, true), ...json, envolver(async (req, res) => {
    res.status(200).json(await o.preferencias.guardar(usuario(res), req.body));
  }));

  router.put('/ciudadano/alertas/ubicacion', sinCache, sesion(true, true), ...json, envolver(async (req, res) => {
    res.status(200).json(await o.preferencias.compartirUbicacion(usuario(res), req.body));
  }));

  router.delete('/ciudadano/alertas/ubicacion', sinCache, sesion(true, true), sinCuerpo, envolver(async (_req, res) => {
    await o.preferencias.borrarUbicacion(usuario(res));
    res.status(204).end();
  }));

  router.post('/dispositivos', sinCache, sesion(true, true), ...json, envolver(async (req, res) => {
    const sesionId = res.locals.sesionId as string | undefined;
    if (!sesionId) return responderError(res, 401, 'UNAUTHENTICATED', 'Tu sesión no es válida. Inicia sesión de nuevo.');
    await o.dispositivos.registrar(usuario(res), sesionId, req.body);
    res.status(204).end();
  }));

  router.delete('/dispositivos', sinCache, sesion(true, true), ...json, envolver(async (req, res) => {
    await o.dispositivos.retirar(usuario(res), req.body);
    res.status(204).end();
  }));

  const errores: ErrorRequestHandler = (e: unknown, _req, res, _next) => {
    if (e instanceof AvisoNoEncontradoError) return responderError(res, 404, 'NOT_FOUND', 'Aviso no disponible.');
    if (e instanceof ValidacionAlertasError) {
      return responderError(res, 422, 'VALIDATION_ERROR', 'Revisa los datos enviados.', { campos: e.campos });
    }
    if (e instanceof SyntaxError || (e as { type?: string } | null)?.type === 'entity.parse.failed') {
      return responderError(res, 400, 'VALIDATION_ERROR', 'El cuerpo no es JSON válido.');
    }
    if ((e as { type?: string } | null)?.type === 'entity.too.large') {
      return responderError(res, 413, 'PAYLOAD_TOO_LARGE', 'El contenido es demasiado grande.');
    }
    o.logger.registrar({ evento: 'error_interno', resultado: 'alertas', error: e instanceof Error ? e.name : 'desconocido' });
    responderError(res, 503, 'SERVICE_UNAVAILABLE', 'Los avisos no están disponibles por ahora. Inténtalo de nuevo.');
  };
  router.use(['/avisos', '/ciudadano/alertas', '/dispositivos'], errores);
  return router;
}
