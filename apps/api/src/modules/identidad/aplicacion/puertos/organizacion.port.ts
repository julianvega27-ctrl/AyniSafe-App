import type {
  AmbitoOperador,
  EstadoOperador,
  Institucion,
  OperadorSede,
  Sede,
  TipoInstitucion,
} from '../../dominio/organizacion';
import type {
  EntradaAuditoriaOrganizacion,
  FilaHistorialOrganizacion,
  FiltroHistorialOrganizacion,
} from '../../dominio/auditoria-organizacion';
import type { CambiosInstitucionValidos, CambiosSedeValidos } from '../../dominio/validacion-organizacion';
import type { ContextoTransaccional } from './envios-correo.port';

export interface DatosSedeNueva {
  readonly institucionId: TipoInstitucion;
  readonly nombre: string;
  readonly nombreNormalizado: string;
  readonly distritoUbicacionId: string | null;
  readonly direccion: string | null;
  readonly contacto: string | null;
  readonly esDemostracion: boolean;
  readonly creadoPor: string;
}

export interface DatosOperadorNuevo {
  readonly nombre: string;
  readonly correoNormalizado: string;
  readonly sedeId: string;
  readonly esDemostracion: boolean;
}

/**
 * Pasos disponibles dentro de una transaccion de organizacion. La aplicacion los orquesta sin
 * conocer la BD; `contexto` es el valor opaco que la invitacion necesita para encolar su envio en
 * la misma transaccion.
 */
export interface TransaccionOrganizacion {
  readonly contexto: ContextoTransaccional;
  /** Bloqueo compartido de la institucion. Falso si no existe o esta inactiva. */
  bloquearInstitucionActiva(id: TipoInstitucion): Promise<boolean>;
  /** Bloqueo compartido de la sede. Falso si no existe. */
  bloquearSede(id: string): Promise<boolean>;
  /** Devuelve el ID de la nueva sede o nulo si el nombre normalizado ya existe en la institucion. */
  insertarSede(datos: DatosSedeNueva): Promise<string | null>;
  /**
   * Crea la cuenta operador `pendiente_activacion` sin contrasena y su pertenencia a la sede.
   * Devuelve su ID o nulo si el correo normalizado ya pertenece a otra cuenta.
   */
  insertarOperadorPendiente(datos: DatosOperadorNuevo): Promise<string | null>;
  /**
   * Bloquea la cuenta de un operador con sede e invalida sus enlaces de activacion sin usar.
   * Devuelve su estado, o nulo si el ID no es un operador con sede.
   */
  prepararReenvio(usuarioId: string): Promise<EstadoOperador | null>;
  /**
   * Bloquea la cuenta de un operador con sede y, si esta activo, invalida sus enlaces de restablecimiento sin
   * usar. Devuelve su estado, o nulo si el ID no es un operador con sede.
   */
  prepararRestablecimiento(usuarioId: string): Promise<EstadoOperador | null>;
  /** Consolidacion 12: registra el cambio en la auditoria de organizacion, en esta transaccion. */
  auditar(entrada: EntradaAuditoriaOrganizacion, actorUsuarioId: string): Promise<void>;
}

/**
 * Persistencia de la organizacion. Lanza `ServicioNoDisponibleError` ante fallos del
 * almacenamiento y los errores de dominio de `organizacion.ts` cuando una invariante lo impide.
 * Las operaciones que devuelven nulo indican recurso inexistente.
 */
