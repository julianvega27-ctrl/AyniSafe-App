import type { Coincidencia, EstadoSugerencia, HechoComparable, ParametrosDuplicados } from '../dominio/duplicados';

/** Estado actual de un incidente segun Operaciones (fachada conectada en la composicion). */
export interface EstadoIncidenteAnalisis {
  /** Categoria vigente (corregida si hubo correccion). */
  readonly categoriaId: string;
  readonly abierto: boolean;
  readonly vinculado: boolean;
}

/** Participacion vigente de la sede del operador en un incidente (Operaciones). */
export interface ParticipacionAnalisis {
  readonly referencia: string;
  readonly estado: string;
  readonly categoriaId: string;
  readonly distritoId: string | null;
  readonly registradoEn: Date;
  readonly papel: string;
  /** Responsable activo de la institucion de la sede, si lo hay. */
  readonly responsableId: string | null;
  readonly vinculado: boolean;
}

/** Puerto hacia Operaciones. Analisis no lee sus tablas. */
export interface OperacionesAnalisisPort {
  /** Null si el incidente no existe o aun no tiene enrutamiento. */
  estado(incidenteId: string): Promise<EstadoIncidenteAnalisis | null>;
  /**
   * Participaciones vigentes de la sede del operador en `ids` (las no visibles no aparecen).
   * `sin_ambito` si el operador no tiene una sede habilitada para atender.
   */
  visibles(operadorId: string, ids: readonly string[]): Promise<ReadonlyMap<string, ParticipacionAnalisis> | 'sin_ambito'>;
}

/** Puerto hacia Reportes: ubicacion y ocurrencia del envio original. */
export interface EnviosAnalisisPort {
  ubicacion(incidenteId: string): Promise<{ readonly latitud: number; readonly longitud: number; readonly ocurridoEn: Date } | null>;
}

export interface HechoAnalisis extends HechoComparable {
  readonly abierto: boolean;
  readonly vinculado: boolean;
}

export interface Candidato extends Coincidencia {
  readonly incidenteId: string;
}

export interface SugerenciaPendiente {
  readonly id: string;
  /** El otro incidente del par. */
  readonly otroId: string;
  readonly distanciaM: number;
  readonly diferenciaMin: number;
}

export interface SugerenciaGuardada {
  readonly id: string;
  readonly menor: string;
  readonly mayor: string;
  readonly estado: EstadoSugerencia;
}

/** Persistencia del modulo Analisis: solo lee y escribe sus tres tablas. */
export interface AnalisisRepositorio {
  parametrosVigentes(): Promise<ParametrosDuplicados>;
  guardarHecho(h: HechoAnalisis): Promise<void>;
  /** Incidentes abiertos y no vinculados que cumplen los parametros con `h` (excluye a `h`). */
  candidatos(h: HechoComparable, p: ParametrosDuplicados): Promise<readonly Candidato[]>;
  /**
   * Crea la sugerencia del par como pendiente, o reactiva una obsoleta. No toca una pendiente,
   * descartada ni confirmada (ON CONFLICT).
   */
  sugerir(par: { readonly menor: string; readonly mayor: string }, c: Coincidencia, version: string): Promise<void>;
  /** Deja obsoletas las pendientes de `incidenteId` cuyo otro incidente no esta en `conservar`. */
  obsoletarPendientes(incidenteId: string, conservar: readonly string[]): Promise<number>;
  /** Confirma la sugerencia del par si esta pendiente u obsoleta. */
  confirmar(par: { readonly menor: string; readonly mayor: string }): Promise<boolean>;
  pendientesDe(incidenteId: string): Promise<readonly SugerenciaPendiente[]>;
  sugerencia(id: string): Promise<SugerenciaGuardada | null>;
  /** Descarta con bloqueo de la fila; `no_pendiente` si otra solicitud la resolvio antes. */
  descartar(id: string, operadorId: string, motivo: string): Promise<'descartada' | 'no_pendiente'>;
}

/** Nombres de los catalogos (Reportes y Consultas) para la vista del operador. */
export interface CatalogosAnalisisPort {
  categorias(): Promise<ReadonlyMap<string, string>>;
  distritos(): Promise<ReadonlyMap<string, string>>;
}
