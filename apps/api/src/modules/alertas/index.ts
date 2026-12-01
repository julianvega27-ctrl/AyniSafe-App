// Fachada publica del modulo Alertas (P8, ADR-001/ADR-010): avisos por usuario y hecho, alertas
// preventivas por distrito, categoria y cercania, y entrega push opcional.
import type { Router } from 'express';
import type { PrismaClient } from '../../generated/prisma/client';
import type { ConsumidorEventos } from '../../compartido/eventos/eventos';
import { PrismaPublicadorEventos } from '../../compartido/eventos/prisma-eventos';
import type { Logger } from '../../compartido/logger';
import { PrismaUnidadDeTrabajo } from '../../compartido/prisma-transaccion';
import { GeneradorAvisos } from './aplicacion/generador-avisos';
import { EntregaPush } from './aplicacion/entrega-push';
import { LimpiezaAlertas, ServicioAvisos, ServicioDispositivos, ServicioPreferencias } from './aplicacion/servicios';
import type { CatalogosAvisoPort, IncidentesAvisoPort, ProveedorPush, UsuariosAvisoPort } from './aplicacion/puertos';
import { PrismaAvisosAdapter } from './infraestructura/prisma-avisos.adapter';
import { PrismaParametrosAlertasAdapter } from './infraestructura/prisma-parametros-alertas.adapter';
import { AdministrarParametrosAlertas, type NombresActores } from './aplicacion/parametros-alertas';
import { crearRouterParametrosAlertas } from './presentacion/parametros-alertas.routes';
import { crearRouterAlertas, type OpcionesRutasAlertas } from './presentacion/alertas.routes';

export { CONSUMIDOR_AVISOS, EVENTO_AVISO_CREADO, GeneradorAvisos } from './aplicacion/generador-avisos';
export { CONSUMIDOR_PUSH, EntregaPush, PushTransitorioError } from './aplicacion/entrega-push';
export { LimpiezaAlertas, ServicioAvisos, ServicioPreferencias, ServicioDispositivos, INTERVALO_LIMPIEZA_ALERTAS_MS } from './aplicacion/servicios';
export type {
  CatalogosAvisoPort,
  DatosIncidenteAviso,
  IncidentesAvisoPort,
  MensajePush,
  ProveedorPush,
  PublicacionAviso,
  ResultadoPush,
  UsuariosAvisoPort,
} from './aplicacion/puertos';
export { TIPOS_AVISO, type TipoAviso } from './dominio/avisos';
export { crearProveedorFcm } from './infraestructura/fcm-push';
/** Consolidacion 10: avisos del incidente en el expediente (conservacion). */
export { participanteConservacionAlertas } from './infraestructura/prisma-conservacion.adapter';

export interface DependenciasAlertas {
  readonly incidentes: IncidentesAvisoPort;
  readonly usuarios: UsuariosAvisoPort;
  readonly catalogos: CatalogosAvisoPort;
  readonly identificar: OpcionesRutasAlertas['identificar'];
  readonly origenWebPermitido: OpcionesRutasAlertas['origenWebPermitido'];
  readonly logger: Logger;
  /** Sin proveedor no se registra el consumidor push ni se publican `AvisoCreado`. */
  readonly push?: ProveedorPush;
  readonly despertarEntregas?: () => void;
  readonly ahora?: () => Date;
  /** Consolidacion 11: nombres de actores (Identidad) para el historial de parametros del administrador. */
  readonly nombres?: NombresActores;
}

export interface ModuloAlertas {
  readonly router: Router;
  readonly generador: GeneradorAvisos;
  readonly avisos: ServicioAvisos;
  readonly limpieza: LimpiezaAlertas;
  /** `alertas.avisos` y, con proveedor, `alertas.push`. */
  consumidores(): readonly ConsumidorEventos[];
}

export function crearModuloAlertasConPrisma(prisma: PrismaClient, d: DependenciasAlertas): ModuloAlertas {
  const repositorio = new PrismaAvisosAdapter(prisma);
  const parametros = new PrismaParametrosAlertasAdapter(prisma);
  const ahora = d.ahora;
  const generador = new GeneradorAvisos({
    repositorio,
    incidentes: d.incidentes,
    usuarios: d.usuarios,
    catalogos: d.catalogos,
    unidadDeTrabajo: new PrismaUnidadDeTrabajo(prisma),
    eventos: new PrismaPublicadorEventos(),
    logger: d.logger,
    conPush: d.push !== undefined,
    ...(d.despertarEntregas ? { despertarEntregas: d.despertarEntregas } : {}),
    parametros,
    ...(ahora ? { ahora } : {}),
  });
  const avisos = new ServicioAvisos(repositorio, ahora);
  const preferencias = new ServicioPreferencias(repositorio, d.catalogos, ahora);
  const dispositivos = new ServicioDispositivos(repositorio);
  const entrega = d.push
    ? new EntregaPush({ repositorio, incidentes: d.incidentes, usuarios: d.usuarios, proveedor: d.push, parametros, ...(ahora ? { ahora } : {}) })
    : null;
  const router = crearRouterAlertas({
    identificar: d.identificar,
    origenWebPermitido: d.origenWebPermitido,
    avisos,
    preferencias,
    dispositivos,
    logger: d.logger,
  });
  const admin = new AdministrarParametrosAlertas(parametros, d.nombres ?? (async () => new Map()), ahora ?? (() => new Date()));
  router.use(crearRouterParametrosAlertas(admin, { identificar: d.identificar, origenWebPermitido: d.origenWebPermitido }, d.logger));
  return {
    router,
    generador,
    avisos,
    limpieza: new LimpiezaAlertas(repositorio, d.usuarios, d.logger, ahora),
    consumidores: () => [generador.consumidor(), ...(entrega ? [entrega.consumidor()] : [])],
  };
}
