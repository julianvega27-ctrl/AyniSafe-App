import type { ParticipanteConservacion } from '../../../compartido/conservacion/participante';
import type { PrismaClient } from '../../../generated/prisma/client';

/**
 * Conservacion en Alertas (consolidacion 10; design.md D4). Los avisos ya vencen a los 90 dias; el
 * expediente borra los que queden del incidente para que ninguna fila conserve su identificador.
 */
export function participanteConservacionAlertas(prisma: PrismaClient): ParticipanteConservacion {
  return {
    nombre: 'alertas',
    pasos: {
      expediente: async (incidenteId) => {
        await prisma.$executeRaw`DELETE FROM avisos WHERE incidente_id = ${incidenteId}::uuid`;
      },
    },
  };
}
