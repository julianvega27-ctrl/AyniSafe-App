import type { Logger } from '../../../compartido/logger';
import {
  ContrasenaActualIncorrectaError,
  CorreoCambioNoDisponibleError,
  NoAutenticadoError,
  TokenInvalidoError,
  TokenUsadoError,
  TokenVencidoError,
  ValidacionError,
} from '../dominio/errores';
import {
  TOKEN_MAX,
  validarCambioContrasena,
  validarCambioNombre,
  validarConfirmacionCorreo,
  validarSolicitudCambioCorreo,
} from '../dominio/validacion';
import type { SesionInstitucionalActual } from './consultar-sesion-institucional.use-case';
import { aplicarLimites } from './limitar';
import type { PoliticaLimites } from './politica-limites';
import type { CorreoPort } from './puertos/correo.port';
import type { CuentasPort } from './puertos/cuentas.port';
import type { HashContrasenaPort } from './puertos/hash-contrasena.port';
import type { LimitadorPort } from './puertos/limitador.port';
import type { PerfilInstitucionalDatos, PerfilInstitucionalPort } from './puertos/perfil-institucional.port';
import type { RelojPort } from './puertos/reloj.port';
import type { TokenPort } from './puertos/token.port';
import type { AmbitoOperador } from '../dominio/organizacion';

/** Vigencia del enlace de cambio de correo (fijada por la especificacion). */
export const VIGENCIA_CAMBIO_CORREO_MS = 24 * 60 * 60 * 1000;

/** Redacta los correos del cambio de correo. Recibe el token en claro: no debe registrarlo ni guardarlo. */
export interface RedactorCambioCorreo {
  enlaceCambioCorreo(d: { nombre: string; token: string; expiresAt: Date }): { asunto: string; texto: string };
  avisoCambioCorreo(d: { nombre: string }): { asunto: string; texto: string };
}

/** Perfil que sale al propio usuario: datos propios, estado de verificacion y, si es operador, su sede. */
export interface PerfilInstitucionalVista {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly correoVerificado: boolean;
  readonly correoVerificadoEn: string | null;
  readonly rol: 'administrador' | 'operador';
  readonly institucion: { readonly id: string; readonly nombre: string } | null;
  readonly sede: { readonly id: string; readonly nombre: string } | null;
  /** Hay un cambio de correo en espera de confirmar (sin revelar la direccion). */
  readonly cambioCorreoPendiente: boolean;
}

export interface ContextoSesion {
  readonly sesion: SesionInstitucionalActual;
  /** Valor crudo de la cookie de sesion: solo para reconocer la sesion actual, nunca se registra. */
  readonly tokenSesion: string;
  readonly ip: string;
}

const aVista = (
  p: PerfilInstitucionalDatos,
  ambito: AmbitoOperador | null,
  pendiente: boolean,
): PerfilInstitucionalVista => ({
  id: p.id,
  nombre: p.nombre,
  correo: p.correo,
  correoVerificado: p.correoVerificadoEn !== null,
  correoVerificadoEn: p.correoVerificadoEn ? p.correoVerificadoEn.toISOString() : null,
  rol: p.rol,
  institucion: ambito ? { id: ambito.institucion.id, nombre: ambito.institucion.nombre } : null,
  sede: ambito ? { id: ambito.sede.id, nombre: ambito.sede.nombre } : null,
  cambioCorreoPendiente: pendiente,
});

export class ConsultarPerfilInstitucionalUseCase {
  constructor(
    private readonly perfiles: PerfilInstitucionalPort,
    private readonly ambito: (usuarioId: string) => Promise<AmbitoOperador | null>,
    private readonly reloj: RelojPort,
  ) {}

