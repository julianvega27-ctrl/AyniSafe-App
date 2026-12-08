import type { PrismaClient } from '../../../generated/prisma/client';
import type { ArchivoPanelPort, EstadoArchivoSede } from '../aplicacion/archivo-panel.port';

/** Meses con informe y restituciones vigentes de una sede (tablas de Consultas). */
export class PrismaArchivoPanelAdapter implements ArchivoPanelPort {
  constructor(private readonly prisma: PrismaClient) {}

  async deSede(sedeId: string, ahora: Date): Promise<EstadoArchivoSede> {
    const [meses, restituciones] = await Promise.all([
      this.prisma.$queryRaw<{ periodo: string }[]>`
        SELECT DISTINCT to_char(periodo, 'YYYY-MM-DD') AS periodo FROM informes_sede WHERE sede_id = ${sedeId}::uuid`,
      this.prisma.$queryRaw<{ incidente_id: string; vigente_hasta: Date }[]>`
        SELECT incidente_id::text, vigente_hasta FROM restituciones_panel
         WHERE sede_id = ${sedeId}::uuid AND retirada_en IS NULL AND vigente_hasta > ${ahora}`,
    ]);
    return {
      meses: meses.map((m) => m.periodo),
      restituciones: new Map(restituciones.map((r) => [r.incidente_id, r.vigente_hasta])),
    };
  }

  async deTodas(ahora: Date): Promise<ReadonlyMap<string, EstadoArchivoSede>> {
    const [meses, restituciones] = await Promise.all([
      this.prisma.$queryRaw<{ sede_id: string; periodo: string }[]>`
        SELECT DISTINCT sede_id::text, to_char(periodo, 'YYYY-MM-DD') AS periodo FROM informes_sede`,
      this.prisma.$queryRaw<{ id: string; sede_id: string; incidente_id: string; vigente_hasta: Date }[]>`
        SELECT id::text, sede_id::text, incidente_id::text, vigente_hasta FROM restituciones_panel
         WHERE retirada_en IS NULL AND vigente_hasta > ${ahora}`,
    ]);
    const r = new Map<string, { meses: string[]; restituciones: Map<string, Date>; restitucionIds: Map<string, string> }>();
    const de = (sede: string) => {
      let e = r.get(sede);
      if (!e) r.set(sede, (e = { meses: [], restituciones: new Map(), restitucionIds: new Map() }));
      return e;
    };
    for (const m of meses) de(m.sede_id).meses.push(m.periodo);
    for (const x of restituciones) {
      de(x.sede_id).restituciones.set(x.incidente_id, x.vigente_hasta);
      de(x.sede_id).restitucionIds.set(x.incidente_id, x.id);
    }
    return r;
  }
}
