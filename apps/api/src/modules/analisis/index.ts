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

export { CONSUMIDOR_DUPLICADOS, ServicioSugerencias, type VistaSugerencia } from './aplicacion/sugerencias';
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
}

export interface ModuloAnalisis {
  readonly router: Router;
  readonly sugerencias: ServicioSugerencias;
  /** `analisis.duplicados` sobre `EnrutamientoResuelto` y `HechoIncidente`. */
  consumidor(): ConsumidorEventos;
}

export function crearModuloAnalisisConPrisma(prisma: PrismaClient, d: DependenciasModuloAnalisis): ModuloAnalisis {
  const sugerencias = new ServicioSugerencias({
    repositorio: new PrismaAnalisisAdapter(prisma),
    operaciones: d.operaciones,
    envios: d.envios,
    catalogos: d.catalogos,
  });
  return {
    router: crearRouterAnalisis({ identificar: d.identificar, origenWebPermitido: d.origenWebPermitido, sugerencias, logger: d.logger }),
    sugerencias,
    consumidor: () => sugerencias.consumidor(),
  };
}
