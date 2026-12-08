/**
 * Exportacion de los indicadores a PDF (spec `consultas/indicadores`, «Exportacion de indicadores a PDF»).
 * Solo el administrador; mismas cifras que la consulta equivalente; sin filas de incidentes ni datos
 * personales; no se archiva y queda en la auditoria de informes.
 */
import {
  duracionLegible,
  fechaLimaLegible,
  instanteLima,
  LEYENDA_AGREGADOS,
  type BloquePdf,
  type DocumentoPdf,
  type GeneradorPdfPort,
} from '../dominio/documento-pdf';
import { fechaLima, INSTITUCIONES, PRIORIDADES, type Grupo } from '../dominio/indicadores';
import type { AuditoriaInformesPort } from './auditoria-informes.port';
import type { ConsultaIndicadores, ConsultarIndicadores, DependenciasIndicadores, ResultadoIndicadores } from './indicadores.use-case';
import type { Consultor } from './panel.use-case';

export class ExportacionNoPermitidaError extends Error {
  constructor() {
    super('Solo el administrador exporta los indicadores');
    this.name = 'ExportacionNoPermitidaError';
  }
}

const ESTADOS: Record<string, string> = { REGISTRADO: 'Registrado', EN_REVISION: 'En revisión', EN_ATENCION: 'En atención', CERRADO: 'Cerrado' };
const RESULTADOS: Record<string, string> = { ATENDIDO: 'Atendido', DESCARTADO: 'Descartado' };

const valor = (c: { valor: number } | { oculto: true }) => ('valor' in c ? String(c.valor) : 'Menos de 5');

function tabla(titulo: string, encabezado: string, grupos: readonly Grupo[]): BloquePdf[] {
  if (!grupos.length) return [{ tipo: 'subtitulo', texto: titulo }, { tipo: 'parrafo', texto: 'Sin incidentes en esta dimensión.', suave: true }];
  return [{ tipo: 'subtitulo', texto: titulo }, { tipo: 'tabla', encabezados: [encabezado, 'Incidentes'], filas: grupos.map((g) => [g.nombre, valor(g)]) }];
}

export interface NombresExportacion {
  readonly categorias: ReadonlyMap<string, string>;
  readonly distritos: ReadonlyMap<string, string>;
  readonly sedes: ReadonlyMap<string, string>;
}

