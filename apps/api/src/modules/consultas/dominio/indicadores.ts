/**
 * Indicadores agregados (RF21, RF27; documento 11 §9; spec `consultas/indicadores`). Regla de
 * ocultacion: toda cifra entre 1 y 4 se oculta; el cero se muestra. Si en una dimension queda un unico
 * grupo oculto y el total es visible, tambien se oculta el visible de menor valor para que el oculto
 * no se deduzca restando del total.
 */

export const UMBRAL_INDICADORES = 5;
export const PERIODOS_INDICADORES = [7, 30, 90] as const;
export type PeriodoIndicadores = (typeof PERIODOS_INDICADORES)[number];

export type Celda = { readonly valor: number } | { readonly oculto: true };
export type Grupo = { readonly id: string; readonly nombre: string } & Celda;

export interface GrupoCrudo {
  readonly id: string;
  readonly nombre: string;
  readonly conteo: number;
}

export const DIAS_SEMANA: readonly { readonly id: string; readonly nombre: string }[] = [
  { id: '1', nombre: 'Lunes' },
  { id: '2', nombre: 'Martes' },
  { id: '3', nombre: 'Miércoles' },
  { id: '4', nombre: 'Jueves' },
  { id: '5', nombre: 'Viernes' },
  { id: '6', nombre: 'Sábado' },
  { id: '7', nombre: 'Domingo' },
];

export const FRANJAS: readonly { readonly id: string; readonly nombre: string }[] = [
  { id: '0', nombre: '00:00–06:00' },
  { id: '1', nombre: '06:00–12:00' },
  { id: '2', nombre: '12:00–18:00' },
  { id: '3', nombre: '18:00–24:00' },
];

export const SIN_DISTRITO = { id: 'sin-distrito', nombre: 'Sin distrito resuelto' } as const;

export function celda(conteo: number): Celda {
  return conteo > 0 && conteo < UMBRAL_INDICADORES ? { oculto: true } : { valor: conteo };
}

export const esOculta = (c: Celda): c is { readonly oculto: true } => 'oculto' in c;

/**
 * Aplica el umbral y la supresion secundaria a una dimension ya ordenada para presentar. Los grupos
 * con conteo cero no se listan.
 */
export function ocultarDimension(grupos: readonly GrupoCrudo[], totalVisible: boolean): Grupo[] {
  const conDatos = grupos.filter((g) => g.conteo > 0);
  const ocultos = new Set(conDatos.filter((g) => g.conteo < UMBRAL_INDICADORES).map((g) => g.id));
  if (totalVisible && ocultos.size === 1) {
    let menor: GrupoCrudo | undefined;
    for (const g of conDatos) if (!ocultos.has(g.id) && (!menor || g.conteo < menor.conteo)) menor = g;
    if (menor) ocultos.add(menor.id);
  }
  return conDatos.map((g) => (ocultos.has(g.id) ? { id: g.id, nombre: g.nombre, oculto: true } : { id: g.id, nombre: g.nombre, valor: g.conteo }));
}

/** Distrito y categoria: valor descendente y luego nombre; «Sin distrito resuelto» al final. */
export function ordenarPorValor(grupos: readonly GrupoCrudo[]): GrupoCrudo[] {
  return [...grupos].sort((a, b) => {
    if (a.id === SIN_DISTRITO.id) return 1;
    if (b.id === SIN_DISTRITO.id) return -1;
    return b.conteo - a.conteo || a.nombre.localeCompare(b.nombre, 'es');
  });
}

/** Dia y franja en su orden natural, con el nombre legible. */
export function ordenFijo(catalogo: readonly { readonly id: string; readonly nombre: string }[], conteos: ReadonlyMap<string, number>): GrupoCrudo[] {
  return catalogo.map((c) => ({ id: c.id, nombre: c.nombre, conteo: conteos.get(c.id) ?? 0 }));
}

/** Promedio en minutos con un decimal; null si hay menos de cinco incidentes asignados. */
export function minutosHastaAsignacion(asignados: number, promedioMinutos: number | null): number | null {
  if (asignados < UMBRAL_INDICADORES || promedioMinutos === null) return null;
  return Math.round(promedioMinutos * 10) / 10;
}

// ---------------------------------------------------------------------------------------------------
// Segunda version (cambio panel-admin-reportes-periodo; spec `consultas/indicadores`): rango libre,
// filtros, metricas ampliadas y umbral solo para el operador.

/** Lima no tiene horario de verano: UTC-5 todo el año. */
export const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;
export const RANGO_MAXIMO_DIAS = 366;
/** Con rangos mas largos la serie agrupa por semana. */
export const DIAS_SERIE_DIARIA = 90;
export const DIAS_ABIERTO_PROLONGADO = 90;

