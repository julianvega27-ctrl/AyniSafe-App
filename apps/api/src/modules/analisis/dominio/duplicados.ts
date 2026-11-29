/**
 * Reglas puras de posibles duplicados (consolidacion 5, RF13, documento 11 §4). Sin tecnologia: la
 * busqueda en SQL aplica la misma regla y estas funciones la fijan en las pruebas.
 */

export const ESTADOS_SUGERENCIA = ['pendiente', 'descartada', 'confirmada', 'obsoleta'] as const;
export type EstadoSugerencia = (typeof ESTADOS_SUGERENCIA)[number];

/** Version vigente de los parametros (tabla `parametros_duplicados`). */
export interface ParametrosDuplicados {
  readonly version: string;
  readonly mismaCategoria: boolean;
  readonly distanciaM: number;
  readonly ventanaMin: number;
}

/** Instantanea minima de un incidente para comparar. */
export interface HechoComparable {
  readonly incidenteId: string;
  readonly categoriaId: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly ocurridoEn: Date;
}

export interface Coincidencia {
  readonly distanciaM: number;
  readonly diferenciaMin: number;
}

const RADIO_TIERRA_M = 6_371_000;
const MS_MINUTO = 60_000;

/** Distancia en metros entre dos puntos (haversine). La consulta SQL usa la misma formula. */
export function distanciaMetros(
  a: { readonly latitud: number; readonly longitud: number },
  b: { readonly latitud: number; readonly longitud: number },
): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitud - a.latitud);
  const dLon = rad(b.longitud - a.longitud);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLon / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Diferencia absoluta entre ocurrencias, en milisegundos. */
export function diferenciaMs(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime());
}

/**
 * Compara dos incidentes con los parametros: misma categoria, distancia y ventana inclusivas. Devuelve
 * la distancia y la diferencia (redondeadas al metro y al minuto) o null si no coinciden.
 */
export function coincide(a: HechoComparable, b: HechoComparable, p: ParametrosDuplicados): Coincidencia | null {
  if (a.incidenteId === b.incidenteId) return null;
  if (p.mismaCategoria && a.categoriaId !== b.categoriaId) return null;
  if (diferenciaMs(a.ocurridoEn, b.ocurridoEn) > p.ventanaMin * MS_MINUTO) return null;
  const distancia = distanciaMetros(a, b);
  if (distancia > p.distanciaM) return null;
  return { distanciaM: Math.round(distancia), diferenciaMin: Math.round(diferenciaMs(a.ocurridoEn, b.ocurridoEn) / MS_MINUTO) };
}

/** Caja delimitadora (grados) que contiene el circulo de `distanciaM` alrededor del punto. */
export function cajaDelimitadora(punto: { readonly latitud: number; readonly longitud: number }, distanciaM: number) {
  const dLat = (distanciaM / RADIO_TIERRA_M) * (180 / Math.PI);
  const cos = Math.max(Math.cos((punto.latitud * Math.PI) / 180), 1e-6);
  const dLon = dLat / cos;
  return {
    latMin: punto.latitud - dLat,
    latMax: punto.latitud + dLat,
    lonMin: punto.longitud - dLon,
    lonMax: punto.longitud + dLon,
  };
}

/** Par canonico: el menor identificador primero. Una sola sugerencia por par sin importar el orden. */
export function parCanonico(a: string, b: string): { readonly menor: string; readonly mayor: string } {
  if (a === b) throw new Error('Un incidente no forma par consigo mismo');
  return a < b ? { menor: a, mayor: b } : { menor: b, mayor: a };
}

/** El otro incidente del par visto desde `incidenteId`. */
export function otroDelPar(par: { readonly menor: string; readonly mayor: string }, incidenteId: string): string {
  return par.menor === incidenteId ? par.mayor : par.menor;
}

/**
 * Transiciones admitidas. Descartada y confirmada son definitivas; obsoleta puede volver a pendiente
 * si el par vuelve a cumplir (por ejemplo, tras una segunda correccion de categoria).
 */
const TRANSICIONES: Readonly<Record<EstadoSugerencia, readonly EstadoSugerencia[]>> = {
  pendiente: ['descartada', 'confirmada', 'obsoleta'],
  obsoleta: ['pendiente', 'confirmada'],
  descartada: [],
  confirmada: [],
};

export function transicionAdmitida(desde: EstadoSugerencia, hacia: EstadoSugerencia): boolean {
  return TRANSICIONES[desde].includes(hacia);
}

/** Distancia expuesta al operador: decenas de metros (design D7). */
export function distanciaExpuesta(distanciaM: number): number {
  return Math.round(distanciaM / 10) * 10;
}

export class ValidacionAnalisisError extends Error {
  constructor(readonly campos: Readonly<Record<string, string>>) {
    super('Datos de la solicitud no validos');
    this.name = 'ValidacionAnalisisError';
  }
}

/** Motivo del descarte: 10 a 500 caracteres, sin otros campos. */
export function validarDescarte(entrada: unknown): { readonly motivo: string } {
  if (typeof entrada !== 'object' || entrada === null || Array.isArray(entrada)) {
    throw new ValidacionAnalisisError({ cuerpo: 'Envía un objeto JSON.' });
  }
  const e = entrada as Record<string, unknown>;
  const extra = Object.keys(e).filter((k) => k !== 'motivo');
  if (extra.length) throw new ValidacionAnalisisError(Object.fromEntries(extra.map((k) => [k, 'Campo no admitido.'])));
  const motivo = typeof e.motivo === 'string' ? e.motivo.trim() : '';
  const n = [...motivo].length;
  if (n < 10 || n > 500) {
    throw new ValidacionAnalisisError({ motivo: 'Escribe un motivo de 10 a 500 caracteres.' });
  }
  return { motivo };
}