  /** Siempre el del titular de la sesion: el identificador no viene del cliente. */
  async ejecutar(usuarioId: string): Promise<PerfilInstitucionalVista> {
    const perfil = await this.perfiles.obtener(usuarioId);
    if (!perfil) throw new NoAutenticadoError();
    const ambito = perfil.rol === 'operador' ? await this.ambito(usuarioId) : null;
    return aVista(perfil, ambito, await this.perfiles.hayCambioCorreoPendiente(usuarioId, this.reloj.ahora()));
  }
}

export class ActualizarPerfilInstitucionalUseCase {
  constructor(
    private readonly perfiles: PerfilInstitucionalPort,
    private readonly consultar: ConsultarPerfilInstitucionalUseCase,
    private readonly reloj: RelojPort,
  ) {}

  async ejecutar(usuarioId: string, cuerpo: unknown): Promise<PerfilInstitucionalVista> {
    const validado = validarCambioNombre(cuerpo);
    if (!validado.ok) throw new ValidacionError(validado.campos);
    const actualizado = await this.perfiles.actualizarNombre(usuarioId, validado.valor.nombre, this.reloj.ahora());
    if (!actualizado) throw new NoAutenticadoError();
    return this.consultar.ejecutar(usuarioId);
  }
}

/** Comprueba la contrasena actual contando cada intento en los limites del acceso institucional. */
class VerificadorContrasenaActual {
  constructor(
    private readonly cuentas: CuentasPort,
    private readonly hash: HashContrasenaPort,
    private readonly limitador: LimitadorPort,
    private readonly reloj: RelojPort,
    private readonly politica: PoliticaLimites,
  ) {}

  async verificar(usuarioId: string, contrasena: string, ip: string): Promise<{ correo: string; nombre: string }> {
    const usuario = await this.cuentas.buscarPorId(usuarioId);
    if (!usuario || usuario.passwordHash === null) throw new NoAutenticadoError();
    await aplicarLimites(
      this.limitador,
      [
        { tipo: 'login_inst_ip', identificador: ip, maximo: this.politica.loginInstPorIp },
        {
          tipo: 'login_inst_correo_ip',
          identificador: `${usuario.correoNormalizado}|${ip}`,
          maximo: this.politica.loginInstPorCorreoIp,
        },
      ],
      this.reloj.ahora(),
    );
    if (!(await this.hash.verificar(usuario.passwordHash, contrasena))) throw new ContrasenaActualIncorrectaError();
    return { correo: usuario.correoNormalizado, nombre: usuario.nombre };
  }
}

export class CambiarContrasenaInstitucionalUseCase {
  private readonly verificador: VerificadorContrasenaActual;

  constructor(
    cuentas: CuentasPort,
    private readonly perfiles: PerfilInstitucionalPort,
    private readonly hash: HashContrasenaPort,
    private readonly tokens: TokenPort,
    limitador: LimitadorPort,
    private readonly reloj: RelojPort,
    politica: PoliticaLimites,
  ) {
    this.verificador = new VerificadorContrasenaActual(cuentas, hash, limitador, reloj, politica);
  }

  async ejecutar(cuerpo: unknown, ctx: ContextoSesion): Promise<void> {
    const validado = validarCambioContrasena(cuerpo);
    if (!validado.ok) throw new ValidacionError(validado.campos);
    const usuarioId = ctx.sesion.usuario.id;
    await this.verificador.verificar(usuarioId, validado.valor.contrasenaActual, ctx.ip);
    const nuevoPasswordHash = await this.hash.hash(validado.valor.contrasenaNueva);
    await this.perfiles.cambiarContrasena({
      usuarioId,
      nuevoPasswordHash,
      sesionActualHash: this.tokens.huella(ctx.tokenSesion),
      ahora: this.reloj.ahora(),
    });
  }
}

export class SolicitarCambioCorreoUseCase {
  private readonly verificador: VerificadorContrasenaActual;

  constructor(
    cuentas: CuentasPort,
    private readonly perfiles: PerfilInstitucionalPort,
    hash: HashContrasenaPort,
    private readonly tokens: TokenPort,
    limitador: LimitadorPort,
    private readonly reloj: RelojPort,
    politica: PoliticaLimites,
    private readonly correo: CorreoPort,
    private readonly redactor: RedactorCambioCorreo,
    private readonly logger: Logger,
  ) {
    this.verificador = new VerificadorContrasenaActual(cuentas, hash, limitador, reloj, politica);
  }

