import type { Router } from 'express';
import { PrismaPublicadorEventos } from '../../compartido/eventos/prisma-eventos';
import type { Logger } from '../../compartido/logger';
import type { Entorno } from '../../config/entorno';
import { ActualizarPerfilUseCase, ConsultarPerfilUseCase, TelefonoAutorizadoUseCase, InformanteCuentaUseCase } from './aplicacion/perfil.use-case';
import { CerrarSesionUseCase } from './aplicacion/cerrar-sesion.use-case';
import { ConsultarSesionUseCase } from './aplicacion/consultar-sesion.use-case';
import { IdentificarSolicitanteUseCase, type CredencialesSolicitud, type Solicitante } from './aplicacion/identificar-solicitante.use-case';
import { ConsultarTokenUseCase } from './aplicacion/consultar-token.use-case';
import { ConsumirTokenCuentaUseCase } from './aplicacion/consumir-token.use-case';
import { EmitirTokenCuentaUseCase } from './aplicacion/emitir-token-cuenta.use-case';
import { InvitarCuentaUseCase } from './aplicacion/invitar-cuenta.use-case';
import { AdministrarCuentasUseCase } from './aplicacion/administracion-cuentas.use-case';
import type { AdministracionCuentasPort } from './aplicacion/puertos/administracion-cuentas.port';
import { PrismaAdministracionCuentasAdapter } from './infraestructura/prisma-administracion-cuentas.adapter';
import {
  AdministrarOrganizacionUseCase,
  AgregarOperadorUseCase,
  ConsultarAmbitoOperadorUseCase,
  OperadoresAtencionUseCase,
  SedesEnrutamientoUseCase,
  CrearSedeConOperadorUseCase,
  ReenviarInvitacionUseCase,
  RestablecerContrasenaOperadorUseCase,
} from './aplicacion/organizacion.use-case';
import type { CatalogoIdsPort, OrganizacionPort } from './aplicacion/puertos/organizacion.port';
import { ProcesarEnviosCorreoUseCase, type RedactorCorreo } from './aplicacion/procesar-envios-correo.use-case';
import {
  ActualizarPerfilInstitucionalUseCase,
  CambiarContrasenaInstitucionalUseCase,
  ConfirmarCambioCorreoUseCase,
  ConsultarPerfilInstitucionalUseCase,
  SolicitarCambioCorreoUseCase,
  type RedactorCambioCorreo,
} from './aplicacion/perfil-institucional.use-case';
import type { PerfilInstitucionalPort } from './aplicacion/puertos/perfil-institucional.port';
import { PrismaPerfilInstitucionalAdapter } from './infraestructura/prisma-perfil-institucional.adapter';
import { ConsultarSesionInstitucionalUseCase } from './aplicacion/consultar-sesion-institucional.use-case';
import { IniciarSesionInstitucionalUseCase } from './aplicacion/iniciar-sesion-institucional.use-case';
import { IniciarSesionUseCase } from './aplicacion/iniciar-sesion.use-case';
import type { PoliticaLimites } from './aplicacion/politica-limites';
import { PurgarCaducadosUseCase } from './aplicacion/purgar-caducados.use-case';
import type { CorreoPort } from './aplicacion/puertos/correo.port';
import type { CuentasPort } from './aplicacion/puertos/cuentas.port';
import type { EnviosCorreoPort } from './aplicacion/puertos/envios-correo.port';
import type { HashContrasenaPort } from './aplicacion/puertos/hash-contrasena.port';
import type { LimitadorPort } from './aplicacion/puertos/limitador.port';
import type { PurgaPort } from './aplicacion/puertos/purga.port';
import type { RelojPort } from './aplicacion/puertos/reloj.port';
import type { SesionesPort } from './aplicacion/puertos/sesiones.port';
import type { TokenPort } from './aplicacion/puertos/token.port';
import type { TokensCuentaPort } from './aplicacion/puertos/tokens-cuenta.port';
import { RegistrarCiudadanoUseCase } from './aplicacion/registrar-ciudadano.use-case';
import { SolicitarRecuperacionUseCase } from './aplicacion/solicitar-recuperacion.use-case';
import { Argon2idHashAdapter } from './infraestructura/argon2id-hash.adapter';
import { crearCorreo } from './infraestructura/crear-correo';
import { GestorEnvios } from './infraestructura/gestor-envios';
import { HashConLimiteDeConcurrencia } from './infraestructura/hash-con-limite.adapter';
import type { PrismaClient } from './infraestructura/prisma-cliente';
import { PrismaCuentasAdapter } from './infraestructura/prisma-cuentas.adapter';
import { PrismaEnviosCorreoAdapter } from './infraestructura/prisma-envios-correo.adapter';
import { PrismaLimitadorAdapter } from './infraestructura/prisma-limitador.adapter';
import { PrismaOrganizacionAdapter } from './infraestructura/prisma-organizacion.adapter';
import { PrismaPurgaAdapter } from './infraestructura/prisma-purga.adapter';
import { PrismaSesionesAdapter } from './infraestructura/prisma-sesiones.adapter';
import { PrismaTokensCuentaAdapter } from './infraestructura/prisma-tokens-cuenta.adapter';
import { RedactorCorreoTextoPlano } from './infraestructura/redactor-correo-texto';
import { RelojSistemaAdapter } from './infraestructura/reloj-sistema.adapter';
import { TokenOpacoAdapter } from './infraestructura/token-opaco.adapter';
import { crearRutasAuth } from './presentacion/auth.routes';
import { configurarCookie, leerCookie } from './presentacion/cookies';
import { crearRutasCuenta, type ConfigAndroid } from './presentacion/cuenta.routes';

