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
  /** Segunda version (spec `consultas/indicadores`, «Metricas ampliadas»). */
  readonly porPrioridad: readonly { readonly prioridad: string; readonly conteo: number }[];
  /** Inicio del dia o de la semana ISO en hora de Lima (AAAA-MM-DD). */
  readonly serie: readonly { readonly inicio: string; readonly conteo: number }[];
  readonly cerradosConTiempo: number;
  readonly promedioMinutosCierre: number | null;
  readonly medianaMinutosCierre: number | null;
  readonly abiertosMas90: number;
  readonly duplicados: number;
  readonly prioridadCorregida: number;
  /** Del rango, todavia en revision (Dashboard del administrador, 07/12/2026). */
  readonly enRevision: number;
  /** Solo con `porInstitucionYSede`: institucion principal vigente (null sin principal) y sedes participantes. */
  readonly porInstitucion: readonly { readonly institucion: string | null; readonly conteo: number }[];
  readonly porSede: readonly { readonly sedeId: string; readonly conteo: number }[];
}

/** Filtros ya validados por Consultas (null: sin filtro). */
export interface FiltrosIndicadores {
  readonly distritoId: string | null;
  readonly categoriaId: string | null;
  readonly estado: string | null;
  readonly resultado: string | null;
  readonly prioridad: string | null;
  readonly institucion: string | null;
  readonly sedeId: string | null;
}

export interface ConsultaIndicadores {
  readonly desde: Date;
  /** Null: sin limite superior (periodo hasta el presente; el reloj de la BD puede ir por delante). */
  readonly hasta: Date | null;
  readonly filtros: FiltrosIndicadores;
  readonly serie: 'day' | 'week';
  /** Registrados antes de este instante y aun abiertos cuentan como abiertos de mas de 90 dias. */
  readonly abiertoAntesDe: Date;
  readonly porInstitucionYSede: boolean;
}

export interface FiltroIncidentesAdministrador {
  readonly desde: Date;
  /** Fin exclusivo; null hasta el presente. */
  readonly hasta: Date | null;
  readonly filtros: FiltrosIndicadores;
  readonly despuesDe: { readonly registradoEn: Date; readonly id: string } | null;
  readonly limite: number;
}

export interface FilaIncidenteAdministrador {
  readonly id: string;
  readonly referencia: string;
  readonly categoriaId: string;
  readonly distritoId: string | null;
  readonly estado: string;
  readonly resultado: string | null;
  readonly prioridad: string;
  readonly prioridadOrigen: string | null;
  readonly registradoEn: Date;
  readonly primeraAsignacion: Date | null;
  /** Cierre efectivo; null mientras siga abierto. */
  readonly cierre: Date | null;
  readonly vinculado: boolean;
  /** Participaciones vigentes, la principal primero. */
  readonly sedes: readonly { readonly sedeId: string; readonly institucion: string; readonly papel: string }[];
}

/** Datos de Operaciones de un incidente para el informe de sede (sin contenido del reporte). */
export interface IncidenteOperacionesInforme {
  readonly id: string;
  readonly referencia: string;
  readonly principalId: string | null;
  readonly categoriaId: string;
  readonly distritoId: string | null;
  readonly registradoEn: Date;
  readonly primeraAsignacion: Date | null;
  readonly cierre: Date | null;
  readonly estado: string;
  readonly resultado: 'ATENDIDO' | 'DESCARTADO' | null;
  readonly prioridad: string;
  readonly resumenCiudadano: string | null;
  readonly sedes: readonly { readonly sedeId: string; readonly institucion: string }[];
  readonly historial: readonly {
    readonly accion: string;
    readonly institucion: string;
    readonly actorTipo: 'operador' | 'administrador' | 'sistema';
    readonly valorNuevo: string | null;
    readonly motivo: string | null;
    readonly creadoEn: Date;
  }[];
}

