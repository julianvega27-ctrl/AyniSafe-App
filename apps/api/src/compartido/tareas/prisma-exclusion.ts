import type { PrismaClient } from '../../generated/prisma/client';
import type { ExclusionTareas } from './exclusion';

/**
 * Exclusion con `pg_try_advisory_xact_lock`: el bloqueo vive en una transaccion abierta mientras dura la
 * tarea y se libera solo al terminar o si la instancia muere (no quedan bloqueos huerfanos). La tarea no
 * usa esa transaccion: solo la ocupa una conexion del pool como testigo.
 */
export class PrismaExclusionTareas implements ExclusionTareas {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly duracionMaximaMs = 15 * 60 * 1000,
  ) {}

  async ejecutarSiLibre<T>(tarea: string, fn: () => Promise<T>): Promise<T | null> {
    return this.prisma.$transaction(
      async (tx) => {
        const [fila] = await tx.$queryRaw<{ libre: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtextextended(${`tarea:${tarea}`}, 0)) AS libre`;
        if (!fila?.libre) return null;
        return fn();
      },
      { maxWait: 5000, timeout: this.duracionMaximaMs },
    );
  }
}
