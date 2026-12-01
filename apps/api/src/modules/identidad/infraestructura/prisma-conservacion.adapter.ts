import type { PurgaConservacion } from '../../../compartido/conservacion/participante';
import { MESES_AUDITORIA, restarMeses } from '../../../compartido/conservacion/plazos';
import type { PrismaClient } from '../../../generated/prisma/client';

const LOTE = 1000;

/**
 * Consolidacion 10 (design.md D8): historial de estado de cuentas a los 12 meses de cada cambio. Se
 * conserva siempre el cambio mas reciente de cada cuenta, porque explica su estado vigente. Consolidacion
 * 12: tambien la auditoria de organizacion.
 */
export function purgaAuditoriaIdentidad(prisma: PrismaClient): PurgaConservacion {
  return {
    nombre: 'auditoria_identidad',
    async purgar(ahora) {
      const corte = restarMeses(ahora, MESES_AUDITORIA);
      let total = 0;
      for (let vuelta = 0; vuelta < 100; vuelta++) {
        const n = await prisma.$executeRaw`
          DELETE FROM historial_estado_cuentas WHERE id IN (
            SELECT h.id FROM historial_estado_cuentas h
             WHERE h.creado_en < ${corte}
               AND EXISTS (SELECT 1 FROM historial_estado_cuentas r
                            WHERE r.usuario_id = h.usuario_id
                              AND (r.creado_en, r.id) > (h.creado_en, h.id))
             LIMIT ${LOTE})`;
        total += n;
        if (n < LOTE) break;
      }
      // Consolidacion 12 (D6): auditoria de organizacion a los 12 meses de cada entrada. El estado vigente
      // esta en las propias tablas, asi que no se conserva la ultima entrada.
      for (let vuelta = 0; vuelta < 100; vuelta++) {
        const n = await prisma.$executeRaw`
          DELETE FROM historial_organizacion WHERE id IN (
            SELECT id FROM historial_organizacion WHERE creado_en < ${corte} LIMIT ${LOTE})`;
        total += n;
        if (n < LOTE) break;
      }
      return total;
    },
  };
}
