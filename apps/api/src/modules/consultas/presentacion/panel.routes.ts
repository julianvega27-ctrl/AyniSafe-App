import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { Logger } from '../../../compartido/logger';
import {
  FiltroHistorialInvalidoError,
  SinAmbitoPanelError,
  type Consultor,
  type PanelInstitucional,
} from '../aplicacion/panel.use-case';
import { FiltroIndicadoresNoPermitidoError, PeriodoIndicadoresInvalidoError, type ConsultarIndicadores } from '../aplicacion/indicadores.use-case';
import type { IdentificarOperador } from './bandeja.routes';
import { ExportacionNoPermitidaError, type ExportarIndicadores } from '../aplicacion/exportar-indicadores.use-case';
import { ListaAdministradorNoPermitidaError, type ListarIncidentesAdministrador } from '../aplicacion/incidentes-administrador.use-case';
import { actorDe, cuerpoJson, soloAdministrador, type AccesoAdministrador } from '../../../compartido/http/administrador';
import {
  ConsultaInformesInvalidaError,
  InformeNoDisponibleError,
  InformeNoPermitidoError,
  SinSedeInformesError,
  type InformesSede,
} from '../aplicacion/informes-sede.use-case';
import {
  IncidenteInexistenteError,
  IncidenteNoArchivadoError,
  RestitucionInexistenteError,
  RestitucionInvalidaError,
  RestitucionNoPermitidaError,
  RestitucionVigenteError,
  SedeNoParticipanteError,
  type RestituirIncidentes,
} from '../aplicacion/restituciones.use-case';

