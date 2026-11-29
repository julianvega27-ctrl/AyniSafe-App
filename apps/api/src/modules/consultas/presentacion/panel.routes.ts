import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { Logger } from '../../../compartido/logger';
import {
  FiltroHistorialInvalidoError,
  SinAmbitoPanelError,
  type Consultor,
  type PanelInstitucional,
} from '../aplicacion/panel.use-case';
import { PeriodoIndicadoresInvalidoError, type ConsultarIndicadores } from '../aplicacion/indicadores.use-case';
import type { IdentificarOperador } from './bandeja.routes';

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
 * Inicio e Historial del panel (P8): solo lectura para operador y administrador por cookie
 * institucional. Cada consulta resuelve el ambito vigente. Cambio 9: Indicadores con la misma sesion.
 */
export function crearRouterPanel(
  panel: PanelInstitucional,
  indicadores: ConsultarIndicadores,
  identificar: IdentificarOperador,
  logger: Logger,
) {
  const router = express.Router();

  const institucional = async (req: Request, res: Response, next: NextFunction) => {
    requestId(res);
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    try {
      const quien = await identificar({
        ...(req.get('authorization') !== undefined ? { authorization: req.get('authorization')! } : {}),
        ...(req.get('cookie') !== undefined ? { cookie: req.get('cookie')! } : {}),
      });
      if (quien.tipo === 'anonimo' || quien.tipo === 'invalido') {
        return responderError(res, 401, 'UNAUTHENTICATED', 'Tu sesión no es válida. Inicia sesión de nuevo.');
      }
      if (quien.tipo !== 'institucional') return responderError(res, 403, 'FORBIDDEN', 'No tienes permiso para esta consulta.');
      res.locals.consultor = { rol: quien.rol, usuarioId: quien.usuarioId } satisfies Consultor;
      next();
    } catch (e) {
      fallo(res, e);
    }
  };

  const fallo = (res: Response, e: unknown) => {
    if (e instanceof SinAmbitoPanelError) return responderError(res, 403, 'SIN_AMBITO', 'Tu cuenta no tiene una sede asignada.');
    if (e instanceof FiltroHistorialInvalidoError) {
      return responderError(res, 422, 'VALIDATION_ERROR', 'Revisa los filtros del historial.', { campos: e.campos });
    }
    if (e instanceof PeriodoIndicadoresInvalidoError) {
      return responderError(res, 422, 'VALIDATION_ERROR', 'Elige un periodo de 7, 30 o 90 días.', { campos: e.campos });
    }
    logger.registrar({ evento: 'error_interno', resultado: 'panel', error: e instanceof Error ? e.name : 'desconocido' });
    responderError(res, 503, 'SERVICE_UNAVAILABLE', 'El panel no está disponible por ahora. Inténtalo de nuevo.');
  };

  router.get('/panel/resumen', institucional, async (_req, res) => {
    try {
      res.status(200).json(await panel.resumen(res.locals.consultor as Consultor));
    } catch (e) {
      fallo(res, e);
    }
  });

  router.get('/panel/historial', institucional, async (req, res) => {
    try {
      const filtro = panel.filtro(req.query as Record<string, unknown>);
      res.status(200).json(await panel.historial(res.locals.consultor as Consultor, filtro));
    } catch (e) {
      fallo(res, e);
    }
  });

  router.get('/panel/indicadores', institucional, async (req, res) => {
    try {
      const periodo = indicadores.periodo(req.query as Record<string, unknown>);
      res.status(200).json(await indicadores.ejecutar(res.locals.consultor as Consultor, periodo));
    } catch (e) {
      fallo(res, e);
    }
  });

  return router;
}