type Par<T> = { id: T; conteo: number };
interface FilaIndicadores {
  total: number;
  por_distrito: Par<string | null>[];
  por_categoria: Par<string>[];
  por_dia: Par<number>[];
  por_franja: Par<number>[];
  por_prioridad: Par<string>[];
  serie: Par<string>[];
  por_institucion: Par<string | null>[] | null;
  por_sede: Par<string>[] | null;
  atendidos: number;
  descartados: number;
  asignados: number | null;
  minutos: number | null;
  cerrados_tiempo: number;
  cierre_promedio: number | null;
  cierre_mediana: number | null;
  abiertos_90: number;
  duplicados: number;
  corregida: number;
  en_revision: number;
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
   * Conteos crudos de los indicadores (cambio 9; segunda version con rango, filtros y metricas nuevas,
   * spec `consultas/indicadores`): incidentes registrados en el rango, por distrito, categoria vigente,
   * dia ISO y franja de 6 h en hora de Lima. Los duplicados vinculados no se cuentan salvo en su propia
   * cifra. Con `ambito`, solo los que ve la sede (mismo predicado de la bandeja) y la primera asignacion
   * de `institucion`; sin `ambito`, toda el area. Solo agregados: Consultas decide el umbral.
   */
  async indicadores(ambito: AmbitoBandeja | null, institucion: string | null, c: ConsultaIndicadores): Promise<ConteosIndicadoresCrudos> {
    const f = c.filtros;
    const [r] = await this.prisma.$queryRawUnsafe<FilaIndicadores[]>(
      `WITH todos AS (
         SELECT i.id, i.estado, i.resultado, i.prioridad, i.prioridad_origen, i.principal_id, i.registrado_en, i.cerrado_en,
                e.distrito_id, e.categoria_id, (i.registrado_en AT TIME ZONE 'America/Lima') AS local
           FROM incidentes i
           JOIN enrutamientos_incidente e ON e.incidente_id = i.id
          WHERE i.registrado_en >= $4 AND ($6::timestamptz IS NULL OR i.registrado_en < $6)
            AND ($1::uuid IS NULL OR EXISTS (
                  SELECT 1 FROM participaciones_incidente p WHERE p.incidente_id = i.id AND ${AMBITO}))
            AND ($7::text IS NULL OR e.distrito_id = $7)
            AND ($8::text IS NULL OR e.categoria_id = $8)
            AND ($9::text IS NULL OR i.estado = $9)
            AND ($10::text IS NULL OR i.resultado = $10)
            AND ($11::text IS NULL OR i.prioridad = $11)
            AND ($12::text IS NULL OR EXISTS (
                  SELECT 1 FROM participaciones_incidente pi WHERE pi.incidente_id = i.id AND pi.papel = 'principal'
                     AND pi.retirada_en IS NULL AND pi.institucion = $12))
            AND ($13::uuid IS NULL OR EXISTS (
                  SELECT 1 FROM participaciones_incidente ps WHERE ps.incidente_id = i.id AND ps.retirada_en IS NULL
                     AND ps.sede_id = $13))),
       base AS (SELECT * FROM todos WHERE principal_id IS NULL),
       asig AS (
         SELECT count(*)::int AS n,
                avg(extract(epoch FROM (a.primera - b.registrado_en)) / 60)::float8 AS minutos
           FROM base b
           JOIN LATERAL (SELECT min(asignada_en) AS primera FROM asignaciones_incidente
                          WHERE incidente_id = b.id AND ($5::text IS NULL OR institucion = $5)) a ON a.primera IS NOT NULL),
       cierre AS (
         SELECT count(*)::int AS n,
                avg(extract(epoch FROM (cerrado_en - registrado_en)) / 60)::float8 AS promedio,
                (percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (cerrado_en - registrado_en)) / 60))::float8 AS mediana
           FROM base WHERE estado = 'CERRADO' AND cerrado_en IS NOT NULL)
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
         (SELECT coalesce(json_agg(json_build_object('id', prioridad, 'conteo', n)), '[]'::json)
            FROM (SELECT prioridad, count(*)::int AS n FROM base GROUP BY prioridad) x) AS por_prioridad,
         (SELECT coalesce(json_agg(json_build_object('id', to_char(t, 'YYYY-MM-DD'), 'conteo', n) ORDER BY t), '[]'::json)
            FROM (SELECT date_trunc($14, local) AS t, count(*)::int AS n FROM base GROUP BY 1) x) AS serie,
         CASE WHEN $16 THEN (SELECT coalesce(json_agg(json_build_object('id', inst, 'conteo', n)), '[]'::json)
            FROM (SELECT (SELECT pi.institucion FROM participaciones_incidente pi
                           WHERE pi.incidente_id = b.id AND pi.papel = 'principal' AND pi.retirada_en IS NULL LIMIT 1) AS inst,
                         count(*)::int AS n
                    FROM base b GROUP BY 1) x) END AS por_institucion,
         CASE WHEN $16 THEN (SELECT coalesce(json_agg(json_build_object('id', sede_id, 'conteo', n)), '[]'::json)
            FROM (SELECT ps.sede_id::text, count(DISTINCT b.id)::int AS n
                    FROM base b JOIN participaciones_incidente ps ON ps.incidente_id = b.id AND ps.retirada_en IS NULL
                   GROUP BY ps.sede_id) x) END AS por_sede,
         (SELECT count(*) FROM base WHERE estado = 'CERRADO' AND resultado = 'ATENDIDO')::int AS atendidos,
         (SELECT count(*) FROM base WHERE estado = 'CERRADO' AND resultado = 'DESCARTADO')::int AS descartados,
         (SELECT n FROM asig) AS asignados,
         (SELECT minutos FROM asig) AS minutos,
         (SELECT n FROM cierre) AS cerrados_tiempo,
         (SELECT promedio FROM cierre) AS cierre_promedio,
         (SELECT mediana FROM cierre) AS cierre_mediana,
         (SELECT count(*) FROM base WHERE estado <> 'CERRADO' AND registrado_en < $15)::int AS abiertos_90,
         (SELECT count(*) FROM todos WHERE principal_id IS NOT NULL)::int AS duplicados,
         (SELECT count(*) FROM base WHERE prioridad_origen = 'revisada')::int AS corregida,
         (SELECT count(*) FROM base WHERE estado = 'EN_REVISION')::int AS en_revision`,
      ambito?.sedeId ?? null,
      [...(ambito?.distritos ?? [])],
      [...(ambito?.categorias ?? [])],
      c.desde,
      institucion,
      c.hasta,
      f.distritoId,
      f.categoriaId,
      f.estado,
      f.resultado,
      f.prioridad,
      f.institucion,
      f.sedeId,
      c.serie,
      c.abiertoAntesDe,
      c.porInstitucionYSede,
    );
    return {
      total: r?.total ?? 0,
      porDistrito: (r?.por_distrito ?? []).map((x) => ({ distritoId: x.id, conteo: x.conteo })),
      porCategoria: (r?.por_categoria ?? []).map((x) => ({ categoriaId: x.id, conteo: x.conteo })),
      porDiaSemana: (r?.por_dia ?? []).map((x) => ({ dia: x.id, conteo: x.conteo })),
      porFranja: (r?.por_franja ?? []).map((x) => ({ franja: x.id, conteo: x.conteo })),
      atendidos: r?.atendidos ?? 0,
      descartados: r?.descartados ?? 0,
      asignados: r?.asignados ?? 0,
      promedioMinutosAsignacion: r?.minutos ?? null,
      porPrioridad: (r?.por_prioridad ?? []).map((x) => ({ prioridad: x.id, conteo: x.conteo })),
      serie: (r?.serie ?? []).map((x) => ({ inicio: x.id, conteo: x.conteo })),
      cerradosConTiempo: r?.cerrados_tiempo ?? 0,
      promedioMinutosCierre: r?.cierre_promedio ?? null,
      medianaMinutosCierre: r?.cierre_mediana ?? null,
      abiertosMas90: r?.abiertos_90 ?? 0,
      duplicados: r?.duplicados ?? 0,
      prioridadCorregida: r?.corregida ?? 0,
      enRevision: r?.en_revision ?? 0,
      porInstitucion: (r?.por_institucion ?? []).map((x) => ({ institucion: x.id, conteo: x.conteo })),
      porSede: (r?.por_sede ?? []).map((x) => ({ sedeId: x.id, conteo: x.conteo })),
    };
  }