/** Puertos que el modulo necesita. Los adaptadores concretos se inyectan desde fuera. */
export interface DependenciasIdentidad {
  readonly cuentas: CuentasPort;
  readonly sesiones: SesionesPort;
  readonly tokensCuenta: TokensCuentaPort;
  readonly envios: EnviosCorreoPort;
  readonly correo: CorreoPort;
  readonly redactor: RedactorCorreo & RedactorCambioCorreo;
  /** Perfil institucional: nombre, contrasena y cambio de correo verificado. */
  readonly perfilInstitucional: PerfilInstitucionalPort;
  readonly hash: HashContrasenaPort;
  readonly tokens: TokenPort;
  readonly limitador: LimitadorPort;
  readonly reloj: RelojPort;
  readonly purga: PurgaPort;
  readonly politicaLimites: PoliticaLimites;
  readonly logger: Logger;
  /** Origen publico de la web: Origin permitido y modo de la cookie de sesion institucional. */
  readonly web: { readonly origen: string };
  /** Datos para verificar los App Links de Android (assetlinks.json). */
  readonly android: ConfigAndroid;
  /** Instituciones, sedes, operadores, coberturas y competencias (P3.2). */
  readonly organizacion: OrganizacionPort;
  /** Distritos del catalogo territorial (modulo Consultas), inyectados por la composicion. */
  readonly catalogoDistritos: CatalogoIdsPort;
  /** Categorias activas (modulo Reportes), inyectadas por la composicion. */
  readonly catalogoCategorias: CatalogoIdsPort;
  /** Consolidacion 11: cuentas ciudadanas e invitacion de administradores desde el panel. */
  readonly administracionCuentas: AdministracionCuentasPort;
}

/** Catalogos de otros modulos que Identidad consume por puerto; los aporta la composicion. */
export interface CatalogosExternos {
  readonly distritos: CatalogoIdsPort;
  readonly categorias: CatalogoIdsPort;
}

