/**
 * Indicadores del panel (spec `consultas/indicadores`; documento 11 §9). El operador ve los incidentes
 * en que participa su sede dentro de su ambito; el administrador, toda el area del piloto. Ninguna cifra
 * cruda sale de este caso de uso sin pasar por la ocultacion del dominio.
 */
import {
  celda,
  DIAS_SEMANA,
  esOculta,
  FRANJAS,
  minutosHastaAsignacion,
  ocultarDimension,
  ordenarPorValor,
  ordenFijo,
  PERIODOS_INDICADORES,
  SIN_DISTRITO,
  type PeriodoIndicadores,
} from '../dominio/indicadores';
import { SinAmbitoPanelError, type AmbitoPanel, type CacheConsultas, type Consultor } from './panel.use-case';

/** Conteos crudos de la lectura agregada; nunca se devuelven tal cual. */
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
}

export interface DependenciasIndicadores {
  readonly ambito: { de(usuarioId: string): Promise<AmbitoPanel | null> };
  readonly lectura: { indicadores(ambito: AmbitoPanel | null, desde: Date, hasta: Date): Promise<ConteosIndicadores> };
  readonly nombres: {
    categorias(): Promise<ReadonlyMap<string, string>>;
    distritos(): ReadonlyMap<string, string>;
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

const DIA_MS = 24 * 60 * 60 * 1000;
export const PERIODO_INDICADORES_DEFECTO: PeriodoIndicadores = 30;

export class ConsultarIndicadores {
  constructor(private readonly d: DependenciasIndicadores) {}

  /** Valida la consulta de la URL: solo `periodo` con 7, 30 o 90. */
  periodo(q: Record<string, unknown>): PeriodoIndicadores {
    const campos = Object.keys(q).filter((k) => k !== 'periodo');
    let periodo: PeriodoIndicadores = PERIODO_INDICADORES_DEFECTO;
    if (q.periodo !== undefined) {
      const valido = PERIODOS_INDICADORES.find((p) => String(p) === q.periodo);
      if (valido === undefined) campos.unshift('periodo');
      else periodo = valido;
    }
    if (campos.length) throw new PeriodoIndicadoresInvalidoError(campos);
    return periodo;
  }

  async ejecutar(c: Consultor, dias: PeriodoIndicadores) {
    const ambito = c.rol === 'operador' ? await this.d.ambito.de(c.usuarioId) : null;
    if (c.rol === 'operador' && !ambito) throw new SinAmbitoPanelError();
    const k = this.d.cache;
    if (!k) return this.calcular(c, dias, ambito);
    // Clave por rol, ambito y periodo: el operador usa su sede; el administrador, el area. El resultado ya
    // pasó por la ocultacion del umbral de cinco incidentes antes de guardarse.
    const clave = `indicadores:${c.rol}:${ambito ? ambito.sedeId : 'piloto'}:${dias}`;
    return k.puerto.cargarSiFalta('indicadores', clave, k.ttlIndicadoresMs, () => this.calcular(c, dias, ambito));
  }

  private async calcular(c: Consultor, dias: PeriodoIndicadores, ambito: AmbitoPanel | null) {
    const hasta = this.d.ahora ? this.d.ahora() : new Date();
    const desde = new Date(hasta.getTime() - dias * DIA_MS);
    const [conteos, categorias] = await Promise.all([this.d.lectura.indicadores(ambito, desde, hasta), this.d.nombres.categorias()]);
    const distritos = this.d.nombres.distritos();

    const total = celda(conteos.total);
    const totalVisible = !esOculta(total);
    const dimension = (grupos: Parameters<typeof ocultarDimension>[0]) => ocultarDimension(grupos, totalVisible);

    return {
      rol: c.rol,
      ambito: c.rol === 'operador' ? ('sede' as const) : ('area' as const),
      periodo: { dias, desde: desde.toISOString(), hasta: hasta.toISOString() },
      calculadoEn: hasta.toISOString(),
      total,
      cerrados: { ATENDIDO: celda(conteos.atendidos), DESCARTADO: celda(conteos.descartados) },
      minutosHastaAsignacion: minutosHastaAsignacion(conteos.asignados, conteos.promedioMinutosAsignacion),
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
    };
  }
}
