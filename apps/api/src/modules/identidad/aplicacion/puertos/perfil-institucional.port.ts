import type { RolInstitucional } from '../../dominio/usuario';

/** Datos del propio usuario institucional. Sin hash, token ni datos de otras cuentas. */
export interface PerfilInstitucionalDatos {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly correoVerificadoEn: Date | null;
  readonly rol: RolInstitucional;
}

export interface CambioContrasenaDatos {
  readonly usuarioId: string;
  readonly nuevoPasswordHash: string;
  /** Huella de la sesion con la que se pidio el cambio: es la unica que sobrevive. */
  readonly sesionActualHash: string;
  readonly ahora: Date;
}

export interface SolicitudCorreoDatos {
  readonly usuarioId: string;
  readonly correoNuevoNormalizado: string;
  /** Huella del token enviado al correo nuevo; el token en claro nunca llega a la persistencia. */
  readonly tokenHash: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export type ResultadoSolicitudCorreo = 'registrada' | 'correo_ocupado';

export type ResultadoConfirmacionCorreo =
  | { readonly resultado: 'confirmado'; readonly correoAnterior: string }
  | { readonly resultado: 'usado' | 'vencido' | 'invalido' | 'correo_ocupado' };

export interface PerfilInstitucionalPort {
  obtener(usuarioId: string): Promise<PerfilInstitucionalDatos | null>;
  /** Hay un cambio de correo pendiente y vigente (sin la direccion). */
  hayCambioCorreoPendiente(usuarioId: string, ahora: Date): Promise<boolean>;
  /** Solo el nombre. Nulo si la cuenta no existe o no es institucional activa. */
  actualizarNombre(usuarioId: string, nombre: string, ahora: Date): Promise<PerfilInstitucionalDatos | null>;
  /** Guarda el hash nuevo, revoca las demas sesiones de la cuenta e invalida sus tokens pendientes. */
  cambiarContrasena(datos: CambioContrasenaDatos): Promise<void>;
  /**
   * En una transaccion que bloquea la cuenta: si el correo nuevo esta libre, invalida el enlace y el
   * pendiente anteriores e inserta los nuevos (`registrada`); si ya pertenece a una cuenta no cambia
   * nada (`correo_ocupado`). El correo vigente no se modifica.
   */
  solicitarCambioCorreo(datos: SolicitudCorreoDatos): Promise<ResultadoSolicitudCorreo>;
  /**
   * Confirmacion atomica y de un solo uso: aplica el correo, lo marca verificado, invalida los demas
   * enlaces de cambio y conserva las sesiones. Si el correo ya fue tomado no cambia nada.
   */
  confirmarCambioCorreo(tokenHash: string, ahora: Date): Promise<ResultadoConfirmacionCorreo>;
}
