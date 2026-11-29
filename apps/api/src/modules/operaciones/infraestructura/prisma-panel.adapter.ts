import type { PrismaClient } from '../../../generated/prisma/client';
import type { AmbitoBandeja } from '../aplicacion/enrutamiento';

/** Conteos del Inicio (P8, spec `consultas/resumen-panel`). Siempre calculados, nunca de ejemplo. */
export interface ConteosPanel {
  readonly sinTomar: number;
  readonly mios: number;
  readonly porEstado: { readonly REGISTRADO: number; readonly EN_REVISION: number; readonly EN_ATENCION: number };
  readonly cerrados7d: { readonly ATENDIDO: number; readonly DESCARTADO: number };
}

export interface ConteosArea {
  readonly porEstado: ConteosPanel['porEstado'];
  readonly cerrados7d: ConteosPanel['cerrados7d'];
  readonly designacionesPendientes: number;
  /** Minutos promedio hasta la primera asignacion (incidentes registrados desde `desde`); null sin datos. */
  readonly minutosHastaAsignacion: number | null;
}

export interface FiltroHistorial {
  readonly desde: Date;
  /** Null: sin limite superior (periodo por defecto hasta el presente). */
  readonly hasta: Date | null;
  readonly accion: string | null;
  readonly institucion: string | null;
  readonly distritoId: string | null;
  readonly despuesDe: { readonly creadoEn: Date; readonly id: string } | null;
  readonly limite: number;
}

export interface FilaHistorialPanel {
  readonly id: string;
  readonly incidenteId: string;
  readonly referencia: string;
  readonly distritoId: string | null;
  readonly accion: string;
  readonly institucion: string;
  readonly actorTipo: 'operador' | 'administrador' | 'sistema';
  readonly actorUsuarioId: string | null;
  readonly valorAnterior: string | null;
  readonly valorNuevo: string | null;
  readonly motivo: string | null;
  readonly creadoEn: Date;
}

/** Filtro del ambito vigente de la sede (el mismo de la bandeja): solo participaciones con competencia. */
const AMBITO = `p.sede_id = $1::uuid AND p.retirada_en IS NULL AND (p.origen = 'designacion' OR (e.distrito_id = ANY($2::text[]) AND e.categoria_id = ANY($3::text[])))`;

/**
 * Historial restringido de una sede que perdio la competencia (documento 09, paso 8): conserva solo
 * las entradas de su institucion registradas hasta el retiro, sin acceso operativo al caso.
 */
const HISTORIAL_RETIRADO = `
  SELECT 1 FROM participaciones_incidente pr
   WHERE pr.incidente_id = h.incidente_id AND pr.sede_id = $1::uuid AND pr.retirada_en IS NOT NULL
     AND h.institucion = pr.institucion AND h.creado_en <= pr.retirada_en`;

/** Conteos crudos de indicadores; Consultas los oculta antes de exponerlos. */
export interface ConteosIndicadoresCrudos {
  readonly total: number;
  readonly porDistrito: readonly { readonly distritoId: string | null; readonly conteo: number }[];
  readonly porCategoria: readonly { readonly categoriaId: string; readonly conteo: number }[];
  readonly porDiaSemana: readonly { readonly dia: number; readonly conteo: number }[];
  readonly porFranja: readonly { readonly franja: number; readonly conteo: number }[];
  readonly atendidos: number;
  readonly descartados: number;
  readonly asignados: number;
  readonly promedioMinutosAsignacion: number | null;
}

interface FilaIndicadores {
  total: number;
  por_distrito: { id: string | null; conteo: number }[];
  por_categoria: { id: string; conteo: number }[];
  por_dia: { id: number; conteo: number }[];
  por_franja: { id: number; conteo: number }[];
  atendidos: number;
  descartados: number;
  asignados: number | null;
  minutos: number | null;
}

interface FilaConteo {
  sin_tomar: number;
  mios: number;
  registrados: number;
  en_revision: number;
  en_atencion: number;
  atendidos: number;
  descartados: number;
}

