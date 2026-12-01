import type { PrismaClient } from '../../generated/prisma/client';
import type { ParticipanteConservacion, PurgaConservacion } from '../conservacion/participante';
import { DIAS_OUTBOX, restarDias } from '../conservacion/plazos';

const LOTE = 1000;

/**
 * Limpieza del Outbox (consolidacion 10; design.md D8). Un evento se borra con sus entregas cuando
 * tiene mas de 7 dias y todas sus entregas se procesaron hace mas de 7 dias. Las pendientes, en
 * proceso o fallidas nunca se borran por antiguedad.
 */
export function purgaOutbox(prisma: PrismaClient): PurgaConservacion {
  return {
    nombre: 'outbox',
    async purgar(ahora) {
      const corte = restarDias(ahora, DIAS_OUTBOX);
      let total = 0;
      for (let vuelta = 0; vuelta < 100; vuelta++) {
        const n = await prisma.$transaction(async (tx) => {
          const ids = await tx.$queryRaw<{ id: string }[]>`
            SELECT e.id FROM eventos e
             WHERE e.ocurrido_en < ${corte}
               AND NOT EXISTS (SELECT 1 FROM entregas_evento d
                                WHERE d.evento_id = e.id
                                  AND (d.estado <> 'procesada' OR d.procesada_en >= ${corte}))
             ORDER BY e.ocurrido_en
             LIMIT ${LOTE}
             FOR UPDATE SKIP LOCKED`;
          if (!ids.length) return 0;
          const lista = ids.map((f) => f.id);
          await tx.$executeRaw`DELETE FROM entregas_evento WHERE evento_id = ANY(${lista}::uuid[])`;
          return tx.$executeRaw`DELETE FROM eventos WHERE id = ANY(${lista}::uuid[])`;
        });
        total += n;
        if (n < LOTE) break;
      }
      return total;
    },
  };
}

/** Expediente: los eventos del incidente y sus entregas, en cualquier estado. */
export function participanteConservacionEventos(prisma: PrismaClient): ParticipanteConservacion {
  return {
    nombre: 'eventos',
    pasos: {
      expediente: async (incidenteId) => {
        await prisma.$transaction([
          prisma.$executeRaw`
            DELETE FROM entregas_evento WHERE evento_id IN (SELECT id FROM eventos WHERE agregado_id = ${incidenteId}::uuid)`,
          prisma.$executeRaw`DELETE FROM eventos WHERE agregado_id = ${incidenteId}::uuid`,
        ]);
      },
    },
  };
}
