import { crearApp } from './app';
import { crearRouterSalud } from './compartido/http/salud';
import { ProcesadorEntregas } from './compartido/eventos/procesador-entregas';
import { LoggerConsola } from './compartido/logger';
import {
  alertasDe,
  analisisDe,
  atencionDe,
  conservacionDe,
  dependenciasRegistro,
  enrutamientoDe,
  opcionesBandeja,
  opcionesContactoPublico,
  opcionesContactos,
  opcionesMapaPublico,
  opcionesPanel,
  opcionesSeguimiento,
  publicacionDe,
  routerOperaciones,
} from './composicion';
import { cargarConfigAsistente, eventoArranqueAsistente, cargarConfigCache, cargarConfigEvidencias, cargarDestinoContacto, cargarEntorno, cargarSecretoSeguimiento } from './config/entorno';
import { crearCacheAplicacion } from './compartido/cache/crear-cache';
import { crearModuloConsultasConPrisma, idsDistritosPiloto, PrismaArchivoPanelAdapter } from './modules/consultas';
import { crearModuloIdentidadConPrisma } from './modules/identidad';
import { crearModuloOperacionesConPrisma } from './modules/operaciones';
import { crearAlmacenEvidencias, crearAsistente, crearModuloReportesConPrisma, programarLimpieza, type ModuloReportes } from './modules/reportes';
import { crearPrismaClient } from './modules/identidad/infraestructura/prisma-cliente';
import { crearProveedorFcm } from './modules/alertas';

const INTERVALO_PURGA_MS = 60 * 60 * 1000;
const INTERVALO_LIMPIEZA_EVIDENCIAS_MS = 5 * 60 * 1000;

