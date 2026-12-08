// Fachada publica del modulo Operaciones: incidente unico (P4.1) y enrutamiento con participaciones
// por sede (P4.2); atencion institucional con asignaciones, transiciones e historial (P6).
import { randomBytes } from 'node:crypto';
import type { PrismaClient } from '../../generated/prisma/client';
import { ServicioIncidentes, type FuenteAleatoria, type IncidentesRepositorio } from './aplicacion/incidentes';
import { PrismaIncidentesAdapter } from './infraestructura/prisma-incidentes.adapter';
import { PrismaEnrutamientosAdapter } from './infraestructura/prisma-enrutamientos.adapter';
import {
  ServicioEnrutamiento,
  type DependenciasEnrutamiento,
  type DatosEnrutamientoPort,
  type SedesEnrutamientoPort,
} from './aplicacion/enrutamiento';
import { PrismaPublicadorEventos } from '../../compartido/eventos/prisma-eventos';
import { PrismaUnidadDeTrabajo } from '../../compartido/prisma-transaccion';
import { ServicioAtencion, type OperadoresPort } from './aplicacion/atencion';
import { PrismaAtencionAdapter } from './infraestructura/prisma-atencion.adapter';
import { ServicioPublicacion, type DatosPublicacionPort } from './aplicacion/publicacion';
import { PrismaPublicacionAdapter } from './infraestructura/prisma-publicacion.adapter';
import { conDespertar, conEventosDeHecho } from './aplicacion/hechos';
import type { ContextoTransaccional } from '../../compartido/transaccion';
import type { InstitucionDestino } from './dominio/matriz';

export { ServicioIncidentes, type IncidentesRepositorio, type FuenteAleatoria } from './aplicacion/incidentes';
export {
  ESTADOS_INCIDENTE,
  FORMATO_REFERENCIA,
  normalizarReferencia,
  ReferenciaNoDisponibleError,
  type EstadoIncidente,
  type Incidente,
} from './dominio/incidente';

export {
  CATEGORIAS_CON_REGLA,
  CategoriaSinReglaError,
  INSTITUCIONES_DESTINO,
  PAPELES,
  VERSION_MATRIZ,
  deduplicar,
  faltantesDesdeJson,
  planificar,
  planificarCondicionMedica,
  planificarReclasificacion,
  resolverDestinatarios,
  resultadoDe,
  type Destinatario,
  type Faltante,
  type InstitucionDestino,
  type Papel,
  type PlanCondicionMedica,
  type ParticipacionVigente,
  type PlanEnrutamiento,
  type PlanReclasificacion,
  type RespuestaMedica,
  type ResultadoEnrutamiento,
} from './dominio/matriz';

export {
  CONSUMIDOR_ENRUTAMIENTO,
  ConflictoEnrutamientoError,
  DesignacionInvalidaError,
  EVENTO_ENRUTAMIENTO_RESUELTO,
  EnrutamientoNoEncontradoError,
  IncidenteSinOriginalesError,
  ServicioEnrutamiento,
  validarDesignacion,
  type AmbitoBandeja,
  type DatosEnrutamientoPort,
  type DependenciasEnrutamiento,
  type FilaBandeja,
  type FiltroMapaOperativo,
  type ParticipacionVisible,
  type ParticipanteIncidente,
  type EnrutamientoGuardado,
  type EnrutamientosRepositorio,
  type PendienteFila,
  type SedesEnrutamientoPort,
} from './aplicacion/enrutamiento';

export {
  crearRouterEnrutamiento,
  type IdentificarAdministrador,
  type OpcionesRutasEnrutamiento,
  type VistaPendientesPort,
} from './presentacion/enrutamiento.routes';
export {
  crearRouterEvaluacionOperador,
  type OpcionesRutaEvaluacionOperador,
  type ResultadoAclaracionOperador,
} from './presentacion/evaluacion-operador.routes';

export {
  LIMITE_ASIGNACIONES,
  ServicioAtencion,
  type Asignacion,
  type AtencionRepositorio,
  type CierreCiudadano,
  type Hito,
  type OperadorAtencion,
  type OperadoresPort,
} from './aplicacion/atencion';
export {
  accionesPermitidas,
  RESULTADOS,
  VERIFICACIONES,
  type Accion,
  type Resultado,
  type Verificacion,
} from './dominio/atencion';
export { crearRouterAtencion, type OpcionesRutasAtencion } from './presentacion/atencion.routes';
export { ConsultarReglas, type NombresReglas } from './aplicacion/consulta-reglas';
export { crearRouterReglas } from './presentacion/reglas.routes';
export {
  ServicioPublicacion,
  type DatosPublicacionPort,
  type Publicacion,
  type PublicacionRepositorio,
  type VistaPublicacion,
} from './aplicacion/publicacion';
export {
  MINIMO_CONTEO,
  VIGENCIA_MS,
  type CausaRetiro,
} from './dominio/publicacion';
export { PrismaPublicacionAdapter } from './infraestructura/prisma-publicacion.adapter';
/** Consolidacion 10: vencimientos por cierre y pasos de conservacion de Operaciones. */
export { PrismaConservacionOperaciones } from './infraestructura/prisma-conservacion.adapter';
export { EVENTO_HECHO_INCIDENTE, conEventosDeHecho } from './aplicacion/hechos';
export {
  PrismaPanelAdapter,
  type ConteosArea,
  type ConteosPanel,
  type FiltroHistorial,
  type FilaHistorialPanel,
} from './infraestructura/prisma-panel.adapter';

/**
 * Publicacion controlada sobre PostgreSQL (P7). La instantanea toma los originales por el puerto
 * hacia Reportes; `lectura` sirve las lecturas publicas y operativas por los puertos de Consultas.
 */
