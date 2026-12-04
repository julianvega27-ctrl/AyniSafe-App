import type { TipoInstitucion } from './organizacion';

/**
 * Consolidacion 12 (RF17, design.md D3 y D4): auditoria de cambios de organizacion. Reglas puras: lista
 * cerrada de acciones, campos cambiados (solo nombres, nunca valores) y filtro del historial.
 */
export const ACCIONES_ORGANIZACION = [
  'institucion_actualizada',
  'sede_creada',
  'sede_actualizada',
  'cobertura_reemplazada',
  'competencias_reemplazadas',
  'sede_habilitada',
  'sede_deshabilitada',
  'operador_agregado',
  'operador_suspendido',
  'operador_reactivado',
  'invitacion_reenviada',
  'restablecimiento_enviado',
] as const;
export type AccionOrganizacion = (typeof ACCIONES_ORGANIZACION)[number];

/** Entrada a registrar en la transaccion del cambio. */
export interface EntradaAuditoriaOrganizacion {
  readonly accion: AccionOrganizacion;
  readonly institucionId?: TipoInstitucion | null;
  readonly sedeId?: string | null;
  readonly operadorId?: string | null;
  readonly campos?: readonly string[];
  /** Solo el restablecimiento de contrasena lo lleva. */
  readonly motivo?: string;
}

/** Fila leida del historial, con los nombres resueltos por Identidad. */
export interface FilaHistorialOrganizacion {
  readonly id: string;
  readonly accion: AccionOrganizacion;
  readonly institucionId: TipoInstitucion | null;
  readonly sedeId: string | null;
  readonly sedeNombre: string | null;
  readonly operadorId: string | null;
  readonly operadorNombre: string | null;
  readonly campos: readonly string[];
  readonly actorNombre: string | null;
  readonly motivo: string | null;
  readonly creadoEn: Date;
}

export interface EntradaHistorialOrganizacion {
  readonly id: string;
  readonly accion: AccionOrganizacion;
  readonly instante: string;
  readonly campos: readonly string[];
  readonly institucion: TipoInstitucion | null;
  readonly sede: { readonly id: string; readonly nombre: string | null } | null;
  readonly operador: { readonly nombre: string | null } | null;
  readonly actorNombre: string | null;
  readonly motivo: string | null;
}

/** Nombres de los campos presentes en un cambio validado, en orden estable. Nunca sus valores. */
export function camposCambiados(cambios: object): string[] {
  return Object.keys(cambios).sort();
}

const DIA_MS = 24 * 60 * 60 * 1000;
export const PERIODO_MAXIMO_HISTORIAL_ORGANIZACION_MS = 31 * DIA_MS;
export const PERIODO_INICIAL_HISTORIAL_ORGANIZACION_MS = 7 * DIA_MS;
export const PAGINA_HISTORIAL_ORGANIZACION = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const INSTANTE = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;

export interface FiltroHistorialOrganizacion {
  readonly desde: Date;
  readonly hasta: Date;
  readonly despuesDe: { readonly creadoEn: Date; readonly id: string } | null;
  readonly limite: number;
}

/** Filtro de consulta invalido (periodo, cursor o parametros desconocidos): 422. */
export class FiltroHistorialOrganizacionInvalidoError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Filtro de historial invalido');
    this.name = 'FiltroHistorialOrganizacionInvalidoError';
  }
}

/**
 * Mismas reglas que el historial de incidentes: `desde`/`hasta` en ISO UTC, por defecto los ultimos 7 dias,
 * maximo 31; cursor `<instante>_<id>` de la ultima entrada de la pagina anterior.
 */
export function filtroHistorialOrganizacion(q: Record<string, unknown>, ahora: Date): FiltroHistorialOrganizacion {
  const campos: string[] = [];
  const fecha = (v: unknown, k: string): Date | null => {
    if (v === undefined) return null;
    const t = typeof v === 'string' && INSTANTE.test(v) ? new Date(v) : null;
    if (!t || Number.isNaN(t.getTime())) campos.push(k);
    return t;
  };
  const hasta = fecha(q.hasta, 'hasta') ?? ahora;
  const desde = fecha(q.desde, 'desde') ?? new Date(hasta.getTime() - PERIODO_INICIAL_HISTORIAL_ORGANIZACION_MS);
  if (desde.getTime() >= hasta.getTime() || hasta.getTime() - desde.getTime() > PERIODO_MAXIMO_HISTORIAL_ORGANIZACION_MS) {
    campos.push('periodo');
  }
  let despuesDe: FiltroHistorialOrganizacion['despuesDe'] = null;
  if (q.cursor !== undefined) {
    const [instante, id] = typeof q.cursor === 'string' ? q.cursor.split('_') : [];
    const t = instante && INSTANTE.test(instante) ? new Date(instante) : null;
    if (!t || Number.isNaN(t.getTime()) || !id || !UUID.test(id)) campos.push('cursor');
    else despuesDe = { creadoEn: t, id };
  }
  for (const k of Object.keys(q)) if (!['desde', 'hasta', 'cursor'].includes(k)) campos.push(k);
  if (campos.length) throw new FiltroHistorialOrganizacionInvalidoError(campos);
  return { desde, hasta, despuesDe, limite: PAGINA_HISTORIAL_ORGANIZACION };
}

/** Representacion publica: lista cerrada de campos, sin correos, telefonos, direcciones ni valores. */
export function vistaHistorialOrganizacion(f: FilaHistorialOrganizacion): EntradaHistorialOrganizacion {
  return {
    id: f.id,
    accion: f.accion,
    instante: f.creadoEn.toISOString(),
    campos: [...f.campos],
    institucion: f.institucionId,
    sede: f.sedeId ? { id: f.sedeId, nombre: f.sedeNombre } : null,
    operador: f.operadorId ? { nombre: f.operadorNombre } : null,
    actorNombre: f.actorNombre,
    motivo: f.motivo,
  };
}
