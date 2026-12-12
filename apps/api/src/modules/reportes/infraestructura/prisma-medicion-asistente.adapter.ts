import type { PrismaClient } from '../../../generated/prisma/client';
import { agregarMedicion, type FilaMedicion, type MedicionAsistente } from '../dominio/medicion-asistente';

/**
 * Lectura de evidencia para EQ-22 (design D7). Solo lectura y solo para `npm run medir:asistente`: es el
 * unico lugar, junto con el registro, que lee `categoria_sugerida`. La categoria vigente sale del
 * enrutamiento (Operaciones), que la correccion del operador actualiza; sin enrutamiento cuenta la enviada.
 * La consulta devuelve solo nombres de categoria: ninguna referencia, id ni fecha llega a la salida.
 */
export class PrismaMedicionAsistenteAdapter {
  constructor(private readonly prisma: PrismaClient) {}

  async medir(): Promise<MedicionAsistente> {
    const filas = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      return tx.$queryRaw<FilaMedicion[]>`
        SELECT cs.nombre AS sugerida, ce.nombre AS enviada, cv.nombre AS vigente
          FROM envios_incidente e
          JOIN incidentes i ON i.id = e.incidente_id
          LEFT JOIN enrutamientos_incidente r ON r.incidente_id = e.incidente_id
          JOIN categorias cs ON cs.id = e.categoria_sugerida
          JOIN categorias ce ON ce.id = e.categoria_id
          JOIN categorias cv ON cv.id = COALESCE(r.categoria_id, e.categoria_id)
         WHERE e.categoria_sugerida IS NOT NULL
           AND (i.verificacion = 'VERIFICADO' OR i.cerrado_en IS NOT NULL)`;
    });
    return agregarMedicion(filas);
  }
}
