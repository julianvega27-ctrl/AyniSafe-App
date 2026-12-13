import { PrismaExclusionTareas } from './compartido/tareas/prisma-exclusion';
import { CoordinadorConservacion } from './compartido/conservacion/coordinador';
import { PrismaTareasConservacion } from './compartido/conservacion/prisma-tareas';
import { participanteConservacionEventos, purgaOutbox } from './compartido/eventos/conservacion-eventos';
import { PrismaPublicadorEventos } from './compartido/eventos/prisma-eventos';
import type { Logger } from './compartido/logger';
import type { AccesoAdministrador } from './compartido/http/administrador';
import { PrismaUnidadDeTrabajo } from './compartido/prisma-transaccion';
import {
  distritosPiloto,
  type AmbitoPanel,
  type CacheConsultas,
  type ModuloConsultas,
  type OpcionesBandeja,
  type OpcionesContactoPublico,
  type OpcionesContactos,
  type OpcionesMapaPublico,
  type OpcionesPanel,
  type OpcionesSeguimiento, purgaAuditoriaConsultas, purgaInformesConsultas, participanteConservacionConsultas, PdfmakeAdapter, PrismaAuditoriaInformesAdapter,
  PrismaArchivoPanelAdapter, PrismaRestitucionesAdapter, filtroArchivo, type ArchivoPanelPort,
  PrismaInformesAdapter, type FuenteInformes } from './modules/consultas';
import type { ModuloIdentidad } from './modules/identidad';
import { Router } from 'express';
import {
  crearAtencionConPrisma,
  crearPublicacionConPrisma,
  PrismaPanelAdapter,
  type PrismaPublicacionAdapter,
  type ServicioPublicacion,
  crearEnrutamientoConPrisma,
  crearRouterAtencion,
  crearRouterEnrutamiento,
  ConsultarReglas,
  crearRouterReglas,
  type ServicioAtencion,
  type EstadoIncidente,
  type InstitucionDestino,
  type Papel,
  crearRouterEvaluacionOperador,
  type ResultadoAclaracionOperador,
  normalizarReferencia,
  type ModuloOperaciones,
  type ServicioEnrutamiento, PrismaConservacionOperaciones, crearHistorialRestituciones } from './modules/operaciones';
import {
  EvaluacionCerradaError,
  EvaluacionNoEncontradaError,
  ValidacionEvaluacionError,
  type DependenciasRegistroIncidentes,
  type ModuloReportes,
  type TerritorioEnvio,
  type TerritorioPort, PrismaConservacionReportes } from './modules/reportes';
import type { PrismaClient } from './generated/prisma/client';
import { purgaAuditoriaIdentidad } from './modules/identidad';
import { crearModuloAlertasConPrisma, type ModuloAlertas, type ProveedorPush, participanteConservacionAlertas } from './modules/alertas';
import { crearModuloAnalisisConPrisma, type ModuloAnalisis, type ParticipacionAnalisis, participanteConservacionAnalisis } from './modules/analisis';

/**
 * Raiz de composicion entre modulos (P4.1). Conecta las fachadas de Identidad, Consultas y Operaciones
 * con los puertos del registro de Reportes. La usan `main.ts` y el arnes de pruebas; ningun modulo
 * importa internos de otro.
 */
export function puertoTerritorio(consultas: ModuloConsultas): TerritorioPort {
  const nombres = new Map(distritosPiloto().map((d) => [d.id, d.nombre]));
  return {
    async resolver(latitud, longitud): Promise<TerritorioEnvio> {
      const r = await consultas.territorio.resolverParaRegistro(latitud, longitud);
      if (!r) return { estado: 'pendiente', distritoId: null, motivo: 'sin_cartografia', version: null };
      return r.estado === 'resuelto'
        ? { estado: 'resuelto', distritoId: r.distrito.id, motivo: null, version: r.version }
        : { estado: 'pendiente', distritoId: null, motivo: r.motivo, version: r.version };
    },
    nombreDistrito: (id) => nombres.get(id) ?? null,
  };
}

