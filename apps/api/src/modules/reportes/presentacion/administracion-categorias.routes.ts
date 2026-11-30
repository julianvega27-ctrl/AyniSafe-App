import { Router } from 'express';
import type { Logger } from '../../../compartido/logger';
import {
  actorDe,
  cuerpoJson,
  manejarErroresAdministrador,
  noPermitido,
  soloAdministrador,
  type AccesoAdministrador,
} from '../../../compartido/http/administrador';
import type { AdministrarCategorias } from '../aplicacion/administrar-categorias.use-case';

const BASE = '/administrador/categorias';

/** Consolidacion 11 (RF23): catalogo con estado e historial, y activacion auditada. Solo el administrador. */
export function crearRouterAdministracionCategorias(admin: AdministrarCategorias, acceso: AccesoAdministrador, logger: Logger): Router {
  const router = Router();
  router
    .route(BASE)
    .get(soloAdministrador(acceso, false), async (_req, res) => {
      res.status(200).json(await admin.consultar());
    })
    .all(noPermitido('GET, HEAD'));
  router
    .route(`${BASE}/:id`)
    .patch(soloAdministrador(acceso, true), ...cuerpoJson('4kb'), async (req, res) => {
      res.status(200).json({ categoria: await admin.cambiar(String(req.params.id ?? ''), req.body, actorDe(res)) });
    })
    .all(noPermitido('PATCH'));
  router.use(BASE, manejarErroresAdministrador(logger, 'categorias'));
  return router;
}
