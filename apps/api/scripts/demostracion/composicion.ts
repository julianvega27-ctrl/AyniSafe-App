import type { Express } from 'express';
import { crearApp } from '../../src/app';
import { alertasDe, analisisDe, atencionDe, dependenciasRegistro, enrutamientoDe, opcionesBandeja, opcionesContactos, opcionesMapaPublico, opcionesPanel, opcionesSeguimiento, publicacionDe, routerOperaciones } from '../../src/composicion';
import { ProcesadorEntregas } from '../../src/compartido/eventos/procesador-entregas';
import { PrismaPublicadorEventos } from '../../src/compartido/eventos/prisma-eventos';
import type { EventoLog, Logger } from '../../src/compartido/logger';
import { crearModuloConsultasConPrisma, idsDistritosPiloto, PrismaArchivoPanelAdapter } from '../../src/modules/consultas';
import { crearModuloIdentidad } from '../../src/modules/identidad';
import { Argon2idHashAdapter } from '../../src/modules/identidad/infraestructura/argon2id-hash.adapter';
import { CorreoPruebaAdapter } from '../../src/modules/identidad/infraestructura/correo-prueba.adapter';
import { HashConLimiteDeConcurrencia } from '../../src/modules/identidad/infraestructura/hash-con-limite.adapter';
import type { PrismaClient } from '../../src/modules/identidad/infraestructura/prisma-cliente';
import { PrismaAdministracionCuentasAdapter } from '../../src/modules/identidad/infraestructura/prisma-administracion-cuentas.adapter';
import { PrismaCuentasAdapter } from '../../src/modules/identidad/infraestructura/prisma-cuentas.adapter';
import { PrismaEnviosCorreoAdapter } from '../../src/modules/identidad/infraestructura/prisma-envios-correo.adapter';
import { PrismaLimitadorAdapter } from '../../src/modules/identidad/infraestructura/prisma-limitador.adapter';
import { PrismaOrganizacionAdapter } from '../../src/modules/identidad/infraestructura/prisma-organizacion.adapter';
import { PrismaPerfilInstitucionalAdapter } from '../../src/modules/identidad/infraestructura/prisma-perfil-institucional.adapter';
import { PrismaPurgaAdapter } from '../../src/modules/identidad/infraestructura/prisma-purga.adapter';
import { PrismaSesionesAdapter } from '../../src/modules/identidad/infraestructura/prisma-sesiones.adapter';
import { PrismaTokensCuentaAdapter } from '../../src/modules/identidad/infraestructura/prisma-tokens-cuenta.adapter';
import { RedactorCorreoTextoPlano } from '../../src/modules/identidad/infraestructura/redactor-correo-texto';
import { TokenOpacoAdapter } from '../../src/modules/identidad/infraestructura/token-opaco.adapter';
import { crearModuloOperacionesConPrisma } from '../../src/modules/operaciones';
import { crearModuloReportesConPrisma, type ModuloReportes } from '../../src/modules/reportes';
import type { AlmacenEvidenciasPort } from '../../src/modules/reportes/aplicacion/puertos/evidencias.port';

/**
 * Composición en proceso para la siembra de demostración (design.md D13). Reproduce la de main.ts con
 * dos diferencias deliberadas:
 *   - el correo queda en memoria (CorreoPruebaAdapter): la siembra no envía ningún correo real;
 *   - no hay push: ningún teléfono recibe avisos por los casos sembrados.
 * Los límites de abuso por IP se relajan solo en esta app efímera, que no escucha en la red.
 */
export interface OpcionesComposicion {
  readonly prisma: PrismaClient;
  readonly secretoLimitador: string;
  readonly secretoSeguimiento: string;
  readonly origenWeb: string;
  readonly urlPublicaApi: string;
  readonly almacen: AlmacenEvidenciasPort | null;
  readonly cuota: { readonly maxBytes: number; readonly maxObjetos: number };
}

export interface ComposicionDemostracion {
  readonly app: Express;
  readonly procesador: ProcesadorEntregas;
  readonly errores: () => readonly string[];
}

const HOLGADO = 1_000_000;

/** Logger que solo conserva los nombres de error, para informar sin datos personales. */
class LoggerDeSiembra implements Logger {
  readonly errores: string[] = [];
  registrar(evento: EventoLog): void {
    if (evento.evento === 'error_interno') this.errores.push(evento.error ?? 'desconocido');
  }
}

