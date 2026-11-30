/**
 * Matriz de destinatarios del documento 09 §4 (P4.2). Reglas puras y versionadas: cada enrutamiento
 * guarda la version aplicada. Solo PNP, Bomberos, SAMU y Serenazgo. El apoyo local opcional de
 * Serenazgo («si esta habilitado») no se activa en la version 1 porque no existe su configuracion.
 */

export const INSTITUCIONES_DESTINO = ['pnp', 'bomberos', 'samu', 'serenazgo'] as const;
export type InstitucionDestino = (typeof INSTITUCIONES_DESTINO)[number];

export const PAPELES = ['principal', 'simultanea', 'condicionada'] as const;
export type Papel = (typeof PAPELES)[number];

/** Respuesta ciudadana a heridos o atencion medica; null si no se pregunto o no se respondio. */
export type RespuestaMedica = 'si' | 'no' | 'no_se' | null;

export const VERSION_MATRIZ = 'matriz-09-v1';

export interface Destinatario {
  readonly institucion: InstitucionDestino;
  readonly papel: Papel;
}

export interface ResolucionDestinatarios {
  readonly version: string;
  /** Una entrada por institucion, principal primero. */
  readonly destinatarios: readonly Destinatario[];
  /** Una respuesta desconocida exige revision; nunca equivale a «no». */
  readonly revisionMedicaPendiente: boolean;
}

export class CategoriaSinReglaError extends Error {
  constructor(categoriaId: string) {
    super(`Categoria sin regla de enrutamiento: ${categoriaId.slice(0, 60)}`);
    this.name = 'CategoriaSinReglaError';
  }
}

interface ReglaCategoria {
  readonly principal: InstitucionDestino;
  readonly simultaneas?: readonly InstitucionDestino[];
  /** SAMU condicionado por heridos `si` (agresion, pelea, violencia). */
  readonly samuSiHeridos?: boolean;
  /** Regla especial de accidentes (RF57). */
  readonly accidente?: boolean;
}

const MATRIZ_V1: Readonly<Record<string, ReglaCategoria>> = {
  'accidente-transito': { principal: 'pnp', accidente: true },
  acoso: { principal: 'pnp' },
  'actividad-sospechosa': { principal: 'pnp', simultaneas: ['serenazgo'] },
  agresion: { principal: 'pnp', samuSiHeridos: true },
  asalto: { principal: 'pnp' },
  'danos-sismo': { principal: 'bomberos' },
  deslizamiento: { principal: 'bomberos' },
  'emergencia-medica': { principal: 'samu' },
  incendio: { principal: 'bomberos' },
  inundacion: { principal: 'bomberos' },
  'otra-emergencia': { principal: 'serenazgo' },
  'otro-incidente-seguridad': { principal: 'pnp' },
  pelea: { principal: 'pnp', samuSiHeridos: true },
  robo: { principal: 'pnp' },
  vandalismo: { principal: 'pnp', simultaneas: ['serenazgo'] },
  violencia: { principal: 'pnp', samuSiHeridos: true },
};

export const CATEGORIAS_CON_REGLA: readonly string[] = Object.keys(MATRIZ_V1);

/** Consolidacion 11 (RF24): una regla de la matriz vigente, para consultarla sin editarla. */
export interface ReglaVisible {
  readonly categoriaId: string;
  readonly principal: InstitucionDestino;
  readonly simultaneas: readonly InstitucionDestino[];
  /** SAMU se añade condicionado a heridos «si». */
  readonly samuSiHeridos: boolean;
  /** Regla de accidentes: con heridos o atencion medica «si», SAMU pasa a principal y PNP a simultanea. */
  readonly accidente: boolean;
}

/** Las reglas de `MATRIZ_V1` como datos de solo lectura: la misma tabla que usa `resolverDestinatarios`. */
export function reglasMatriz(): readonly ReglaVisible[] {
  return Object.entries(MATRIZ_V1).map(([categoriaId, r]) => ({
    categoriaId,
    principal: r.principal,
    simultaneas: [...(r.simultaneas ?? [])],
    samuSiHeridos: r.samuSiHeridos === true,
    accidente: r.accidente === true,
  }));
}

const RANGO: Readonly<Record<Papel, number>> = { principal: 0, simultanea: 1, condicionada: 2 };

const desconocida = (r: RespuestaMedica): boolean => r === null || r === 'no_se';

