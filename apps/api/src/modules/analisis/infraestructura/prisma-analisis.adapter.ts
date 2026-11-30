import type { PrismaClient } from '../../../generated/prisma/client';
import { cajaDelimitadora, type Coincidencia, type EstadoSugerencia, type HechoComparable, type ParametrosDuplicados } from '../dominio/duplicados';
import type { AnalisisRepositorio, Candidato, HechoAnalisis, SugerenciaGuardada, SugerenciaPendiente } from '../aplicacion/puertos';
import type { ParametrosDuplicadosRepositorio, VersionParametrosDuplicados } from '../aplicacion/parametros-duplicados';

/** Haversine en SQL con el punto en $11 (latitud) y $12 (longitud): la formula de `distanciaMetros`. */
const DISTANCIA_SQL = `
  2 * 6371000 * asin(least(1, sqrt(
    power(sin(radians(latitud - $11::float8) / 2), 2) +
    cos(radians($11::float8)) * cos(radians(latitud)) * power(sin(radians(longitud - $12::float8) / 2), 2)
  )))`;

/** Persistencia de Analisis sobre PostgreSQL: solo sus tablas propias. */
export class PrismaAnalisisAdapter implements AnalisisRepositorio, ParametrosDuplicadosRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  /** Consolidacion 11: versiones de parametros, de la mas reciente a la mas antigua. */
  async historialParametros(limite: number): Promise<VersionParametrosDuplicados[]> {
    const filas = await this.prisma.parametrosDuplicados.findMany({ orderBy: { vigenteDesde: 'desc' }, take: limite });
    return filas.map((p) => ({
      version: p.version,
      mismaCategoria: p.mismaCategoria,
      distanciaM: p.distanciaM,
      ventanaMin: p.ventanaMin,
      vigenteDesde: p.vigenteDesde,
      motivo: p.motivo,
      actorUsuarioId: p.actorUsuarioId,
    }));
  }

  /** Consolidacion 11: `vigente_desde` estrictamente posterior a la vigente aunque los relojes difieran. */
  async registrarParametros(n: { readonly version: string; readonly distanciaM: number; readonly ventanaMin: number; readonly motivo: string; readonly actorUsuarioId: string }): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO parametros_duplicados (version, misma_categoria, distancia_m, ventana_min, vigente_desde, motivo, actor_usuario_id)
      SELECT ${n.version}, TRUE, ${n.distanciaM}, ${n.ventanaMin},
             GREATEST(clock_timestamp(), (SELECT max(vigente_desde) FROM parametros_duplicados) + interval '1 millisecond'),
             ${n.motivo}, ${n.actorUsuarioId}::uuid`;
  }

  async parametrosVigentes(): Promise<ParametrosDuplicados> {
    const p = await this.prisma.parametrosDuplicados.findFirst({ orderBy: { vigenteDesde: 'desc' } });
    if (!p) throw new Error('Sin parametros de duplicados vigentes');
    return { version: p.version, mismaCategoria: p.mismaCategoria, distanciaM: p.distanciaM, ventanaMin: p.ventanaMin };
  }

  async guardarHecho(h: HechoAnalisis): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO hechos_analisis (incidente_id, categoria_id, latitud, longitud, ocurrido_en, abierto, vinculado)
      VALUES (${h.incidenteId}::uuid, ${h.categoriaId}, ${h.latitud}, ${h.longitud}, ${h.ocurridoEn}, ${h.abierto}, ${h.vinculado})
      ON CONFLICT (incidente_id) DO UPDATE SET
        categoria_id = EXCLUDED.categoria_id, latitud = EXCLUDED.latitud, longitud = EXCLUDED.longitud,
        ocurrido_en = EXCLUDED.ocurrido_en, abierto = EXCLUDED.abierto, vinculado = EXCLUDED.vinculado,
        actualizado_en = clock_timestamp()`;
  }

  async candidatos(h: HechoComparable, p: ParametrosDuplicados): Promise<readonly Candidato[]> {
    const caja = cajaDelimitadora(h, p.distanciaM);
    const ventanaMs = p.ventanaMin * 60_000;
    const desde = new Date(h.ocurridoEn.getTime() - ventanaMs);
    const hasta = new Date(h.ocurridoEn.getTime() + ventanaMs);
    const distancia = DISTANCIA_SQL;
    const filas = await this.prisma.$queryRawUnsafe<{ incidente_id: string; distancia: number; ocurrido_en: Date }[]>(
      `SELECT incidente_id, ${distancia} AS distancia, ocurrido_en
         FROM hechos_analisis
        WHERE abierto AND NOT vinculado
          AND incidente_id <> $1::uuid
          AND ($2::boolean = FALSE OR categoria_id = $3)
          AND ocurrido_en BETWEEN $4 AND $5
          AND latitud BETWEEN $6 AND $7 AND longitud BETWEEN $8 AND $9
          AND ${distancia} <= $10
        ORDER BY incidente_id`,
      h.incidenteId,
      p.mismaCategoria,
      h.categoriaId,
      desde,
      hasta,
      caja.latMin,
      caja.latMax,
      caja.lonMin,
      caja.lonMax,
      p.distanciaM,
      h.latitud,
      h.longitud,
    );
    return filas.map((f) => ({
      incidenteId: f.incidente_id,
      distanciaM: Math.round(Number(f.distancia)),
      diferenciaMin: Math.round(Math.abs(f.ocurrido_en.getTime() - h.ocurridoEn.getTime()) / 60_000),
    }));
  }

  async sugerir(par: { readonly menor: string; readonly mayor: string }, c: Coincidencia, version: string): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO sugerencias_duplicado (incidente_menor, incidente_mayor, distancia_m, diferencia_min, version_parametros)
      VALUES (${par.menor}::uuid, ${par.mayor}::uuid, ${c.distanciaM}, ${c.diferenciaMin}, ${version})
      ON CONFLICT (incidente_menor, incidente_mayor) DO UPDATE SET
        estado = 'pendiente', distancia_m = EXCLUDED.distancia_m, diferencia_min = EXCLUDED.diferencia_min,
        version_parametros = EXCLUDED.version_parametros, resuelta_en = NULL
      WHERE sugerencias_duplicado.estado = 'obsoleta'`;
  }

  async obsoletarPendientes(incidenteId: string, conservar: readonly string[]): Promise<number> {
    return this.prisma.$executeRaw`
      UPDATE sugerencias_duplicado SET estado = 'obsoleta', resuelta_en = clock_timestamp()
       WHERE estado = 'pendiente'
         AND (incidente_menor = ${incidenteId}::uuid OR incidente_mayor = ${incidenteId}::uuid)
         AND NOT (CASE WHEN incidente_menor = ${incidenteId}::uuid THEN incidente_mayor ELSE incidente_menor END
                  = ANY(${[...conservar]}::uuid[]))`;
  }

  async confirmar(par: { readonly menor: string; readonly mayor: string }): Promise<boolean> {
    const n = await this.prisma.$executeRaw`
      UPDATE sugerencias_duplicado SET estado = 'confirmada', resuelta_en = clock_timestamp()
       WHERE incidente_menor = ${par.menor}::uuid AND incidente_mayor = ${par.mayor}::uuid
         AND estado IN ('pendiente', 'obsoleta')`;
    return n > 0;
  }

  async pendientesDe(incidenteId: string): Promise<readonly SugerenciaPendiente[]> {
    const filas = await this.prisma.$queryRaw<{ id: string; otro: string; distancia_m: number; diferencia_min: number }[]>`
      SELECT id,
             CASE WHEN incidente_menor = ${incidenteId}::uuid THEN incidente_mayor ELSE incidente_menor END AS otro,
             distancia_m, diferencia_min
        FROM sugerencias_duplicado
       WHERE estado = 'pendiente' AND (incidente_menor = ${incidenteId}::uuid OR incidente_mayor = ${incidenteId}::uuid)
       ORDER BY distancia_m, diferencia_min, id`;
    return filas.map((f) => ({ id: f.id, otroId: f.otro, distanciaM: f.distancia_m, diferenciaMin: f.diferencia_min }));
  }

  async sugerencia(id: string): Promise<SugerenciaGuardada | null> {
    const s = await this.prisma.sugerenciaDuplicado.findUnique({ where: { id } });
    return s ? { id: s.id, menor: s.incidenteMenor, mayor: s.incidenteMayor, estado: s.estado as EstadoSugerencia } : null;
  }

  async descartar(id: string, operadorId: string, motivo: string): Promise<'descartada' | 'no_pendiente'> {
    return this.prisma.$transaction(async (tx) => {
      const filas = await tx.$queryRaw<{ estado: string }[]>`SELECT estado FROM sugerencias_duplicado WHERE id = ${id}::uuid FOR UPDATE`;
      if (filas[0]?.estado !== 'pendiente') return 'no_pendiente' as const;
      await tx.$executeRaw`
        UPDATE sugerencias_duplicado
           SET estado = 'descartada', resuelta_en = clock_timestamp(), descartada_por = ${operadorId}::uuid, motivo = ${motivo}
         WHERE id = ${id}::uuid`;
      return 'descartada' as const;
    });
  }
}
