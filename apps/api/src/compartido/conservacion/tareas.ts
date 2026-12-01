import type { Plazo } from './plazos';

/** Tarea tomada con arriendo (design.md D3). */
export interface TareaTomada {
  readonly id: string;
  readonly incidenteId: string;
  readonly plazo: Plazo;
  readonly pasosCompletados: readonly string[];
  readonly intentos: number;
  /** Instante del arriendo: identifica la toma, como `bloqueado_hasta` en las entregas. */
  readonly bloqueadoHasta: Date;
}

export interface TareasConservacionRepositorio {
  /** Inserta las tareas que no existan. Devuelve cuantas se crearon. */
  planificar(tareas: readonly { readonly incidenteId: string; readonly plazo: Plazo }[], ahora: Date): Promise<number>;
  /** Toma hasta `limite` tareas pendientes vencidas o con arriendo caducado (FOR UPDATE SKIP LOCKED). */
  tomar(ahora: Date, arriendoHasta: Date, limite: number): Promise<TareaTomada[]>;
  /** Anade un paso completado si la tarea sigue tomada por esta toma. */
  registrarPaso(t: TareaTomada, paso: string): Promise<void>;
  completar(t: TareaTomada, ahora: Date): Promise<void>;
  reprogramar(t: TareaTomada, intentos: number, proximo: Date, error: string): Promise<void>;
  /** Borra las tareas de incidentes cuyo expediente se completo antes de `corte`. */
  purgarCompletadas(corte: Date): Promise<number>;
}