  /**
   * Lista de incidentes del administrador (spec `consultas/incidentes-administrador`): metadatos no
   * sensibles, del mas reciente al mas antiguo por registro, con cursor (registro, id). Estado, resultado y
   * cierre son los efectivos (del principal si es un duplicado vinculado), igual que en la bandeja. Sin
   * descripcion, ubicacion, contacto, autor, codigo, motivos ni operadores.
   */
  async incidentesAdministrador(f: FiltroIncidentesAdministrador): Promise<readonly FilaIncidenteAdministrador[]> {
    const x = f.filtros;
    const filas = await this.prisma.$queryRawUnsafe<{
      id: string; referencia: string; categoria_id: string; distrito_id: string | null; estado: string; resultado: string | null;
      prioridad: string; prioridad_origen: string | null; registrado_en: Date; primera_asignacion: Date | null; cierre: Date | null;
      vinculado: boolean; sedes: { sedeId: string; institucion: string; papel: string }[];
    }[]>(
      `WITH t AS (
         SELECT i.id, i.referencia, e.categoria_id, e.distrito_id, i.prioridad, i.prioridad_origen,
                date_trunc('milliseconds', i.registrado_en) AS registrado_en, (i.principal_id IS NOT NULL) AS vinculado,
                COALESCE(pr.estado, i.estado) AS estado,
                CASE WHEN pr.id IS NULL THEN i.resultado ELSE pr.resultado END AS resultado,
                CASE WHEN COALESCE(pr.estado, i.estado) = 'CERRADO' THEN (CASE WHEN pr.id IS NULL THEN i.cerrado_en ELSE pr.cerrado_en END) END AS cierre
           FROM incidentes i
           JOIN enrutamientos_incidente e ON e.incidente_id = i.id
           LEFT JOIN incidentes pr ON pr.id = i.principal_id
          WHERE i.registrado_en >= $1 AND ($2::timestamptz IS NULL OR i.registrado_en < $2)
            AND ($3::text IS NULL OR e.distrito_id = $3)
            AND ($4::text IS NULL OR e.categoria_id = $4)
            AND ($7::text IS NULL OR i.prioridad = $7)
            AND ($8::text IS NULL OR EXISTS (
                  SELECT 1 FROM participaciones_incidente pi WHERE pi.incidente_id = i.id AND pi.papel = 'principal'
                     AND pi.retirada_en IS NULL AND pi.institucion = $8))
            AND ($9::uuid IS NULL OR EXISTS (
                  SELECT 1 FROM participaciones_incidente ps WHERE ps.incidente_id = i.id AND ps.retirada_en IS NULL AND ps.sede_id = $9)))
       SELECT t.id::text, t.referencia, t.categoria_id, t.distrito_id, t.estado, t.resultado, t.prioridad, t.prioridad_origen,
              t.registrado_en, t.cierre, t.vinculado,
              (SELECT min(a.asignada_en) FROM asignaciones_incidente a WHERE a.incidente_id = t.id) AS primera_asignacion,
              (SELECT coalesce(json_agg(json_build_object('sedeId', p.sede_id, 'institucion', p.institucion, 'papel', p.papel)
                                        ORDER BY p.papel <> 'principal', p.institucion, p.sede_id), '[]'::json)
                 FROM participaciones_incidente p WHERE p.incidente_id = t.id AND p.retirada_en IS NULL) AS sedes
         FROM t
        WHERE ($5::text IS NULL OR t.estado = $5)
          AND ($6::text IS NULL OR t.resultado = $6)
          AND ($10::timestamptz IS NULL OR (t.registrado_en, t.id) < ($10::timestamptz, $11::uuid))
        ORDER BY t.registrado_en DESC, t.id DESC
        LIMIT $12`,
      f.desde,
      f.hasta,
      x.distritoId,
      x.categoriaId,
      x.estado,
      x.resultado,
      x.prioridad,
      x.institucion,
      x.sedeId,
      f.despuesDe?.registradoEn ?? null,
      f.despuesDe?.id ?? null,
      f.limite,
    );
    return filas.map((r) => ({
      id: r.id,
      referencia: r.referencia,
      categoriaId: r.categoria_id,
      distritoId: r.distrito_id,
      estado: r.estado,
      resultado: r.resultado,
      prioridad: r.prioridad,
      prioridadOrigen: r.prioridad_origen,
      registradoEn: r.registrado_en,
      primeraAsignacion: r.primera_asignacion,
      cierre: r.cierre,
      vinculado: r.vinculado,
      sedes: r.sedes,
    }));
  }