/** Resuelve los destinatarios de una categoria con las respuestas medicas informadas. */
export function resolverDestinatarios(
  categoriaId: string,
  heridos: RespuestaMedica,
  atencionMedica: RespuestaMedica,
): ResolucionDestinatarios {
  const regla = Object.prototype.hasOwnProperty.call(MATRIZ_V1, categoriaId) ? MATRIZ_V1[categoriaId] : undefined;
  if (!regla) throw new CategoriaSinReglaError(categoriaId);

  const lista: Destinatario[] = [];
  let revision = false;

  if (regla.accidente) {
    if (heridos === 'si' || atencionMedica === 'si') {
      lista.push({ institucion: 'samu', papel: 'principal' }, { institucion: 'pnp', papel: 'simultanea' });
    } else {
      lista.push({ institucion: 'pnp', papel: 'principal' });
      revision = desconocida(heridos) || desconocida(atencionMedica);
    }
  } else {
    lista.push({ institucion: regla.principal, papel: 'principal' });
    for (const s of regla.simultaneas ?? []) lista.push({ institucion: s, papel: 'simultanea' });
    if (regla.samuSiHeridos) {
      if (heridos === 'si') lista.push({ institucion: 'samu', papel: 'condicionada' });
      else revision = desconocida(heridos);
    }
  }

  return { version: VERSION_MATRIZ, destinatarios: deduplicar(lista), revisionMedicaPendiente: revision };
}

/** Una entrada por institucion con su papel de mayor rango; conserva el orden por rango. */
export function deduplicar(lista: readonly Destinatario[]): Destinatario[] {
  const mejor = new Map<InstitucionDestino, Papel>();
  for (const d of lista) {
    if (!(INSTITUCIONES_DESTINO as readonly string[]).includes(d.institucion)) {
      throw new Error('Institucion destinataria no admitida');
    }
    const actual = mejor.get(d.institucion);
    if (actual === undefined || RANGO[d.papel] < RANGO[actual]) mejor.set(d.institucion, d.papel);
  }
  return [...mejor.entries()]
    .map(([institucion, papel]) => ({ institucion, papel }))
    .sort((a, b) => RANGO[a.papel] - RANGO[b.papel]);
}

// ---------------------------------------------------------------------------------------------
// Faltantes y resultado

export const RESULTADOS_ENRUTAMIENTO = ['ENRUTADO', 'ENRUTAMIENTO_PENDIENTE'] as const;
export type ResultadoEnrutamiento = (typeof RESULTADOS_ENRUTAMIENTO)[number];

export type MotivoFaltante = 'sin_distrito' | 'sin_sede_elegible';

export interface Faltante {
  readonly institucion: InstitucionDestino;
  readonly papel: Papel;
  readonly motivo: MotivoFaltante;
}

export interface SedeParticipante {
  readonly sedeId: string;
  readonly institucion: InstitucionDestino;
  readonly papel: Papel;
}

export interface PlanEnrutamiento {
  readonly resultado: ResultadoEnrutamiento;
  readonly participaciones: readonly SedeParticipante[];
  readonly faltantes: readonly Faltante[];
}

/**
 * Combina los destinatarios con las sedes elegibles encontradas. Sin distrito, toda institucion es
 * faltante `sin_distrito` y no hay participaciones. Una institucion sin sedes es faltante
 * `sin_sede_elegible`; las encontradas participan igualmente.
 */
export function planificar(
  destinatarios: readonly Destinatario[],
  distritoId: string | null,
  sedesPorInstitucion: ReadonlyMap<InstitucionDestino, readonly string[]>,
): PlanEnrutamiento {
  const participaciones: SedeParticipante[] = [];
  const faltantes: Faltante[] = [];
  for (const d of destinatarios) {
    if (distritoId === null) {
      faltantes.push({ ...d, motivo: 'sin_distrito' });
      continue;
    }
    const sedes = [...new Set(sedesPorInstitucion.get(d.institucion) ?? [])];
    if (sedes.length === 0) faltantes.push({ ...d, motivo: 'sin_sede_elegible' });
    for (const sedeId of sedes) participaciones.push({ sedeId, ...d });
  }
  return { resultado: resultadoDe(faltantes), participaciones, faltantes };
}

export function resultadoDe(faltantes: readonly Faltante[]): ResultadoEnrutamiento {
  return faltantes.length === 0 ? 'ENRUTADO' : 'ENRUTAMIENTO_PENDIENTE';
}

/** Valida y normaliza la lista de faltantes leida de la persistencia. */
export function faltantesDesdeJson(valor: unknown): Faltante[] {
  if (!Array.isArray(valor)) throw new Error('Faltantes invalidos');
  return valor.map((v: unknown) => {
    const f = v as Record<string, unknown>;
    if (
      typeof f !== 'object' || f === null ||
      !(INSTITUCIONES_DESTINO as readonly unknown[]).includes(f.institucion) ||
      !(PAPELES as readonly unknown[]).includes(f.papel) ||
      (f.motivo !== 'sin_distrito' && f.motivo !== 'sin_sede_elegible')
    ) throw new Error('Faltante invalido');
    return { institucion: f.institucion as InstitucionDestino, papel: f.papel as Papel, motivo: f.motivo };
  });
}