/** Rutas del administrador de la segunda version (cambio panel-admin-reportes-periodo). */
export interface RutasAdministradorPanel {
  readonly incidentes?: ListarIncidentesAdministrador;
  /** Restitucion: mutaciones con sesion de administrador y origen web (CSRF) de Identidad. */
  readonly restituciones?: { readonly casoDeUso: RestituirIncidentes; readonly acceso: AccesoAdministrador };
  /** Informes de sede: lista y descarga (operador y administrador) y quincenal (operador, origen web). */
  readonly informes?: { readonly casoDeUso: InformesSede; readonly origenWebPermitido: AccesoAdministrador['origenWebPermitido'] };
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
 * Inicio e Historial del panel (P8): solo lectura para operador y administrador por cookie
 * institucional. Cada consulta resuelve el ambito vigente. Cambio 9: Indicadores con la misma sesion.
 */
export function crearRouterPanel(
  panel: PanelInstitucional,
  indicadores: ConsultarIndicadores,
  identificar: IdentificarOperador,
  logger: Logger,
  exportar?: ExportarIndicadores,
  administrador: RutasAdministradorPanel = {},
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
      const mensaje = e.campos.includes('rango')
        ? 'El rango de fechas debe tener entre 1 y 366 días.'
        : 'Elige un periodo de 7, 30 o 90 días, o un rango de fechas válido, y revisa los filtros.';
      return responderError(res, 422, 'VALIDATION_ERROR', mensaje, { campos: e.campos });
    }
    if (e instanceof SinSedeInformesError) return responderError(res, 403, 'SIN_AMBITO', 'Tu cuenta no tiene una sede asignada.');
    if (e instanceof InformeNoDisponibleError) return responderError(res, 404, 'NOT_FOUND', 'Informe no disponible.');
    if (e instanceof InformeNoPermitidoError) return responderError(res, 403, 'FORBIDDEN', 'Solo un operador genera el informe quincenal de su sede.');
    if (e instanceof ConsultaInformesInvalidaError) {
      return responderError(res, 422, 'VALIDATION_ERROR', 'Revisa el periodo del informe.', { campos: e.campos });
    }
    if (e instanceof RestitucionInvalidaError) {
      return responderError(res, 422, 'VALIDATION_ERROR', 'Elige una sede participante y escribe un motivo de 10 a 500 caracteres.', { campos: e.campos });
    }
    if (e instanceof IncidenteInexistenteError) return responderError(res, 404, 'NOT_FOUND', 'Incidente no disponible.');
    if (e instanceof SedeNoParticipanteError) {
      return responderError(res, 422, 'SEDE_NO_PARTICIPANTE', 'Esa sede no participa en el incidente.');
    }
    if (e instanceof IncidenteNoArchivadoError) {
      return responderError(res, 409, 'INCIDENTE_NO_ARCHIVADO', 'El incidente sigue visible en el panel de esa sede; no hace falta restituirlo.');
    }
    if (e instanceof RestitucionVigenteError) {
      return responderError(res, 409, 'RESTITUCION_VIGENTE', 'Ya está restituido a esa sede.');
    }
    if (e instanceof RestitucionInexistenteError) {
      return responderError(res, 404, 'RESTITUCION_INEXISTENTE', 'La restitución no existe o ya no está vigente.');
    }
    if (e instanceof RestitucionNoPermitidaError || e instanceof ListaAdministradorNoPermitidaError) {
      return responderError(res, 403, 'FORBIDDEN', 'Solo el administrador puede hacer esta acción.');
    }
    if (e instanceof ExportacionNoPermitidaError) {
      return responderError(res, 403, 'FORBIDDEN', 'Solo el administrador puede exportar los indicadores.');
    }
    if (e instanceof FiltroIndicadoresNoPermitidoError) {
      return responderError(res, 403, 'FILTRO_NO_PERMITIDO', 'Solo el administrador puede filtrar por institución o sede.', { campos: e.campos });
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
      const consultor = res.locals.consultor as Consultor;
      const consulta = indicadores.consulta(req.query as Record<string, unknown>, consultor.rol);
      res.status(200).json(await indicadores.ejecutar(consultor, consulta));
    } catch (e) {
      fallo(res, e);
    }
  });

  // Exportacion a PDF (segunda version): mismas cifras y filtros que GET /panel/indicadores.
  if (exportar) {
    router.get('/panel/indicadores/pdf', institucional, async (req, res) => {
      try {
        const consultor = res.locals.consultor as Consultor;
        if (consultor.rol !== 'administrador') throw new ExportacionNoPermitidaError();
        const consulta = indicadores.consulta(req.query as Record<string, unknown>, consultor.rol);
        const { nombre, bytes } = await exportar.ejecutar(consultor, consulta);
        res
          .status(200)
          .set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nombre}"`, 'Content-Length': String(bytes.length) })
          .end(bytes);
      } catch (e) {
        fallo(res, e);
      }
    });
  }

  const lista = administrador.incidentes;
  if (lista) {
    router.get('/panel/admin/incidentes', institucional, async (req, res) => {
      try {
        res.status(200).json(await lista.ejecutar(res.locals.consultor as Consultor, req.query as Record<string, unknown>));
      } catch (e) {
        fallo(res, e);
      }
    });
  }

  const informes = administrador.informes;
  if (informes) {
    const pdf = (res: Response, nombre: string, bytes: Buffer) =>
      res
        .status(200)
        .set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nombre}"`, 'Content-Length': String(bytes.length) })
        .end(bytes);
    router.get('/panel/informes', institucional, async (req, res) => {
      try {
        res.status(200).json(await informes.casoDeUso.listar(res.locals.consultor as Consultor, req.query as Record<string, unknown>));
      } catch (e) {
        fallo(res, e);
      }
    });
    router.get('/panel/informes/:id', institucional, async (req, res) => {
      try {
        const { nombre, bytes } = await informes.casoDeUso.descargar(res.locals.consultor as Consultor, String(req.params.id));
        pdf(res, nombre, bytes);
      } catch (e) {
        fallo(res, e);
      }
    });
    router.post('/panel/informes/quincenal', institucional, ...cuerpoJson('1kb'), async (req, res) => {
      try {
        if (!informes.origenWebPermitido(req.get('origin'), req.get('sec-fetch-site'))) {
          return responderError(res, 403, 'FORBIDDEN_ORIGIN', 'Solicitud no admitida desde este origen.');
        }
        const { nombre, bytes, parte, partes } = await informes.casoDeUso.quincenal(res.locals.consultor as Consultor, req.body);
        // Informe dividido (tarea 5.6): la web pide las demas partes con `parte`.
        res.set({ 'X-Informe-Parte': String(parte), 'X-Informe-Partes': String(partes) });
        pdf(res, nombre, bytes);
      } catch (e) {
        fallo(res, e);
      }
    });
  }

  const restituciones = administrador.restituciones;
  if (restituciones) {
    const { casoDeUso, acceso } = restituciones;
    const admin = (res: Response): Consultor => ({ rol: 'administrador', usuarioId: actorDe(res) });
    router.post('/panel/admin/incidentes/:id/restituciones', soloAdministrador(acceso, true), ...cuerpoJson('4kb'), async (req, res) => {
      try {
        res.status(201).json(await casoDeUso.restituir(admin(res), String(req.params.id), req.body));
      } catch (e) {
        fallo(res, e);
      }
    });
    router.post(
      '/panel/admin/incidentes/:id/restituciones/:restitucionId/retiro',
      soloAdministrador(acceso, true),
      ...cuerpoJson('4kb'),
      async (req, res) => {
        try {
          res.status(200).json(await casoDeUso.retirar(admin(res), String(req.params.id), String(req.params.restitucionId), req.body));
        } catch (e) {
          fallo(res, e);
        }
      },
    );
  }

  return router;
}