const aConteos = (f: FilaConteo | undefined): ConteosPanel => ({
  sinTomar: f?.sin_tomar ?? 0,
  mios: f?.mios ?? 0,
  porEstado: { REGISTRADO: f?.registrados ?? 0, EN_REVISION: f?.en_revision ?? 0, EN_ATENCION: f?.en_atencion ?? 0 },
  cerrados7d: { ATENDIDO: f?.atendidos ?? 0, DESCARTADO: f?.descartados ?? 0 },
});

/**
 * Lecturas del panel sobre las tablas de Operaciones (P8): resumen por sede o area e historial de
 * acciones sobre incidentes. Solo lectura; Consultas compone la vista y aplica la visibilidad por rol.
 */
export class PrismaPanelAdapter {
  constructor(private readonly prisma: PrismaClient) {}

  async conteosSede(ambito: AmbitoBandeja, operadorId: string, desde: Date): Promise<ConteosPanel> {
    const [f] = await this.prisma.$queryRawUnsafe<FilaConteo[]>(
      `WITH vis AS (
         SELECT DISTINCT p.incidente_id, p.institucion, i.estado, i.resultado, i.cerrado_en, i.principal_id
           FROM participaciones_incidente p
           JOIN enrutamientos_incidente e ON e.incidente_id = p.incidente_id
           JOIN incidentes i ON i.id = p.incidente_id
          WHERE ${AMBITO})
       SELECT
         count(*) FILTER (WHERE estado <> 'CERRADO' AND principal_id IS NULL AND NOT EXISTS (
           SELECT 1 FROM asignaciones_incidente a WHERE a.incidente_id = vis.incidente_id AND a.institucion = vis.institucion AND a.activa))::int AS sin_tomar,
         count(*) FILTER (WHERE estado <> 'CERRADO' AND EXISTS (
           SELECT 1 FROM asignaciones_incidente a WHERE a.incidente_id = vis.incidente_id AND a.institucion = vis.institucion
              AND a.activa AND a.operador_id = $4::uuid))::int AS mios,
         count(*) FILTER (WHERE estado = 'REGISTRADO')::int AS registrados,
         count(*) FILTER (WHERE estado = 'EN_REVISION')::int AS en_revision,
         count(*) FILTER (WHERE estado = 'EN_ATENCION')::int AS en_atencion,
         count(*) FILTER (WHERE estado = 'CERRADO' AND resultado = 'ATENDIDO' AND cerrado_en >= $5)::int AS atendidos,
         count(*) FILTER (WHERE estado = 'CERRADO' AND resultado = 'DESCARTADO' AND cerrado_en >= $5)::int AS descartados
         FROM vis`,
      ambito.sedeId,
      [...ambito.distritos],
      [...ambito.categorias],
      operadorId,
      desde,
    );
    return aConteos(f);
  }

  async conteosArea(desde: Date): Promise<ConteosArea> {
    const [f] = await this.prisma.$queryRaw<(FilaConteo & { pendientes: number; minutos: number | null })[]>`
      SELECT
        0 AS sin_tomar, 0 AS mios,
        (SELECT count(*) FROM incidentes WHERE estado = 'REGISTRADO')::int AS registrados,
        (SELECT count(*) FROM incidentes WHERE estado = 'EN_REVISION')::int AS en_revision,
        (SELECT count(*) FROM incidentes WHERE estado = 'EN_ATENCION')::int AS en_atencion,
        (SELECT count(*) FROM incidentes WHERE estado = 'CERRADO' AND resultado = 'ATENDIDO' AND cerrado_en >= ${desde})::int AS atendidos,
        (SELECT count(*) FROM incidentes WHERE estado = 'CERRADO' AND resultado = 'DESCARTADO' AND cerrado_en >= ${desde})::int AS descartados,
        (SELECT count(*) FROM enrutamientos_incidente e JOIN incidentes i ON i.id = e.incidente_id
          WHERE e.resultado = 'ENRUTAMIENTO_PENDIENTE' AND i.estado <> 'CERRADO')::int AS pendientes,
        (SELECT round((avg(extract(epoch FROM (a.primera - i.registrado_en))) / 60)::numeric, 1)::float8
           FROM incidentes i
           JOIN LATERAL (SELECT min(asignada_en) AS primera FROM asignaciones_incidente WHERE incidente_id = i.id) a ON a.primera IS NOT NULL
          WHERE i.registrado_en >= ${desde}) AS minutos`;
    const c = aConteos(f);
    return { porEstado: c.porEstado, cerrados7d: c.cerrados7d, designacionesPendientes: f?.pendientes ?? 0, minutosHastaAsignacion: f?.minutos ?? null };
  }

