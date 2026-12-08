import type { PrismaClient } from '../../../generated/prisma/client';
import type { InformeGuardado, InformesRepositorio } from '../aplicacion/informes-sede.use-case';

type Fila = { id: string; sede_id: string; periodo: string; generado_en: Date; incidentes: number; tamano: number; parte: number; partes: number };
const aInforme = (f: Fila): InformeGuardado => ({
  id: f.id, sedeId: f.sede_id, periodo: f.periodo, generadoEn: f.generado_en, incidentes: f.incidentes, tamano: f.tamano, parte: f.parte, partes: f.partes,
});

/** Informes mensuales archivados en `informes_sede` (tabla de Consultas). */
export class PrismaInformesAdapter implements InformesRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async existentes(desdeMes: string, hastaMes: string): Promise<ReadonlySet<string>> {
    const filas = await this.prisma.$queryRaw<{ clave: string }[]>`
      SELECT sede_id::text || '|' || to_char(periodo, 'YYYY-MM-DD') AS clave FROM informes_sede
       WHERE periodo BETWEEN ${desdeMes}::date AND ${hastaMes}::date`;
    return new Set(filas.map((f) => f.clave));
  }

  /**
   * Todas las partes del mes en una transaccion. La parte 1 decide: si otra pasada ya la guardo (la restriccion
   * unica espera a que esa termine), no se inserta nada mas.
   */
  async insertar(i: Parameters<InformesRepositorio['insertar']>[0]): Promise<boolean> {
    const partes = i.partes.length;
    return this.prisma.$transaction(async (tx) => {
      for (const [k, p] of i.partes.entries()) {
        const n = await tx.$executeRaw`
          INSERT INTO informes_sede (sede_id, periodo, origen, incidentes, bytes, sha256, tamano, parte, partes)
          VALUES (${i.sedeId}::uuid, ${i.periodo}::date, 'automatico', ${p.incidentes}, ${p.bytes}, ${p.sha256}, ${p.bytes.length}, ${k + 1}, ${partes})
          ON CONFLICT (sede_id, periodo, parte) DO NOTHING`;
        if (n === 0) {
          if (k === 0) return false;
          // Una parte posterior ya existia sin su parte 1: estado imposible salvo corrupcion; se deshace todo.
          throw new Error('Informe con partes incompletas');
        }
      }
      return true;
    });
  }

  async listar(f: { readonly sedeId: string | null; readonly desdeMes: string | null; readonly hastaMes: string | null }): Promise<readonly InformeGuardado[]> {
    const filas = await this.prisma.$queryRaw<Fila[]>`
      SELECT id::text, sede_id::text, to_char(periodo, 'YYYY-MM-DD') AS periodo, generado_en, incidentes, tamano, parte::int, partes::int
        FROM informes_sede
       WHERE (${f.sedeId}::uuid IS NULL OR sede_id = ${f.sedeId}::uuid)
         AND (${f.desdeMes}::date IS NULL OR periodo >= ${f.desdeMes}::date)
         AND (${f.hastaMes}::date IS NULL OR periodo <= ${f.hastaMes}::date)
       ORDER BY periodo DESC, sede_id, parte`;
    return filas.map(aInforme);
  }

  async obtener(id: string): Promise<(InformeGuardado & { readonly bytes: Buffer }) | null> {
    const filas = await this.prisma.$queryRaw<(Fila & { bytes: Uint8Array })[]>`
      SELECT id::text, sede_id::text, to_char(periodo, 'YYYY-MM-DD') AS periodo, generado_en, incidentes, tamano, parte::int, partes::int, bytes
        FROM informes_sede WHERE id = ${id}::uuid`;
    const f = filas[0];
    return f ? { ...aInforme(f), bytes: Buffer.from(f.bytes) } : null;
  }
}
