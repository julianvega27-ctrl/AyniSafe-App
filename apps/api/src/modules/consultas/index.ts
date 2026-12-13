// Fachada publica del modulo Consultas (contenido publico). Sin dependencia del modulo Identidad.
import { randomBytes, randomUUID } from 'node:crypto';
import { Router } from 'express';
import fuente from './contenido/contenido-publico.json';
import { exigirContenidoValido, type ContenidoPublico } from './dominio/contenido';
import { DISTRITOS_PILOTO } from './dominio/territorio';
import { ConsultarTerritorio, type TerritorioRepositorio } from './aplicacion/territorio.use-case';
import { PrismaTerritorioAdapter } from './infraestructura/prisma-territorio.adapter';
import type { PrismaClient } from '../../generated/prisma/client';
import { LimitadorTerritorial } from './infraestructura/limitador-territorial';
import { crearRouterTerritorial } from './presentacion/territorio.routes';
import { SeguimientoCiudadano, type DependenciasSeguimiento } from './aplicacion/seguimiento.use-case';
import { crearRouterSeguimiento, type IdentificarConsultante } from './presentacion/seguimiento.routes';
import { BandejaInstitucional, type DependenciasBandeja } from './aplicacion/bandeja.use-case';
import { crearRouterBandeja, type IdentificarOperador } from './presentacion/bandeja.routes';
import type { Logger } from '../../compartido/logger';
import { MapaPublico, type DependenciasMapaPublico } from './aplicacion/mapa.use-case';
import { crearRouterMapaPublico } from './presentacion/mapa.routes';
import { PanelInstitucional, type DependenciasPanel } from './aplicacion/panel.use-case';
import { crearRouterPanel } from './presentacion/panel.routes';
import { ConsultarIndicadores, type DependenciasIndicadores } from './aplicacion/indicadores.use-case';
import { ExportarIndicadores } from './aplicacion/exportar-indicadores.use-case';
import { ListarIncidentesAdministrador, type DependenciasIncidentesAdmin } from './aplicacion/incidentes-administrador.use-case';
import type { ArchivoPanelPort } from './aplicacion/archivo-panel.port';
import { RestituirIncidentes, type DependenciasRestituciones } from './aplicacion/restituciones.use-case';
import { InformesSede, type DependenciasInformes } from './aplicacion/informes-sede.use-case';
import type { GeneradorPdfPort } from './dominio/documento-pdf';
import type { AuditoriaInformesPort } from './aplicacion/auditoria-informes.port';
import { AdministrarContactos, contactosPublicos, type CatalogoDistritos, type ContactosRepositorio, type NombresActores } from './aplicacion/contactos.use-case';
import { PrismaContactosAdapter } from './infraestructura/prisma-contactos.adapter';
import { crearRouterContactos } from './presentacion/contactos.routes';
import type { AccesoAdministrador } from '../../compartido/http/administrador';
import { EnviarContactoPublico, type AvisoContactoPort } from './aplicacion/contacto-publico.use-case';
import { LimitadorContacto } from './infraestructura/limitador-contacto';
import type { ContadorVentana } from '../../compartido/limites/contador-ventana';
import { crearRouterContactoPublico } from './presentacion/contacto-publico.routes';

export type { AvisoContactoPort } from './aplicacion/contacto-publico.use-case';

export type { TerritorioRepositorio } from './aplicacion/territorio.use-case';
export type { SnapshotTerritorial, ResultadoTerritorial, Distrito } from './dominio/territorio';
export { ConsultarTerritorio } from './aplicacion/territorio.use-case';
export {
  SeguimientoCiudadano,
  type CategoriasSeguimientoPort,
  type DependenciasSeguimiento,
  type EnviosSeguimientoPort,
  type IncidentesSeguimientoPort,
  type LimitadorSeguimientoPort,
  type ResponsablesSeguimientoPort,
} from './aplicacion/seguimiento.use-case';
export type { IdentificarConsultante } from './presentacion/seguimiento.routes';
export {
  BandejaInstitucional,
  PAGINA_BANDEJA,
  type AmbitoBandejaPort,
  type DependenciasBandeja,
  type OriginalesBandejaPort,
  type ParticipacionesBandejaPort,
} from './aplicacion/bandeja.use-case';
export type { IdentificarOperador } from './presentacion/bandeja.routes';
export {
  MapaPublico,
  PERIODOS_PUBLICOS,
  type ConteoReservado,
  type DependenciasMapaPublico,
  type PublicacionesPublicasPort,
  type PuntoPublico,
} from './aplicacion/mapa.use-case';