export interface ModuloIdentidad {
  readonly router: Router;
  /** Paginas de respaldo y assetlinks.json: se montan en la raiz, fuera de /api/v1. */
  readonly routerPublico: Router;
  readonly purgarCaducados: PurgarCaducadosUseCase;
  /** Uso interno (entrega de correo): emite el token de recuperacion o activacion. */
  readonly emitirToken: EmitirTokenCuentaUseCase;
  /** Cambia la contrasena con un token; lo exponen las rutas publicas de recuperacion y activacion. */
  readonly consumirToken: ConsumirTokenCuentaUseCase;
  /** Cola de correos: llamar a `despertar()` tras encolar y a `iniciar()` al arrancar. */
  readonly gestorEnvios: GestorEnvios;
  /**
   * Capacidad de invitacion: encola el correo de activacion dentro de la transaccion
   * del llamador. No crea cuentas. Tras el commit debe llamarse a `gestorEnvios.despertar()`.
   */
  readonly invitarCuenta: InvitarCuentaUseCase;
  /** Contrato interno de ambito del operador (institucion, sede, distritos, categorias) para P4/P6. */
  readonly consultarAmbitoOperador: ConsultarAmbitoOperadorUseCase;
  /** Contrato interno de sedes elegibles y designables para el enrutamiento (P4.2). */
  readonly sedesEnrutamiento: SedesEnrutamientoUseCase;
  /** Contrato interno de operadores para la atencion institucional (P6). */
  readonly operadoresAtencion: OperadoresAtencionUseCase;
  /**
   * Proteccion CSRF para mutaciones con cookie de otros modulos (P4.2): `Origin` igual al origen
   * web configurado y `Sec-Fetch-Site` distinto de `cross-site`.
   */
  readonly origenWebPermitido: (origin: string | undefined, secFetchSite: string | undefined) => boolean;
  /**
   * Identifica al solicitante a partir de las cabeceras crudas Authorization y Cookie (P4.1), sin
   * exponer Express ni los internos de la sesion a otros modulos.
   */
  readonly identificarSolicitante: (cabeceras: { readonly authorization?: string; readonly cookie?: string }) => Promise<Solicitante>;
  /** Limitador persistente de intentos (HMAC del identificador) para otros modulos (P4.1). */
  readonly limitador: LimitadorPort;
  /**
   * Telefono autorizado de una cuenta ciudadana activa, o null (consolidacion-telefono-contacto).
   * Solo lo consume la entrega auditada del contacto al responsable de la principal.
   */
  readonly telefonoAutorizado: (usuarioId: string) => Promise<string | null>;
  /** Segunda version: nombre y telefono autorizado del informante con cuenta (informe de sede). */
  readonly informanteCuenta: (usuarioId: string) => Promise<{ readonly nombre: string; readonly telefono: string | null } | null>;
  /**
   * Consolidacion 11: nombres de operadores y administradores por id (sin correo), para los
   * historiales del panel del administrador en otros modulos.
   */
  readonly cuentasInstitucionales: { readonly nombres: (ids: readonly string[]) => Promise<ReadonlyMap<string, string>> };
  /**
   * Envio directo de un correo de texto plano (formulario de contacto de la portada): sin cola ni
   * persistencia. Un fallo lanza; nunca se registran destinatario ni cuerpo.
   */
  readonly enviarAviso: (mensaje: { readonly para: string; readonly asunto: string; readonly texto: string }) => Promise<void>;
}

/**
 * Raiz de composicion del modulo. El dominio y la aplicacion no conocen Express, Prisma ni la
 * criptografia concreta: solo los puertos recibidos aqui.
 */
