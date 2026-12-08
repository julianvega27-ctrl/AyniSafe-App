import type { PrismaClient } from '../../../generated/prisma/client';
import type {
  AuditoriaInformesPort,
  EntradaAuditoriaInforme,
  FiltroAuditoriaInformes,
  FilaAuditoriaInforme,
} from '../aplicacion/auditoria-informes.port';

const fecha = (v: string | null) => (v ? new Date(`${v}T00:00:00.000Z`) : null);
const texto = (v: Date | null) => (v ? v.toISOString().slice(0, 10) : null);

/** Auditoria de informes en `auditoria_informes` (tabla de Consultas). Sin contenido de los documentos. */
export class PrismaAuditoriaInformesAdapter implements AuditoriaInformesPort {
  constructor(private readonly prisma: PrismaClient) {}

  async registrar(e: EntradaAuditoriaInforme): Promise<void> {
    await this.prisma.auditoriaInforme.create({
      data: {
        accion: e.accion,
        sedeId: e.sedeId,
        periodoDesde: fecha(e.periodoDesde),
        periodoHasta: fecha(e.periodoHasta),
        actorTipo: e.actorTipo,
        actorUsuarioId: e.actorUsuarioId,
      },
    });
  }

  async listar(f: FiltroAuditoriaInformes): Promise<readonly FilaAuditoriaInforme[]> {
    const filas = await this.prisma.$queryRaw<{
      id: string; accion: FilaAuditoriaInforme['accion']; sede_id: string | null; periodo_desde: Date | null; periodo_hasta: Date | null;
      actor_tipo: FilaAuditoriaInforme['actorTipo']; actor_usuario_id: string | null; creado_en: Date;
    }[]>`
      SELECT id::text, accion, sede_id::text, periodo_desde, periodo_hasta, actor_tipo, actor_usuario_id::text,
             date_trunc('milliseconds', creado_en) AS creado_en
        FROM auditoria_informes
       WHERE creado_en >= ${f.desde} AND (${f.hasta}::timestamptz IS NULL OR creado_en < ${f.hasta}::timestamptz)
         AND (${f.accion ?? null}::text IS NULL OR accion = ${f.accion ?? null}::text)
         AND (${f.sedeId}::uuid IS NULL OR sede_id = ${f.sedeId}::uuid)
         AND (${f.despuesDe?.creadoEn ?? null}::timestamptz IS NULL
              OR (date_trunc('milliseconds', creado_en), id) < (${f.despuesDe?.creadoEn ?? null}::timestamptz, ${f.despuesDe?.id ?? null}::uuid))
       ORDER BY date_trunc('milliseconds', creado_en) DESC, id DESC
       LIMIT ${f.limite}`;
    return filas.map((x) => ({
      id: x.id,
      accion: x.accion,
      sedeId: x.sede_id,
      periodoDesde: texto(x.periodo_desde),
      periodoHasta: texto(x.periodo_hasta),
      actorTipo: x.actor_tipo,
      actorUsuarioId: x.actor_usuario_id,
      creadoEn: x.creado_en,
    }));
  }
}