// ---------------------------------------------------------------------------------------------
// Actualizacion positiva de la condicion medica (P5.1, design decision 4)

export interface PlanCondicionMedica {
  /** Instituciones que aun no participan ni faltan. */
  readonly incorporar: readonly Destinatario[];
  /** Instituciones presentes que adoptan otro papel. */
  readonly cambiosPapel: readonly Destinatario[];
}

/**
 * Compara el objetivo de la matriz con las instituciones presentes (participantes o faltantes).
 * Solo actua si el objetivo requiere a SAMU: sin SAMU no se retira ni se rebaja a nadie (los
 * destinatarios sin SAMU coinciden con los del enrutamiento original). SAMU nunca baja de rango;
 * las demas instituciones adoptan el papel objetivo (PNP pasa a simultanea en un accidente).
 */
export function planificarCondicionMedica(
  presentes: ReadonlyMap<InstitucionDestino, Papel>,
  objetivo: ResolucionDestinatarios,
): PlanCondicionMedica {
  if (!objetivo.destinatarios.some((d) => d.institucion === 'samu')) return { incorporar: [], cambiosPapel: [] };
  const incorporar: Destinatario[] = [];
  const cambiosPapel: Destinatario[] = [];
  for (const d of objetivo.destinatarios) {
    const actual = presentes.get(d.institucion);
    if (actual === undefined) incorporar.push(d);
    else if (actual !== d.papel && !(d.institucion === 'samu' && RANGO[d.papel] > RANGO[actual])) cambiosPapel.push(d);
  }
  return { incorporar, cambiosPapel };
}

// ---------------------------------------------------------------------------------------------
// Correccion de categoria (consolidacion 4, RF11 y RF40, documento 09 paso 8)

export interface ParticipacionVigente {
  readonly sedeId: string;
  readonly institucion: InstitucionDestino;
  readonly papel: Papel;
  /** Las designadas son una excepcion administrativa del caso y no dependen de la elegibilidad. */
  readonly designada: boolean;
}

export interface PlanReclasificacion {
  /** Sedes elegibles que aun no participan (o cuya participacion se reactiva). */
  readonly incorporar: readonly SedeParticipante[];
  /** Instituciones que siguen participando con otro papel. */
  readonly cambiosPapel: readonly Destinatario[];
  /** Sedes que pierden la competencia. */
  readonly retirar: readonly string[];
  readonly faltantes: readonly Faltante[];
}

/**
 * Compara las participaciones vigentes con el objetivo de la matriz para la categoria corregida.
 * Por institucion objetivo: conserva las sedes elegibles y las designadas, incorpora las elegibles
 * que faltan y retira las demas; sin ninguna sede, la institucion es faltante. Las instituciones que
 * salen del objetivo pierden la competencia en todas sus sedes. Funcion pura.
 */
export function planificarReclasificacion(
  vigentes: readonly ParticipacionVigente[],
  objetivo: ResolucionDestinatarios,
  distritoId: string | null,
  elegibles: ReadonlyMap<InstitucionDestino, readonly string[]>,
): PlanReclasificacion {
  const incorporar: SedeParticipante[] = [];
  const cambiosPapel: Destinatario[] = [];
  const retirar: string[] = [];
  const faltantes: Faltante[] = [];
  const objetivas = new Set(objetivo.destinatarios.map((d) => d.institucion));
  for (const v of vigentes) if (!objetivas.has(v.institucion)) retirar.push(v.sedeId);
  for (const d of objetivo.destinatarios) {
    const sedes = new Set(distritoId === null ? [] : elegibles.get(d.institucion) ?? []);
    const actuales = vigentes.filter((v) => v.institucion === d.institucion);
    const conservadas = actuales.filter((v) => v.designada || sedes.has(v.sedeId));
    for (const v of actuales) if (!conservadas.includes(v)) retirar.push(v.sedeId);
    const presentes = new Set(actuales.map((v) => v.sedeId));
    const nuevas = [...sedes].filter((s) => !presentes.has(s)).sort();
    for (const sedeId of nuevas) incorporar.push({ sedeId, ...d });
    if (conservadas.length > 0 && conservadas.some((v) => v.papel !== d.papel)) cambiosPapel.push(d);
    if (conservadas.length === 0 && nuevas.length === 0) {
      faltantes.push({ ...d, motivo: distritoId === null ? 'sin_distrito' : 'sin_sede_elegible' });
    }
  }
  return { incorporar, cambiosPapel, retirar, faltantes };
}