  /**
   * Informe de sede (spec `consultas/informes-sede`): pares (sede, mes de Lima) entre `desdeMes` y `hastaMes`
   * (AAAA-MM-01, inclusive) en que la sede participo en un incidente cerrado o abierto durante ese mes.
   */
  async paresInforme(desdeMes: string, hastaMes: string): Promise<readonly { readonly sedeId: string; readonly mes: string }[]> {
    return this.prisma.$queryRaw<{ sedeId: string; mes: string }[]>`
      WITH meses AS (
             SELECT m::date AS mes,
                    (m::timestamp AT TIME ZONE 'America/Lima') AS inicio,
                    ((m + interval '1 month')::timestamp AT TIME ZONE 'America/Lima') AS fin
               FROM generate_series(${desdeMes}::date, ${hastaMes}::date, interval '1 month') m),
           inc AS (
             SELECT i.id, i.registrado_en,
                    CASE WHEN COALESCE(pr.estado, i.estado) = 'CERRADO' THEN (CASE WHEN pr.id IS NULL THEN i.cerrado_en ELSE pr.cerrado_en END) END AS cierre
               FROM incidentes i LEFT JOIN incidentes pr ON pr.id = i.principal_id)
      SELECT DISTINCT p.sede_id::text AS "sedeId", to_char(m.mes, 'YYYY-MM-DD') AS mes
        FROM meses m
        JOIN inc ON inc.registrado_en < m.fin AND (inc.cierre IS NULL OR inc.cierre >= m.inicio)
        JOIN participaciones_incidente p ON p.incidente_id = inc.id AND p.retirada_en IS NULL
       ORDER BY 2, 1`;
  }

