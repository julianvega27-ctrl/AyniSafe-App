import type { ParticipanteConservacion, PurgaConservacion } from '../../../compartido/conservacion/participante';
import { PasoPendienteError } from '../../../compartido/conservacion/participante';
import { MESES_AUDITORIA, restarMeses } from '../../../compartido/conservacion/plazos';
import type { PrismaClient } from '../../../generated/prisma/client';

const LOTE_AUDITORIA = 1000;
const MAX_VUELTAS = 100;

/**
 * Conservacion en Reportes (consolidacion 10; design.md D4, D5 y D8). Solo toca tablas de Reportes:
 * envios, solicitudes, evaluacion y sus versiones y accesos, evidencias, permisos y sus accesos,
 * accesos al contacto e historial de categorias. Las fotos se borran del proveedor con la limpieza
 * persistente de evidencias; aqui solo se marcan con el motivo `plazo`.
 */
export class PrismaConservacionReportes {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  participante(): ParticipanteConservacion {
    return {
      nombre: 'reportes',
      pasos: {
        sanitario: (id) => this.eliminarSanitario(id),
        fotos: (id) => this.marcarFotos(id),
        descartado: (id) => this.vaciarDescarte(id),
        expediente: (id) => this.eliminarExpediente(id),
      },
    };
  }

  purgaAuditoria(): PurgaConservacion {
    return { nombre: 'auditoria_reportes', purgar: (ahora) => this.purgarAuditoria(restarMeses(ahora, MESES_AUDITORIA)) };
  }

  /** Evaluacion, versiones y respuestas SAMU del envio. Los accesos sobreviven hasta su propio plazo. */
  private async eliminarSanitario(incidenteId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.$executeRaw`DELETE FROM versiones_evaluacion WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM evaluaciones_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`
        UPDATE envios_incidente SET heridos = NULL, atencion_medica = NULL
         WHERE incidente_id = ${incidenteId}::uuid AND (heridos IS NOT NULL OR atencion_medica IS NOT NULL)`,
    ]);
  }

  /** Fotos vigentes a eliminacion por plazo (bloqueo inmediato) y sin permiso de carga. */
  private async marcarFotos(incidenteId: string): Promise<void> {
    const ahora = this.ahora();
    await this.prisma.$transaction([
      this.prisma.$executeRaw`
        UPDATE evidencias_incidente
           SET estado = 'eliminacion_pendiente', motivo_eliminacion = 'plazo', proximo_intento_en = ${ahora}
         WHERE incidente_id = ${incidenteId}::uuid AND estado IN ('pendiente', 'disponible')`,
      this.prisma.$executeRaw`DELETE FROM permisos_evidencia WHERE incidente_id = ${incidenteId}::uuid`,
    ]);
  }

  /**
   * Vaciado del envio de un descarte (D5): sin narrativa, coordenadas, telefono, codigo ni respuestas.
   * Conserva categoria, territorio, ocurrencia, recepcion y autor, para que siga en su historial.
   */
  private async vaciarDescarte(incidenteId: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE envios_incidente
         SET descripcion = NULL, latitud = NULL, longitud = NULL, precision_m = NULL,
             telefono_contacto = NULL, codigo_huella = NULL, codigo_emitido_en = NULL,
             heridos = NULL, atencion_medica = NULL, contenido_eliminado_en = ${this.ahora()}
       WHERE incidente_id = ${incidenteId}::uuid AND contenido_eliminado_en IS NULL`;
    await this.marcarFotos(incidenteId);
  }

  /**
   * Expediente: todas las filas de Reportes del incidente. Nunca borra una marca de foto cuyo objeto
   * puede seguir en el proveedor: si queda alguna sin eliminar, falla y la tarea se reintenta.
   */
  private async eliminarExpediente(incidenteId: string): Promise<void> {
    await this.marcarFotos(incidenteId);
    const [p] = await this.prisma.$queryRaw<{ n: bigint }[]>`
      SELECT count(*) AS n FROM evidencias_incidente WHERE incidente_id = ${incidenteId}::uuid AND estado <> 'eliminada'`;
    if (Number(p?.n ?? 0) > 0) throw new PasoPendienteError('FotosPendientesError');
    await this.prisma.$transaction([
      this.prisma.$executeRaw`
        DELETE FROM accesos_evidencia
         WHERE evidencia_id IN (SELECT id FROM evidencias_incidente WHERE incidente_id = ${incidenteId}::uuid)`,
      this.prisma.$executeRaw`DELETE FROM evidencias_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM permisos_evidencia WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM accesos_contacto WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM accesos_evaluacion WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM versiones_evaluacion WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM evaluaciones_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM envios_incidente WHERE incidente_id = ${incidenteId}::uuid`,
      this.prisma.$executeRaw`DELETE FROM solicitudes_envio WHERE incidente_id = ${incidenteId}::uuid`,
    ]);
  }

  /**
   * Auditoria de 12 meses por evento (D8), por lotes. Del historial de categorias se conserva siempre
   * la fila mas reciente de cada categoria: explica su estado vigente.
   */
  private async purgarAuditoria(corte: Date): Promise<number> {
    let total = 0;
    for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
      const n =
        (await this.prisma.$executeRaw`
          DELETE FROM accesos_evaluacion WHERE id IN (
            SELECT id FROM accesos_evaluacion WHERE accedido_en < ${corte} LIMIT ${LOTE_AUDITORIA})`) +
        (await this.prisma.$executeRaw`
          DELETE FROM accesos_evidencia WHERE id IN (
            SELECT id FROM accesos_evidencia WHERE accedido_en < ${corte} LIMIT ${LOTE_AUDITORIA})`) +
        (await this.prisma.$executeRaw`
          DELETE FROM accesos_contacto WHERE id IN (
            SELECT id FROM accesos_contacto WHERE accedido_en < ${corte} LIMIT ${LOTE_AUDITORIA})`) +
        (await this.prisma.$executeRaw`
          DELETE FROM historial_categorias WHERE id IN (
            SELECT h.id FROM historial_categorias h
             WHERE h.creado_en < ${corte}
               AND EXISTS (SELECT 1 FROM historial_categorias r
                            WHERE r.categoria_id = h.categoria_id
                              AND (r.creado_en, r.id) > (h.creado_en, h.id))
             LIMIT ${LOTE_AUDITORIA})`);
      total += n;
      if (n === 0) break;
    }
    return total;
  }
}