export function crearPublicacionConPrisma(
  prisma: PrismaClient,
  datos: DatosPublicacionPort,
  ahora?: () => Date,
  /** P8: despierta el procesador tras confirmar (los hechos publican `HechoIncidente`). */
  despertarEntregas?: () => void,
): { readonly servicio: ServicioPublicacion; readonly lectura: PrismaPublicacionAdapter } {
  const lectura = new PrismaPublicacionAdapter(prisma);
  const enrutamientos = new PrismaEnrutamientosAdapter(prisma);
  const servicio = new ServicioPublicacion({
    repositorio: lectura,
    atencion: conEventosDeHecho(new PrismaAtencionAdapter(prisma), new PrismaPublicadorEventos()),
    // Consolidacion 4: la instantanea usa la categoria vigente (corregida), no la del envio original.
    datos: {
      async de(incidenteId) {
        const [d, vigentes] = await Promise.all([datos.de(incidenteId), enrutamientos.categorias([incidenteId])]);
        const categoriaId = vigentes.get(incidenteId);
        return d && categoriaId ? { ...d, categoriaId } : d;
      },
    },
    unidadDeTrabajo: unidadConDespertar(prisma, despertarEntregas),
    ...(ahora ? { ahora } : {}),
  });
  return { servicio, lectura };
}

function unidadConDespertar(prisma: PrismaClient, despertar?: () => void) {
  const unidad = new PrismaUnidadDeTrabajo(prisma);
  return despertar ? conDespertar(unidad, despertar) : unidad;
}
export {
  CONFIGURACION_PRIORIDAD,
  configuracionValida,
  PRIORIDADES,
  propuestaPrioridad,
  TABLA_PRIORIDAD,
  VERSION_PRIORIDAD,
  type Prioridad,
} from './dominio/prioridad';

/** Atencion institucional sobre PostgreSQL (P6). Los operadores llegan por la fachada de Identidad. */
export function crearAtencionConPrisma(prisma: PrismaClient, operadores: OperadoresPort, despertarEntregas?: () => void): ServicioAtencion {
  return new ServicioAtencion({
    // P8: cada entrada del historial publica `HechoIncidente` en la misma transaccion.
    repositorio: conEventosDeHecho(new PrismaAtencionAdapter(prisma), new PrismaPublicadorEventos()),
    operadores,
    unidadDeTrabajo: unidadConDespertar(prisma, despertarEntregas),
  });
}

/**
 * Segunda version (spec `consultas/archivo-panel`): entradas del historial de la restitucion y su retiro,
 * escritas por Operaciones (dueno de la tabla) dentro de la transaccion de Consultas, con su `HechoIncidente`.
 */
export interface HistorialRestituciones {
  registrar(
    tx: ContextoTransaccional,
    e: {
      readonly incidenteId: string;
      readonly accion: 'restituir' | 'retirar_restitucion';
      readonly actorUsuarioId: string;
      readonly institucion: string;
      readonly vigenteHasta: Date;
      readonly motivo: string;
    },
  ): Promise<void>;
}

export function crearHistorialRestituciones(prisma: PrismaClient): HistorialRestituciones {
  const repositorio = conEventosDeHecho(new PrismaAtencionAdapter(prisma), new PrismaPublicadorEventos());
  return {
    registrar: (tx, e) =>
      repositorio.registrar(tx, {
        incidenteId: e.incidenteId,
        accion: e.accion,
        actorTipo: 'administrador',
        actorUsuarioId: e.actorUsuarioId,
        institucion: e.institucion as InstitucionDestino,
        valorNuevo: e.accion === 'restituir' ? e.vigenteHasta.toISOString() : null,
        motivo: e.motivo,
      }),
  };
}

export interface ModuloOperaciones {
  readonly incidentes: ServicioIncidentes;
}

export function crearModuloOperaciones(
  repositorio: IncidentesRepositorio,
  aleatorio: FuenteAleatoria = (n) => randomBytes(n),
): ModuloOperaciones {
  return { incidentes: new ServicioIncidentes(repositorio, aleatorio) };
}

export function crearModuloOperacionesConPrisma(prisma: PrismaClient, aleatorio?: FuenteAleatoria): ModuloOperaciones {
  return crearModuloOperaciones(new PrismaIncidentesAdapter(prisma), aleatorio);
}

/** Enrutamiento sobre PostgreSQL (P4.2). Los puertos los cablea la composicion con las fachadas de Reportes e Identidad. */
export function crearEnrutamientoConPrisma(
  prisma: PrismaClient,
  puertos: {
    readonly datos: DatosEnrutamientoPort;
    readonly sedes: SedesEnrutamientoPort;
    readonly despertarEntregas?: () => void;
    readonly alCambiarPrincipal?: DependenciasEnrutamiento['alCambiarPrincipal'];
    /** Consolidacion 4: correccion de categoria. */
    readonly atencion?: DependenciasEnrutamiento['atencion'];
    readonly categorias?: DependenciasEnrutamiento['categorias'];
  },
): ServicioEnrutamiento {
  return new ServicioEnrutamiento({
    repositorio: new PrismaEnrutamientosAdapter(prisma),
    datos: puertos.datos,
    sedes: puertos.sedes,
    unidadDeTrabajo: new PrismaUnidadDeTrabajo(prisma),
    eventos: new PrismaPublicadorEventos(),
    ...(puertos.despertarEntregas ? { despertarEntregas: puertos.despertarEntregas } : {}),
    ...(puertos.atencion ? { atencion: puertos.atencion } : {}),
    ...(puertos.categorias ? { categorias: puertos.categorias } : {}),
    ...(puertos.alCambiarPrincipal ? { alCambiarPrincipal: puertos.alCambiarPrincipal } : {}),
  });
}
