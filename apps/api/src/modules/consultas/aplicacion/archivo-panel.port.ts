/**
 * Archivo derivado del panel del operador (spec `consultas/archivo-panel`, design.md D1). Un incidente
 * cerrado queda archivado para una sede cuando existe el informe mensual de esa sede del mes de su cierre
 * efectivo (hora de Lima), salvo restitucion vigente. No cambia el estado del incidente ni su conservacion.
 */

const DESFASE_LIMA_MS = 5 * 60 * 60 * 1000;

export interface EstadoArchivoSede {
  /** Meses con informe de la sede, como AAAA-MM-01. */
  readonly meses: readonly string[];
  /** Restituciones vigentes: incidente -> fin de la restitucion. */
  readonly restituciones: ReadonlyMap<string, Date>;
  /** Solo en `deTodas`: incidente -> identificador de su restitucion vigente (para retirarla). */
  readonly restitucionIds?: ReadonlyMap<string, string>;
}

/** Puerto de Consultas: sus propias tablas `informes_sede` y `restituciones_panel`. */
export interface ArchivoPanelPort {
  deSede(sedeId: string, ahora: Date): Promise<EstadoArchivoSede>;
  /** Todas las sedes con algun informe o restitucion vigente (lista del administrador). */
  deTodas(ahora: Date): Promise<ReadonlyMap<string, EstadoArchivoSede>>;
}

export const SIN_ARCHIVO: EstadoArchivoSede = { meses: [], restituciones: new Map() };

/** Primer dia del mes en hora de Lima, AAAA-MM-01. */
export function mesLima(instante: Date): string {
  return `${new Date(instante.getTime() - DESFASE_LIMA_MS).toISOString().slice(0, 7)}-01`;
}

/** Filtro que Operaciones aplica en su consulta (bandeja, mapa y recientes). */
export function filtroArchivo(e: EstadoArchivoSede): { readonly meses: readonly string[]; readonly restituidos: readonly string[] } {
  return { meses: e.meses, restituidos: [...e.restituciones.keys()] };
}

/** Misma regla que el filtro SQL, para las consultas directas por identificador. */
export function estaArchivado(e: EstadoArchivoSede, incidenteId: string, cierreEfectivo: Date | null | undefined): boolean {
  if (!cierreEfectivo || e.restituciones.has(incidenteId)) return false;
  return e.meses.includes(mesLima(cierreEfectivo));
}
