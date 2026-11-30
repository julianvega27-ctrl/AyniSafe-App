import type { RequestHandler, Response, Router } from 'express';
import type { AdministrarCuentasUseCase } from '../aplicacion/administracion-cuentas.use-case';
import type { SesionInstitucionalActual } from '../aplicacion/consultar-sesion-institucional.use-case';
import { exigirJson, exigirRol, leerJson, responderError } from './middlewares';

const actorDe = (res: Response): string => (res.locals.sesionInstitucional as SesionInstitucionalActual).usuario.id;

function noPermitido(permitidos: string): RequestHandler {
  return (_req, res) => {
    res.setHeader('Allow', permitidos);
    responderError(res, 405, 'METHOD_NOT_ALLOWED', 'Método no admitido en este recurso.');
  };
}

/**
 * Consolidacion 11 (RF22, RF01): cuentas ciudadanas e invitacion de administradores. Solo el
 * administrador; las mutaciones exigen el origen web (CSRF). No existe un listado de ciudadanos.
 */
export function registrarRutasCuentas(
  router: Router,
  cuentas: AdministrarCuentasUseCase,
  autenticar: RequestHandler,
  origen: RequestHandler,
): void {
  const admin = [autenticar, exigirRol('administrador')];
  const mutacion = [...admin, origen];

  router
    .route('/administrador/cuentas')
    .get(...admin, async (req, res) => {
      const correo = Object.keys(req.query).every((k) => k === 'correo') ? req.query.correo : undefined;
      res.status(200).json({ cuenta: await cuentas.buscar(correo) });
    })
    .all(noPermitido('GET, HEAD'));

  router
    .route('/administrador/cuentas/:id')
    .patch(...mutacion, exigirJson, leerJson, async (req, res) => {
      const id = typeof req.params.id === 'string' ? req.params.id : '';
      res.status(200).json({ cuenta: await cuentas.cambiarEstado(id, req.body, actorDe(res)) });
    })
    .all(noPermitido('PATCH'));

  router
    .route('/administrador/administradores')
    .post(...mutacion, exigirJson, leerJson, async (req, res) => {
      await cuentas.invitarAdministrador(req.body);
      res.status(202).json({ estado: 'invitacion_encolada' });
    })
    .all(noPermitido('POST'));
}
