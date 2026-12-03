import type { Request, RequestHandler, Response, Router } from 'express';
import type {
  ActualizarPerfilInstitucionalUseCase,
  CambiarContrasenaInstitucionalUseCase,
  ConfirmarCambioCorreoUseCase,
  ConsultarPerfilInstitucionalUseCase,
  ContextoSesion,
  SolicitarCambioCorreoUseCase,
} from '../aplicacion/perfil-institucional.use-case';
import type { SesionInstitucionalActual } from '../aplicacion/consultar-sesion-institucional.use-case';
import { leerCookie, type ConfigCookie } from './cookies';
import { exigirJson, leerJson } from './middlewares';

export interface CasosDeUsoPerfilInstitucional {
  readonly consultar: ConsultarPerfilInstitucionalUseCase;
  readonly actualizar: ActualizarPerfilInstitucionalUseCase;
  readonly cambiarContrasena: CambiarContrasenaInstitucionalUseCase;
  readonly solicitarCorreo: SolicitarCambioCorreoUseCase;
  readonly confirmarCorreo: ConfirmarCambioCorreoUseCase;
}

const sesionDe = (res: Response): SesionInstitucionalActual => res.locals.sesionInstitucional as SesionInstitucionalActual;

/**
 * Perfil del propio usuario institucional (operador y administrador). No hay ruta con identificador: el
 * titular sale siempre de la sesion. Las mutaciones exigen el origen web (CSRF). La confirmacion del enlace
 * no exige cookie: el enlace puede abrirse en otro navegador y el token es la credencial.
 */
export function registrarRutasPerfilInstitucional(
  router: Router,
  casos: CasosDeUsoPerfilInstitucional,
  autenticar: RequestHandler,
  origen: RequestHandler,
  cookie: ConfigCookie,
): void {
  const contexto = (req: Request, res: Response): ContextoSesion => ({
    sesion: sesionDe(res),
    tokenSesion: leerCookie(req.get('cookie'), cookie.nombre) ?? '',
    ip: req.ip ?? 'desconocida',
  });

  router.get('/institucional/perfil', autenticar, async (_req, res) => {
    res.status(200).json(await casos.consultar.ejecutar(sesionDe(res).usuario.id));
  });

  router.patch('/institucional/perfil', origen, autenticar, exigirJson, leerJson, async (req, res) => {
    res.status(200).json(await casos.actualizar.ejecutar(sesionDe(res).usuario.id, req.body));
  });

  router.post('/institucional/perfil/contrasena', origen, autenticar, exigirJson, leerJson, async (req, res) => {
    await casos.cambiarContrasena.ejecutar(req.body, contexto(req, res));
    res.status(204).end();
  });

  // Respuesta uniforme: no revela si el correo nuevo ya pertenece a una cuenta.
  router.post('/institucional/perfil/correo', origen, autenticar, exigirJson, leerJson, async (req, res) => {
    await casos.solicitarCorreo.ejecutar(req.body, contexto(req, res));
    res.status(202).json({ estado: 'solicitud_recibida' });
  });

  router.post('/institucional/perfil/correo/confirmaciones', origen, exigirJson, leerJson, async (req, res) => {
    await casos.confirmarCorreo.ejecutar(req.body, req.ip ?? 'desconocida');
    res.status(204).end();
  });
}
