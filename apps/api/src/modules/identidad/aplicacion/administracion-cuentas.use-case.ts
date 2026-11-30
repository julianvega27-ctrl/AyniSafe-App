import {
  CorreoNoDisponibleError,
  DatosAdministracionInvalidosError,
  SinCambioEstadoError,
  validarCambioEstadoCuenta,
  validarCorreoBusqueda,
  type CambioEstadoCuenta,
  type CuentaCiudadanaVista,
} from '../dominio/administracion-cuentas';
import { RecursoNoEncontradoError } from '../dominio/organizacion';
import { esUuid, validarAltaOperador } from '../dominio/validacion-organizacion';
import type { Resultado } from '../dominio/validacion';
import type { InvitarCuentaUseCase } from './invitar-cuenta.use-case';
import type { AdministracionCuentasPort } from './puertos/administracion-cuentas.port';
import type { RelojPort } from './puertos/reloj.port';

export interface CambioEstadoVista {
  readonly estadoAnterior: string;
  readonly estadoNuevo: string;
  readonly motivo: string;
  readonly actorNombre: string | null;
  readonly creadoEn: string;
}

export interface FichaCuentaCiudadana {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly estado: string;
  readonly creadaEn: string;
  readonly historial: readonly CambioEstadoVista[];
}

function exigir<T>(r: Resultado<T>): T {
  if (!r.ok) throw new DatosAdministracionInvalidosError(r.campos);
  return r.valor;
}

/**
 * Consolidacion 11 (RF22, RF01): el administrador busca una cuenta ciudadana por correo exacto, la
 * suspende o reactiva con motivo e invita a otros administradores. No lista ni edita datos personales.
 */
export class AdministrarCuentasUseCase {
  constructor(
    private readonly cuentas: AdministracionCuentasPort,
    private readonly invitar: InvitarCuentaUseCase,
    private readonly despertarEnvios: () => void,
    private readonly reloj: RelojPort,
  ) {}

  async buscar(correoCrudo: unknown): Promise<FichaCuentaCiudadana> {
    const correo = exigir(validarCorreoBusqueda(correoCrudo));
    const cuenta = await this.cuentas.buscarCiudadano(correo);
    if (!cuenta) throw new RecursoNoEncontradoError();
    return this.ficha(cuenta);
  }

  async cambiarEstado(idCrudo: string, cuerpo: unknown, actorUsuarioId: string): Promise<FichaCuentaCiudadana> {
    if (!esUuid(idCrudo)) throw new RecursoNoEncontradoError();
    const { estado, motivo } = exigir(validarCambioEstadoCuenta(cuerpo));
    const r = await this.cuentas.cambiarEstadoCiudadano(idCrudo.toLowerCase(), estado, motivo, actorUsuarioId, this.reloj.ahora());
    if (r.tipo === 'no_encontrada') throw new RecursoNoEncontradoError();
    if (r.tipo === 'sin_cambios') throw new SinCambioEstadoError();
    return this.ficha(r.cuenta);
  }

  /** Crea la cuenta pendiente y encola su activacion en la misma transaccion; el correo sale tras el commit. */
  async invitarAdministrador(cuerpo: unknown): Promise<void> {
    const extra = typeof cuerpo === 'object' && cuerpo !== null && 'esDemostracion' in cuerpo;
    const alta = exigir(validarAltaOperador(cuerpo));
    if (extra) throw new DatosAdministracionInvalidosError({ cuerpo: 'Hay campos no admitidos.' });
    const id = await this.cuentas.crearAdministradorPendiente(alta.nombre, alta.correoNormalizado, (usuarioId, tx) =>
      this.invitar.ejecutar(usuarioId, tx),
    );
    if (id === null) throw new CorreoNoDisponibleError();
    this.despertarEnvios();
  }

  /** Nombres de operadores y administradores para los historiales de otros modulos. */
  nombres(ids: readonly string[]): Promise<ReadonlyMap<string, string>> {
    const validos = [...new Set(ids.filter(esUuid).map((i) => i.toLowerCase()))];
    return validos.length ? this.cuentas.nombresInstitucionales(validos) : Promise.resolve(new Map());
  }

  private async ficha(cuenta: CuentaCiudadanaVista): Promise<FichaCuentaCiudadana> {
    const historial: CambioEstadoCuenta[] = await this.cuentas.historialEstado(cuenta.id);
    const nombres = await this.nombres(historial.map((h) => h.actorUsuarioId));
    return {
      id: cuenta.id,
      nombre: cuenta.nombre,
      correo: cuenta.correo,
      estado: cuenta.estado,
      creadaEn: cuenta.creadaEn.toISOString(),
      historial: historial.map((h) => ({
        estadoAnterior: h.estadoAnterior,
        estadoNuevo: h.estadoNuevo,
        motivo: h.motivo,
        actorNombre: nombres.get(h.actorUsuarioId) ?? null,
        creadoEn: h.creadoEn.toISOString(),
      })),
    };
  }
}