/** Mapa publico (P7): instantaneas de Operaciones por un puerto. */
export {
  ACCIONES_HISTORIAL,
  PanelInstitucional,
  type AmbitoPanel,
  type CacheConsultas,
  type DependenciasPanel,
  type FilaHistorialLectura,
  type RecientePanel,
} from './aplicacion/panel.use-case';

export {
  ConsultarIndicadores,
  type ConteosIndicadores,
  type DependenciasIndicadores,
} from './aplicacion/indicadores.use-case';

/** P8: Inicio e Historial del panel; cambio 9: Indicadores con la misma sesion y ambito. */
export interface OpcionesPanel extends DependenciasPanel {
  readonly lectura: DependenciasPanel['lectura'] & DependenciasIndicadores['lectura'];
  readonly nombres: DependenciasPanel['nombres'] & DependenciasIndicadores['nombres'];
  readonly identificar: IdentificarOperador;
  readonly logger: Logger;
  /** Segunda version: PDF y auditoria de informes. Sin ellos no se expone la exportacion. */
  readonly pdf?: GeneradorPdfPort;
  readonly auditoriaInformes?: AuditoriaInformesPort;
  /** Segunda version: lista de incidentes del administrador (con su lectura de Operaciones) y archivo. */
  readonly incidentesAdmin?: DependenciasIncidentesAdmin['lectura'];
  readonly archivo?: ArchivoPanelPort;
  /** Segunda version: restitucion de incidentes archivados (requiere `archivo`). */
  readonly restituciones?: Omit<DependenciasRestituciones, 'archivo' | 'ahora'> & { readonly acceso: AccesoAdministrador };
  /** Segunda version: informes de sede (requiere `pdf` y `auditoriaInformes`). */
  readonly informes?: Omit<DependenciasInformes, 'pdf' | 'auditoria' | 'logger' | 'ahora'> & {
    readonly origenWebPermitido: AccesoAdministrador['origenWebPermitido'];
  };
}

export interface OpcionesMapaPublico extends DependenciasMapaPublico {
  readonly logger: Logger;
}

/** Bandeja del operador (P4.2): puertos hacia Identidad, Operaciones y Reportes. */
export interface OpcionesBandeja extends DependenciasBandeja {
  readonly identificar: IdentificarOperador;
  readonly logger: Logger;
}

/** Seguimiento ciudadano (P4.1): puertos hacia Reportes, Operaciones e Identidad. */
export interface OpcionesSeguimiento extends DependenciasSeguimiento {
  readonly identificar: IdentificarConsultante;
  readonly logger: Logger;
}

/** Identificadores estables del catalogo distrital (DIS-01..05), con o sin cartografia activa. */
export function idsDistritosPiloto(): ReadonlySet<string> {
  return new Set(DISTRITOS_PILOTO.map((d) => d.id));
}

/** Identificadores y nombres visibles del catalogo distrital (sin geometrias). */
export function distritosPiloto(): readonly { readonly id: string; readonly nombre: string }[] {
  return DISTRITOS_PILOTO;
}

export interface OpcionesTerritorio {
  readonly repositorio: TerritorioRepositorio;
  readonly secretoLimitador: string;
  readonly ahora?: () => number;
  /** despliegue-aws: contador compartido (Redis) de los limitadores de contacto publico y territorio. */
  readonly contadorCompartido?: ContadorVentana | null;
  readonly seguimiento?: OpcionesSeguimiento;
  readonly bandeja?: OpcionesBandeja;
  readonly mapaPublico?: OpcionesMapaPublico;
  readonly panel?: OpcionesPanel;
  readonly contactos?: OpcionesContactosConRepositorio;
  readonly contactoPublico?: OpcionesContactoPublico;
}

/** Formulario de contacto de la portada. `aviso` nulo (sin destinatario configurado) responde 503. */
export interface OpcionesContactoPublico {
  readonly aviso: AvisoContactoPort | null;
  readonly logger: Logger;
}

