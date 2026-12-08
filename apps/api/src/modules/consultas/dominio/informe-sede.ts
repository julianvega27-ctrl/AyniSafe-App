/**
 * Informe de sede (spec `consultas/informes-sede`, design.md D3): arma la estructura del documento a partir
 * de los datos reunidos por los puertos. Las exclusiones se aplican aqui, no en la plantilla:
 * - solo incidentes en que participa la sede y cuyo cierre efectivo cae en el periodo;
 * - descartados con datos minimos, sin descripcion, punto, contacto ni motivo;
 * - sin fotografias (solo «N fotografías no incluidas»), sin evaluacion rapida ni aclaraciones sanitarias:
 *   de SAMU solo la participacion y la cantidad de heridos;
 * - sin codigo de consulta del invitado;
 * - historial solo con las actuaciones de la institucion de la sede; las de otras instituciones, sin motivo.
 */
import {
  duracionLegible,
  fechaLimaLegible,
  instanteLima,
  LEYENDA_DATOS_PERSONALES,
  mesLegible,
  type BloquePdf,
  type DocumentoPdf,
} from './documento-pdf';

const DIA_MS = 24 * 60 * 60 * 1000;
const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;

export type TipoPeriodo = 'mensual' | 'quincenal';

/** Periodo en fechas de Lima (AAAA-MM-DD, `hasta` inclusive) y sus instantes [inicio, fin). */
export interface PeriodoInforme {
  readonly tipo: TipoPeriodo;
  readonly desde: string;
  readonly hasta: string;
  readonly inicio: Date;
  readonly fin: Date;
}

const inicioDia = (fecha: string) => new Date(new Date(`${fecha}T00:00:00.000Z`).getTime() + DESFASE_LIMA_MS);
const fechaDe = (instante: Date) => new Date(instante.getTime() - DESFASE_LIMA_MS).toISOString().slice(0, 10);
const ultimoDia = (anio: number, mes: number) => new Date(Date.UTC(anio, mes, 0)).getUTCDate();

