import type { Plazo, Resultado } from './plazos';

/**
 * Contrato que cada modulo cumple para la conservacion (design.md D1). Cada paso borra o vacia solo
 * tablas del modulo que lo implementa, en su propia transaccion, y es idempotente: repetirlo sobre
 * datos ya eliminados no tiene efecto.
 */
export type PasoConservacion = (incidenteId: string) => Promise<void>;

export interface ParticipanteConservacion {
  /** Nombre estable: se guarda en `pasos_completados`. */
  readonly nombre: string;
  readonly pasos: Partial<Record<Plazo, PasoConservacion>>;
}

/** Limpieza por antiguedad sin tareas (auditoria y Outbox, D8). Devuelve las filas borradas. */
export interface PurgaConservacion {
  readonly nombre: string;
  purgar(ahora: Date): Promise<number>;
}

/** Incidente cerrado con su base de plazos, informado por Operaciones (D2). */
export interface Vencimiento {
  readonly incidenteId: string;
  /** Cierre propio o de la principal si es un duplicado vinculado. */
  readonly base: Date;
  readonly resultado: Resultado;
}

/** Puerto hacia Operaciones: dueno de `incidentes`. */
export interface VencimientosPort {
  /**
   * Incidentes cuya base es anterior a `baseAntesDe`, ordenados por (base, id) y estrictamente
   * posteriores al cursor. Los duplicados de una principal abierta no aparecen.
   */
  vencimientos(baseAntesDe: Date, despuesDe: { readonly base: Date; readonly id: string } | null, lote: number): Promise<Vencimiento[]>;
  /** Cantidad de incidentes abiertos registrados antes de `registradoAntesDe` (revision mensual). */
  abiertosAntesDe(registradoAntesDe: Date): Promise<number>;
}

/** Error de un paso que debe reintentarse mas tarde sin considerarse un fallo del sistema. */
export class PasoPendienteError extends Error {
  constructor(nombre: string) {
    super(nombre);
    this.name = nombre;
  }
}