export function dependenciasRegistro(
  prisma: PrismaClient,
  modulos: {
    readonly identidad: ModuloIdentidad;
    readonly consultas: ModuloConsultas;
    readonly operaciones: ModuloOperaciones;
    /** Recalculo por la condicion medica (P5.1); sin el, Reportes no ofrece aclaraciones. */
    readonly enrutamiento?: ServicioEnrutamiento;
  },
  despertarEntregas: () => void,
  logger: Logger,
): DependenciasRegistroIncidentes {
  const { enrutamiento } = modulos;
  return {
    incidentes: modulos.operaciones.incidentes,
    ...(enrutamiento ? { condicionMedica: { aplicar: (tx, cambio) => enrutamiento.aplicarCondicionMedica(tx, cambio) } } : {}),
    idPorReferencia: async (texto: string) => {
      const referencia = normalizarReferencia(texto);
      return referencia ? ((await modulos.operaciones.incidentes.porReferencia(referencia))?.id ?? null) : null;
    },
    territorio: puertoTerritorio(modulos.consultas),
    // consolidacion-telefono-contacto: telefono autorizado de la cuenta, para la entrega auditada.
    telefonoAutorizado: modulos.identidad.telefonoAutorizado,
    limitador: modulos.identidad.limitador,
    identificarSolicitante: modulos.identidad.identificarSolicitante,
    administracion: { acceso: accesoAdministrador(modulos.identidad), nombres: modulos.identidad.cuentasInstitucionales.nombres },
    eventos: new PrismaPublicadorEventos(),
    unidadDeTrabajo: new PrismaUnidadDeTrabajo(prisma),
    despertarEntregas,
    logger,
  };
}

/**
 * Puertos del seguimiento ciudadano de Consultas. Reportes se compone despues de Consultas (su registro
 * usa el territorio), por eso sus lecturas se resuelven al usarse mediante `obtenerReportes`.
 */
export function opcionesSeguimiento(
  modulos: {
    readonly identidad: ModuloIdentidad;
    readonly operaciones: ModuloOperaciones;
    /** Institucion responsable (P4.2); sin el, se informa pendiente. */
    readonly enrutamiento?: ServicioEnrutamiento;
    /** Hitos y cierre (P6); sin ella, las actuaciones se informan pendientes. */
    readonly atencion?: ServicioAtencion;
  },
  obtenerReportes: () => ModuloReportes,
  logger: Logger,
): OpcionesSeguimiento {
  const { atencion } = modulos;
  const categoriasVigentes = (ids: readonly string[]): Promise<ReadonlyMap<string, string>> =>
    modulos.enrutamiento && ids.length ? modulos.enrutamiento.categorias(ids) : Promise.resolve(new Map());
  const lectura = () => {
    const l = obtenerReportes().lectura;
    if (!l) throw new Error('Reportes sin lectura de envios compuesta');
    return l;
  };
  return {
    // Consolidacion 4: el seguimiento muestra la categoria vigente (corregida), no la del envio original.
    envios: {
      async listarDeAutor(usuarioId, despuesDe, limite) {
        const filas = await lectura().listarDeAutor(usuarioId, despuesDe, limite);
        const vigentes = await categoriasVigentes(filas.map((f) => f.incidenteId));
        return filas.map((f) => ({ ...f, categoriaId: vigentes.get(f.incidenteId) ?? f.categoriaId }));
      },
      async detalleDeAutor(usuarioId, incidenteId) {
        const d = await lectura().detalleDeAutor(usuarioId, incidenteId);
        if (!d) return d;
        const vigentes = await categoriasVigentes([incidenteId]);
        return { ...d, categoriaId: vigentes.get(incidenteId) ?? d.categoriaId };
      },
      async verificarCodigo(incidenteId, codigo) {
        const v = await lectura().verificarCodigo(incidenteId, codigo);
        if (!v || !incidenteId) return v;
        const vigentes = await categoriasVigentes([incidenteId]);
        return { ...v, categoriaId: vigentes.get(incidenteId) ?? v.categoriaId };
      },
    },
    incidentes: {
      normalizarReferencia: (texto) => normalizarReferencia(texto),
      porReferencia: (referencia) => modulos.operaciones.incidentes.porReferencia(referencia),
      estados: (ids) => modulos.operaciones.incidentes.estados(ids),
    },
    categorias: {
      nombres: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
    },
    ...(modulos.enrutamiento ? { responsables: responsablesDe(modulos.enrutamiento, modulos.identidad) } : {}),
    ...(atencion
      ? {
          atencion: {
            cierres: (ids: readonly string[]) => atencion.cierres(ids),
            nombresInstituciones: () => modulos.identidad.sedesEnrutamiento.nombresInstituciones(),
          },
        }
      : {}),
    evaluacion: { vistaAutor: (incidenteId, abierto) => lecturaEvaluacion(obtenerReportes).vistaAutor(incidenteId, abierto) },
    evidencias: puertoEvidencias(obtenerReportes),
    limitador: modulos.identidad.limitador,
    identificar: modulos.identidad.identificarSolicitante,
    logger,
  };
}

function responsablesDe(enrutamiento: ServicioEnrutamiento, identidad: ModuloIdentidad) {
  return {
    async deIncidentes(ids: readonly string[]) {
      const principales = await enrutamiento.principales(ids);
      if (principales.size === 0) return new Map<string, { id: string; nombre: string }>();
      const nombres = await identidad.sedesEnrutamiento.nombresInstituciones();
      return new Map([...principales].map(([id, inst]) => [id, { id: inst, nombre: nombres.get(inst) ?? inst }]));
    },
  };
}

