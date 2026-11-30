/**
 * Consolidacion 11 (RF01, RF22): administracion de cuentas ciudadanas e invitacion de administradores.
 * El administrador encuentra una cuenta solo por su correo exacto; no hay listado ni edicion de datos
 * personales. Validacion pura: los errores llevan el campo, nunca el valor recibido.
 */
import type { ErroresPorCampo, Resultado } from './validacion';

export const MOTIVO_MIN = 10;
export const MOTIVO_MAX = 500;
const CORREO_MAX = 254;
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type EstadoCuentaCiudadana = 'activo' | 'suspendido';

export interface CambioEstadoCuenta {
  readonly estadoAnterior: EstadoCuentaCiudadana;
  readonly estadoNuevo: EstadoCuentaCiudadana;
  readonly motivo: string;
  readonly actorUsuarioId: string;
  readonly creadoEn: Date;
}

/** Lo minimo para confirmar a quien se suspende: sin telefono, autorizacion, reportes ni sesiones. */
export interface CuentaCiudadanaVista {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly estado: EstadoCuentaCiudadana;
  readonly creadaEn: Date;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Motivo obligatorio de 10 a 500 caracteres tras recortar. Lo comparten las mutaciones del panel. */
export function validarMotivo(valor: unknown, campos: ErroresPorCampo): string | undefined {
  if (typeof valor !== 'string' || valor.trim().length < MOTIVO_MIN || valor.trim().length > MOTIVO_MAX) {
    campos.motivo = `Escribe un motivo de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`;
    return undefined;
  }
  return valor.trim();
}

/** Correo completo, recortado y en minusculas (misma normalizacion que el registro). */
export function validarCorreoBusqueda(valor: unknown): Resultado<string> {
  const correo = typeof valor === 'string' ? valor.trim().toLowerCase() : '';
  if (correo.length === 0 || correo.length > CORREO_MAX || !CORREO.test(correo)) {
    return { ok: false, campos: { correo: 'Escribe el correo completo de la cuenta.' } };
  }
  return { ok: true, valor: correo };
}

export interface CambioEstadoSolicitado {
  readonly estado: EstadoCuentaCiudadana;
  readonly motivo: string;
}

export function validarCambioEstadoCuenta(entrada: unknown): Resultado<CambioEstadoSolicitado> {
  if (!esObjeto(entrada)) return { ok: false, campos: { cuerpo: 'El cuerpo debe ser un objeto JSON.' } };
  const campos: ErroresPorCampo = {};
  if (Object.keys(entrada).some((k) => k !== 'estado' && k !== 'motivo')) campos.cuerpo = 'Hay campos no admitidos.';
  const estado = entrada.estado === 'activo' || entrada.estado === 'suspendido' ? entrada.estado : undefined;
  if (!estado) campos.estado = 'El estado debe ser «activo» o «suspendido».';
  const motivo = validarMotivo(entrada.motivo, campos);
  if (Object.keys(campos).length > 0 || !estado || motivo === undefined) return { ok: false, campos };
  return { ok: true, valor: { estado, motivo } };
}

/** El estado pedido ya es el actual: no se registra historial. */
export class SinCambioEstadoError extends Error {
  constructor() {
    super('La cuenta ya tiene ese estado');
    this.name = 'SinCambioEstadoError';
  }
}

/** El correo de la invitacion ya pertenece a una cuenta: no se revela de quien ni en que estado. */
export class CorreoNoDisponibleError extends Error {
  constructor() {
    super('Correo no disponible');
    this.name = 'CorreoNoDisponibleError';
  }
}

/** Datos invalidos en las rutas del panel del administrador: 422, a diferencia del 400 de la autenticacion. */
export class DatosAdministracionInvalidosError extends Error {
  constructor(readonly campos: ErroresPorCampo) {
    super('Datos invalidos');
    this.name = 'DatosAdministracionInvalidosError';
  }
}