/**
 * Consolidacion 11: contactos de emergencia que gestiona el administrador, compuestos en el contenido
 * publico. Sin estas opciones se sirve la fuente del repositorio validada al arrancar (pruebas sin BD).
 */
export interface OpcionesContactosConRepositorio extends OpcionesContactos {
  readonly repositorio: ContactosRepositorio;
}

export interface OpcionesContactos {
  readonly acceso: AccesoAdministrador;
  readonly nombres: NombresActores;
  readonly logger: Logger;
  readonly ahora?: () => Date;
}

export type { ContenidoPublico } from './dominio/contenido';
export { PdfmakeAdapter } from './infraestructura/pdfmake.adapter';
export { PrismaAuditoriaInformesAdapter } from './infraestructura/prisma-auditoria-informes.adapter';
export { PrismaArchivoPanelAdapter } from './infraestructura/prisma-archivo-panel.adapter';
export { PrismaRestitucionesAdapter } from './infraestructura/prisma-restituciones.adapter';
export { PrismaInformesAdapter } from './infraestructura/prisma-informes.adapter';
export { InformesSede, type FuenteInformes } from './aplicacion/informes-sede.use-case';
export { filtroArchivo, type ArchivoPanelPort } from './aplicacion/archivo-panel.port';
/** Consolidacion 10: purga del historial de contactos (conservacion). */
export { purgaAuditoriaConsultas, purgaInformesConsultas, participanteConservacionConsultas } from './infraestructura/prisma-conservacion.adapter';

export interface ModuloConsultas {
  readonly router: Router;
  readonly contenido: ContenidoPublico;
  readonly territorio: ConsultarTerritorio;
  readonly seguimiento?: SeguimientoCiudadano;
  /** Segunda version: pasada periodica de los informes mensuales (la programa el arranque). */
  readonly informesSede?: InformesSede;
}

/** Cache publica breve: es contenido sin datos personales y distinto del `no-store` de autenticacion. */
const CACHE_CONTENIDO = 'public, max-age=300';

/**
 * Valida la fuente al componer el modulo: si no cumple el esquema, el arranque falla.
 * La fuente puede inyectarse (pruebas); por defecto es el archivo versionado del repositorio.
 */
