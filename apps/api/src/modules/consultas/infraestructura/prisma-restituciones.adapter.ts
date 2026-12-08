import { clienteDe } from '../../../compartido/prisma-transaccion';
import type { ContextoTransaccional } from '../../../compartido/transaccion';
import type { RestitucionesRepositorio, RestitucionVigente } from '../aplicacion/restituciones.use-case';

type Fila = { id: string; incidente_id: string; sede_id: string; vigente_hasta: Date };
const aVigente = (f: Fila): RestitucionVigente => ({ id: f.id, incidenteId: f.incidente_id, sedeId: f.sede_id, vigenteHasta: f.vigente_hasta });

/** Restituciones del panel en `restituciones_panel` (tabla de Consultas). */
export class PrismaRestitucionesAdapter implements RestitucionesRepositorio {
  async bloquear(tx: ContextoTransaccional, incidenteId: string, sedeId: string): Promise<void> {
    // La unicidad de la restitucion activa depende del reloj: se serializa con un bloqueo de la transaccion.
    await clienteDe(tx).$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`restitucion:${incidenteId}:${sedeId}`}, 0))`;
  }

  async vigente(tx: ContextoTransaccional, incidenteId: string, sedeId: string, ahora: Date): Promise<RestitucionVigente | null> {
    const filas = await clienteDe(tx).$queryRaw<Fila[]>`
      SELECT id::text, incidente_id::text, sede_id::text, vigente_hasta FROM restituciones_panel
       WHERE incidente_id = ${incidenteId}::uuid AND sede_id = ${sedeId}::uuid AND retirada_en IS NULL AND vigente_hasta > ${ahora}
       LIMIT 1`;
    return filas[0] ? aVigente(filas[0]) : null;
  }

  async vigentePorId(tx: ContextoTransaccional, id: string, incidenteId: string, ahora: Date): Promise<RestitucionVigente | null> {
    const filas = await clienteDe(tx).$queryRaw<Fila[]>`
      SELECT id::text, incidente_id::text, sede_id::text, vigente_hasta FROM restituciones_panel
       WHERE id = ${id}::uuid AND incidente_id = ${incidenteId}::uuid AND retirada_en IS NULL AND vigente_hasta > ${ahora}
       FOR UPDATE`;
    return filas[0] ? aVigente(filas[0]) : null;
  }

  async crear(
    tx: ContextoTransaccional,
    r: { readonly incidenteId: string; readonly sedeId: string; readonly motivo: string; readonly actorUsuarioId: string; readonly vigenteHasta: Date },
  ): Promise<string> {
    const filas = await clienteDe(tx).$queryRaw<{ id: string }[]>`
      INSERT INTO restituciones_panel (incidente_id, sede_id, motivo, actor_usuario_id, vigente_hasta)
      VALUES (${r.incidenteId}::uuid, ${r.sedeId}::uuid, ${r.motivo}, ${r.actorUsuarioId}::uuid, ${r.vigenteHasta})
      RETURNING id::text`;
    return filas[0]!.id;
  }

  async retirar(tx: ContextoTransaccional, id: string, r: { readonly motivo: string; readonly actorUsuarioId: string; readonly retiradaEn: Date }): Promise<void> {
    await clienteDe(tx).$executeRaw`
      UPDATE restituciones_panel SET retirada_en = ${r.retiradaEn}, motivo_retiro = ${r.motivo}, retirada_por = ${r.actorUsuarioId}::uuid
       WHERE id = ${id}::uuid`;
  }
}
