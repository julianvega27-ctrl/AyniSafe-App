/** Fecha local (yyyy-mm-dd, hora de Peru) a instante ISO: inicio del dia, o inicio del dia siguiente para «hasta». */
export function instante(diaLocal: string, finDelDia: boolean): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(diaLocal)) return undefined;
  const t = new Date(`${diaLocal}T00:00:00-05:00`);
  if (finDelDia) t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString();
}

const DIA_LIMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' });
const DIA_LARGO = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const HORA = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit' });

/** Dia calendario (yyyy-mm-dd) de un instante en hora de Peru. */
export const diaDe = (iso: string): string => DIA_LIMA.format(new Date(iso));
export const horaDe = (iso: string): string => HORA.format(new Date(iso));
export const diaLegible = (dia: string): string => DIA_LARGO.format(new Date(`${dia}T12:00:00-05:00`));

const DIA_CORTO = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short' });
const ANIO = new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', year: 'numeric' });

/**
 * Periodo consultado en corto («1 dic. – 7 dic. 2026») a partir del periodo que devuelve la API. «Hasta» es el
 * instante final exclusivo: se muestra el dia anterior a ese instante.
 */
export function periodoLegible(desde: string, hasta: string): string {
  const fin = new Date(new Date(hasta).getTime() - 1);
  return `${DIA_CORTO.format(new Date(desde))} – ${DIA_CORTO.format(fin)} ${ANIO.format(fin)}`;
}

/** Atajos de periodo: «Desde» y «Hasta» (dias de Peru, ambos inclusivos). El maximo de 31 dias se respeta. */
export const ATAJOS = [
  { id: '24h', etiqueta: 'Últimas 24 horas', dias: 1 },
  { id: '7d', etiqueta: 'Últimos 7 días', dias: 7 },
  { id: '31d', etiqueta: 'Últimos 31 días', dias: 31 },
] as const;

export function periodoDeAtajo(dias: number, ahora: Date = new Date()): { desde: string; hasta: string } {
  const hasta = diaDe(ahora.toISOString());
  const inicio = new Date(`${hasta}T12:00:00-05:00`);
  inicio.setUTCDate(inicio.getUTCDate() - (dias === 1 ? 1 : dias - 1));
  return { desde: diaDe(inicio.toISOString()), hasta };
}

/** Agrupa por dia (orden recibido, del mas reciente al mas antiguo) usando la zona horaria de Peru. */
export function agruparPorDia<T extends { readonly instante: string }>(entradas: readonly T[]): { dia: string; entradas: T[] }[] {
  const grupos: { dia: string; entradas: T[] }[] = [];
  for (const e of entradas) {
    const dia = diaDe(e.instante);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.dia === dia) ultimo.entradas.push(e);
    else grupos.push({ dia, entradas: [e] });
  }
  return grupos;
}

export interface Grupo<T> {
  readonly id: string;
  readonly titulo: string;
  readonly entradas: readonly T[];
}

/**
 * Clasifica las entradas de la pagina. Por dia se conserva el orden recibido (mas reciente primero); por
 * cualquier otra clave los grupos van en orden alfabetico y cada uno conserva el orden recibido.
 */
export function clasificar<T extends { readonly instante: string }>(
  entradas: readonly T[],
  porDia: boolean,
  claveDe: (e: T) => string,
): Grupo<T>[] {
  if (porDia) return agruparPorDia(entradas).map((g) => ({ id: g.dia, titulo: diaLegible(g.dia), entradas: g.entradas }));
  const mapa = new Map<string, T[]>();
  for (const e of entradas) {
    const k = claveDe(e);
    mapa.set(k, [...(mapa.get(k) ?? []), e]);
  }
  return [...mapa.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([k, es]) => ({ id: k, titulo: k, entradas: es }));
}
