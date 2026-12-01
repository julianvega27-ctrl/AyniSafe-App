import type { PurgaConservacion } from '../../../compartido/conservacion/participante';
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
