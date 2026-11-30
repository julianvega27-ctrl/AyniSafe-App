import { Router } from 'express';
import type { Logger } from '../../../compartido/logger';
import {
  manejarErroresAdministrador,
  noPermitido,
  soloAdministrador,
  type AccesoAdministrador,
} from '../../../compartido/http/administrador';
import type { ConsultarReglas } from '../aplicacion/consulta-reglas';

const BASE = '/administrador/reglas/enrutamiento';

/** Consolidacion 11 (RF24): matriz y tabla de prioridad vigentes, solo lectura y solo para el administrador. */
export function crearRouterReglas(reglas: ConsultarReglas, acceso: AccesoAdministrador, logger: Logger): Router {
  const router = Router();
  router
    .route(BASE)
    .get(soloAdministrador(acceso, false), async (_req, res) => {
      res.status(200).json(await reglas.ejecutar());
    })
    .all(noPermitido('GET, HEAD'));
  router.use(BASE, manejarErroresAdministrador(logger, 'reglas'));
  return router;
}
