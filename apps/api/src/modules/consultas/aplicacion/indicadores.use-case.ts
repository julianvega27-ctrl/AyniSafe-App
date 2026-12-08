/**
 * Indicadores del panel (spec `consultas/indicadores`; documento 11 §9). El operador ve los incidentes
 * en que participa su sede dentro de su ambito; el administrador, toda el area del piloto. Segunda version
 * (07/12/2026): rango libre de hasta 366 dias, filtros, metricas ampliadas y umbral de cinco solo para el
 * operador. Ninguna cifra del operador sale sin pasar por la ocultacion del dominio.
 */
import {
  cifra,
  DIAS_ABIERTO_PROLONGADO,
  DIAS_SEMANA,
  DIAS_SERIE_DIARIA,
  diasInclusivos,
  dimensionCompleta,
  esFechaValida,
  esOculta,
  ESTADOS_INCIDENTE,
  FRANJAS,
  inicioDiaLima,
  INSTITUCIONES,
  minutosConMinimo,
  minutosHastaAsignacion,
  ocultarDimension,
  ocultarSerie,
  ordenarPorValor,
  ordenFijo,
  PERIODOS_INDICADORES,
  PRIORIDADES,
  RANGO_MAXIMO_DIAS,
  RESULTADOS_CIERRE,
  serieCompleta,
  SIN_DISTRITO,
  SIN_PRINCIPAL,
  type GrupoCrudo,
  type PeriodoIndicadores,
} from '../dominio/indicadores';
import { SinAmbitoPanelError, type AmbitoPanel, type CacheConsultas, type Consultor } from './panel.use-case';

/** Conteos crudos de la lectura agregada; nunca se devuelven tal cual al operador. */
export interface ConteosIndicadores {
  readonly total: number;
  /** `distritoId` null: distrito pendiente. */
  readonly porDistrito: readonly { readonly distritoId: string | null; readonly conteo: number }[];
  readonly porCategoria: readonly { readonly categoriaId: string; readonly conteo: number }[];
  /** ISO: 1 lunes … 7 domingo, en hora de Lima. */
  readonly porDiaSemana: readonly { readonly dia: number; readonly conteo: number }[];
  /** 0: 00–06 … 3: 18–24, en hora de Lima. */
  readonly porFranja: readonly { readonly franja: number; readonly conteo: number }[];
  readonly atendidos: number;
  readonly descartados: number;
  readonly asignados: number;
  readonly promedioMinutosAsignacion: number | null;
  readonly porPrioridad: readonly { readonly prioridad: string; readonly conteo: number }[];
  /** Inicio del dia o de la semana en hora de Lima (AAAA-MM-DD). */
  readonly serie: readonly { readonly inicio: string; readonly conteo: number }[];
  readonly cerradosConTiempo: number;
  readonly promedioMinutosCierre: number | null;
  readonly medianaMinutosCierre: number | null;
  readonly abiertosMas90: number;
  readonly duplicados: number;
  readonly prioridadCorregida: number;
  /** Del periodo, todavia en revision. */
  readonly enRevision: number;
  readonly porInstitucion: readonly { readonly institucion: string | null; readonly conteo: number }[];
  readonly porSede: readonly { readonly sedeId: string; readonly conteo: number }[];
}

/** Filtros ya validados (null: sin filtro). Institucion y sede solo los envia el administrador. */
export interface FiltrosIndicadores {
  readonly distritoId: string | null;
  readonly categoriaId: string | null;
  readonly estado: string | null;
  readonly resultado: string | null;
  readonly prioridad: string | null;
  readonly institucion: string | null;
  readonly sedeId: string | null;
}

export interface LecturaIndicadores {
  readonly desde: Date;
  /** Null: hasta el presente, sin limite superior (el reloj de la BD puede ir por delante). */
  readonly hasta: Date | null;
  readonly filtros: FiltrosIndicadores;
  readonly serie: 'day' | 'week';
  readonly abiertoAntesDe: Date;
  readonly porInstitucionYSede: boolean;
}

/** Consulta validada de la URL: periodo de 7/30/90 dias o rango de fechas de Lima. */
export type ConsultaIndicadores =
  | { readonly tipo: 'periodo'; readonly dias: PeriodoIndicadores; readonly filtros: FiltrosIndicadores }
  | { readonly tipo: 'rango'; readonly desde: string; readonly hasta: string; readonly filtros: FiltrosIndicadores };

