/**
 * Auditoria de informes y exportaciones (spec `consultas/informes-sede`, «Auditoria de informes»; documento
 * 11 §10). Registra quien, que y cuando, sin copiar el contenido del documento.
 */

export const ACCIONES_INFORME = ['generar_mensual', 'descargar_mensual', 'generar_quincenal', 'exportar_indicadores'] as const;
export type AccionInforme = (typeof ACCIONES_INFORME)[number];

export interface EntradaAuditoriaInforme {
  readonly accion: AccionInforme;
  /** Null solo en la exportacion de indicadores (no pertenece a una sede). */
  readonly sedeId: string | null;
  /** Fechas de Lima AAAA-MM-DD del periodo documentado. */
  readonly periodoDesde: string | null;
  readonly periodoHasta: string | null;
  readonly actorTipo: 'operador' | 'administrador' | 'sistema';
  /** Null solo para el sistema. */
  readonly actorUsuarioId: string | null;
}

export interface FilaAuditoriaInforme extends EntradaAuditoriaInforme {
  readonly id: string;
  readonly creadoEn: Date;
}

export interface FiltroAuditoriaInformes {
  /** Con sede: solo sus entradas (operador). Sin sede: todas (administrador). */
  readonly sedeId: string | null;
  readonly desde: Date;
  /** Null: sin limite superior. */
  readonly hasta: Date | null;
  readonly accion?: AccionInforme | null;
  readonly despuesDe: { readonly creadoEn: Date; readonly id: string } | null;
  readonly limite: number;
}

export interface AuditoriaInformesPort {
  registrar(entrada: EntradaAuditoriaInforme): Promise<void>;
  listar(filtro: FiltroAuditoriaInformes): Promise<readonly FilaAuditoriaInforme[]>;
}