  /**
   * Conteos crudos de los indicadores (cambio 9, spec `consultas/indicadores`): incidentes registrados
   * desde `desde`, sin duplicados vinculados, por distrito, categoria vigente, dia ISO y franja de 6 h en
   * hora de Lima. Con `ambito`, solo los que ve la sede (mismo predicado de la bandeja) y la primera
   * asignacion de `institucion`; sin `ambito`, toda el area y la primera de cualquier institucion.
   * Solo agregados: Consultas aplica el umbral antes de exponerlos.
   */
  async indicadores(ambito: AmbitoBandeja | null, institucion: string | null, desde: Date): Promise<ConteosIndicadoresCrudos> {
    const [f] = await this.prisma.$queryRawUnsafe<FilaIndicadores[]>(
      `WITH base AS (
         SELECT i.id, i.estado, i.resultado, e.distrito_id, e.categoria_id,
                (i.registrado_en AT TIME ZONE 'America/Lima') AS local
           FROM incidentes i
           JOIN enrutamientos_incidente e ON e.incidente_id = i.id
          WHERE i.principal_id IS NULL AND i.registrado_en >= $4
            AND ($1::uuid IS NULL OR EXISTS (
                  SELECT 1 FROM participaciones_incidente p WHERE p.incidente_id = i.id AND ${AMBITO}))),
       asig AS (
         SELECT count(*)::int AS n,
                avg(extract(epoch FROM (a.primera - i.registrado_en)) / 60)::float8 AS minutos
           FROM base b
           JOIN incidentes i ON i.id = b.id
           JOIN LATERAL (SELECT min(asignada_en) AS primera FROM asignaciones_incidente
                          WHERE incidente_id = b.id AND ($5::text IS NULL OR institucion = $5)) a ON a.primera IS NOT NULL)
       SELECT
         (SELECT count(*) FROM base)::int AS total,
         (SELECT coalesce(json_agg(json_build_object('id', distrito_id, 'conteo', n)), '[]'::json)
            FROM (SELECT distrito_id, count(*)::int AS n FROM base GROUP BY distrito_id) x) AS por_distrito,
         (SELECT coalesce(json_agg(json_build_object('id', categoria_id, 'conteo', n)), '[]'::json)
            FROM (SELECT categoria_id, count(*)::int AS n FROM base GROUP BY categoria_id) x) AS por_categoria,
         (SELECT coalesce(json_agg(json_build_object('id', d, 'conteo', n)), '[]'::json)
            FROM (SELECT extract(isodow FROM local)::int AS d, count(*)::int AS n FROM base GROUP BY 1) x) AS por_dia,
         (SELECT coalesce(json_agg(json_build_object('id', h, 'conteo', n)), '[]'::json)
            FROM (SELECT (extract(hour FROM local)::int / 6) AS h, count(*)::int AS n FROM base GROUP BY 1) x) AS por_franja,
         (SELECT count(*) FROM base WHERE estado = 'CERRADO' AND resultado = 'ATENDIDO')::int AS atendidos,
         (SELECT count(*) FROM base WHERE estado = 'CERRADO' AND resultado = 'DESCARTADO')::int AS descartados,
         (SELECT n FROM asig) AS asignados,
         (SELECT minutos FROM asig) AS minutos`,
      ambito?.sedeId ?? null,
      [...(ambito?.distritos ?? [])],
      [...(ambito?.categorias ?? [])],
      desde,
      institucion,
    );
    type Par<T> = { id: T; conteo: number };
    return {
      total: f?.total ?? 0,
      porDistrito: (f?.por_distrito ?? []).map((x: Par<string | null>) => ({ distritoId: x.id, conteo: x.conteo })),
      porCategoria: (f?.por_categoria ?? []).map((x: Par<string>) => ({ categoriaId: x.id, conteo: x.conteo })),
      porDiaSemana: (f?.por_dia ?? []).map((x: Par<number>) => ({ dia: x.id, conteo: x.conteo })),
      porFranja: (f?.por_franja ?? []).map((x: Par<number>) => ({ franja: x.id, conteo: x.conteo })),
      atendidos: f?.atendidos ?? 0,
      descartados: f?.descartados ?? 0,
      asignados: f?.asignados ?? 0,
      promedioMinutosAsignacion: f?.minutos ?? null,
    };
  }

