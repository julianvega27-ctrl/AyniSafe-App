/**
 * Consolidacion 11: errores comunes de las acciones del panel del administrador en todos los modulos.
 * Sin dependencias tecnologicas: los lanzan dominio y aplicacion; la presentacion los traduce a HTTP.
 */

/** Mensaje por campo; nunca contiene el valor recibido. */
export type ErroresCampos = Record<string, string>;

export const MOTIVO_MIN = 10;
export const MOTIVO_MAX = 500;

/** Datos invalidos (422). `campos` lleva el campo y un mensaje, nunca el valor recibido. */
export class DatosInvalidosError extends Error {
  constructor(readonly campos: Readonly<Record<string, string>>) {
    super('Datos invalidos');
    this.name = 'DatosInvalidosError';
  }
}

/** Recurso inexistente (404). */
export class NoEncontradoError extends Error {
  constructor() {
    super('Recurso no encontrado');
    this.name = 'NoEncontradoError';
  }
}

/** Conflicto con el estado actual (409), con un codigo estable y un mensaje para la persona. */
export class ConflictoError extends Error {
  constructor(
    readonly codigo: string,
    readonly mensaje: string,
    readonly detalles?: Readonly<Record<string, unknown>>,
  ) {
    super(mensaje);
    this.name = 'ConflictoError';
  }
}

/** Motivo obligatorio de 10 a 500 caracteres tras recortar; anota el error en `campos`. */
export function motivoValido(valor: unknown, campos: Record<string, string>): string | undefined {
  const texto = typeof valor === 'string' ? valor.trim() : '';
  if (texto.length < MOTIVO_MIN || texto.length > MOTIVO_MAX) {
    campos.motivo = `Escribe un motivo de ${MOTIVO_MIN} a ${MOTIVO_MAX} caracteres.`;
    return undefined;
  }
  return texto;
}

/** Entero dentro de [min, max]; anota el error en `campos`. */
export function enteroEnRango(valor: unknown, campo: string, min: number, max: number, campos: Record<string, string>): number | undefined {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < min || valor > max) {
    campos[campo] = `Debe ser un entero de ${min} a ${max}.`;
    return undefined;
  }
  return valor;
}

export function esObjetoPlano(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Anota un error si el objeto trae claves fuera de las permitidas. */
export function sinCamposExtra(o: Record<string, unknown>, permitidos: readonly string[], campos: Record<string, string>): void {
  if (Object.keys(o).some((k) => !permitidos.includes(k))) campos.cuerpo = 'Hay campos no admitidos.';
}