export const PRIORIDADES: readonly { readonly id: string; readonly nombre: string }[] = [
  { id: 'URGENTE', nombre: 'Urgente' },
  { id: 'ALTA', nombre: 'Alta' },
  { id: 'NORMAL', nombre: 'Normal' },
  { id: 'SIN_EVALUAR', nombre: 'Sin evaluar' },
];

export const INSTITUCIONES: readonly { readonly id: string; readonly nombre: string }[] = [
  { id: 'pnp', nombre: 'PNP' },
  { id: 'bomberos', nombre: 'Bomberos' },
  { id: 'samu', nombre: 'SAMU' },
  { id: 'serenazgo', nombre: 'Serenazgo' },
];
export const SIN_PRINCIPAL = { id: 'sin-principal', nombre: 'Sin institución principal' } as const;

export const ESTADOS_INCIDENTE = ['REGISTRADO', 'EN_REVISION', 'EN_ATENCION', 'CERRADO'] as const;
export const RESULTADOS_CIERRE = ['ATENDIDO', 'DESCARTADO'] as const;

/** Cifra sin umbral (administrador): su lista de incidentes ya expone esos metadatos. */
export function cifra(conteo: number, conUmbral: boolean): Celda {
  return conUmbral ? celda(conteo) : { valor: conteo };
}

/** Dimension sin umbral: los grupos en cero no se listan, como con umbral. */
export function dimensionCompleta(grupos: readonly GrupoCrudo[]): Grupo[] {
  return grupos.filter((g) => g.conteo > 0).map((g) => ({ id: g.id, nombre: g.nombre, valor: g.conteo }));
}

/** Promedio o mediana en minutos con un decimal; null con menos de cinco casos. */
export function minutosConMinimo(casos: number, minutos: number | null): number | null {
  if (casos < UMBRAL_INDICADORES || minutos === null) return null;
  return Math.round(minutos * 10) / 10;
}

/** Fecha AAAA-MM-DD de Lima de un instante. */
export function fechaLima(instante: Date): string {
  return new Date(instante.getTime() - DESFASE_LIMA_MS).toISOString().slice(0, 10);
}

/** Instante en que empieza en Lima la fecha AAAA-MM-DD (00:00 de Lima = 05:00 UTC). */
export function inicioDiaLima(fecha: string): Date {
  return new Date(Date.parse(`${fecha}T00:00:00.000Z`) + DESFASE_LIMA_MS);
}

/** Valida AAAA-MM-DD como fecha de calendario real. */
export function esFechaValida(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(`${v}T00:00:00.000Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v;
}

/** Dias de calendario entre dos fechas AAAA-MM-DD, ambas inclusive. */
export function diasInclusivos(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA_MS) + 1;
}

/** Lunes de la semana ISO de una fecha AAAA-MM-DD. */
function lunesDe(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00.000Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - dow * DIA_MS).toISOString().slice(0, 10);
}

const NOMBRE_FECHA = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}`;

/**
 * Serie completa del rango, con los dias o semanas sin incidentes en cero: el cero es un dato. `desde` y
 * `hasta` son instantes; los grupos son fechas de Lima.
 */
export function serieCompleta(unidad: 'dia' | 'semana', desde: Date, hasta: Date, conteos: ReadonlyMap<string, number>): GrupoCrudo[] {
  const fin = fechaLima(hasta);
  let actual = unidad === 'semana' ? lunesDe(fechaLima(desde)) : fechaLima(desde);
  const grupos: GrupoCrudo[] = [];
  while (actual <= fin && grupos.length < 400) {
    grupos.push({ id: actual, nombre: unidad === 'semana' ? `Semana del ${NOMBRE_FECHA(actual)}` : NOMBRE_FECHA(actual), conteo: conteos.get(actual) ?? 0 });
    actual = new Date(Date.parse(`${actual}T00:00:00Z`) + (unidad === 'semana' ? 7 : 1) * DIA_MS).toISOString().slice(0, 10);
  }
  return grupos;
}

/**
 * Serie con umbral (operador): los ceros se conservan; las cifras de 1 a 4 se ocultan y, si queda una
 * sola oculta con el total visible, tambien la visible menor, como en las demas dimensiones.
 */
export function ocultarSerie(grupos: readonly GrupoCrudo[], totalVisible: boolean): Grupo[] {
  const conDatos = ocultarDimension(grupos, totalVisible);
  const porId = new Map(conDatos.map((g) => [g.id, g]));
  return grupos.map((g) => porId.get(g.id) ?? { id: g.id, nombre: g.nombre, valor: 0 });
}