/**
 * Bandeja del operador (P4.2): ambito de Identidad, participaciones de Operaciones y originales de
 * Reportes. Reportes se resuelve al usarse.
 */
export function opcionesBandeja(
  identidad: ModuloIdentidad,
  enrutamiento: ServicioEnrutamiento,
  obtenerReportes: () => ModuloReportes,
  logger: Logger,
  atencion?: ServicioAtencion,
  /** P7 grupo B: lectura de publicaciones para el mapa operativo. */
  publicaciones?: PrismaPublicacionAdapter,
  /** Segunda version: archivo del panel tras el informe mensual de la sede. */
  archivo?: ArchivoPanelPort,
): OpcionesBandeja {
  return {
    ...(archivo ? { archivo } : {}),
    ...(publicaciones
      ? {
          mapaOperativo: {
            participaciones: (ambito, filtro, limite) => enrutamiento.mapa(ambito, filtro, limite),
            async puntos(ids) {
              const lectura = obtenerReportes().lectura;
              if (!lectura) throw new Error('Reportes sin lectura de envios compuesta');
              const u = await lectura.ubicaciones(ids);
              return new Map([...u].map(([id, x]) => [id, { latitud: x.latitud, longitud: x.longitud }]));
            },
            publicaciones: (ids) => publicaciones.vigentesDe(ids, new Date()),
          },
        }
      : {}),
    ...(atencion
      ? {
          atencion: {
            vista: (p, operadorId) =>
              atencion.vistaOperador(
                {
                  incidenteId: p.incidenteId,
                  institucion: p.institucion as InstitucionDestino,
                  sedeId: p.sedeId,
                  papel: p.papel as Papel,
                  estado: p.estado as EstadoIncidente,
                  vinculado: p.vinculado,
                },
                operadorId,
              ),
          },
        }
      : {}),
    ambito: {
      async de(usuarioId) {
        const a = await identidad.consultarAmbitoOperador.ejecutar(usuarioId);
        return a
          ? { sedeId: a.sede.id, distritos: a.distritos, categorias: a.categorias, habilitadaAtencion: a.habilitadaAtencion }
          : null;
      },
    },
    participaciones: {
      bandeja: (ambito, despuesDe, limite, filtro) => enrutamiento.bandeja(ambito, despuesDe, limite, filtro),
      participacionDe: (ambito, id) => enrutamiento.participacionDe(ambito, id),
    },
    originales: {
      async resumenOperativo(ids) {
        const lectura = obtenerReportes().lectura;
        if (!lectura) throw new Error('Reportes sin lectura de envios compuesta');
        return lectura.resumenOperativo(ids);
      },
    },
    categorias: {
      nombres: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
    },
    evaluacion: {
      condiciones: (ids) => lecturaEvaluacion(obtenerReportes).condicionesVigentes(ids),
      detalleSanitario: (incidenteId, usuarioId) => lecturaEvaluacion(obtenerReportes).detalleSanitario(incidenteId, usuarioId),
    },
    evidencias: puertoEvidencias(obtenerReportes),
    contacto: {
      contacto: async (incidenteId, operadorId) => (await obtenerReportes().lecturaContacto?.contacto(incidenteId, operadorId)) ?? null,
    },
    identificar: identidad.identificarSolicitante,
    logger,
  };
}

/** Fotos (P5.2) por la fachada de Reportes; sin lectura compuesta, sin fotos. */
function puertoEvidencias(obtenerReportes: () => ModuloReportes) {
  return {
    metadatos: async (ids: readonly string[]) => obtenerReportes().lecturaEvidencias?.metadatos(ids) ?? new Map(),
    contenido: async (incidenteId: string, evidenciaId: string, lector: { readonly usuarioId: string; readonly rol: 'operador' | 'ciudadano' }) =>
      obtenerReportes().lecturaEvidencias?.contenido(incidenteId, evidenciaId, lector) ?? null,
  };
}

/**
 * Segunda version: datos del informe de sede (spec `consultas/informes-sede`). Operaciones da los
 * incidentes de la sede; Reportes, los originales, el informante, las fotos (solo su cantidad) y la
 * cantidad de heridos; Identidad, el nombre y el telefono autorizado de una cuenta y las sedes.
 */