async function main(): Promise<void> {
  const entorno = cargarEntorno();
  const secretoSeguimiento = cargarSecretoSeguimiento();
  const configEvidencias = cargarConfigEvidencias(process.env, entorno.nodeEnv);
  const configCache = cargarConfigCache(process.env);
  const configAsistente = cargarConfigAsistente(process.env, entorno.nodeEnv);
  const logger = new LoggerConsola();
  const { cache, contador: contadorCompartido } = crearCacheAplicacion(configCache, logger);
  const prisma = crearPrismaClient(entorno.urlBaseDeDatos);
  const operaciones = crearModuloOperacionesConPrisma(prisma);
  // Identidad consume los catalogos de Consultas y Reportes solo por sus fachadas, mediante puertos.
  // El catalogo de categorias se lee al usarse: Reportes se compone despues porque depende de Identidad.
  let reportes: ModuloReportes | undefined;
  const identidad = crearModuloIdentidadConPrisma(entorno, prisma, logger, {
    distritos: { idsValidos: async () => idsDistritosPiloto() },
    categorias: { idsValidos: () => reportes!.categorias.idsActivos() },
  });
  // Enrutamiento (P4.2): se compone antes que Consultas, que lo usa en la bandeja y el seguimiento.
  let procesadorEntregas: ProcesadorEntregas | undefined;
  // P8: los hechos del caso publican `HechoIncidente`; el procesador despierta tras confirmar.
  const despertar = () => procesadorEntregas?.despertar();
  // Atencion institucional (P6): asignaciones, transiciones e historial; asigna al operador unico al enrutar.
  const atencion = atencionDe(prisma, identidad, despertar);
  // Publicacion controlada (P7): la atencion la retira al cerrar, corregir a NO_VERIFICADO o vincular.
  const publicacion = publicacionDe(prisma, () => reportes!, undefined, despertar);
  atencion.conPublicacion(publicacion.servicio);
  const enrutamiento = enrutamientoDe(prisma, identidad, () => reportes!, () => procesadorEntregas?.despertar(), atencion);
  // Si la fuente de contenido publico no cumple el esquema, el arranque falla aqui.
  const consultas = crearModuloConsultasConPrisma(
    prisma,
    entorno.secretoLimitador,
    opcionesSeguimiento({ identidad, operaciones, enrutamiento, atencion }, () => reportes!, logger),
    opcionesBandeja(identidad, enrutamiento, () => reportes!, logger, atencion, publicacion.lectura, new PrismaArchivoPanelAdapter(prisma)),
    opcionesMapaPublico(publicacion.lectura, () => reportes!, logger),
    opcionesPanel(prisma, identidad, enrutamiento, atencion, () => reportes!, logger, undefined, {
      puerto: cache,
      ttlResumenMs: configCache.ttlResumenMs,
      ttlIndicadoresMs: configCache.ttlIndicadoresMs,
    }),
    opcionesContactos(identidad, logger),
    opcionesContactoPublico(identidad, cargarDestinoContacto(), logger),
    contadorCompartido,
  );
  // Entregas de eventos (ADR-004). El enrutamiento (P4.2) recibe tambien los eventos anteriores a su
  // registro. Los avisos por usuario de P8 se registraran aqui sobre EnrutamientoResuelto.
  // P8: push solo con FCM_PROJECT_ID y una cuenta de servicio legible del mismo proyecto.
  const fcm = crearProveedorFcm(process.env, logger);
  const push = fcm.proveedor ?? undefined;
  const alertas = alertasDe(
    prisma,
    { identidad, operaciones, enrutamiento, publicaciones: publicacion.lectura, obtenerReportes: () => reportes!, atencion },
    // Consolidacion 11: el radio y la antiguedad para alertar se leen de `parametros_alertas` (ya no de ALERTAS_RADIO_M).
    { logger, despertarEntregas: despertar, ...(push ? { push } : {}) },
  );
  logger.registrar(
    fcm.proveedor
      ? { evento: 'arranque', resultado: 'push_fcm' }
      : { evento: 'arranque', resultado: 'push_deshabilitado', detalle: { motivo: fcm.motivo } },
  );
  // Consolidacion 5: posibles duplicados (Analisis). Al registrarse procesa tambien los eventos anteriores.
  const analisis = analisisDe(prisma, { identidad, operaciones, enrutamiento, obtenerReportes: () => reportes! }, logger);
  const procesador = new ProcesadorEntregas(prisma, [enrutamiento.consumidor(), ...alertas.consumidores(), analisis.consumidor()], logger);
  procesadorEntregas = procesador;
  reportes = crearModuloReportesConPrisma(prisma, {
    ...dependenciasRegistro(prisma, { identidad, consultas, operaciones, enrutamiento }, () => procesador.despertar(), logger),
    secretoSeguimiento,
    evidencias: {
      almacen: crearAlmacenEvidencias(configEvidencias),
      cuota: { maxBytes: configEvidencias.cuotaBytes, maxObjetos: configEvidencias.cuotaObjetos },
    },
    asistente: { adaptador: crearAsistente(configAsistente), timeoutMs: configAsistente.timeoutMs, limite: configAsistente.limite },
  });
  logger.registrar(eventoArranqueAsistente(configAsistente));
  const app = crearApp({
    saltosProxyConfianza: entorno.saltosProxyConfianza,
    identidad,
    consultas,
    reportes,
    operaciones: routerOperaciones(enrutamiento, identidad, () => reportes!, logger, atencion, operaciones.incidentes, publicacion.servicio),
    alertas: alertas.router,
    analisis: analisis.router,
    salud: crearRouterSalud(() => prisma.$queryRaw`SELECT 1`),
  });

  const servidor = app.listen(entorno.puerto, () => {
    // Solo datos no sensibles: nunca imprimir variables de entorno ni la URL de la base.
    logger.registrar({ evento: 'arranque', detalle: { puerto: entorno.puerto, entorno: entorno.nodeEnv } });
  });

  const purgar = (): void => {
    identidad.purgarCaducados
      .ejecutar()
      .then((r) => logger.registrar({ evento: 'purga', resultado: 'ok', detalle: { ...r } }))
      .catch((e: unknown) =>
        logger.registrar({
          evento: 'purga',
          resultado: 'fallo',
          error: e instanceof Error ? e.name : 'desconocido',
        }),
      );
  };
  const temporizador = setInterval(purgar, INTERVALO_PURGA_MS);
  temporizador.unref();
  // Retoma los correos que quedaron pendientes antes de un reinicio.
  identidad.gestorEnvios.iniciar();
  // Retoma las entregas pendientes o interrumpidas antes de un reinicio (EQ-14).
  procesador.iniciar();
  // P8: avisos, ubicaciones y tokens vencidos, al arrancar y cada 6 h.
  const detenerLimpiezaAlertas = alertas.limpieza.programar();
  // Limpieza de evidencias huerfanas o fallidas: al arrancar y cada 5 min (P5.2).
  const detenerLimpieza = reportes.limpiezaEvidencias
    ? programarLimpieza(reportes.limpiezaEvidencias, INTERVALO_LIMPIEZA_EVIDENCIAS_MS, (e) =>
        logger.registrar({ evento: 'limpieza_evidencias', resultado: 'fallo', error: e instanceof Error ? e.name : 'desconocido' }),
      )
    : () => undefined;
  // Consolidacion 10: conservacion por plazos (RF53), al arrancar y cada hora. CONSERVACION_DESHABILITADA=1
  // la detiene sin revertir la migracion (Migration Plan del cambio).
  const detenerConservacion =
    process.env.CONSERVACION_DESHABILITADA === '1'
      ? () => undefined
      : conservacionDe(prisma, logger).programar();

  // Segunda version: informes mensuales de sede, al arrancar y cada hora (D2, D10). INFORMES_SEDE_DESHABILITADOS=1
  // la detiene; vaciar informes_sede devuelve todo a la bandeja porque el archivo es derivado (Migration Plan).
  const detenerInformes =
    process.env.INFORMES_SEDE_DESHABILITADOS === '1' || !consultas.informesSede ? () => undefined : consultas.informesSede.programar();

  const cerrar = (): void => {
    clearInterval(temporizador);
    detenerInformes();
    detenerLimpieza();
    detenerLimpiezaAlertas();
    detenerConservacion();
    servidor.close(() => {
      void Promise.all([identidad.gestorEnvios.detener(), procesador.detener(), push?.cerrar(), cache.cerrar()])
        .then(() => prisma.$disconnect())
        .finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', cerrar);
  process.on('SIGINT', cerrar);
}

main().catch((e: unknown) => {
  // Mensajes de configuracion: sin valores ni credenciales.
  console.error(e instanceof Error ? e.message : 'Fallo al iniciar la API');
  process.exit(1);
});