/** Arma el documento a partir del resultado ya calculado: el PDF no recalcula ni agrega datos. */
export function documentoIndicadores(r: ResultadoIndicadores, n: NombresExportacion): DocumentoPdf {
  const f = r.filtros as Record<string, string>;
  const nombreFiltro: [string, string | undefined][] = [
    ['Distrito', f.distritoId ? (n.distritos.get(f.distritoId) ?? f.distritoId) : undefined],
    ['Categoría', f.categoriaId ? (n.categorias.get(f.categoriaId) ?? f.categoriaId) : undefined],
    ['Estado', f.estado ? ESTADOS[f.estado] : undefined],
    ['Resultado', f.resultado ? RESULTADOS[f.resultado] : undefined],
    ['Prioridad', f.prioridad ? PRIORIDADES.find((p) => p.id === f.prioridad)?.nombre : undefined],
    ['Institución principal', f.institucion ? INSTITUCIONES.find((i) => i.id === f.institucion)?.nombre : undefined],
    ['Sede', f.sedeId ? (n.sedes.get(f.sedeId) ?? 'Sede sin nombre') : undefined],
  ];
  const filtros = nombreFiltro.filter((x): x is [string, string] => x[1] !== undefined);
  const periodo = r.periodo.dias !== null
    ? `Últimos ${r.periodo.dias} días (${instanteLima(r.periodo.desde)} a ${instanteLima(r.periodo.hasta)})`
    : `Del ${fechaLimaLegible(r.periodo.desde)} al ${fechaLimaLegible(r.periodo.hasta)}`;
  const admin = r as ResultadoIndicadores & { porInstitucion?: Grupo[]; porSede?: Grupo[] };
  return {
    titulo: 'Indicadores del piloto',
    encabezado: `AyniSafe · Indicadores del área del piloto · ${periodo}`,
    leyenda: LEYENDA_AGREGADOS,
    bloques: [
      {
        tipo: 'pares',
        pares: [
          ['Periodo', periodo],
          ['Calculado', instanteLima(r.calculadoEn)],
          ['Filtros', filtros.length ? filtros.map(([k, v]) => `${k}: ${v}`).join(' · ') : 'Ninguno'],
        ],
      },
      {
        tipo: 'parrafo',
        texto: 'Las cifras se limitan a los datos que aún se conservan: los expedientes se eliminan 12 meses después del cierre. Los duplicados vinculados se cuentan aparte.',
        suave: true,
      },
      { tipo: 'titulo', texto: 'Resumen' },
      {
        tipo: 'pares',
        pares: [
          ['Incidentes', valor(r.total)],
          ['Cerrados como atendidos', valor(r.cerrados.ATENDIDO)],
          ['Cerrados como descartados', valor(r.cerrados.DESCARTADO)],
          ['Tiempo hasta la asignación', duracionLegible(r.minutosHastaAsignacion)],
          ['Tiempo hasta el cierre (promedio)', duracionLegible(r.minutosHastaCierre.promedio)],
          ['Tiempo hasta el cierre (mediana)', duracionLegible(r.minutosHastaCierre.mediana)],
          ['Abiertos con más de 90 días', valor(r.abiertosMas90)],
          ['Duplicados vinculados', valor(r.duplicados)],
          ['Prioridad corregida por una persona', valor(r.prioridadCorregida)],
        ],
      },
      { tipo: 'titulo', texto: 'Distribuciones' },
      ...(admin.porInstitucion ? tabla('Por institución principal', 'Institución', admin.porInstitucion) : []),
      ...(admin.porSede ? tabla('Por sede participante', 'Sede', admin.porSede) : []),
      ...tabla('Por distrito', 'Distrito', r.porDistrito),
      ...tabla('Por categoría', 'Categoría', r.porCategoria),
      ...tabla('Por prioridad vigente', 'Prioridad', r.porPrioridad),
      ...tabla('Por día de la semana', 'Día', r.porDiaSemana),
      ...tabla('Por franja horaria', 'Franja', r.porFranja),
      ...tabla(r.serie.unidad === 'semana' ? 'Serie semanal' : 'Serie diaria', r.serie.unidad === 'semana' ? 'Semana' : 'Día', r.serie.grupos),
    ],
  };
}

export class ExportarIndicadores {
  constructor(
    private readonly indicadores: ConsultarIndicadores,
    private readonly nombres: DependenciasIndicadores['nombres'],
    private readonly pdf: GeneradorPdfPort,
    private readonly auditoria: AuditoriaInformesPort,
  ) {}

  async ejecutar(c: Consultor, consulta: ConsultaIndicadores): Promise<{ readonly nombre: string; readonly bytes: Buffer }> {
    if (c.rol !== 'administrador') throw new ExportacionNoPermitidaError();
    const r = await this.indicadores.ejecutar(c, consulta);
    const [categorias, sedes] = await Promise.all([this.nombres.categorias(), this.nombres.sedes ? this.nombres.sedes() : Promise.resolve(new Map<string, string>())]);
    const bytes = await this.pdf.generar(documentoIndicadores(r, { categorias, distritos: this.nombres.distritos(), sedes }));
    const desde = fechaLima(new Date(r.periodo.desde));
    const hasta = fechaLima(new Date(r.periodo.hasta));
    await this.auditoria.registrar({
      accion: 'exportar_indicadores',
      sedeId: null,
      periodoDesde: desde,
      periodoHasta: hasta,
      actorTipo: 'administrador',
      actorUsuarioId: c.usuarioId,
    });
    return { nombre: `indicadores-${desde}-a-${hasta}.pdf`, bytes };
  }
}