  /** Entradas del historial; con `ambito`, solo de incidentes en que participa la sede. */
  async historial(f: FiltroHistorial, ambito: AmbitoBandeja | null): Promise<readonly FilaHistorialPanel[]> {
    const filas = await this.prisma.$queryRawUnsafe<{
      id: string; incidente_id: string; referencia: string; distrito_id: string | null; accion: string; institucion: string;
      actor_tipo: FilaHistorialPanel['actorTipo']; actor_usuario_id: string | null; valor_anterior: string | null;
      valor_nuevo: string | null; motivo: string | null; creado_en: Date;
    }[]>(
      // El cursor lleva milisegundos (JSON): se compara y ordena por el instante truncado.
      `SELECT h.id::text, h.incidente_id::text, i.referencia, e.distrito_id, h.accion, h.institucion, h.actor_tipo,
              h.actor_usuario_id::text, h.valor_anterior, h.valor_nuevo, h.motivo, date_trunc('milliseconds', h.creado_en) AS creado_en
         FROM historial_incidente h
         JOIN incidentes i ON i.id = h.incidente_id
         LEFT JOIN enrutamientos_incidente e ON e.incidente_id = h.incidente_id
        WHERE h.creado_en >= $4 AND ($5::timestamptz IS NULL OR h.creado_en < $5)
          AND ($6::text IS NULL OR h.accion = $6)
          AND ($7::text IS NULL OR h.institucion = $7)
          AND ($8::text IS NULL OR e.distrito_id = $8)
          AND ($9::timestamptz IS NULL OR (date_trunc('milliseconds', h.creado_en), h.id) < ($9::timestamptz, $10::uuid))
          AND ($1::uuid IS NULL OR EXISTS (
                SELECT 1 FROM participaciones_incidente p WHERE p.incidente_id = h.incidente_id AND ${AMBITO})
              OR EXISTS (${HISTORIAL_RETIRADO}))
        ORDER BY date_trunc('milliseconds', h.creado_en) DESC, h.id DESC
        LIMIT $11`,
      ambito?.sedeId ?? null,
      [...(ambito?.distritos ?? [])],
      [...(ambito?.categorias ?? [])],
      f.desde,
      f.hasta,
      f.accion,
      f.institucion,
      f.distritoId,
      f.despuesDe?.creadoEn ?? null,
      f.despuesDe?.id ?? null,
      f.limite,
    );
    return filas.map((x) => ({
      id: x.id,
      incidenteId: x.incidente_id,
      referencia: x.referencia,
      distritoId: x.distrito_id,
      accion: x.accion,
      institucion: x.institucion,
      actorTipo: x.actor_tipo,
      actorUsuarioId: x.actor_usuario_id,
      valorAnterior: x.valor_anterior,
      valorNuevo: x.valor_nuevo,
      motivo: x.motivo,
      creadoEn: x.creado_en,
    }));
  }
}
