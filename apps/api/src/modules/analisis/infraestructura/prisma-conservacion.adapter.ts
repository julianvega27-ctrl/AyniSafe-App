import type { ParticipanteConservacion } from '../../../compartido/conservacion/participante';
import type { PrismaClient } from '../../../generated/prisma/client';

/**
 * Conservacion en Analisis (consolidacion 10; design.md D4): a los 30 dias del cierre, y de nuevo en el
 * expediente, olvida la instantanea del incidente y las sugerencias en que participa. Las
 * vinculaciones confirmadas viven en Operaciones y no se tocan.
 */
export function participanteConservacionAnalisis(prisma: PrismaClient): ParticipanteConservacion {
  const olvidar = async (incidenteId: string): Promise<void> => {
    await prisma.$transaction([
      prisma.$executeRaw`
        DELETE FROM sugerencias_duplicado
         WHERE incidente_menor = ${incidenteId}::uuid OR incidente_mayor = ${incidenteId}::uuid`,
      prisma.$executeRaw`DELETE FROM hechos_analisis WHERE incidente_id = ${incidenteId}::uuid`,
    ]);
  };
  return { nombre: 'analisis', pasos: { analisis: olvidar, expediente: olvidar } };
}
