import { NoAutenticadoError, ValidacionError } from '../dominio/errores';
import { esCiudadanoActivo, type PerfilCiudadano } from '../dominio/usuario';
import { validarCambiosPerfil } from '../dominio/validacion';
import type { CuentasPort } from './puertos/cuentas.port';
import type { RelojPort } from './puertos/reloj.port';

/** El perfil siempre es el del titular de la sesion: el identificador no viene del cliente. */
export class ConsultarPerfilUseCase {
  constructor(private readonly cuentas: CuentasPort) {}

  async ejecutar(usuarioId: string): Promise<PerfilCiudadano> {
    const perfil = await this.cuentas.obtenerPerfil(usuarioId);
    if (!perfil) throw new NoAutenticadoError();
    return perfil;
  }
}

/**
 * Contrato interno (consolidacion-telefono-contacto, documento 11 §1): telefono de una cuenta
 * ciudadana activa solo si su titular autorizo compartirlo y la autorizacion sigue vigente. No
 * distingue «sin telefono» de «sin autorizacion»: en ambos casos devuelve null. Se lee en cada
 * llamada para que una revocacion surta efecto de inmediato.
 */
export class TelefonoAutorizadoUseCase {
  constructor(private readonly cuentas: CuentasPort) {}

  async ejecutar(usuarioId: string): Promise<string | null> {
    const cuenta = await this.cuentas.buscarPorId(usuarioId);
    if (!cuenta || !esCiudadanoActivo(cuenta)) return null;
    const perfil = await this.cuentas.obtenerPerfil(usuarioId);
    return perfil && perfil.compartirTelefono && perfil.telefono ? perfil.telefono : null;
  }
}

/**
 * Segunda version (informe de sede): nombre y telefono autorizado de una cuenta ciudadana activa. El
 * telefono solo si el ciudadano autorizo compartirlo; null si la cuenta no existe o no esta activa.
 */
export class InformanteCuentaUseCase {
  constructor(private readonly cuentas: CuentasPort) {}

  async ejecutar(usuarioId: string): Promise<{ readonly nombre: string; readonly telefono: string | null } | null> {
    const cuenta = await this.cuentas.buscarPorId(usuarioId);
    if (!cuenta || !esCiudadanoActivo(cuenta)) return null;
    const perfil = await this.cuentas.obtenerPerfil(usuarioId);
    if (!perfil) return null;
    return { nombre: perfil.nombre, telefono: perfil.compartirTelefono && perfil.telefono ? perfil.telefono : null };
  }
}

export class ActualizarPerfilUseCase {
  constructor(
    private readonly cuentas: CuentasPort,
    private readonly reloj: RelojPort,
  ) {}

  async ejecutar(usuarioId: string, cuerpo: unknown): Promise<PerfilCiudadano> {
    const validado = validarCambiosPerfil(cuerpo);
    if (!validado.ok) throw new ValidacionError(validado.campos);
    const perfil = await this.cuentas.actualizarPerfil(usuarioId, validado.valor, this.reloj.ahora());
    if (!perfil) throw new NoAutenticadoError();
    return perfil;
  }
}
