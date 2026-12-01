// Fachada publica del modulo Analisis (ADR-001, consolidacion 5): sugerencia de posibles duplicados por
// categoria, distancia y ventana configurables (RF13). Lee los demas modulos solo por puertos.
import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { ConsumidorEventos } from '../../compartido/eventos/eventos';
import type { Logger } from '../../compartido/logger';
import { ServicioSugerencias } from './aplicacion/sugerencias';
import type { CatalogosAnalisisPort, EnviosAnalisisPort, OperacionesAnalisisPort } from './aplicacion/puertos';
import { PrismaAnalisisAdapter } from './infraestructura/prisma-analisis.adapter';
import { crearRouterAnalisis, type OpcionesRutasAnalisis } from './presentacion/analisis.routes';
import { AdministrarParametrosDuplicados, type NombresActores } from './aplicacion/parametros-duplicados';
import { crearRouterParametrosDuplicados } from './presentacion/parametros-duplicados.routes';

export { CONSUMIDOR_DUPLICADOS, ServicioSugerencias, type VistaSugerencia } from './aplicacion/sugerencias';
/** Consolidacion 10: olvido de incidentes cerrados (conservacion). */
export { participanteConservacionAnalisis } from './infraestructura/prisma-conservacion.adapter';
export type {
  CatalogosAnalisisPort,
  EnviosAnalisisPort,
  EstadoIncidenteAnalisis,
  OperacionesAnalisisPort,
  ParticipacionAnalisis,
} from './aplicacion/puertos';
export {
  coincide,
  distanciaMetros,
  ESTADOS_SUGERENCIA,
  type EstadoSugerencia,
  type ParametrosDuplicados,
} from './dominio/duplicados';

export interface DependenciasModuloAnalisis {
  readonly operaciones: OperacionesAnalisisPort;
  readonly envios: EnviosAnalisisPort;
  readonly catalogos: CatalogosAnalisisPort;
  readonly identificar: OpcionesRutasAnalisis['identificar'];
  readonly origenWebPermitido: OpcionesRutasAnalisis['origenWebPermitido'];
  readonly logger: Logger;
  /** Consolidacion 11: nombres de actores (Identidad) para el historial de parametros. */
  readonly nombres?: NombresActores;
  readonly ahora?: () => Date;
}

export interface ModuloAnalisis {
  readonly router: Router;
  readonly sugerencias: ServicioSugerencias;
  /** `analisis.duplicados` sobre `EnrutamientoResuelto` y `HechoIncidente`. */
  consumidor(): ConsumidorEventos;
}

export function crearModuloAnalisisConPrisma(prisma: PrismaClient, d: DependenciasModuloAnalisis): ModuloAnalisis {
  const repositorio = new PrismaAnalisisAdapter(prisma);
  const sugerencias = new ServicioSugerencias({
    repositorio,
    operaciones: d.operaciones,
    envios: d.envios,
    catalogos: d.catalogos,
  });
  const router = crearRouterAnalisis({ identificar: d.identificar, origenWebPermitido: d.origenWebPermitido, sugerencias, logger: d.logger });
  const parametros = new AdministrarParametrosDuplicados(repositorio, d.nombres ?? (async () => new Map()), d.ahora ?? (() => new Date()));
  router.use(crearRouterParametrosDuplicados(parametros, { identificar: d.identificar, origenWebPermitido: d.origenWebPermitido }, d.logger));
  return {
    router,
    sugerencias,
    consumidor: () => sugerencias.consumidor(),
  };
}
