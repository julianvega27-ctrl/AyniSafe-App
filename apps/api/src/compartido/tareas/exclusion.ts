/**
 * Exclusion entre instancias para tareas periodicas (cambio despliegue-aws, spec `plataforma/despliegue-nube`,
 * «Tareas periodicas con varias instancias»). Si otra instancia ya ejecuta la tarea, esta vuelta se omite.
 */
export interface ExclusionTareas {
  /** Ejecuta `fn` solo si ninguna otra instancia tiene la tarea; si la tiene, devuelve null sin ejecutarla. */
  ejecutarSiLibre<T>(tarea: string, fn: () => Promise<T>): Promise<T | null>;
}
