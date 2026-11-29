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
