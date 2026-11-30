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
import type { AdministrarParametrosDuplicados } from '../aplicacion/parametros-duplicados';

const BASE = '/administrador/reglas/duplicados';

/** Consolidacion 11 (RF24, RF13): distancia y ventana de posibles duplicados. Solo el administrador. */
export function crearRouterParametrosDuplicados(admin: AdministrarParametrosDuplicados, acceso: AccesoAdministrador, logger: Logger): Router {
  const router = Router();
  router
    .route(BASE)
    .get(soloAdministrador(acceso, false), async (_req, res) => {
      res.status(200).json(await admin.consultar());
    })
    .put(soloAdministrador(acceso, true), ...cuerpoJson('4kb'), async (req, res) => {
      res.status(200).json(await admin.cambiar(req.body, actorDe(res)));
    })
    .all(noPermitido('GET, HEAD, PUT'));
  router.use(BASE, manejarErroresAdministrador(logger, 'parametros_duplicados'));
  return router;
}