function fuenteInformes(
  lectura: PrismaPanelAdapter,
  obtenerReportes: () => ModuloReportes,
  identidad: ModuloIdentidad,
  distritos: ReadonlyMap<string, string>,
): FuenteInformes {
  const envios = () => {
    const l = obtenerReportes().lectura;
    if (!l) throw new Error('Reportes sin lectura de envios compuesta');
    return l;
  };
  return {
    pares: (desde, hasta) => lectura.paresInforme(desde, hasta),
    incidentes: (sedeId, inicio, fin) => lectura.incidentesInforme(sedeId, inicio, fin),
    async originales(ids) {
      const [resumen, ubicaciones, informantes] = await Promise.all([envios().resumenOperativo(ids), envios().ubicaciones(ids), envios().informantes(ids)]);
      const r = new Map<string, Awaited<ReturnType<FuenteInformes['originales']>> extends ReadonlyMap<string, infer V> ? V : never>();
      for (const [id, inf] of informantes) {
        const u = ubicaciones.get(id);
        r.set(id, {
          descripcion: resumen.get(id)?.descripcion ?? null,
          punto: u ? { latitud: u.latitud, longitud: u.longitud } : null,
          categoriaOriginalId: inf.categoriaId,
          modalidad: inf.modalidad,
          telefonoInvitado: inf.telefonoContacto,
          autorUsuarioId: inf.autorUsuarioId,
        });
      }
      return r;
    },
    async fotografias(ids) {
      const m = (await obtenerReportes().lecturaEvidencias?.metadatos(ids)) ?? new Map();
      return new Map([...m].map(([id, lista]) => [id, lista.length]));
    },
    async heridos(ids) {
      const c = await lecturaEvaluacion(obtenerReportes).condicionesVigentes(ids);
      return new Map([...c].map(([id, x]) => [id, x.cantidadHeridos]));
    },
    informanteCuenta: (usuarioId) => identidad.informanteCuenta(usuarioId),
    sedes: () => identidad.sedesEnrutamiento.describirSedes(),
    categorias: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
    distritos: () => distritos,
  };
}

function lecturaEvaluacion(obtenerReportes: () => ModuloReportes) {
  const evaluacion = obtenerReportes().evaluacion;
  if (!evaluacion) throw new Error('Reportes sin evaluacion compuesta');
  return evaluacion.lectura;
}

/**
 * Enrutamiento de Operaciones (P4.2): originales por la fachada de Reportes y sedes por la de
 * Identidad. Reportes se compone despues (su registro despierta el procesador), por eso se resuelve
 * al usarse mediante `obtenerReportes`.
 */
export function enrutamientoDe(
  prisma: PrismaClient,
  identidad: ModuloIdentidad,
  obtenerReportes: () => ModuloReportes,
  despertarEntregas: () => void,
  /** P6 grupo D: asignacion automatica al operador unico de la principal. */
  atencion?: ServicioAtencion,
): ServicioEnrutamiento {
  return crearEnrutamientoConPrisma(prisma, {
    datos: {
      async de(incidenteId) {
        const lectura = obtenerReportes().lectura;
        if (!lectura) throw new Error('Reportes sin lectura de envios compuesta');
        const d = await lectura.datosEnrutamiento(incidenteId);
        if (!d) return null;
        return {
          categoriaId: d.categoriaId,
          distritoId: d.territorio.estado === 'resuelto' ? d.territorio.distritoId : null,
          heridos: d.heridos,
          atencionMedica: d.atencionMedica,
        };
      },
      async condicionBloqueada(tx, incidenteId) {
        const evaluacion = obtenerReportes().evaluacion;
        if (!evaluacion) throw new Error('Reportes sin evaluacion compuesta');
        return evaluacion.lectura.condicionBloqueada(tx, incidenteId);
      },
    },
    sedes: {
      elegibles: (institucion, distritoId, categoriaId) => identidad.sedesEnrutamiento.elegibles(institucion, distritoId, categoriaId),
      designable: (sedeId, institucion) => identidad.sedesEnrutamiento.designable(sedeId, institucion),
    },
    despertarEntregas,
    ...(atencion
      ? {
          alCambiarPrincipal: (tx, incidenteId) => atencion.autoAsignarPrincipal(tx, incidenteId),
          // Consolidacion 4: la atencion autoriza y aplica sus efectos; el catalogo activo es de Reportes.
          atencion,
          categorias: { activa: async (id: string) => (await obtenerReportes().categorias.idsActivos()).has(id) },
        }
      : {}),
  });
}

/** Ambito vigente del operador para Operaciones (sede habilitada), o null. */
function ambitoOperador(identidad: ModuloIdentidad) {
  return async (usuarioId: string) => {
    const a = await identidad.consultarAmbitoOperador.ejecutar(usuarioId);
    return a && a.habilitadaAtencion ? { sedeId: a.sede.id, distritos: a.distritos, categorias: a.categorias } : null;
  };
}

/**
 * Aclaracion del operador por la fachada de Reportes (P5.1). Traduce sus errores a un resultado para
 * que Operaciones no importe Reportes. La respuesta solo lleva el resumen de heridos.
 */