  /**
   * Incidentes de una sede para su informe: los de cierre efectivo en [inicio, fin) y los abiertos al
   * terminar el periodo. Con el historial completo: Consultas decide que motivos se muestran.
   */
  async incidentesInforme(sedeId: string, inicio: Date, fin: Date): Promise<readonly IncidenteOperacionesInforme[]> {
    const filas = await this.prisma.$queryRaw<{
      id: string; referencia: string; principal_id: string | null; categoria_id: string; distrito_id: string | null; registrado_en: Date;
      primera_asignacion: Date | null; cierre: Date | null; estado: string; resultado: string | null; prioridad: string;
      resumen_ciudadano: string | null; sedes: { sedeId: string; institucion: string }[];
      historial: { accion: string; institucion: string; actorTipo: 'operador' | 'administrador' | 'sistema'; valorNuevo: string | null; motivo: string | null; creadoEn: string }[];
    }[]>`
      WITH inc AS (
        SELECT i.id, i.referencia, i.principal_id, i.registrado_en, i.prioridad, e.categoria_id, e.distrito_id,
               COALESCE(pr.estado, i.estado) AS estado,
               CASE WHEN pr.id IS NULL THEN i.resultado ELSE pr.resultado END AS resultado,
               CASE WHEN pr.id IS NULL THEN i.resumen_ciudadano ELSE pr.resumen_ciudadano END AS resumen_ciudadano,
               CASE WHEN COALESCE(pr.estado, i.estado) = 'CERRADO' THEN (CASE WHEN pr.id IS NULL THEN i.cerrado_en ELSE pr.cerrado_en END) END AS cierre
          FROM incidentes i
          JOIN enrutamientos_incidente e ON e.incidente_id = i.id
          LEFT JOIN incidentes pr ON pr.id = i.principal_id
         WHERE EXISTS (SELECT 1 FROM participaciones_incidente p WHERE p.incidente_id = i.id AND p.sede_id = ${sedeId}::uuid AND p.retirada_en IS NULL))
      SELECT inc.id::text, inc.referencia, inc.principal_id::text, inc.categoria_id, inc.distrito_id, inc.registrado_en, inc.cierre,
             inc.estado, inc.resultado, inc.prioridad, inc.resumen_ciudadano,
             (SELECT min(a.asignada_en) FROM asignaciones_incidente a WHERE a.incidente_id = inc.id) AS primera_asignacion,
             (SELECT coalesce(json_agg(json_build_object('sedeId', p.sede_id, 'institucion', p.institucion)), '[]'::json)
                FROM participaciones_incidente p WHERE p.incidente_id = inc.id AND p.retirada_en IS NULL) AS sedes,
             (SELECT coalesce(json_agg(json_build_object('accion', h.accion, 'institucion', h.institucion, 'actorTipo', h.actor_tipo,
                                                         'valorNuevo', h.valor_nuevo, 'motivo', h.motivo, 'creadoEn', h.creado_en)
                                       ORDER BY h.creado_en, h.id), '[]'::json)
                FROM historial_incidente h WHERE h.incidente_id = inc.id) AS historial
        FROM inc
       WHERE (inc.cierre >= ${inicio} AND inc.cierre < ${fin})
          OR (inc.registrado_en < ${fin} AND (inc.cierre IS NULL OR inc.cierre >= ${fin}))
       ORDER BY inc.registrado_en, inc.id`;
    return filas.map((f) => ({
      id: f.id,
      referencia: f.referencia,
      principalId: f.principal_id,
      categoriaId: f.categoria_id,
      distritoId: f.distrito_id,
      registradoEn: f.registrado_en,
      primeraAsignacion: f.primera_asignacion,
      cierre: f.cierre,
      estado: f.estado,
      resultado: f.resultado === 'ATENDIDO' || f.resultado === 'DESCARTADO' ? f.resultado : null,
      prioridad: f.prioridad,
      resumenCiudadano: f.resumen_ciudadano,
      sedes: f.sedes,
      historial: f.historial.map((h) => ({ ...h, creadoEn: new Date(h.creadoEn) })),
    }));
  }

  /** Cierre efectivo y participaciones vigentes de un incidente (restitucion del administrador); null si no existe. */
  async participacionesIncidente(incidenteId: string): Promise<{
    readonly cierre: Date | null;
    readonly sedes: readonly { readonly sedeId: string; readonly institucion: string }[];
  } | null> {
    const filas = await this.prisma.$queryRaw<{ cierre: Date | null; sedes: { sedeId: string; institucion: string }[] }[]>`
      SELECT CASE WHEN COALESCE(pr.estado, i.estado) = 'CERRADO' THEN (CASE WHEN pr.id IS NULL THEN i.cerrado_en ELSE pr.cerrado_en END) END AS cierre,
             (SELECT coalesce(json_agg(json_build_object('sedeId', p.sede_id, 'institucion', p.institucion)), '[]'::json)
                FROM participaciones_incidente p WHERE p.incidente_id = i.id AND p.retirada_en IS NULL) AS sedes
        FROM incidentes i LEFT JOIN incidentes pr ON pr.id = i.principal_id
       WHERE i.id = ${incidenteId}::uuid`;
    return filas[0] ?? null;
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
