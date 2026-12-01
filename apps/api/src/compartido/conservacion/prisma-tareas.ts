import type { PrismaClient } from '../../generated/prisma/client';
import type { Plazo } from './plazos';
import type { TareaTomada, TareasConservacionRepositorio } from './tareas';

interface FilaTomada {
  id: string;
  incidente_id: string;
  plazo: Plazo;
  pasos_completados: string[];
  intentos: number;
  bloqueado_hasta: Date;
}

/** `tareas_conservacion` sobre PostgreSQL. El reloj llega de la aplicacion para poder simularlo. */
export class PrismaTareasConservacion implements TareasConservacionRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async planificar(tareas: readonly { readonly incidenteId: string; readonly plazo: Plazo }[], ahora: Date): Promise<number> {
    if (!tareas.length) return 0;
    return this.prisma.$executeRaw`
      INSERT INTO tareas_conservacion (incidente_id, plazo, proximo_intento_en, creada_en)
      SELECT t.incidente_id, t.plazo, ${ahora}, ${ahora}
        FROM unnest(${tareas.map((t) => t.incidenteId)}::uuid[], ${tareas.map((t) => t.plazo)}::text[]) AS t(incidente_id, plazo)
      ON CONFLICT (incidente_id, plazo) DO NOTHING`;
  }

  async tomar(ahora: Date, arriendoHasta: Date, limite: number): Promise<TareaTomada[]> {
    const filas = await this.prisma.$queryRaw<FilaTomada[]>`
      UPDATE tareas_conservacion t
         SET estado = 'en_proceso', bloqueado_hasta = ${arriendoHasta}
        FROM (SELECT id FROM tareas_conservacion
               WHERE (estado = 'pendiente' AND proximo_intento_en <= ${ahora})
                  OR (estado = 'en_proceso' AND bloqueado_hasta < ${ahora})
               ORDER BY proximo_intento_en, id
               LIMIT ${limite}
               FOR UPDATE SKIP LOCKED) s
       WHERE t.id = s.id
      RETURNING t.id, t.incidente_id, t.plazo, t.pasos_completados, t.intentos, t.bloqueado_hasta`;
    return filas.map((f) => ({
      id: f.id,
      incidenteId: f.incidente_id,
      plazo: f.plazo,
      pasosCompletados: f.pasos_completados,
      intentos: f.intentos,
      bloqueadoHasta: f.bloqueado_hasta,
    }));
  }

  async registrarPaso(t: TareaTomada, paso: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE tareas_conservacion
         SET pasos_completados = array_append(pasos_completados, ${paso})
       WHERE id = ${t.id}::uuid AND estado = 'en_proceso' AND bloqueado_hasta = ${t.bloqueadoHasta}
         AND NOT (${paso} = ANY(pasos_completados))`;
  }

  async completar(t: TareaTomada, ahora: Date): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE tareas_conservacion
         SET estado = 'completada', completada_en = ${ahora}, bloqueado_hasta = NULL, ultimo_error = NULL
       WHERE id = ${t.id}::uuid AND estado = 'en_proceso' AND bloqueado_hasta = ${t.bloqueadoHasta}`;
  }

  async reprogramar(t: TareaTomada, intentos: number, proximo: Date, error: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE tareas_conservacion
         SET estado = 'pendiente', bloqueado_hasta = NULL, intentos = ${intentos},
             proximo_intento_en = ${proximo}, ultimo_error = ${error.slice(0, 200)}
       WHERE id = ${t.id}::uuid AND estado = 'en_proceso' AND bloqueado_hasta = ${t.bloqueadoHasta}`;
  }

  async purgarCompletadas(corte: Date): Promise<number> {
    return this.prisma.$executeRaw`
      DELETE FROM tareas_conservacion
       WHERE estado = 'completada'
         AND incidente_id IN (SELECT incidente_id FROM tareas_conservacion
                               WHERE plazo = 'expediente' AND estado = 'completada' AND completada_en < ${corte})`;
  }
}