function aclararComoOperador(obtenerReportes: () => ModuloReportes) {
  return async (
    incidenteId: string,
    autor: { readonly usuarioId: string; readonly institucion: string },
    entrada: unknown,
  ): Promise<ResultadoAclaracionOperador> => {
    const aclarar = obtenerReportes().evaluacion?.aclarar;
    if (!aclarar) throw new Error('Reportes sin aclaraciones compuestas');
    try {
      const r = await aclarar.ejecutar(incidenteId, { origen: 'operador', ...autor }, entrada);
      const i = r.instantanea;
      return {
        tipo: 'ok',
        version: r.version,
        nueva: r.nueva,
        samuIncorporado: r.samuIncorporado,
        condicionMedica: { heridos: i.heridos, atencionMedica: i.atencionMedica, cantidadHeridos: i.cantidadHeridos },
      };
    } catch (e) {
      if (e instanceof ValidacionEvaluacionError) return { tipo: 'validacion', campos: e.campos };
      if (e instanceof EvaluacionNoEncontradaError) return { tipo: 'no_encontrado' };
      if (e instanceof EvaluacionCerradaError) return { tipo: 'cerrado' };
      throw e;
    }
  };
}

/**
 * Publicacion controlada (P7): la instantanea toma categoria, distrito, punto y ocurrencia por la
 * fachada de Reportes; Operaciones guarda solo el centro de la celda. Reportes se resuelve al usarse.
 */
export function publicacionDe(prisma: PrismaClient, obtenerReportes: () => ModuloReportes, ahora?: () => Date, despertarEntregas?: () => void) {
  return crearPublicacionConPrisma(
    prisma,
    {
      async de(incidenteId) {
        const lectura = obtenerReportes().lectura;
        if (!lectura) throw new Error('Reportes sin lectura de envios compuesta');
        return (await lectura.ubicaciones([incidenteId])).get(incidenteId) ?? null;
      },
    },
    ahora,
    despertarEntregas,
  );
}

/** Mapa publico (P7): instantaneas vigentes de Operaciones y nombres de categorias de Reportes. */
export function opcionesMapaPublico(
  lectura: PrismaPublicacionAdapter,
  obtenerReportes: () => ModuloReportes,
  logger: Logger,
  ahora?: () => Date,
): OpcionesMapaPublico {
  return {
    publicaciones: {
      puntos: (f) => lectura.puntosPublicos(f),
      conteos: (f) => lectura.conteosReservados(f),
    },
    categorias: {
      nombres: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
    },
    logger,
    ...(ahora ? { ahora } : {}),
  };
}

/** Atencion institucional (P6) con los operadores de la fachada de Identidad. */
export function atencionDe(prisma: PrismaClient, identidad: ModuloIdentidad, despertarEntregas?: () => void): ServicioAtencion {
  return crearAtencionConPrisma(
    prisma,
    {
      describir: (ids) => identidad.operadoresAtencion.describir(ids),
      deSedes: (sedeIds) => identidad.operadoresAtencion.deSedes(sedeIds),
    },
    despertarEntregas,
  );
}

/**
 * Rutas de Operaciones: pendientes del administrador (P4.2), precision de la condicion medica (P5.1)
 * y atencion institucional (P6).
 */
export function routerOperaciones(
  enrutamiento: ServicioEnrutamiento,
  identidad: ModuloIdentidad,
  obtenerReportes: () => ModuloReportes,
  logger: Logger,
  atencion?: ServicioAtencion,
  operacionesIncidentes?: ModuloOperaciones['incidentes'],
  publicacion?: ServicioPublicacion,
) {
  const distritos = new Map(distritosPiloto().map((d) => [d.id, d.nombre]));
  const router = Router();
  // Consolidacion 11: matriz y tabla de prioridad vigentes, de solo lectura para el administrador.
  const reglas = new ConsultarReglas({
    categorias: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
    instituciones: () => identidad.sedesEnrutamiento.nombresInstituciones(),
  });
  router.use(crearRouterReglas(reglas, accesoAdministrador(identidad), logger));
  if (atencion) {
    router.use(crearRouterAtencion(atencion, enrutamiento, {
      identificar: identidad.identificarSolicitante,
      origenWebPermitido: identidad.origenWebPermitido,
      ambito: ambitoOperador(identidad),
      idPorReferencia: async (texto) => {
        const referencia = normalizarReferencia(texto);
        return referencia ? ((await operacionesIncidentes?.porReferencia(referencia))?.id ?? null) : null;
      },
      ...(publicacion ? { publicacion } : {}),
      logger,
    }));
  }
  router.use(
    crearRouterEvaluacionOperador(enrutamiento, {
      identificar: identidad.identificarSolicitante,
      origenWebPermitido: identidad.origenWebPermitido,
      ambito: ambitoOperador(identidad),
      aclarar: aclararComoOperador(obtenerReportes),
      logger,
    }),
  );
  router.use(crearRouterEnrutamiento(enrutamiento, {
    identificar: identidad.identificarSolicitante,
    origenWebPermitido: identidad.origenWebPermitido,
    vista: {
      nombresCategorias: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
      nombreDistrito: (id) => distritos.get(id) ?? null,
      async motivoTerritorial(incidenteId) {
        const d = await obtenerReportes().lectura?.datosEnrutamiento(incidenteId);
        return d && d.territorio.estado === 'pendiente' ? d.territorio.motivo : null;
      },
    },
    logger,
  }));
  return router;
}