export function crearModuloIdentidad(deps: DependenciasIdentidad): ModuloIdentidad {
  const emitirToken = new EmitirTokenCuentaUseCase(deps.tokensCuenta, deps.tokens, deps.reloj);
  const consumirToken = new ConsumirTokenCuentaUseCase(
    deps.tokensCuenta,
    deps.hash,
    deps.tokens,
    deps.reloj,
    deps.limitador,
    deps.politicaLimites,
  );
  const gestorEnvios = new GestorEnvios(
    new ProcesarEnviosCorreoUseCase(deps.envios, deps.correo, emitirToken, deps.redactor, deps.reloj, deps.logger),
    deps.envios,
    deps.reloj,
    deps.logger,
  );
  const invitarCuenta = new InvitarCuentaUseCase(deps.envios, deps.reloj);
  const despertarEnvios = (): void => gestorEnvios.despertar();
  const consultarAmbitoOperador = new ConsultarAmbitoOperadorUseCase(deps.organizacion);
  const informanteCuenta = new InformanteCuentaUseCase(deps.cuentas);
  const sedesEnrutamiento = new SedesEnrutamientoUseCase(deps.organizacion);
  const telefonoAutorizado = new TelefonoAutorizadoUseCase(deps.cuentas);
  const operadoresAtencion = new OperadoresAtencionUseCase(deps.organizacion, () => deps.reloj.ahora());
  const cuentas = new AdministrarCuentasUseCase(deps.administracionCuentas, invitarCuenta, despertarEnvios, deps.reloj);
  const consultarPerfilInstitucional = new ConsultarPerfilInstitucionalUseCase(
    deps.perfilInstitucional,
    (id) => deps.organizacion.ambitoDeOperador(id),
    deps.reloj,
  );
  const router = crearRutasAuth(
    {
      registrar: new RegistrarCiudadanoUseCase(deps.cuentas, deps.hash, deps.limitador, deps.reloj, deps.politicaLimites),
      iniciarSesion: new IniciarSesionUseCase(
        deps.cuentas,
        deps.sesiones,
        deps.hash,
        deps.tokens,
        deps.limitador,
        deps.reloj,
        deps.politicaLimites,
      ),
      consultarSesion: new ConsultarSesionUseCase(deps.sesiones, deps.tokens, deps.reloj),
      cerrarSesion: new CerrarSesionUseCase(deps.sesiones, deps.tokens, deps.reloj),
      solicitarRecuperacion: new SolicitarRecuperacionUseCase(
        deps.cuentas,
        deps.envios,
        deps.limitador,
        deps.reloj,
        deps.politicaLimites,
        () => gestorEnvios.despertar(),
      ),
      consultarToken: new ConsultarTokenUseCase(
        deps.tokensCuenta,
        deps.tokens,
        deps.reloj,
        deps.limitador,
        deps.politicaLimites,
      ),
      consumirToken,
      perfil: {
        consultar: new ConsultarPerfilUseCase(deps.cuentas),
        actualizar: new ActualizarPerfilUseCase(deps.cuentas, deps.reloj),
      },
      institucional: {
        iniciarSesion: new IniciarSesionInstitucionalUseCase(
          deps.cuentas,
          deps.sesiones,
          deps.hash,
          deps.tokens,
          deps.limitador,
          deps.reloj,
          deps.politicaLimites,
        ),
        consultarSesion: new ConsultarSesionInstitucionalUseCase(deps.sesiones, deps.tokens, deps.reloj),
        cerrarSesion: new CerrarSesionUseCase(deps.sesiones, deps.tokens, deps.reloj),
        organizacion: {
          administrar: new AdministrarOrganizacionUseCase(
            deps.organizacion,
            deps.catalogoDistritos,
            deps.catalogoCategorias,
            deps.reloj,
          ),
          crearSede: new CrearSedeConOperadorUseCase(deps.organizacion, invitarCuenta, deps.catalogoDistritos, despertarEnvios),
          agregarOperador: new AgregarOperadorUseCase(deps.organizacion, invitarCuenta, despertarEnvios),
          reenviarInvitacion: new ReenviarInvitacionUseCase(deps.organizacion, invitarCuenta, despertarEnvios),
          restablecerContrasena: new RestablecerContrasenaOperadorUseCase(deps.organizacion, deps.envios, deps.reloj, despertarEnvios),
          consultarAmbito: consultarAmbitoOperador,
        },
        cuentas,
        perfil: {
          consultar: consultarPerfilInstitucional,
          actualizar: new ActualizarPerfilInstitucionalUseCase(deps.perfilInstitucional, consultarPerfilInstitucional, deps.reloj),
          cambiarContrasena: new CambiarContrasenaInstitucionalUseCase(
            deps.cuentas,
            deps.perfilInstitucional,
            deps.hash,
            deps.tokens,
            deps.limitador,
            deps.reloj,
            deps.politicaLimites,
          ),
          solicitarCorreo: new SolicitarCambioCorreoUseCase(
            deps.cuentas,
            deps.perfilInstitucional,
            deps.hash,
            deps.tokens,
            deps.limitador,
            deps.reloj,
            deps.politicaLimites,
            deps.correo,
            deps.redactor,
            deps.logger,
          ),
          confirmarCorreo: new ConfirmarCambioCorreoUseCase(
            deps.perfilInstitucional,
            deps.tokens,
            deps.limitador,
            deps.reloj,
            deps.politicaLimites,
          ),
        },
      },
    },
    deps.logger,
    { origenWeb: deps.web.origen, cookie: configurarCookie(deps.web.origen) },
    () => deps.reloj.ahora(),
  );
  const cookie = configurarCookie(deps.web.origen);
  const identificar = new IdentificarSolicitanteUseCase(
    new ConsultarSesionUseCase(deps.sesiones, deps.tokens, deps.reloj),
    new ConsultarSesionInstitucionalUseCase(deps.sesiones, deps.tokens, deps.reloj),
  );
  const identificarSolicitante = (cabeceras: { readonly authorization?: string; readonly cookie?: string }): Promise<Solicitante> => {
    const credenciales: CredencialesSolicitud = {
      ...(cabeceras.authorization !== undefined ? { authorization: cabeceras.authorization } : {}),
      ...(() => {
        const valor = leerCookie(cabeceras.cookie, cookie.nombre);
        return valor !== undefined ? { cookieInstitucional: valor } : {};
      })(),
    };
    return identificar.ejecutar(credenciales);
  };
  return {
    enviarAviso: (mensaje) => deps.correo.enviar(mensaje),
    router,
    routerPublico: crearRutasCuenta(deps.android),
    purgarCaducados: new PurgarCaducadosUseCase(deps.purga, deps.reloj),
    emitirToken,
    consumirToken,
    gestorEnvios,
    invitarCuenta,
    consultarAmbitoOperador,
    sedesEnrutamiento,
    operadoresAtencion,
    origenWebPermitido: (origin, sitio) => origin === deps.web.origen && sitio !== 'cross-site',
    telefonoAutorizado: (usuarioId) => telefonoAutorizado.ejecutar(usuarioId),
    informanteCuenta: (usuarioId) => informanteCuenta.ejecutar(usuarioId),
    identificarSolicitante,
    limitador: deps.limitador,
    cuentasInstitucionales: { nombres: (ids) => cuentas.nombres(ids) },
  };
}

