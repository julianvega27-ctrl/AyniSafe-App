import type {
  CambioEstadoCuenta,
  CuentaCiudadanaVista,
  EstadoCuentaCiudadana,
} from '../../dominio/administracion-cuentas';
import type { ContextoTransaccional } from './envios-correo.port';

/** Resultado de un cambio de estado: la cuenta actualizada, inexistente o ya en ese estado. */
export type ResultadoCambioEstado =
  | { readonly tipo: 'cambiada'; readonly cuenta: CuentaCiudadanaVista }
  | { readonly tipo: 'no_encontrada' }
  | { readonly tipo: 'sin_cambios' };

/** Consolidacion 11: cuentas que administra el panel (Identidad es dueña de sus tablas). */
export interface AdministracionCuentasPort {
  /** Nombres de operadores y administradores por id, sin correo. Omite ciudadanos e ids desconocidos. */
  nombresInstitucionales(ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** Cuenta ciudadana con ese correo normalizado, o null (tambien si es de otro rol). */
  buscarCiudadano(correoNormalizado: string): Promise<CuentaCiudadanaVista | null>;
  /** Historial de cambios de estado de la cuenta, del mas reciente al mas antiguo. */
  historialEstado(usuarioId: string): Promise<CambioEstadoCuenta[]>;
  /**
   * En una transaccion: bloquea la cuenta ciudadana, cambia su estado, revoca sus sesiones al
   * suspender y registra el historial.
   */
  cambiarEstadoCiudadano(
    usuarioId: string,
    estado: EstadoCuentaCiudadana,
    motivo: string,
    actorUsuarioId: string,
    ahora: Date,
  ): Promise<ResultadoCambioEstado>;
  /**
   * En una transaccion: crea la cuenta de administrador pendiente de activacion y ejecuta `invitar`
   * con el contexto transaccional. Devuelve null si el correo ya existe (sin tocar esa cuenta).
   */
  crearAdministradorPendiente(
    nombre: string,
    correoNormalizado: string,
    invitar: (usuarioId: string, tx: ContextoTransaccional) => Promise<unknown>,
  ): Promise<string | null>;
}