/**
 * Alertas (P8): datos del incidente por las fachadas de Operaciones y Reportes, destinatarios por la de
 * Identidad y catalogos con nombres. Reportes se resuelve al usarse.
 */
export function alertasDe(
  prisma: PrismaClient,
  m: {
    readonly identidad: ModuloIdentidad;
    readonly operaciones: ModuloOperaciones;
    readonly enrutamiento: ServicioEnrutamiento;
    readonly publicaciones: PrismaPublicacionAdapter;
    readonly obtenerReportes: () => ModuloReportes;
    /** Consolidacion 12 (C5): tareas de reasignacion para los avisos al administrador. */
    readonly atencion?: ServicioAtencion;
  },
  o: {
    readonly logger: Logger;
    readonly despertarEntregas?: () => void;
    readonly push?: ProveedorPush;
    readonly ahora?: () => Date;
  },
): ModuloAlertas {
  const ahora = o.ahora ?? (() => new Date());
  const distritos = new Map(distritosPiloto().map((d) => [d.id, d.nombre]));
  return crearModuloAlertasConPrisma(prisma, {
    incidentes: {
      async datos(incidenteId) {
        const lectura = m.obtenerReportes().lectura;
        if (!lectura) throw new Error('Reportes sin lectura de envios compuesta');
        const [estados, originales, vigentes] = await Promise.all([
          m.operaciones.incidentes.estados([incidenteId]),
          lectura.datosAviso([incidenteId]),
          m.enrutamiento.categorias([incidenteId]),
        ]);
        const e = estados.get(incidenteId);
        const d = originales.get(incidenteId);
        // Consolidacion 4: categoria vigente (corregida) si el incidente ya se enruto.
        const categoriaId = vigentes.get(incidenteId) ?? d?.categoriaId;
        return e && d && categoriaId
          ? { referencia: e.referencia, estado: e.estado, categoriaId, distritoId: d.distritoId, autorUsuarioId: d.autorUsuarioId }
          : null;
      },
      participantes: (incidenteId) => m.enrutamiento.participantes(incidenteId),
      ...(m.atencion ? { asignacionesPorReasignar: () => m.atencion!.porReasignar() } : {}),
      async publicacion(incidenteId) {
        const p = await m.publicaciones.deIncidente(null, incidenteId);
        if (!p) return null;
        return {
          vigente: p.estado === 'VIGENTE' && p.venceEn.getTime() > ahora().getTime(),
          reservada: p.reservada,
          categoriaId: p.categoriaId,
          distritoId: p.distritoId,
          latitud: p.latitud,
          longitud: p.longitud,
          ocurridoEn: p.ocurridoEn,
        };
      },
    },
    usuarios: {
      async operadoresDeSedes(sedeIds) {
        const ops = await m.identidad.operadoresAtencion.deSedes(sedeIds);
        return ops.filter((x) => x.cuentaActiva && x.sedeOperativa).map((x) => ({ usuarioId: x.usuarioId, sedeId: x.sedeId }));
      },
      administradoresActivos: () => m.identidad.operadoresAtencion.administradoresActivos(),
      ciudadanosActivos: (ids) => m.identidad.operadoresAtencion.ciudadanosActivos(ids),
      sesionesVigentes: (ids) => m.identidad.operadoresAtencion.sesionesVigentes(ids),
    },
    catalogos: {
      distritos: async () => distritos,
      categorias: async () => new Map((await m.obtenerReportes().categorias.listar()).filter((c) => c.activa).map((c) => [c.id, c.nombre])),
    },
    identificar: m.identidad.identificarSolicitante,
    origenWebPermitido: m.identidad.origenWebPermitido,
    logger: o.logger,
    ...(o.push ? { push: o.push } : {}),
    ...(o.despertarEntregas ? { despertarEntregas: o.despertarEntregas } : {}),
    nombres: m.identidad.cuentasInstitucionales.nombres,
    ...(o.ahora ? { ahora: o.ahora } : {}),
  });
}

