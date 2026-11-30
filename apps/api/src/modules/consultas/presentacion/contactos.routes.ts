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
import type { AdministrarContactos } from '../aplicacion/contactos.use-case';

const BASE = '/administrador/contactos';

/** Consolidacion 11 (RF25, RF36): contactos de emergencia. Solo el administrador; sin motivo. */
export function crearRouterContactos(admin: AdministrarContactos, acceso: AccesoAdministrador, logger: Logger): Router {
  const router = Router();
  router
    .route(BASE)
    .get(soloAdministrador(acceso, false), async (_req, res) => {
      res.status(200).json(await admin.consultar());
    })
    .post(soloAdministrador(acceso, true), ...cuerpoJson('4kb'), async (req, res) => {
      res.status(201).json(await admin.crear(req.body, actorDe(res)));
    })
    .all(noPermitido('GET, HEAD, POST'));
  router
    .route(`${BASE}/:id`)
    .patch(soloAdministrador(acceso, true), ...cuerpoJson('4kb'), async (req, res) => {
      res.status(200).json(await admin.cambiar(String(req.params.id ?? ''), req.body, actorDe(res)));
    })
    .all(noPermitido('PATCH'));
  router.use(BASE, manejarErroresAdministrador(logger, 'contactos'));
  return router;
}
