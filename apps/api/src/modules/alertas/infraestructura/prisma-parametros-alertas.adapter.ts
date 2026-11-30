import type { PrismaClient } from '../../../generated/prisma/client';
import type { ParametrosAlertas, ParametrosAlertasRepositorio } from '../aplicacion/parametros-alertas';

type Fila = {
  version: string;
  radioM: number;
  antiguedadH: number;
  vigenteDesde: Date;
  motivo: string;
  actorUsuarioId: string | null;
};

const vista = (f: Fila): ParametrosAlertas => ({
  version: f.version,
  radioM: f.radioM,
  antiguedadH: f.antiguedadH,
  vigenteDesde: f.vigenteDesde,
  motivo: f.motivo,
  actorUsuarioId: f.actorUsuarioId,
});

/** Consolidacion 11: `parametros_alertas`, tabla propia de Alertas. La vigente es la mas reciente. */
export class PrismaParametrosAlertasAdapter implements ParametrosAlertasRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async vigentes(): Promise<ParametrosAlertas> {
    // La migracion siembra `alertas-v1`: sin fila la BD no esta migrada y se falla (el Outbox reintenta).
    return vista(await this.prisma.parametrosAlertas.findFirstOrThrow({ orderBy: { vigenteDesde: 'desc' } }));
  }

  async registrar(nueva: { readonly version: string; readonly radioM: number; readonly antiguedadH: number; readonly motivo: string; readonly actorUsuarioId: string }): Promise<ParametrosAlertas> {
    // `vigente_desde` estrictamente posterior a la vigente aunque los relojes difieran.
    const filas = await this.prisma.$queryRaw<Fila[]>`
      INSERT INTO parametros_alertas (version, radio_m, antiguedad_h, vigente_desde, motivo, actor_usuario_id)
      SELECT ${nueva.version}, ${nueva.radioM}, ${nueva.antiguedadH},
             GREATEST(clock_timestamp(), (SELECT max(vigente_desde) FROM parametros_alertas) + interval '1 millisecond'),
             ${nueva.motivo}, ${nueva.actorUsuarioId}::uuid
      RETURNING version, radio_m AS "radioM", antiguedad_h AS "antiguedadH", vigente_desde AS "vigenteDesde",
                motivo, actor_usuario_id::text AS "actorUsuarioId"`;
    return vista(filas[0]!);
  }

  async historial(limite: number): Promise<ParametrosAlertas[]> {
    const filas = await this.prisma.parametrosAlertas.findMany({ orderBy: { vigenteDesde: 'desc' }, take: limite });
    return filas.map(vista);
  }
}
