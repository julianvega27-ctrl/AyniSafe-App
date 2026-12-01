import type { ContextoTransaccional } from '../../../compartido/transaccion';
import type { TipoAviso } from '../dominio/avisos';
import type { Preferencias } from '../dominio/preferencias';

/** Aviso a insertar; la clave es unica por usuario (deduplicacion). */
export interface NuevoAviso {
  readonly usuarioId: string;
  readonly tipo: TipoAviso;
  readonly clave: string;
  readonly incidenteId: string | null;
  /** Solo en avisos al autor: referencia publica de su propio caso. */
  readonly referencia: string | null;
  readonly distritoId: string | null;
  readonly titulo: string;
  readonly mensaje: string;
}

export interface FilaAviso {
  readonly id: string;
  readonly usuarioId: string;
  readonly tipo: TipoAviso;
  readonly titulo: string;
  readonly mensaje: string;
  readonly incidenteId: string | null;
  readonly referencia: string | null;
  readonly distritoId: string | null;
  readonly creadoEn: Date;
  readonly leidoEn: Date | null;
  readonly pushEstado: EstadoPush;
}

export type EstadoPush = 'pendiente' | 'enviado' | 'omitido' | 'sin_dispositivo' | 'fallido';

export interface CriterioPreventiva {
  readonly categoriaId: string;
  readonly distritoId: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly radioM: number;
  readonly ahora: Date;
}

/** Persistencia del modulo Alertas: solo Alertas lee o escribe sus cuatro tablas. */
export interface AvisosRepositorio {
  /**
   * Inserta con ON CONFLICT DO NOTHING; devuelve los ids realmente insertados. `creadoEn` es el instante del
   * hecho (el Outbox no garantiza el orden de procesamiento entre eventos).
   */
  insertar(
    tx: ContextoTransaccional,
    evento: { readonly id: string; readonly ocurridoEn: Date },
    avisos: readonly NuevoAviso[],
    venceEn: Date,
  ): Promise<readonly string[]>;
  listar(usuarioId: string, filtro: { readonly noLeidos: boolean; readonly limite: number }, ahora: Date): Promise<readonly FilaAviso[]>;
  contarNoLeidos(usuarioId: string, ahora: Date): Promise<number>;
  marcarLeido(usuarioId: string, avisoId: string, ahora: Date): Promise<boolean>;
  marcarTodos(usuarioId: string, ahora: Date): Promise<number>;
  aviso(avisoId: string): Promise<FilaAviso | null>;
  marcarPush(avisoId: string, estado: EstadoPush): Promise<void>;

  preferencias(usuarioId: string): Promise<Preferencias | null>;
  guardarPreferencias(usuarioId: string, p: Preferencias): Promise<void>;
  /** Usuarios con el seguimiento desactivado explicitamente (sin fila: activo). */
  seguimientoDesactivado(ids: readonly string[]): Promise<ReadonlySet<string>>;
  /** Ciudadanos con preventivas activas y la categoria, por distrito suscrito o cercania vigente. */
  suscriptores(c: CriterioPreventiva): Promise<readonly string[]>;

  ubicacion(usuarioId: string): Promise<{ readonly compartidaEn: Date; readonly venceEn: Date } | null>;
  guardarUbicacion(usuarioId: string, u: { readonly latitud: number; readonly longitud: number; readonly compartidaEn: Date; readonly venceEn: Date }): Promise<void>;
  borrarUbicacion(usuarioId: string): Promise<boolean>;

  registrarDispositivo(d: { readonly usuarioId: string; readonly sesionId: string; readonly token: string; readonly plataforma: 'android' | 'ios' }): Promise<void>;
  retirarDispositivo(usuarioId: string, token: string): Promise<boolean>;
  /** Tokens del usuario (el llamador descarta los de sesiones no vigentes). */
  tokens(usuarioId: string): Promise<readonly { readonly id: string; readonly token: string; readonly sesionId: string }[]>;
  borrarDispositivos(ids: readonly string[]): Promise<void>;
  /** Sesiones a las que hay dispositivos ligados (para retirar los de sesiones no vigentes). */
  sesionesConDispositivo(lote: number): Promise<readonly string[]>;
  borrarDispositivosDeSesiones(sesionIds: readonly string[]): Promise<number>;

  /** Borrado por lotes de avisos y ubicaciones vencidos. */
  limpiar(ahora: Date, lote: number): Promise<{ readonly avisos: number; readonly ubicaciones: number }>;
}

/** Datos del incidente por las fachadas de Operaciones y Reportes (sin descripcion ni contacto). */
export interface DatosIncidenteAviso {
  readonly referencia: string;
  readonly estado: string;
  readonly categoriaId: string;
  readonly distritoId: string | null;
  readonly autorUsuarioId: string | null;
}

export interface PublicacionAviso {
  readonly vigente: boolean;
  readonly reservada: boolean;
  readonly categoriaId: string;
  readonly distritoId: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly ocurridoEn: Date;
}

/** Consolidacion 12 (C5): asignacion activa de un incidente abierto cuyo responsable ya no puede atender. */
export interface AsignacionPorReasignar {
  readonly asignacionId: string;
  readonly incidenteId: string;
  readonly operadorId: string;
  readonly sedeId: string;
}

export interface IncidentesAvisoPort {
  datos(incidenteId: string): Promise<DatosIncidenteAviso | null>;
  /**
   * Consolidacion 12: tareas de reasignacion vigentes, por la fachada de Operaciones. Sin el, los eventos de
   * Identidad no generan avisos.
   */
  asignacionesPorReasignar?(): Promise<readonly AsignacionPorReasignar[]>;
  participantes(incidenteId: string): Promise<readonly { readonly sedeId: string; readonly institucion: string; readonly papel: string; readonly origen: string }[]>;
  publicacion(incidenteId: string): Promise<PublicacionAviso | null>;
}

export interface UsuariosAvisoPort {
  /** Operadores con cuenta activa de sedes operativas. */
  operadoresDeSedes(sedeIds: readonly string[]): Promise<readonly { readonly usuarioId: string; readonly sedeId: string }[]>;
  administradoresActivos(): Promise<readonly string[]>;
  ciudadanosActivos(ids: readonly string[]): Promise<ReadonlySet<string>>;
  /** De las sesiones dadas, las vigentes (no revocadas ni vencidas). */
  sesionesVigentes(ids: readonly string[]): Promise<ReadonlySet<string>>;
}

/** Catalogos con nombres: distritos del piloto y categorias activas. */
export interface CatalogosAvisoPort {
  distritos(): Promise<ReadonlyMap<string, string>>;
  categorias(): Promise<ReadonlyMap<string, string>>;
}

export interface MensajePush {
  readonly titulo: string;
  readonly mensaje: string;
  readonly datos: Readonly<Record<string, string>>;
}

export interface ResultadoPush {
  /** Al menos un token recibio el mensaje. */
  readonly exito: boolean;
  /** Indices de los tokens que el proveedor declaro invalidos. */
  readonly invalidos: readonly number[];
  /** Fallo transitorio del proveedor (se reintenta). */
  readonly transitorio: boolean;
}

/** Proveedor push (FCM en infraestructura). */
export interface ProveedorPush {
  enviar(tokens: readonly string[], m: MensajePush): Promise<ResultadoPush>;
}