export function componerDemostracion(o: OpcionesComposicion): ComposicionDemostracion {
  const { prisma } = o;
  const logger = new LoggerDeSiembra();
  let reportes: ModuloReportes | undefined;
  const identidad = crearModuloIdentidad({
    cuentas: new PrismaCuentasAdapter(prisma),
    sesiones: new PrismaSesionesAdapter(prisma),
    tokensCuenta: new PrismaTokensCuentaAdapter(prisma),
    perfilInstitucional: new PrismaPerfilInstitucionalAdapter(prisma),
    envios: new PrismaEnviosCorreoAdapter(prisma),
    correo: new CorreoPruebaAdapter(),
    redactor: new RedactorCorreoTextoPlano(o.urlPublicaApi, o.origenWeb),
    hash: new HashConLimiteDeConcurrencia(new Argon2idHashAdapter(), 4, 64),
    tokens: new TokenOpacoAdapter(),
    limitador: new PrismaLimitadorAdapter(prisma, o.secretoLimitador),
    reloj: { ahora: () => new Date() },
    purga: new PrismaPurgaAdapter(prisma),
    politicaLimites: {
      registroPorIp: HOLGADO, loginPorIp: HOLGADO, loginPorCorreoIp: HOLGADO, loginInstPorIp: HOLGADO, loginInstPorCorreoIp: HOLGADO,
      recuperacionPorIp: HOLGADO, recuperacionPorCorreoIp: HOLGADO, recuperacionPorCorreo: HOLGADO, tokenPorIp: HOLGADO, correoDiarioMax: HOLGADO,
    },
    android: { paquete: 'pe.edu.unsch.ayni_safe', huellasSha256: [] },
    web: { origen: o.origenWeb },
    logger,
    organizacion: new PrismaOrganizacionAdapter(prisma, new PrismaPublicadorEventos()),
    administracionCuentas: new PrismaAdministracionCuentasAdapter(prisma),
    catalogoDistritos: { idsValidos: async () => idsDistritosPiloto() },
    catalogoCategorias: { idsValidos: () => reportes!.categorias.idsActivos() },
  });
  const operaciones = crearModuloOperacionesConPrisma(prisma);
  let procesador: ProcesadorEntregas | undefined;
  const despertar = () => procesador?.despertar();
  const atencion = atencionDe(prisma, identidad, despertar);
  const publicacion = publicacionDe(prisma, () => reportes!, undefined, despertar);
  atencion.conPublicacion(publicacion.servicio);
  const enrutamiento = enrutamientoDe(prisma, identidad, () => reportes!, despertar, atencion);
  const consultas = crearModuloConsultasConPrisma(
    prisma,
    o.secretoLimitador,
    opcionesSeguimiento({ identidad, operaciones, enrutamiento, atencion }, () => reportes!, logger),
    opcionesBandeja(identidad, enrutamiento, () => reportes!, logger, atencion, publicacion.lectura, new PrismaArchivoPanelAdapter(prisma)),
    opcionesMapaPublico(publicacion.lectura, () => reportes!, logger),
    opcionesPanel(prisma, identidad, enrutamiento, atencion, () => reportes!, logger),
    opcionesContactos(identidad, logger),
  );
  const alertas = alertasDe(
    prisma,
    { identidad, operaciones, enrutamiento, publicaciones: publicacion.lectura, obtenerReportes: () => reportes!, atencion },
    { logger, despertarEntregas: despertar },
  );
  const analisis = analisisDe(prisma, { identidad, operaciones, enrutamiento, obtenerReportes: () => reportes! }, logger);
  procesador = new ProcesadorEntregas(prisma, [enrutamiento.consumidor(), ...alertas.consumidores(), analisis.consumidor()], logger);
  reportes = crearModuloReportesConPrisma(prisma, {
    ...dependenciasRegistro(prisma, { identidad, consultas, operaciones, enrutamiento }, despertar, logger),
    secretoSeguimiento: o.secretoSeguimiento,
    limiteInvitado: { maximo: HOLGADO, ventanaMs: 60 * 60 * 1000 },
    evidencias: { almacen: o.almacen, cuota: o.cuota, limiteInvitado: { maximo: HOLGADO, ventanaMs: 60 * 60 * 1000 } },
  });
  const app = crearApp({
    saltosProxyConfianza: 0,
    identidad,
    consultas,
    reportes,
    operaciones: routerOperaciones(enrutamiento, identidad, () => reportes!, logger, atencion, operaciones.incidentes, publicacion.servicio),
    alertas: alertas.router,
    analisis: analisis.router,
  });
  return { app, procesador, errores: () => logger.errores };
}