export interface DependenciasIndicadores {
  readonly ambito: { de(usuarioId: string): Promise<AmbitoPanel | null> };
  readonly lectura: { indicadores(ambito: AmbitoPanel | null, consulta: LecturaIndicadores): Promise<ConteosIndicadores> };
  readonly nombres: {
    categorias(): Promise<ReadonlyMap<string, string>>;
    distritos(): ReadonlyMap<string, string>;
    /** Nombres de sedes para la distribucion del administrador. */
    sedes?(): Promise<ReadonlyMap<string, string>>;
  };
  readonly ahora?: () => Date;
  readonly cache?: CacheConsultas;
}

export class PeriodoIndicadoresInvalidoError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Periodo de indicadores no valido');
    this.name = 'PeriodoIndicadoresInvalidoError';
  }
}

/** Un operador envio un filtro reservado al administrador (institucion o sede). */
export class FiltroIndicadoresNoPermitidoError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Filtro de indicadores no permitido');
    this.name = 'FiltroIndicadoresNoPermitidoError';
  }
}

const DIA_MS = 24 * 60 * 60 * 1000;

/**
 * Variacion frente al periodo anterior (solo administrador): porcentaje entero, null si el anterior es cero
 * (no hay base para comparar). Ambas cifras se leen hoy: un caso del periodo anterior ya cerrado no cuenta
 * como en revision.
 */
