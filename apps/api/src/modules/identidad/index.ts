// Contratos y fachada publicos del modulo Identidad.
export {
  crearModuloIdentidad,
  crearModuloIdentidadConPrisma,
  type CatalogosExternos,
  type DependenciasIdentidad,
  type ModuloIdentidad,
} from './identidad.module';
export type { CatalogoIdsPort } from './aplicacion/puertos/organizacion.port';
export type { ConsultarAmbitoOperadorUseCase, OperadoresAtencionUseCase, SedesEnrutamientoUseCase } from './aplicacion/organizacion.use-case';
export type { OperadorAtencionVista } from './aplicacion/puertos/organizacion.port';
export type { AmbitoOperador, RequisitoDesignacion } from './dominio/organizacion';
export type { Solicitante } from './aplicacion/identificar-solicitante.use-case';
export type { ConsumoLimite, LimitadorPort, ResultadoLimite, TipoLimite } from './aplicacion/puertos/limitador.port';
/** Consolidacion 10: purga del historial de estado de cuentas (conservacion). */
export { purgaAuditoriaIdentidad } from './infraestructura/prisma-conservacion.adapter';
/** Consolidacion 12: eventos de organizacion que consume Alertas (C5). */
export { EVENTO_OPERADOR_SUSPENDIDO, EVENTO_SEDE_DESHABILITADA } from './infraestructura/prisma-organizacion.adapter';