/**
 * Analisis (consolidacion 5, ADR-001): estado y categoria vigente por la fachada de Operaciones,
 * visibilidad por la participacion de la sede, ubicacion del envio por la de Reportes y nombres de
 * catalogos. Analisis no lee tablas ajenas. Reportes se resuelve al usarse.
 */
export function analisisDe(
  prisma: PrismaClient,
  m: {
    readonly identidad: ModuloIdentidad;
    readonly operaciones: ModuloOperaciones;
    readonly enrutamiento: ServicioEnrutamiento;
    readonly obtenerReportes: () => ModuloReportes;
  },
  logger: Logger,
): ModuloAnalisis {
  const ambito = ambitoOperador(m.identidad);
  const distritos = new Map(distritosPiloto().map((d) => [d.id, d.nombre]));
  return crearModuloAnalisisConPrisma(prisma, {
    operaciones: {
      async estado(incidenteId) {
        const [estados, vigentes] = await Promise.all([
          m.operaciones.incidentes.estados([incidenteId]),
          m.enrutamiento.categorias([incidenteId]),
        ]);
        const e = estados.get(incidenteId);
        const categoriaId = vigentes.get(incidenteId);
        return e && categoriaId ? { categoriaId, abierto: e.estado !== 'CERRADO', vinculado: e.vinculado } : null;
      },
      async visibles(operadorId, ids) {
        const a = await ambito(operadorId);
        if (!a) return 'sin_ambito';
        const filas = await Promise.all(ids.map((id) => m.enrutamiento.participacionDe(a, id)));
        const r = new Map<string, ParticipacionAnalisis>();
        filas.forEach((p, i) => {
          if (!p) return;
          r.set(ids[i]!, {
            referencia: p.referencia,
            estado: p.estado,
            categoriaId: p.categoriaId,
            distritoId: p.distritoId,
            registradoEn: p.registradoEn,
            papel: p.papel,
            responsableId: p.responsableId ?? null,
            vinculado: p.vinculado ?? false,
          });
        });
        return r;
      },
    },
    envios: {
      async ubicacion(incidenteId) {
        const lectura = m.obtenerReportes().lectura;
        if (!lectura) throw new Error('Reportes sin lectura de envios compuesta');
        const u = (await lectura.ubicaciones([incidenteId])).get(incidenteId);
        return u ? { latitud: u.latitud, longitud: u.longitud, ocurridoEn: u.ocurridoEn } : null;
      },
    },
    catalogos: {
      categorias: async () => new Map((await m.obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
      distritos: async () => distritos,
    },
    identificar: m.identidad.identificarSolicitante,
    origenWebPermitido: m.identidad.origenWebPermitido,
    nombres: m.identidad.cuentasInstitucionales.nombres,
    logger,
  });
}

/**
 * Inicio e Historial del panel (P8): lecturas de Operaciones, ambito y conteos de Identidad y nombres
 * de categorias de Reportes. Reportes se resuelve al usarse.
 */
export function opcionesPanel(
  prisma: PrismaClient,
  identidad: ModuloIdentidad,
  enrutamiento: ServicioEnrutamiento,
  atencion: ServicioAtencion,
  obtenerReportes: () => ModuloReportes,
  logger: Logger,
  ahora?: () => Date,
  cache?: CacheConsultas,
): OpcionesPanel {
  const lectura = new PrismaPanelAdapter(prisma);
  const archivo = new PrismaArchivoPanelAdapter(prisma);
  const distritos = new Map(distritosPiloto().map((d) => [d.id, d.nombre]));
  const ambitoBandeja = (a: AmbitoPanel) => ({ sedeId: a.sedeId, distritos: a.distritos, categorias: a.categorias });
  return {
    ambito: {
      async de(usuarioId) {
        const a = await identidad.consultarAmbitoOperador.ejecutar(usuarioId);
        return a ? { sedeId: a.sede.id, institucion: a.institucion.id, distritos: a.distritos, categorias: a.categorias } : null;
      },
    },
    lectura: {
      conteosSede: (a, operadorId, desde) => lectura.conteosSede(ambitoBandeja(a), operadorId, desde),
      async recientesSede(a, limite) {
        // Los recientes excluyen lo archivado para la sede; los conteos no (spec `consultas/resumen-panel`).
        const estado = await archivo.deSede(a.sedeId, ahora ? ahora() : new Date());
        const filas = await enrutamiento.mapa({ ...ambitoBandeja(a), archivo: filtroArchivo(estado) }, { desde: new Date(0), distritoId: null, categoriaId: null }, limite);
        return filas.map((f) => ({
          incidenteId: f.incidenteId,
          referencia: f.referencia,
          estado: f.estado,
          categoriaId: f.categoriaId,
          prioridad: f.prioridad ?? null,
          registradoEn: f.registradoEn,
        }));
      },
      conteosArea: (desde) => lectura.conteosArea(desde),
      // Sin `hasta` (periodo de dias): sin limite superior, el reloj de la BD puede ir por delante del de la API.
      indicadores: (a, consulta) => lectura.indicadores(a ? ambitoBandeja(a) : null, a?.institucion ?? null, consulta),
      reasignacionesPendientes: async () => (await atencion.listarAsignaciones()).filter((a) => a.requiereReasignacion).length,
      historial: (f, a) => lectura.historial({ ...f, hasta: f.hastaAbierto ? null : f.hasta }, a ? ambitoBandeja(a) : null),
    },
    organizacion: { conteoOperativo: () => identidad.operadoresAtencion.conteoOperativo() },
    nombres: {
      categorias: async () => new Map((await obtenerReportes().categorias.listar()).map((c) => [c.id, c.nombre])),
      distritos: () => distritos,
      sedes: async () => new Map([...(await identidad.sedesEnrutamiento.describirSedes())].map(([id, x]) => [id, x.nombre])),
      async operadores(ids) {
        const ops = await identidad.operadoresAtencion.describir(ids);
        return new Map([...ops].map(([id, o]) => [id, { nombre: o.nombre, institucion: o.institucion }]));
      },
    },
    identificar: identidad.identificarSolicitante,
    logger,
    pdf: new PdfmakeAdapter(),
    auditoriaInformes: new PrismaAuditoriaInformesAdapter(prisma),
    incidentesAdmin: { incidentesAdministrador: (f) => lectura.incidentesAdministrador(f) },
    archivo,
    restituciones: {
      incidente: (id) => lectura.participacionesIncidente(id),
      historial: crearHistorialRestituciones(prisma),
      repositorio: new PrismaRestitucionesAdapter(),
      unidad: new PrismaUnidadDeTrabajo(prisma),
      acceso: accesoAdministrador(identidad),
    },
    informes: {
      fuente: fuenteInformes(lectura, obtenerReportes, identidad, distritos),
      repositorio: new PrismaInformesAdapter(prisma),
      exclusion: new PrismaExclusionTareas(prisma),
      sedeDe: async (usuarioId) => (await identidad.consultarAmbitoOperador.ejecutar(usuarioId))?.sede.id ?? null,
      origenWebPermitido: identidad.origenWebPermitido,
    },
    ...(ahora ? { ahora } : {}),
    ...(cache ? { cache } : {}),
  };
}

/**
 * Consolidacion 11: acceso de administrador para las rutas `/administrador/...` de cada modulo. La
 * sesion y la proteccion CSRF son de Identidad; los modulos solo reciben estas dos funciones.
 */
export function accesoAdministrador(identidad: ModuloIdentidad): AccesoAdministrador {
  return { identificar: identidad.identificarSolicitante, origenWebPermitido: identidad.origenWebPermitido };
}

/** Consolidacion 11: contactos de emergencia (Consultas) con los nombres de actores de Identidad. */
/** Formulario de contacto de la portada: Consultas envia por el correo de Identidad al destino configurado. */
export function opcionesContactoPublico(identidad: ModuloIdentidad, destino: string | null, logger: Logger): OpcionesContactoPublico {
  return { aviso: destino ? { enviar: (asunto, texto) => identidad.enviarAviso({ para: destino, asunto, texto }) } : null, logger };
}

export function opcionesContactos(identidad: ModuloIdentidad, logger: Logger): OpcionesContactos {
  return { acceso: accesoAdministrador(identidad), nombres: identidad.cuentasInstitucionales.nombres, logger };
}

/**
 * Consolidacion 10 (RF53, EQ-17): conservacion por plazos. Operaciones informa los vencimientos; cada
 * modulo aporta sus pasos por su fachada. Orden del expediente (design.md D4 y D9): primero los
 * eventos, luego los datos que dependen del incidente y al final el incidente.
 */
export function conservacionDe(prisma: PrismaClient, logger: Logger, ahora?: () => Date): CoordinadorConservacion {
  const operaciones = new PrismaConservacionOperaciones(prisma);
  const reportes = new PrismaConservacionReportes(prisma, ahora);
  return new CoordinadorConservacion({
    tareas: new PrismaTareasConservacion(prisma),
    vencimientos: operaciones,
    participantes: [
      participanteConservacionEventos(prisma),
      participanteConservacionAnalisis(prisma),
      participanteConservacionAlertas(prisma),
      reportes.participante(),
      participanteConservacionConsultas(prisma),
      operaciones.participante(),
    ],
    purgas: [
      reportes.purgaAuditoria(),
      purgaAuditoriaConsultas(prisma),
      purgaInformesConsultas(prisma),
      purgaAuditoriaIdentidad(prisma),
      purgaOutbox(prisma),
    ],
    logger,
    ...(ahora ? { ahora } : {}),
  });
}
