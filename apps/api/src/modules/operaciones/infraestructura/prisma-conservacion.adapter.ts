import type { ParticipanteConservacion, Vencimiento, VencimientosPort } from '../../../compartido/conservacion/participante';
import { PasoPendienteError } from '../../../compartido/conservacion/participante';
import { MARCA_MOTIVO } from '../../../compartido/conservacion/plazos';
import type { PrismaClient } from '../../../generated/prisma/client';

/**
 * Conservacion en Operaciones (consolidacion 10; design.md D2, D4, D6 y D7). Solo toca tablas de
 * Operaciones: incidentes, asignaciones, historial, publicaciones, enrutamientos, participaciones y
 * cambios de enrutamiento.
 */
export class PrismaConservacionOperaciones implements VencimientosPort {
  constructor(private readonly prisma: PrismaClient) {}

  async vencimientos(baseAntesDe: Date, despuesDe: { readonly base: Date; readonly id: string } | null, lote: number): Promise<Vencimiento[]> {
    // Un duplicado vinculado toma la base y el resultado de su principal; si esta abierta, no aparece.
    const filas = await this.prisma.$queryRaw<{ id: string; base: Date; resultado: string | null }[]>`
      SELECT v.id, v.base, v.resultado FROM (
        SELECT i.id,
               CASE WHEN i.principal_id IS NULL THEN i.cerrado_en ELSE p.cerrado_en END AS base,
               CASE WHEN i.principal_id IS NULL THEN i.resultado ELSE p.resultado END AS resultado
          FROM incidentes i
          LEFT JOIN incidentes p ON p.id = i.principal_id
      ) v
       WHERE v.base IS NOT NULL AND v.base < ${baseAntesDe}
         AND (${despuesDe?.base ?? null}::timestamptz IS NULL
              OR (v.base, v.id) > (${despuesDe?.base ?? null}::timestamptz, ${despuesDe?.id ?? null}::uuid))
       ORDER BY v.base, v.id
       LIMIT ${lote}`;
    return filas.map((f) => ({ incidenteId: f.id, base: f.base, resultado: f.resultado }));
  }

  async abiertosAntesDe(registradoAntesDe: Date): Promise<number> {
    const [f] = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM incidentes
       WHERE cerrado_en IS NULL AND principal_id IS NULL AND registrado_en < ${registradoAntesDe}`;
    return Number(f?.n ?? 0);
  }

  participante(): ParticipanteConservacion {
    return {
      nombre: 'operaciones',
      pasos: {
        descartado: (id) => this.vaciarDescarte(id),
        expediente: (id) => this.eliminarExpediente(id),
      },
    };
  }

  /** Descarte vencido: sin publicacion y con los motivos y el resumen reemplazados por la marca (D6). */
  private async vaciarDescarte(incidenteId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.$executeRaw`DELETE FROM publicaciones_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`
        UPDATE historial_incidente SET motivo = ${MARCA_MOTIVO}
         WHERE incidente_id = ${incidenteId}::uuid AND motivo IS NOT NULL AND motivo <> ${MARCA_MOTIVO}`,
      this.prisma.$executeRaw`
        UPDATE participaciones_incidente SET motivo = ${MARCA_MOTIVO}
         WHERE incidente_id = ${incidenteId}::uuid AND motivo IS NOT NULL AND motivo <> ${MARCA_MOTIVO}`,
      this.prisma.$executeRaw`
        UPDATE incidentes SET resumen_ciudadano = ${MARCA_MOTIVO}
         WHERE id = ${incidenteId}::uuid AND resumen_ciudadano IS NOT NULL AND resumen_ciudadano <> ${MARCA_MOTIVO}`,
    ]);
  }

  /**
   * Expediente: borra todo lo de Operaciones y, al final, el incidente. Una principal espera a que se
   * eliminen sus duplicados (D7); si Reportes aun conserva el envio, la clave foranea hace fallar la
   * transaccion y la tarea se reintenta.
   */
  private async eliminarExpediente(incidenteId: string): Promise<void> {
    const [d] = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM incidentes WHERE principal_id = ${incidenteId}::uuid`;
    if (Number(d?.n ?? 0) > 0) throw new PasoPendienteError('DuplicadosPendientesError');
    await this.prisma.$transaction([
      this.prisma.$executeRaw`DELETE FROM cambios_enrutamiento WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM participaciones_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM enrutamientos_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM publicaciones_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM historial_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM asignaciones_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM incidentes WHERE id = ${incidenteId}::uuid`,
    ]);
  }
}
