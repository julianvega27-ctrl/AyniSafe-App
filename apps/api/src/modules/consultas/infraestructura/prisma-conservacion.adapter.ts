import type { ParticipanteConservacion, PurgaConservacion } from '../../../compartido/conservacion/participante';
import { MESES_AUDITORIA, restarMeses } from '../../../compartido/conservacion/plazos';
import type { PrismaClient } from '../../../generated/prisma/client';

const LOTE = 1000;

/**
 * Consolidacion 10 (design.md D8): historial de contactos de emergencia a los 12 meses de cada cambio.
 * Sin excepcion por contacto: su estado vigente esta en `contactos_emergencia`.
 */
export function purgaAuditoriaConsultas(prisma: PrismaClient): PurgaConservacion {
  return {
    nombre: 'auditoria_consultas',
    async purgar(ahora) {
      const corte = restarMeses(ahora, MESES_AUDITORIA);
      let total = 0;
      for (let vuelta = 0; vuelta < 100; vuelta++) {
        const n = await prisma.$executeRaw`
          DELETE FROM historial_contactos WHERE id IN (
            SELECT id FROM historial_contactos WHERE creado_en < ${corte} LIMIT ${LOTE})`;
        total += n;
        if (n < LOTE) break;
      }
      return total;
    },
  };
}

/**
 * Segunda version (spec `plataforma/conservacion-datos`, «Informes de sede a los 12 meses»): cada informe
 * mensual se elimina a los 12 meses del inicio de su periodo (hora de Lima), antes que los expedientes
 * que detalla; la auditoria de informes, a los 12 meses de cada evento. Las restituciones vencidas o
 * retiradas hace mas de 12 meses tambien se borran (su efecto ya termino y el historial las conserva).
 */
export function purgaInformesConsultas(prisma: PrismaClient): PurgaConservacion {
  return {
    nombre: 'informes_consultas',
    async purgar(ahora) {
      const corte = restarMeses(ahora, MESES_AUDITORIA);
      let total = 0;
      // Un informe pesa decenas de KB: lotes pequenos.
      for (let vuelta = 0; vuelta < 100; vuelta++) {
        const n = await prisma.$executeRaw`
          DELETE FROM informes_sede WHERE id IN (
            SELECT id FROM informes_sede
             WHERE ((periodo + interval '12 months')::timestamp AT TIME ZONE 'America/Lima') <= ${ahora}
             LIMIT 50)`;
        total += n;
        if (n < 50) break;
      }
      for (let vuelta = 0; vuelta < 100; vuelta++) {
        const n = await prisma.$executeRaw`
          DELETE FROM auditoria_informes WHERE id IN (
            SELECT id FROM auditoria_informes WHERE creado_en < ${corte} LIMIT ${LOTE})`;
        total += n;
        if (n < LOTE) break;
      }
      total += await prisma.$executeRaw`
        DELETE FROM restituciones_panel WHERE COALESCE(retirada_en, vigente_hasta) < ${corte}`;
      return total;
    },
  };
}

/** Las restituciones de un incidente se borran con su expediente: no prolongan ningun plazo. */
export function participanteConservacionConsultas(prisma: PrismaClient): ParticipanteConservacion {
  return {
    nombre: 'consultas',
    pasos: {
      expediente: async (incidenteId) => {
        await prisma.$executeRaw`DELETE FROM restituciones_panel WHERE incidente_id = ${incidenteId}::uuid`;
      },
    },
  };
}