export function crearModuloConsultas(entrada: unknown = fuente, opciones?: OpcionesTerritorio): ModuloConsultas {
  const contenido = exigirContenidoValido(entrada);
  const router = Router();
  const catalogo: CatalogoDistritos = {
    ids: DISTRITOS_PILOTO.map((d) => d.id),
    nombre: (id) => DISTRITOS_PILOTO.find((d) => d.id === id)?.nombre,
  };
  const contactos = opciones?.contactos;
  router
    .route('/publico/contenido')
    .get(async (_req, res) => {
      let vigente: ContenidoPublico;
      try {
        if (contactos) {
          // Los textos son los del repositorio; los contactos, los activos que gestiona el administrador.
          const items = await contactosPublicos(contactos.repositorio, catalogo);
          vigente = { ...contenido, contactos: items.length ? { estado: 'aprobado', items } : { estado: 'pendiente', items: [] } };
        } else vigente = contenido;
      } catch (e) {
        contactos?.logger.registrar({ evento: 'error_interno', resultado: 'contenido_publico', error: e instanceof Error ? e.name : 'desconocido' });
        res.status(503).set({ 'Cache-Control': 'no-store' }).json({
          error: { code: 'SERVICE_UNAVAILABLE', message: 'El contenido no está disponible por ahora.', requestId: randomUUID() },
        });
        return;
      }
      res.status(200).set({ 'Cache-Control': CACHE_CONTENIDO, 'X-Content-Type-Options': 'nosniff' }).json(vigente);
    })
    .all((_req, res) => {
      res
        .status(405)
        .set({ Allow: 'GET, HEAD', 'Cache-Control': 'no-store' })
        .json({
          error: { code: 'METHOD_NOT_ALLOWED', message: 'Este recurso solo admite lectura.', requestId: randomUUID() },
        });
    });
  if (contactos) {
    const admin = new AdministrarContactos(contactos.repositorio, catalogo, contactos.nombres, contactos.ahora ?? (() => new Date()));
    router.use(crearRouterContactos(admin, contactos.acceso, contactos.logger));
  }
  if (opciones?.contactoPublico) {
    const limite = new LimitadorContacto(opciones.secretoLimitador, opciones.ahora, opciones.contadorCompartido ?? null);
    router.use(crearRouterContactoPublico(new EnviarContactoPublico(opciones.contactoPublico.aviso, limite), opciones.contactoPublico.logger));
  }
  const territorio = new ConsultarTerritorio(opciones?.repositorio ?? { leer: async () => null });
  router.use('/publico/territorio', crearRouterTerritorial(territorio,
    new LimitadorTerritorial(opciones?.secretoLimitador ?? randomBytes(32).toString('hex'), opciones?.ahora, undefined, opciones?.contadorCompartido ?? null)));
  if (opciones?.mapaPublico) {
    router.use(crearRouterMapaPublico(new MapaPublico(opciones.mapaPublico), opciones.mapaPublico.logger));
  }
  if (opciones?.bandeja) {
    router.use(
      crearRouterBandeja(
        new BandejaInstitucional(opciones.bandeja),
        opciones.bandeja.identificar,
        opciones.bandeja.logger,
        Boolean(opciones.bandeja.mapaOperativo),
      ),
    );
  }
  let informesSede: InformesSede | undefined;
  if (opciones?.panel) {
    const indicadores = new ConsultarIndicadores(opciones.panel);
    const { pdf, auditoriaInformes, incidentesAdmin, archivo, restituciones, informes } = opciones.panel;
    const reloj = opciones.panel.ahora ? { ahora: opciones.panel.ahora } : {};
    informesSede =
      informes && pdf && auditoriaInformes
        ? new InformesSede({ ...informes, pdf, auditoria: auditoriaInformes, logger: opciones.panel.logger, ...reloj })
        : undefined;
    router.use(
      crearRouterPanel(
        new PanelInstitucional(opciones.panel),
        indicadores,
        opciones.panel.identificar,
        opciones.panel.logger,
        pdf && auditoriaInformes ? new ExportarIndicadores(indicadores, opciones.panel.nombres, pdf, auditoriaInformes) : undefined,
        {
          ...(incidentesAdmin && archivo
            ? {
                incidentes: new ListarIncidentesAdministrador(
                  { lectura: incidentesAdmin, archivo, nombres: opciones.panel.nombres, ...reloj },
                  indicadores,
                ),
              }
            : {}),
          ...(restituciones && archivo
            ? { restituciones: { casoDeUso: new RestituirIncidentes({ ...restituciones, archivo, ...reloj }), acceso: restituciones.acceso } }
            : {}),
          ...(informesSede && informes ? { informes: { casoDeUso: informesSede, origenWebPermitido: informes.origenWebPermitido } } : {}),
        },
      ),
    );
  }
  if (!opciones?.seguimiento) return { router, contenido, territorio, ...(informesSede ? { informesSede } : {}) };
  const seguimiento = new SeguimientoCiudadano(opciones.seguimiento);
  router.use(crearRouterSeguimiento(seguimiento, opciones.seguimiento.identificar, opciones.seguimiento.logger));
  return { router, contenido, territorio, seguimiento, ...(informesSede ? { informesSede } : {}) };
}

export function crearModuloConsultasConPrisma(
  prisma: PrismaClient,
  secretoLimitador: string,
  seguimiento?: OpcionesSeguimiento,
  bandeja?: OpcionesBandeja,
  mapaPublico?: OpcionesMapaPublico,
  panel?: OpcionesPanel,
  gestionContactos?: OpcionesContactos,
  contactoPublico?: OpcionesContactoPublico,
  contadorCompartido?: ContadorVentana | null,
): ModuloConsultas {
  return crearModuloConsultas(fuente, {
    ...(gestionContactos ? { contactos: { ...gestionContactos, repositorio: new PrismaContactosAdapter(prisma) } } : {}),
    repositorio: new PrismaTerritorioAdapter(prisma),
    secretoLimitador,
    ...(seguimiento ? { seguimiento } : {}),
    ...(bandeja ? { bandeja } : {}),
    ...(mapaPublico ? { mapaPublico } : {}),
    ...(panel ? { panel } : {}),
    ...(contactoPublico ? { contactoPublico } : {}),
    ...(contadorCompartido ? { contadorCompartido } : {}),
  });
}