export interface OrganizacionPort {
  /** Ejecuta `fn` en una transaccion: si lanza, nada de lo hecho dentro se confirma. */
  enTransaccion<T>(fn: (tx: TransaccionOrganizacion) => Promise<T>): Promise<T>;
  listarInstituciones(): Promise<Institucion[]>;
  /** Rechaza desactivar una institucion con sedes habilitadas (SEDE_HABILITADA). */
  actualizarInstitucion(id: TipoInstitucion, cambios: CambiosInstitucionValidos, actor: string): Promise<Institucion | null>;
  listarSedes(): Promise<Sede[]>;
  obtenerSede(id: string): Promise<Sede | null>;
  /**
   * Desactivar la sede tambien la deshabilita para atencion. Quitar la verificacion de una sede
   * habilitada se rechaza (SEDE_HABILITADA). Un nombre repetido lanza `SedeExistenteError`.
   */
  actualizarSede(id: string, cambios: CambiosSedeValidos, actor: string): Promise<Sede | null>;
  /** Reemplaza el conjunto completo. Dejarlo vacio en una sede habilitada se rechaza. */
  reemplazarCobertura(id: string, distritos: readonly string[], actor: string): Promise<Sede | null>;
  reemplazarCompetencias(id: string, categorias: readonly string[], actor: string): Promise<Sede | null>;
  /** Bloquea la sede y evalua requisitos; lanza `RequisitosHabilitacionError` si falta alguno. */
  habilitar(id: string, actor: string): Promise<Sede | null>;
  deshabilitar(id: string, actor: string): Promise<Sede | null>;
  /** Nulo si la sede no existe. */
  listarOperadores(sedeId: string): Promise<OperadorSede[] | null>;
  /**
   * Suspender revoca las sesiones y los enlaces de activacion sin usar del operador en la misma
   * transaccion (tambien si aun estaba pendiente); dejar sin operador activo
   * una sede habilitada se rechaza (ULTIMO_OPERADOR_ACTIVO). Reactivar devuelve la cuenta a activa
   * o, si nunca se activo, a pendiente de activacion.
   */
  cambiarEstadoOperador(id: string, estado: 'activo' | 'suspendido', ahora: Date, actor: string): Promise<OperadorSede | null>;
  /** Ambito vigente del operador o nulo (ambito vacio) si la cuenta, sede o institucion no estan activas. */
  ambitoDeOperador(usuarioId: string): Promise<AmbitoOperador | null>;
  /**
   * Sedes elegibles para enrutar (P4.2): activas y habilitadas de una institucion activa, con
   * cobertura del distrito, competencia sobre la categoria y al menos un operador activo.
   */
  sedesElegibles(institucion: TipoInstitucion, distritoId: string, categoriaId: string): Promise<string[]>;
  /** Estado de una sede para una designacion administrativa; nulo si la sede no existe. */
  estadoDesignacion(sedeId: string): Promise<EstadoDesignacion | null>;
  /** Operadores por id para la atencion (P6): nombre, sede, institucion y si pueden atender. */
  describirOperadores(ids: readonly string[]): Promise<OperadorAtencionVista[]>;
  /** Operadores de las sedes indicadas (P6, candidatos a reasignacion). */
  operadoresDeSedes(sedeIds: readonly string[]): Promise<OperadorAtencionVista[]>;
  /** P8: identificadores de administradores activos (destinatarios de avisos de designacion). */
  administradoresActivos(): Promise<string[]>;
  /** P8: subconjunto de `ids` que son ciudadanos activos (destinatarios de avisos ciudadanos). */
  ciudadanosActivos(ids: readonly string[]): Promise<string[]>;
  /** P8: subconjunto de sesiones vigentes (no revocadas ni vencidas), para tokens push. */
  sesionesVigentes(ids: readonly string[], ahora: Date): Promise<string[]>;
  /** P8: sedes operativas y operadores activos (Inicio del administrador). */
  conteoOperativo(): Promise<{ readonly sedesOperativas: number; readonly operadoresActivos: number }>;
  /**
   * Consolidacion 12: auditoria de organizacion del periodo, de la mas reciente a la mas antigua, despues
   * del cursor. Devuelve hasta `filtro.limite` filas con los nombres de sede, operador y actor.
   */
  historial(filtro: FiltroHistorialOrganizacion): Promise<FilaHistorialOrganizacion[]>;
}

export interface OperadorAtencionVista {
  readonly usuarioId: string;
  readonly nombre: string;
  readonly sedeId: string;
  readonly sedeNombre: string;
  readonly institucion: TipoInstitucion;
  readonly cuentaActiva: boolean;
  /** Sede e institucion activas y sede habilitada para atencion. */
  readonly sedeOperativa: boolean;
}

export interface EstadoDesignacion {
  readonly institucionId: TipoInstitucion;
  readonly institucionActiva: boolean;
  readonly sedeActiva: boolean;
  readonly habilitadaAtencion: boolean;
  readonly operadoresActivos: number;
}

/**
 * Catalogo de identificadores de otro modulo (distritos de Consultas, categorias de Reportes).
 * La composicion lo implementa con la fachada del modulo propietario.
 */
export interface CatalogoIdsPort {
  idsValidos(): Promise<ReadonlySet<string>>;
}