/** Composicion de produccion: adaptadores Prisma, Argon2id y reloj del sistema. */
export function crearModuloIdentidadConPrisma(
  entorno: Entorno,
  prisma: PrismaClient,
  logger: Logger,
  catalogos: CatalogosExternos,
  reloj: RelojPort = new RelojSistemaAdapter(),
): ModuloIdentidad {
  return crearModuloIdentidad({
    cuentas: new PrismaCuentasAdapter(prisma),
    sesiones: new PrismaSesionesAdapter(prisma),
    tokensCuenta: new PrismaTokensCuentaAdapter(prisma),
    perfilInstitucional: new PrismaPerfilInstitucionalAdapter(prisma),
    envios: new PrismaEnviosCorreoAdapter(prisma),
    correo: crearCorreo(entorno.correo),
    redactor: new RedactorCorreoTextoPlano(entorno.urlPublicaApi, entorno.urlPublicaWeb),
    hash: new HashConLimiteDeConcurrencia(
      new Argon2idHashAdapter(),
      entorno.hashMaxConcurrencia,
      entorno.hashMaxCola,
    ),
    tokens: new TokenOpacoAdapter(),
    limitador: new PrismaLimitadorAdapter(prisma, entorno.secretoLimitador),
    reloj,
    purga: new PrismaPurgaAdapter(prisma),
    politicaLimites: entorno.politicaLimites,
    logger,
    web: { origen: entorno.origenWeb },
    android: { paquete: entorno.androidPaquete, huellasSha256: entorno.androidHuellasSha256 },
    // Consolidacion 12: publica OperadorSuspendido y SedeDeshabilitada en el Outbox (D1).
    organizacion: new PrismaOrganizacionAdapter(prisma, new PrismaPublicadorEventos()),
    administracionCuentas: new PrismaAdministracionCuentasAdapter(prisma),
    catalogoDistritos: catalogos.distritos,
    catalogoCategorias: catalogos.categorias,
  });
}