  /**
   * Respuesta uniforme: el llamador siempre recibe lo mismo, este libre u ocupado el correo nuevo. Los correos
   * salen en segundo plano para que la latencia del proveedor no distinga ambos casos; un fallo de envio solo
   * deja un registro generico y el titular puede volver a solicitarlo.
   */
  async ejecutar(cuerpo: unknown, ctx: ContextoSesion): Promise<void> {
    const validado = validarSolicitudCambioCorreo(cuerpo);
    if (!validado.ok) throw new ValidacionError(validado.campos);
    const usuarioId = ctx.sesion.usuario.id;
    const actual = await this.verificador.verificar(usuarioId, validado.valor.contrasenaActual, ctx.ip);
    const nuevo = validado.valor.correoNuevoNormalizado;
    if (nuevo === actual.correo) return; // mismo correo: nada que cambiar, misma respuesta

    const { token, tokenHash } = this.tokens.generar();
    const ahora = this.reloj.ahora();
    const expiresAt = new Date(ahora.getTime() + VIGENCIA_CAMBIO_CORREO_MS);
    const resultado = await this.perfiles.solicitarCambioCorreo({
      usuarioId,
      correoNuevoNormalizado: nuevo,
      tokenHash,
      createdAt: ahora,
      expiresAt,
    });
    if (resultado !== 'registrada') return;

    const enlace = this.redactor.enlaceCambioCorreo({ nombre: actual.nombre, token, expiresAt });
    const aviso = this.redactor.avisoCambioCorreo({ nombre: actual.nombre });
    this.enviar(nuevo, enlace, 'enlace');
    this.enviar(actual.correo, aviso, 'aviso');
  }

  private enviar(para: string, m: { asunto: string; texto: string }, tipo: 'enlace' | 'aviso'): void {
    this.correo.enviar({ para, asunto: m.asunto, texto: m.texto }).then(
      () => this.logger.registrar({ evento: 'envio_correo', resultado: 'enviado', detalle: { tipo: `cambio_correo_${tipo}` } }),
      (error: unknown) =>
        this.logger.registrar({
          evento: 'envio_correo',
          resultado: 'fallido',
          error: typeof error === 'object' && error !== null && 'codigo' in error ? String((error as { codigo: unknown }).codigo) : 'DESCONOCIDO',
          detalle: { tipo: `cambio_correo_${tipo}` },
        }),
    );
  }
}

export class ConfirmarCambioCorreoUseCase {
  constructor(
    private readonly perfiles: PerfilInstitucionalPort,
    private readonly tokens: TokenPort,
    private readonly limitador: LimitadorPort,
    private readonly reloj: RelojPort,
    private readonly politica: PoliticaLimites,
  ) {}

  async ejecutar(cuerpo: unknown, ip: string): Promise<void> {
    const validado = validarConfirmacionCorreo(cuerpo);
    if (!validado.ok) throw new ValidacionError(validado.campos);
    await aplicarLimites(
      this.limitador,
      [{ tipo: 'token_ip', identificador: ip, maximo: this.politica.tokenPorIp }],
      this.reloj.ahora(),
    );
    const { token } = validado.valor;
    if (token.length > TOKEN_MAX) throw new TokenInvalidoError();
    const r = await this.perfiles.confirmarCambioCorreo(this.tokens.huella(token), this.reloj.ahora());
    switch (r.resultado) {
      case 'confirmado':
        return;
      case 'usado':
        throw new TokenUsadoError();
      case 'vencido':
        throw new TokenVencidoError();
      case 'correo_ocupado':
        throw new CorreoCambioNoDisponibleError();
      default:
        throw new TokenInvalidoError();
    }
  }
}