/** Mes calendario de Lima a partir de AAAA-MM o AAAA-MM-01. */
export function periodoMensual(mes: string): PeriodoInforme {
  const [a, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
  const desde = `${mes.slice(0, 7)}-01`;
  const hasta = `${mes.slice(0, 7)}-${String(ultimoDia(a, m)).padStart(2, '0')}`;
  return { tipo: 'mensual', desde, hasta, inicio: inicioDia(desde), fin: new Date(inicioDia(hasta).getTime() + DIA_MS) };
}

/** Quincena 1 (dias 1–15) o 2 (16–fin) de un mes de Lima. */
export function periodoQuincenal(mes: string, quincena: 1 | 2): PeriodoInforme {
  const [a, m] = [Number(mes.slice(0, 4)), Number(mes.slice(5, 7))];
  const base = mes.slice(0, 7);
  const desde = quincena === 1 ? `${base}-01` : `${base}-16`;
  const hasta = quincena === 1 ? `${base}-15` : `${base}-${String(ultimoDia(a, m)).padStart(2, '0')}`;
  return { tipo: 'quincenal', desde, hasta, inicio: inicioDia(desde), fin: new Date(inicioDia(hasta).getTime() + DIA_MS) };
}

/** Meses de Lima ya terminados en `ahora`, del mas reciente al mas antiguo (AAAA-MM-01). */
export function mesesCerrados(ahora: Date, cuantos: number): string[] {
  const hoy = fechaDe(ahora);
  let a = Number(hoy.slice(0, 4));
  let m = Number(hoy.slice(5, 7));
  const r: string[] = [];
  for (let i = 0; i < cuantos; i++) {
    m -= 1;
    if (m === 0) {
      m = 12;
      a -= 1;
    }
    r.push(`${a}-${String(m).padStart(2, '0')}-01`);
  }
  return r;
}

export const cerradoEnPeriodo = (cierre: Date | null, p: PeriodoInforme): boolean =>
  cierre !== null && cierre.getTime() >= p.inicio.getTime() && cierre.getTime() < p.fin.getTime();

export interface EntradaHistorialInforme {
  readonly accion: string;
  readonly institucion: string;
  readonly actorTipo: 'operador' | 'administrador' | 'sistema';
  readonly valorNuevo: string | null;
  readonly motivo: string | null;
  readonly creadoEn: Date;
}

export interface IncidenteInforme {
  readonly id: string;
  readonly referencia: string;
  /** Duplicado vinculado: id del principal. */
  readonly principalId: string | null;
  /** Sedes con participacion vigente; el informe descarta lo que no incluya a la sede (defensa en profundidad). */
  readonly sedes: readonly string[];
  readonly categoria: string;
  /** Nombre de la categoria original si se corrigio; null si no cambio. */
  readonly categoriaOriginal: string | null;
  readonly distrito: string | null;
  readonly punto: { readonly latitud: number; readonly longitud: number } | null;
  readonly registradoEn: Date;
  readonly primeraAsignacion: Date | null;
  /** Cierre efectivo (del principal si es duplicado); null si sigue abierto. */
  readonly cierre: Date | null;
  readonly estado: string;
  readonly resultado: 'ATENDIDO' | 'DESCARTADO' | null;
  readonly prioridad: string;
  readonly informante: { readonly modalidad: 'invitado' | 'cuenta'; readonly telefono: string | null; readonly nombre: string | null };
  readonly descripcion: string | null;
  readonly resumenCiudadano: string | null;
  readonly historial: readonly EntradaHistorialInforme[];
  readonly samu: { readonly participo: boolean; readonly cantidadHeridos: number | 'no_se' | null };
  readonly fotografias: number;
}

export interface DatosInformeSede {
  readonly sede: { readonly id: string; readonly nombre: string; readonly institucion: string };
  readonly periodo: PeriodoInforme;
  readonly generadoEn: Date;
  readonly origen: 'automatico' | 'operador';
  /** Incidentes de la sede (cerrados y abiertos); la funcion decide que entra y como. */
  readonly incidentes: readonly IncidenteInforme[];
  /** Nombres legibles de las instituciones. */
  readonly instituciones: ReadonlyMap<string, string>;
}

const PRIORIDADES: Record<string, string> = { SIN_EVALUAR: 'Sin evaluar', NORMAL: 'Normal', ALTA: 'Alta', URGENTE: 'Urgente' };
const ESTADOS: Record<string, string> = { REGISTRADO: 'Registrado', EN_REVISION: 'En revisión', EN_ATENCION: 'En atención', CERRADO: 'Cerrado' };
const ACCIONES: Record<string, string> = {
  asumir: 'Asumió el caso', transicion: 'Cambio de estado', verificacion: 'Verificación', liberar: 'Liberó el caso',
  reasignar: 'Reasignación', vincular: 'Vinculó como duplicado', prioridad: 'Cambio de prioridad', publicar: 'Publicación',
  retirar: 'Retiro de la publicación', reservar: 'Reserva de la publicación', categoria: 'Corrección de categoría',
  restituir: 'Restitución al panel', retirar_restitucion: 'Retiro de la restitución',
};

const fecha = (d: Date | null) => (d ? instanteLima(d) : 'Sin dato');
const heridos = (s: IncidenteInforme['samu']) => {
  if (!s.participo) return 'No participó';
  const n = s.cantidadHeridos;
  return `Participó · heridos: ${n === null ? 'sin dato' : n === 'no_se' ? 'no se sabe' : String(n)}`;
};
const fotos = (n: number) => (n === 1 ? '1 fotografía no incluida' : `${n} fotografías no incluidas`);

/** Historial operativo visto por la sede: sus actuaciones completas; las demas, sin motivo ni valores. */
function historial(h: readonly EntradaHistorialInforme[], institucion: string, nombres: ReadonlyMap<string, string>): BloquePdf {
  const filas = [...h]
    .sort((a, b) => a.creadoEn.getTime() - b.creadoEn.getTime())
    .map((e) => {
      const propia = e.institucion === institucion;
      return [
        instanteLima(e.creadoEn),
        nombres.get(e.institucion) ?? e.institucion,
        ACCIONES[e.accion] ?? e.accion,
        propia && e.motivo ? e.motivo : propia ? '' : 'Actuación de otra institución',
      ];
    });
  return filas.length
    ? { tipo: 'tabla', encabezados: ['Instante', 'Institución', 'Actuación', 'Motivo'], filas }
    : { tipo: 'parrafo', texto: 'Sin actuaciones registradas.', suave: true };
}

function atendido(i: IncidenteInforme, duplicados: readonly IncidenteInforme[], d: DatosInformeSede): BloquePdf[] {
  const contacto = i.informante.telefono
    ? `${i.informante.telefono}${i.informante.nombre ? ` · ${i.informante.nombre}` : ''}`
    : `No compartió teléfono${i.informante.nombre ? ` · ${i.informante.nombre}` : ''}`;
  const pares: [string, string][] = [
    ['Resultado', 'Atendido'],
    ['Categoría', i.categoriaOriginal ? `${i.categoria} (original: ${i.categoriaOriginal})` : i.categoria],
    ['Distrito', i.distrito ?? 'Sin distrito resuelto'],
    ['Punto exacto', i.punto ? `${i.punto.latitud.toFixed(6)}, ${i.punto.longitud.toFixed(6)}` : 'Sin dato'],
    ['Registro', fecha(i.registradoEn)],
    ['Primera asignación', fecha(i.primeraAsignacion)],
    ['Cierre', fecha(i.cierre)],
    ['Prioridad', PRIORIDADES[i.prioridad] ?? i.prioridad],
    ['Informante', i.informante.modalidad === 'cuenta' ? 'Con cuenta' : 'Invitado'],
    ['Contacto', contacto],
    ['SAMU', heridos(i.samu)],
    ['Fotografías', i.fotografias ? fotos(i.fotografias) : 'Sin fotografías'],
  ];
  return [
    { tipo: 'subtitulo', texto: i.referencia },
    { tipo: 'pares', pares },
    { tipo: 'parrafo', texto: `Descripción: ${i.descripcion ?? 'Eliminada por el plazo de conservación.'}` },
    { tipo: 'parrafo', texto: `Resumen para el ciudadano: ${i.resumenCiudadano ?? 'Sin resumen.'}` },
    historial(i.historial, d.sede.institucion, d.instituciones),
    ...(duplicados.length
      ? [{ tipo: 'parrafo' as const, texto: `Duplicados vinculados: ${duplicados.map((x) => `${x.referencia} (registro ${fecha(x.registradoEn)})`).join(' · ')}` }]
      : []),
    { tipo: 'separador' },
  ];
}

/** Descartado: solo referencia, categoria, distrito, fechas y resultado (D8). */
const filaDescartado = (i: IncidenteInforme, duplicados: readonly IncidenteInforme[]) => [
  duplicados.length ? `${i.referencia} (+${duplicados.length} duplicado${duplicados.length === 1 ? '' : 's'})` : i.referencia,
  i.categoria,
  i.distrito ?? 'Sin distrito resuelto',
  fechaLimaLegible(i.registradoEn),
  i.cierre ? fechaLimaLegible(i.cierre) : 'Sin dato',
  'Descartado',
];

/**
 * Incidentes como maximo por parte del informe (tarea 5.6, docs/validacion/informes-sede.md: 2 000 incidentes
 * dieron unos 375 kB, 2 s y 75 MB de heap). Cuentan los casos atendidos, los descartados y los que siguen
 * abiertos; los duplicados vinculados van con su principal y no suman.
 */
export const INCIDENTES_POR_PARTE = 2000;

/** Una parte del informe: su documento y los casos cerrados que detalla. */
export interface ParteInformeSede {
  readonly documento: DocumentoPdf;
  readonly casos: number;
}

/** Estructura completa del informe de una sede y periodo (una sola parte o el limite no alcanzado). */
export function documentoInformeSede(d: DatosInformeSede): DocumentoPdf {
  return partesInformeSede(d, Number.MAX_SAFE_INTEGER)[0]!.documento;
}

/**
 * El informe dividido en partes de `limite` incidentes como maximo, en el orden atendidos, descartados y
 * siguen abiertos. Con una sola parte el documento es el de siempre. Con varias, cada parte repite los datos
 * del periodo y los totales, se rotula «parte k de n» y solo trae las secciones con incidentes en ella; una
 * seccion que continua de la parte anterior se rotula «(continuación)» y las secciones vacias van en la primera.
 */
export function partesInformeSede(d: DatosInformeSede, limite: number = INCIDENTES_POR_PARTE): readonly ParteInformeSede[] {
  const p = d.periodo;
  const parcial = p.fin.getTime() > d.generadoEn.getTime();
  const propios = d.incidentes.filter((i) => i.sedes.includes(d.sede.id));
  const cerrados = propios.filter((i) => i.estado === 'CERRADO' && cerradoEnPeriodo(i.cierre, p));
  const ids = new Set(cerrados.map((i) => i.id));
  const duplicadosDe = (id: string) => cerrados.filter((x) => x.principalId === id);
  // Un duplicado va debajo de su principal; si el principal no es de la sede, figura como caso propio.
  const casos = cerrados
    .filter((i) => !i.principalId || !ids.has(i.principalId))
    .sort((a, b) => (a.cierre?.getTime() ?? 0) - (b.cierre?.getTime() ?? 0) || a.referencia.localeCompare(b.referencia));
  const atendidos = casos.filter((i) => i.resultado === 'ATENDIDO');
  const descartados = casos.filter((i) => i.resultado === 'DESCARTADO');
  const finPeriodo = parcial ? d.generadoEn : p.fin;
  const abiertos = propios
    .filter((i) => !i.principalId && i.registradoEn.getTime() < finPeriodo.getTime() && !(i.cierre && i.cierre.getTime() < finPeriodo.getTime()))
    .sort((a, b) => a.registradoEn.getTime() - b.registradoEn.getTime());

  const nombrePeriodo = p.tipo === 'mensual' ? mesLegible(p.desde) : `del ${fechaLimaLegible(p.inicio)} al ${fechaLimaLegible(new Date(p.fin.getTime() - 1))}`;
  const institucion = d.instituciones.get(d.sede.institucion) ?? d.sede.institucion;
  const titulo = p.tipo === 'mensual' ? `Informe mensual · ${nombrePeriodo}` : `Informe quincenal · ${nombrePeriodo}${parcial ? ' (parcial)' : ''}`;

  const tope = Math.max(1, limite);
  const total = atendidos.length + descartados.length + abiertos.length;
  const n = Math.max(1, Math.ceil(total / tope));
  // Tramo [desde, hasta) de una seccion que cae en la parte k (posiciones dentro de la secuencia completa).
  const tramo = <T>(lista: readonly T[], inicio: number, k: number): readonly T[] =>
    lista.slice(Math.max(0, k * tope - inicio), Math.max(0, (k + 1) * tope - inicio));
  const secciones = (k: number): BloquePdf[] => {
    const at = tramo(atendidos, 0, k);
    const de = tramo(descartados, atendidos.length, k);
    const ab = tramo(abiertos, atendidos.length + descartados.length, k);
    const sigue = (lista: readonly unknown[], inicio: number) => k * tope > inicio && lista.length > 0;
    const rotulo = (texto: string, continua: boolean): BloquePdf => ({ tipo: 'titulo', texto: continua ? `${texto} (continuación)` : texto });
    // Con varias partes, una seccion sin incidentes en ninguna parte se anuncia solo en la primera.
    const vacia = (lista: readonly unknown[]) => lista.length === 0 && (n === 1 || k === 0);
    const b: BloquePdf[] = [];
    if (at.length || vacia(atendidos)) {
      b.push(rotulo('Atendidos', sigue(at, 0)));
      b.push(...(at.length ? at.flatMap((i) => atendido(i, duplicadosDe(i.id), d)) : [{ tipo: 'parrafo' as const, texto: 'Sin incidentes atendidos en el periodo.', suave: true }]));
    }
    if (de.length || vacia(descartados)) {
      b.push(rotulo('Descartados', sigue(de, atendidos.length)));
      b.push(
        de.length
          ? { tipo: 'tabla', encabezados: ['Referencia', 'Categoría', 'Distrito', 'Registro', 'Cierre', 'Resultado'], filas: de.map((i) => filaDescartado(i, duplicadosDe(i.id))) }
          : { tipo: 'parrafo', texto: 'Sin incidentes descartados en el periodo.', suave: true },
      );
    }
    if (ab.length || vacia(abiertos)) {
      b.push(rotulo('Siguen abiertos', sigue(ab, atendidos.length + descartados.length)));
      b.push(
        ab.length
          ? {
              tipo: 'tabla',
              encabezados: ['Referencia', 'Categoría', 'Estado', 'Antigüedad'],
              filas: ab.map((i) => [
                i.referencia,
                i.categoria,
                i.estado === 'CERRADO' ? 'Cerrado después del periodo' : (ESTADOS[i.estado] ?? i.estado),
                duracionLegible(Math.round((finPeriodo.getTime() - i.registradoEn.getTime()) / 6_000) / 10),
              ]),
            }
          : { tipo: 'parrafo', texto: 'Ningún incidente seguía abierto al terminar el periodo.', suave: true },
      );
    }
    return b;
  };

  return Array.from({ length: n }, (_, k) => {
    const deParte = n > 1 ? ` · parte ${k + 1} de ${n}` : '';
    const documento: DocumentoPdf = {
      titulo: `${titulo}${deParte}`,
      encabezado: `AyniSafe · ${d.sede.nombre} (${institucion}) · ${nombrePeriodo}${parcial ? ' · parcial' : ''}${deParte}`,
      leyenda: LEYENDA_DATOS_PERSONALES,
      bloques: [
        {
          tipo: 'pares',
          pares: [
            ['Sede', d.sede.nombre],
            ['Institución', institucion],
            ['Periodo', `${fechaLimaLegible(p.inicio)} a ${fechaLimaLegible(new Date(p.fin.getTime() - 1))}${parcial ? ` (parcial, hasta ${instanteLima(d.generadoEn)})` : ''}`],
            ['Generado', instanteLima(d.generadoEn)],
            ['Origen', d.origen === 'automatico' ? 'Automático' : 'Generado por un operador'],
            ['Cerrados en el periodo', `${atendidos.length} atendidos · ${descartados.length} descartados`],
            ...(n > 1
              ? [['Parte', `${k + 1} de ${n} · hasta ${tope.toLocaleString('es-PE')} incidentes por parte`] as [string, string]]
              : []),
          ],
        },
        {
          tipo: 'parrafo',
          texto: 'Solo contiene los datos que se conservaban al generarlo. No incluye fotografías, la evaluación rápida ni las aclaraciones sanitarias, ni los motivos de otras instituciones.',
          suave: true,
        },
        ...secciones(k),
      ],
    };
    return { documento, casos: tramo(atendidos, 0, k).length + tramo(descartados, atendidos.length, k).length };
  });
}

/** Cantidad de casos detallados (atendidos y descartados, sin duplicados) para el registro del informe. */
export function casosDelInforme(d: DatosInformeSede): number {
  const propios = d.incidentes.filter((i) => i.sedes.includes(d.sede.id) && i.estado === 'CERRADO' && cerradoEnPeriodo(i.cierre, d.periodo));
  const ids = new Set(propios.map((i) => i.id));
  return propios.filter((i) => !i.principalId || !ids.has(i.principalId)).length;
}