export function variacion(actual: number, anterior: number): { readonly anterior: number; readonly porcentaje: number | null } {
  return { anterior, porcentaje: anterior === 0 ? null : Math.round(((actual - anterior) / anterior) * 100) };
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CATEGORIA = /^[a-z0-9_-]{1,60}$/;
export const PERIODO_INDICADORES_DEFECTO: PeriodoIndicadores = 30;
const SIN_FILTROS: FiltrosIndicadores = {
  distritoId: null, categoriaId: null, estado: null, resultado: null, prioridad: null, institucion: null, sedeId: null,
};
const PARAMETROS = ['periodo', 'desde', 'hasta', 'distritoId', 'categoriaId', 'estado', 'resultado', 'prioridad', 'institucion', 'sedeId'];

export type ResultadoIndicadores = Awaited<ReturnType<ConsultarIndicadores['calcular']>>;

export class ConsultarIndicadores {
  constructor(private readonly d: DependenciasIndicadores) {}

  /** Compatibilidad: solo `periodo` sin filtros (Inicio y pruebas del cambio 9). */
  periodo(q: Record<string, unknown>): PeriodoIndicadores {
    const c = this.consulta(q, 'administrador');
    if (c.tipo !== 'periodo' || Object.keys(q).some((k) => k !== 'periodo')) {
      throw new PeriodoIndicadoresInvalidoError(Object.keys(q).filter((k) => k !== 'periodo'));
    }
    return c.dias;
  }

  /** Valida la consulta de la URL. 422 para valores no admitidos; 403 para filtros reservados. */
  consulta(q: Record<string, unknown>, rol: Consultor['rol']): ConsultaIndicadores {
    const campos = Object.keys(q).filter((k) => !PARAMETROS.includes(k));
    const enumerado = (k: string, validos: readonly string[]): string | null => {
      const v = q[k];
      if (v === undefined) return null;
      if (typeof v !== 'string' || !validos.includes(v)) {
        campos.push(k);
        return null;
      }
      return v;
    };
    const patron = (k: string, re: RegExp): string | null => {
      const v = q[k];
      if (v === undefined) return null;
      if (typeof v !== 'string' || !re.test(v)) {
        campos.push(k);
        return null;
      }
      return v;
    };
    const reservados = rol === 'operador' ? ['institucion', 'sedeId'].filter((k) => q[k] !== undefined) : [];
    if (reservados.length) throw new FiltroIndicadoresNoPermitidoError(reservados);

    const filtros: FiltrosIndicadores = {
      distritoId: enumerado('distritoId', [...this.d.nombres.distritos().keys()]),
      categoriaId: patron('categoriaId', CATEGORIA),
      estado: enumerado('estado', ESTADOS_INCIDENTE),
      resultado: enumerado('resultado', RESULTADOS_CIERRE),
      prioridad: enumerado('prioridad', PRIORIDADES.map((p) => p.id)),
      institucion: enumerado('institucion', INSTITUCIONES.map((i) => i.id)),
      sedeId: patron('sedeId', UUID),
    };

    const conRango = q.desde !== undefined || q.hasta !== undefined;
    if (conRango) {
      if (q.periodo !== undefined) campos.push('periodo');
      const desde = esFechaValida(q.desde) ? q.desde : null;
      const hasta = esFechaValida(q.hasta) ? q.hasta : null;
      if (!desde) campos.push('desde');
      if (!hasta) campos.push('hasta');
      if (desde && hasta) {
        const dias = diasInclusivos(desde, hasta);
        if (dias < 1 || dias > RANGO_MAXIMO_DIAS) campos.push('rango');
      }
      if (campos.length || !desde || !hasta) throw new PeriodoIndicadoresInvalidoError([...new Set(campos)]);
      return { tipo: 'rango', desde, hasta, filtros };
    }
    let dias: PeriodoIndicadores = PERIODO_INDICADORES_DEFECTO;
    if (q.periodo !== undefined) {
      const valido = PERIODOS_INDICADORES.find((p) => String(p) === q.periodo);
      if (valido === undefined) campos.unshift('periodo');
      else dias = valido;
    }
    if (campos.length) throw new PeriodoIndicadoresInvalidoError([...new Set(campos)]);
    return { tipo: 'periodo', dias, filtros };
  }

  async ejecutar(c: Consultor, consulta: ConsultaIndicadores | PeriodoIndicadores) {
    const cq: ConsultaIndicadores = typeof consulta === 'number' ? { tipo: 'periodo', dias: consulta, filtros: SIN_FILTROS } : consulta;
    const ambito = c.rol === 'operador' ? await this.d.ambito.de(c.usuarioId) : null;
    if (c.rol === 'operador' && !ambito) throw new SinAmbitoPanelError();
    const k = this.d.cache;
    if (!k) return this.calcular(c, cq, ambito);
    // Clave por rol, ambito, periodo o rango y filtros. El resultado del operador ya paso por el umbral.
    const clave = `indicadores:${c.rol}:${ambito ? ambito.sedeId : 'piloto'}:${JSON.stringify(cq)}`;
    return k.puerto.cargarSiFalta('indicadores', clave, k.ttlIndicadoresMs, () => this.calcular(c, cq, ambito));
  }

  async calcular(c: Consultor, cq: ConsultaIndicadores, ambito: AmbitoPanel | null) {
    const ahora = this.d.ahora ? this.d.ahora() : new Date();
    const desde = cq.tipo === 'periodo' ? new Date(ahora.getTime() - cq.dias * DIA_MS) : inicioDiaLima(cq.desde);
    const finExclusivo = cq.tipo === 'periodo' ? null : new Date(inicioDiaLima(cq.hasta).getTime() + DIA_MS);
    const hasta = finExclusivo ? new Date(finExclusivo.getTime() - 1) : ahora;
    const diasRango = cq.tipo === 'periodo' ? cq.dias : diasInclusivos(cq.desde, cq.hasta);
    const unidad = diasRango > DIAS_SERIE_DIARIA ? ('semana' as const) : ('dia' as const);
    const admin = c.rol === 'administrador';
    const abiertoAntesDe = new Date(ahora.getTime() - DIAS_ABIERTO_PROLONGADO * DIA_MS);
    // Dashboard del administrador (07/12/2026): periodo anterior de igual duracion, inmediatamente antes.
    const desdeAnterior = new Date(desde.getTime() - diasRango * DIA_MS);
    const [conteos, categorias, sedes, anterior] = await Promise.all([
      this.d.lectura.indicadores(ambito, {
        desde,
        hasta: finExclusivo,
        filtros: cq.filtros,
        serie: unidad === 'semana' ? 'week' : 'day',
        abiertoAntesDe,
        porInstitucionYSede: admin,
      }),
      this.d.nombres.categorias(),
      admin && this.d.nombres.sedes ? this.d.nombres.sedes() : Promise.resolve(new Map<string, string>()),
      admin
        ? this.d.lectura.indicadores(ambito, { desde: desdeAnterior, hasta: desde, filtros: cq.filtros, serie: 'day', abiertoAntesDe, porInstitucionYSede: false })
        : Promise.resolve(null),
    ]);
    const distritos = this.d.nombres.distritos();

    const conUmbral = !admin;
    const total = cifra(conteos.total, conUmbral);
    const totalVisible = !esOculta(total);
    const dimension = (grupos: readonly GrupoCrudo[]) => (conUmbral ? ocultarDimension(grupos, totalVisible) : dimensionCompleta(grupos));
    const serie = serieCompleta(unidad, desde, hasta, new Map(conteos.serie.map((g) => [g.inicio, g.conteo])));
    const filtrosAplicados = Object.fromEntries(Object.entries(cq.filtros).filter(([, v]) => v !== null));
    const catalogo = (lista: readonly { id: string; nombre: string }[], conteos: ReadonlyMap<string, number>) =>
      lista.map((x) => ({ id: x.id, nombre: x.nombre, conteo: conteos.get(x.id) ?? 0 }));

    return {
      rol: c.rol,
      ambito: admin ? ('area' as const) : ('sede' as const),
      periodo: { dias: cq.tipo === 'periodo' ? cq.dias : null, desde: desde.toISOString(), hasta: hasta.toISOString() },
      calculadoEn: ahora.toISOString(),
      /** Los expedientes vencidos ya no existen: las cifras se limitan a lo conservado (documento 11 §7). */
      limitadoAConservados: true as const,
      filtros: filtrosAplicados,
      total,
      cerrados: { ATENDIDO: cifra(conteos.atendidos, conUmbral), DESCARTADO: cifra(conteos.descartados, conUmbral) },
      minutosHastaAsignacion: minutosHastaAsignacion(conteos.asignados, conteos.promedioMinutosAsignacion),
      minutosHastaCierre: {
        promedio: minutosConMinimo(conteos.cerradosConTiempo, conteos.promedioMinutosCierre),
        mediana: minutosConMinimo(conteos.cerradosConTiempo, conteos.medianaMinutosCierre),
      },
      abiertosMas90: cifra(conteos.abiertosMas90, conUmbral),
      duplicados: cifra(conteos.duplicados, conUmbral),
      prioridadCorregida: cifra(conteos.prioridadCorregida, conUmbral),
      enRevision: cifra(conteos.enRevision, conUmbral),
      porDistrito: dimension(
        ordenarPorValor(
          conteos.porDistrito.map((g) =>
            g.distritoId === null
              ? { ...SIN_DISTRITO, conteo: g.conteo }
              : { id: g.distritoId, nombre: distritos.get(g.distritoId) ?? g.distritoId, conteo: g.conteo },
          ),
        ),
      ),
      porCategoria: dimension(
        ordenarPorValor(conteos.porCategoria.map((g) => ({ id: g.categoriaId, nombre: categorias.get(g.categoriaId) ?? g.categoriaId, conteo: g.conteo }))),
      ),
      porDiaSemana: dimension(ordenFijo(DIAS_SEMANA, new Map(conteos.porDiaSemana.map((g) => [String(g.dia), g.conteo])))),
      porFranja: dimension(ordenFijo(FRANJAS, new Map(conteos.porFranja.map((g) => [String(g.franja), g.conteo])))),
      porPrioridad: dimension(catalogo(PRIORIDADES, new Map(conteos.porPrioridad.map((g) => [g.prioridad, g.conteo])))),
      serie: { unidad, grupos: conUmbral ? ocultarSerie(serie, totalVisible) : serie.map((g) => ({ id: g.id, nombre: g.nombre, valor: g.conteo })) },
      ...(admin && anterior
        ? {
            comparacion: {
              periodoAnterior: { desde: desdeAnterior.toISOString(), hasta: new Date(desde.getTime() - 1).toISOString() },
              total: variacion(conteos.total, anterior.total),
              atendidos: variacion(conteos.atendidos, anterior.atendidos),
              enRevision: variacion(conteos.enRevision, anterior.enRevision),
            },
            porInstitucion: dimensionCompleta(
              ordenarPorValor(
                conteos.porInstitucion.map((g) =>
                  g.institucion === null
                    ? { ...SIN_PRINCIPAL, conteo: g.conteo }
                    : { id: g.institucion, nombre: INSTITUCIONES.find((i) => i.id === g.institucion)?.nombre ?? g.institucion, conteo: g.conteo },
                ),
              ),
            ),
            porSede: dimensionCompleta(ordenarPorValor(conteos.porSede.map((g) => ({ id: g.sedeId, nombre: sedes.get(g.sedeId) ?? 'Sede sin nombre', conteo: g.conteo })))),
          }
        : {}),
    };
  }
}
