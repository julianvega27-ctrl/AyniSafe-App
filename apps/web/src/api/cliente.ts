/**
 * Cliente de la API de AyniSafe. Todas las llamadas usan rutas relativas del mismo origen (en
 * produccion Vercel reescribe /api/* hacia la API; en desarrollo, el proxy de Vite), de modo que la
 * cookie de sesion HttpOnly nunca es de terceros y la API no necesita CORS. El cliente no lee ni
 * escribe cookies ni almacenamiento: la sesion es invisible para JavaScript.
 */

export type Rol = 'administrador' | 'operador';

export interface UsuarioInstitucional {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly rol: Rol;
  /** Si el correo de la cuenta esta verificado (la fecha solo viene en el perfil). */
  readonly correoVerificado: boolean;
}

/** Perfil del propio usuario institucional (`GET /institucional/perfil`). Sin hashes ni tokens. */
export interface PerfilInstitucional {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly correoVerificado: boolean;
  readonly correoVerificadoEn: string | null;
  readonly rol: Rol;
  readonly institucion: { readonly id: string; readonly nombre: string } | null;
  readonly sede: { readonly id: string; readonly nombre: string } | null;
  /** Hay un cambio de correo sin confirmar (la direccion pendiente no se expone). */
  readonly cambioCorreoPendiente: boolean;
}

export interface SeccionPanel {
  readonly id: string;
  readonly titulo: string;
  readonly disponible: boolean;
}

export type EstadoAprobacion = 'aprobado' | 'pendiente';

// --- Organizacion institucional (P3.2) -----------------------------------------------------

export type TipoInstitucion = 'pnp' | 'bomberos' | 'samu' | 'serenazgo';

export interface Institucion {
  readonly id: TipoInstitucion;
  readonly tipo: TipoInstitucion;
  readonly nombre: string;
  readonly contacto: string | null;
  readonly activa: boolean;
}

export interface Sede {
  readonly id: string;
  readonly institucionId: TipoInstitucion;
  readonly nombre: string;
  readonly distritoUbicacionId: string | null;
  readonly direccion: string | null;
  readonly contacto: string | null;
  readonly verificacion: { readonly estado: 'sin_verificar' | 'verificada'; readonly fuente: string | null; readonly fecha: string | null };
  readonly habilitadaAtencion: boolean;
  readonly activa: boolean;
  readonly esDemostracion: boolean;
  readonly distritos: readonly string[];
  readonly categorias: readonly string[];
}

export type EstadoOperador = 'pendiente_activacion' | 'activo' | 'suspendido';

export interface OperadorSede {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly estado: EstadoOperador;
  readonly sedeId: string;
  readonly esDemostracion: boolean;
}

export interface AltaSede {
  readonly institucionId: TipoInstitucion;
  readonly nombre: string;
  readonly distritoUbicacionId?: string;
  readonly esDemostracion?: boolean;
  readonly operador: { readonly nombre: string; readonly correo: string };
}

export interface CambiosSede {
  readonly nombre?: string;
  readonly activa?: boolean;
  readonly verificacion?: { readonly estado: 'sin_verificar' } | { readonly estado: 'verificada'; readonly fuente: string; readonly fecha: string };
}

export interface DistritoCatalogo {
  readonly id: string;
  readonly nombre: string;
}

export interface CategoriaCatalogo {
  readonly id: string;
  readonly nombre: string;
  readonly orden: number;
  readonly activa: boolean;
}

// --- Enrutamiento y bandeja (P4.2) ----------------------------------------------------------

export type PapelInstitucion = 'principal' | 'simultanea' | 'condicionada';
export type EstadoIncidente = 'REGISTRADO' | 'EN_REVISION' | 'EN_ATENCION' | 'CERRADO';
export type RespuestaCiudadano = 'si' | 'no' | 'no_se' | null;

export type TerritorioVista =
  | { readonly estado: 'resuelto'; readonly distrito: { readonly id: string; readonly nombre: string | null } }
  | { readonly estado: 'pendiente'; readonly motivo: string };

export interface FilaBandeja {
  readonly id: string;
  readonly referencia: string;
  readonly categoria: { readonly id: string; readonly nombre: string | null };
  readonly distrito: { readonly id: string; readonly nombre: string | null } | null;
  readonly estado: EstadoIncidente;
  readonly registradoEn: string;
  readonly papel: PapelInstitucion;
  readonly condicionMedicaPorConfirmar: boolean;
  /** P6: verificacion separada del estado, resultado de cierre y responsable de tu institucion. */
  readonly verificacion: Verificacion;
  readonly resultado: ResultadoCierre | null;
  readonly responsable: { readonly asignado: boolean; readonly esUsted: boolean };
  /** Duplicado vinculado (P6 grupo B): estado y resultado son los del principal. */
  readonly vinculado: boolean;
  /** Etiqueta vigente (P6 grupo C); no ordena la bandeja. */
  readonly prioridad: Prioridad;
  readonly prioridadOrigen: 'propuesta' | 'revisada' | null;
  /** panel-admin-reportes-periodo: fin de la restitucion vigente de un caso archivado; null si no hay. */
  readonly restituidoHasta?: string | null;
}

export type Verificacion = 'SIN_VERIFICAR' | 'VERIFICADO' | 'NO_VERIFICADO';
export type Prioridad = 'SIN_EVALUAR' | 'NORMAL' | 'ALTA' | 'URGENTE';
/** Filtro de la bandeja por responsable (P6 grupo D); no cambia el orden FIFO. */
export type FiltroResponsable = 'sin_tomar' | 'mios' | 'todos';
export type ResultadoCierre = 'ATENDIDO' | 'DESCARTADO';
export type AccionAtencion =
  | 'asumir'
  | 'iniciar_atencion'
  | 'cerrar_atendido'
  | 'descartar'
  | 'verificar'
  | 'vincular'
  | 'priorizar'
  | 'corregir_categoria';

export type AccionPublicacion = 'publicar' | 'retirar' | 'reservar' | 'quitar_reserva';
export type CausaRetiro = 'DECISION' | 'CIERRE' | 'NO_VERIFICADO' | 'DUPLICADO';
export type CodigoNoPublicable = 'NO_VERIFICADO' | 'FUERA_DE_VIGENCIA' | 'DISTRITO_PENDIENTE' | 'INCIDENTE_CERRADO' | 'INCIDENTE_VINCULADO';

/** Estado de publicacion del resumen (P7). La API decide las acciones permitidas. */
export interface PublicacionOperador {
  readonly estado: 'NO_PUBLICADO' | 'VIGENTE' | 'RETIRADA' | 'VENCIDA';
  readonly reservada: boolean;
  readonly publicadaEn: string | null;
  readonly venceEn: string | null;
  readonly causaRetiro: CausaRetiro | null;
  readonly noPublicable: CodigoNoPublicable | null;
  readonly accionesPermitidas: readonly AccionPublicacion[];
}

/** Mapa operativo del operador (P7 grupo B): punto exacto solo de incidentes de su sede. */
export type PeriodoOperativo = '24h' | '7d' | '30d';
export interface ElementoMapaOperativo {
  readonly id: string;
  readonly referencia: string;
  readonly categoria: { readonly id: string; readonly nombre: string | null };
  readonly distrito: { readonly id: string; readonly nombre: string | null } | null;
  readonly estado: EstadoIncidente;
  readonly prioridad: Prioridad;
  readonly registradoEn: string;
  readonly punto: { readonly lat: number; readonly lon: number };
  readonly publicacion: { readonly vigente: boolean; readonly reservada: boolean };
}
export interface MapaOperativo {
  readonly filtros: { readonly distrito: string | null; readonly categoria: string | null; readonly periodo: PeriodoOperativo };
  readonly truncado: boolean;
  readonly elementos: readonly ElementoMapaOperativo[];
}
/** Limites distritales GeoJSON del catalogo activo. */
export interface LimitesDistritales {
  readonly type: 'FeatureCollection';
  readonly features: readonly {
    readonly type: 'Feature';
    readonly properties: { readonly id: string; readonly nombre: string };
    readonly geometry: { readonly type: string; readonly coordinates: unknown };
  }[];
}

/** Atencion institucional del resumen (P6). La API decide las acciones permitidas. */
export interface AtencionOperador {
  readonly responsable:
    | { readonly asignado: true; readonly esUsted: boolean; readonly automatica: boolean; readonly nombre: string | null; readonly desde: string }
    | { readonly asignado: false };
  readonly institucionesConResponsable: readonly TipoInstitucion[];
  readonly accionesPermitidas: readonly AccionAtencion[];
  readonly historial: readonly {
    readonly accion: string;
    readonly institucion: TipoInstitucion;
    readonly actorTipo: 'operador' | 'administrador' | 'sistema';
    readonly valorAnterior: string | null;
    readonly valorNuevo: string | null;
    readonly motivo: string | null;
    readonly instante: string;
  }[];
  /** P7; null si la API no compone la publicacion. */
  readonly publicacion?: PublicacionOperador | null;
}

export interface AsignacionAdmin {
  readonly id: string;
  readonly referencia: string;
  readonly estado: EstadoIncidente;
  readonly institucion: TipoInstitucion;
  readonly sede: { readonly id: string; readonly nombre: string | null };
  readonly responsable: { readonly id: string; readonly nombre: string | null };
  readonly asignadaEn: string;
  readonly requiereReasignacion: boolean;
}

export interface CandidatoReasignacion {
  readonly id: string;
  readonly nombre: string;
  readonly sede: { readonly id: string; readonly nombre: string };
}

export interface ResumenIncidente extends FilaBandeja {
  /** Null cuando la conservacion vacio el envio (consolidacion 10). */
  readonly descripcion: string | null;
  /** Descarte con mas de 30 dias desde el cierre: sin descripcion, ubicacion ni respuestas. */
  readonly contenidoEliminado?: boolean;
  readonly ocurrencia: { readonly modo: 'ahora' | 'antes'; readonly instante: string };
  readonly territorio: TerritorioVista;
  readonly respuestasCiudadano: { readonly heridos: RespuestaCiudadano; readonly atencionMedica: RespuestaCiudadano };
  /** Condicion vigente (P5.1, resumen de heridos); null sin evaluacion. */
  readonly condicionMedica: CondicionMedica | null;
  /** La sede del operador es SAMU participante: puede leer la evaluacion completa. */
  readonly accesoSanitario: boolean;
  readonly otrasInstituciones: readonly TipoInstitucion[];
  /** Fotos disponibles (P5.2): solo metadatos; el contenido se pide aparte con la sesion. */
  readonly evidencias: readonly EvidenciaVista[];
  /** Atencion institucional (P6); null si la API no la compone. */
  readonly atencion: AtencionOperador | null;
}

/**
 * Sugerencia de posible duplicado (consolidacion 5, RF13): el otro incidente visible para la sede, sin
 * coordenadas ni datos del informante. Distancia en decenas de metros y diferencia en minutos.
 */
export interface SugerenciaDuplicado {
  readonly id: string;
  readonly incidente: {
    readonly id: string;
    readonly referencia: string;
    readonly categoria: { readonly id: string; readonly nombre: string | null };
    readonly distrito: { readonly id: string; readonly nombre: string | null } | null;
    readonly estado: EstadoIncidente;
    readonly registradoEn: string;
  };
  readonly distanciaM: number;
  readonly diferenciaMin: number;
}

/** Metadatos de una foto (P5.2), sin URL ni identificadores del proveedor. */
export interface EvidenciaVista {
  readonly id: string;
  readonly tipo: 'image/jpeg' | 'image/png' | 'image/webp';
  readonly bytes: number;
  readonly adjuntadaEn: string;
}

// --- Evaluacion rapida (P5.1) ----------------------------------------------------------------

export type CantidadHeridos = number | 'no_se' | null;
export type SignosVida = 'observados' | 'no_observados' | 'no_se' | null;

export interface CondicionMedica {
  readonly heridos: RespuestaCiudadano;
  readonly atencionMedica: RespuestaCiudadano;
  readonly cantidadHeridos: CantidadHeridos;
  readonly revisionPendiente: boolean;
  readonly version: number;
  readonly origen: 'ciudadano' | 'operador';
  readonly institucion: TipoInstitucion | null;
  readonly informadaEn: string;
  readonly observacionesInformadas: boolean;
}

export interface PersonaPrincipal {
  readonly signosVida: SignosVida;
  readonly consciente: RespuestaCiudadano;
  readonly sangrado: RespuestaCiudadano;
}

export interface RespuestasEvaluacion {
  readonly heridos: RespuestaCiudadano;
  readonly atencionMedica: RespuestaCiudadano;
  readonly cantidadHeridos: CantidadHeridos;
  readonly personaPrincipal: PersonaPrincipal;
}

export type CampoEvaluacion = 'heridos' | 'atencionMedica' | 'cantidadHeridos' | 'signosVida' | 'consciente' | 'sangrado';

export interface DetalleSanitario {
  readonly version: number;
  readonly informadaEn: string;
  readonly pendiente: boolean;
  readonly vigente: RespuestasEvaluacion;
  readonly historial: readonly {
    readonly version: number;
    readonly origen: 'ciudadano' | 'operador';
    readonly institucion: TipoInstitucion | null;
    readonly instante: string;
    readonly camposModificados: readonly CampoEvaluacion[];
    readonly motivo: string | null;
  }[];
}

/** Cuerpo de una precision: solo los campos que cambian, mas el motivo. */
export interface PrecisionCondicion {
  readonly heridos?: 'si' | 'no' | 'no_se';
  readonly atencionMedica?: 'si' | 'no' | 'no_se';
  readonly cantidadHeridos?: number | 'no_se';
  readonly personaPrincipal?: Partial<Record<keyof PersonaPrincipal, string>>;
  readonly motivo: string;
}

export interface ResultadoPrecision {
  readonly version: number;
  readonly condicionMedica: { readonly heridos: RespuestaCiudadano; readonly atencionMedica: RespuestaCiudadano; readonly cantidadHeridos: CantidadHeridos };
  readonly samuIncorporado: boolean;
}

export interface Faltante {
  readonly institucion: TipoInstitucion;
  readonly papel: PapelInstitucion;
  readonly motivo: 'sin_distrito' | 'sin_sede_elegible';
}

export interface PendienteEnrutamiento {
  readonly incidenteId: string;
  readonly referencia: string;
  readonly categoria: { readonly id: string; readonly nombre: string | null };
  readonly territorio: TerritorioVista;
  readonly registradoEn: string;
  readonly faltantes: readonly Faltante[];
}

export interface ResultadoEnrutamiento {
  readonly enrutamiento: {
    readonly incidenteId: string;
    readonly resultado: 'ENRUTADO' | 'ENRUTAMIENTO_PENDIENTE';
    readonly faltantes: readonly Faltante[];
  };
}

export interface Pagina<T> {
  readonly elementos: readonly T[];
  readonly siguiente: string | null;
}

// --- Consolidacion 11: panel del administrador (categorias, reglas, contenido y cuentas) ----------

export interface CambioCategoriaVista {
  readonly categoriaId: string;
  readonly categoria: string;
  readonly activa: boolean;
  readonly motivo: string;
  readonly actorNombre: string | null;
  readonly creadoEn: string;
}

export interface CategoriasAdministracion {
  readonly categorias: readonly CategoriaCatalogo[];
  readonly historial: readonly CambioCategoriaVista[];
}

export interface Rango {
  readonly min: number;
  readonly max: number;
}

export interface VersionParametrosAlertas {
  readonly version: string;
  readonly radioM: number;
  readonly antiguedadH: number;
  readonly vigenteDesde: string;
  readonly motivo: string;
  readonly actorNombre: string | null;
}

export interface ParametrosAlertas {
  readonly vigente: VersionParametrosAlertas;
  readonly limites: { readonly radioM: Rango; readonly antiguedadH: Rango };
  readonly historial: readonly VersionParametrosAlertas[];
}

export interface VersionParametrosDuplicados {
  readonly version: string;
  readonly mismaCategoria: boolean;
  readonly distanciaM: number;
  readonly ventanaMin: number;
  readonly vigenteDesde: string;
  readonly motivo: string;
  readonly actorNombre: string | null;
}

export interface ParametrosDuplicados {
  readonly vigente: VersionParametrosDuplicados;
  readonly limites: { readonly distanciaM: Rango; readonly ventanaMin: Rango };
  readonly historial: readonly VersionParametrosDuplicados[];
}

export interface InstitucionNombrada {
  readonly id: TipoInstitucion;
  readonly nombre: string;
}

export interface ReglaMatriz {
  readonly categoriaId: string;
  readonly categoria: string;
  readonly principal: InstitucionNombrada;
  readonly simultaneas: readonly InstitucionNombrada[];
  readonly samuSiHeridos: boolean;
  readonly accidente: boolean;
}

export interface ReglasEnrutamiento {
  readonly matriz: { readonly version: string; readonly reglas: readonly ReglaMatriz[] };
  readonly prioridad: {
    readonly version: string;
    readonly tabla: readonly { readonly categoriaId: string; readonly categoria: string; readonly prioridad: Exclude<Prioridad, 'SIN_EVALUAR'> }[];
  };
}

export type InstitucionContacto = 'pnp' | 'bomberos' | 'samu' | 'serenazgo' | 'otra';

/** Datos que el administrador escribe para un contacto de emergencia (sin motivo). */
export interface DatosContacto {
  readonly institucion: InstitucionContacto;
  readonly nombre: string;
  readonly numero: string;
  /** null = todo el piloto. */
  readonly distritoId: string | null;
  readonly fuente: string;
  /** AAAA-MM-DD */
  readonly verificadoEn: string;
}

export interface ContactoAdministracion extends DatosContacto {
  readonly id: string;
  readonly cobertura: string;
  readonly activo: boolean;
  readonly actualizadoEn: string;
}

export interface ContactosAdministracion {
  readonly contactos: readonly ContactoAdministracion[];
  readonly historial: readonly {
    readonly contactoId: string;
    readonly contacto: string;
    readonly accion: 'crear' | 'editar' | 'desactivar' | 'reactivar';
    readonly actorNombre: string | null;
    readonly creadoEn: string;
  }[];
}

export interface CambioEstadoCuentaVista {
  readonly estadoAnterior: 'activo' | 'suspendido';
  readonly estadoNuevo: 'activo' | 'suspendido';
  readonly motivo: string;
  readonly actorNombre: string | null;
  readonly creadoEn: string;
}

export interface CuentaCiudadana {
  readonly id: string;
  readonly nombre: string;
  readonly correo: string;
  readonly estado: 'activo' | 'suspendido';
  readonly creadaEn: string;
  readonly historial: readonly CambioEstadoCuentaVista[];
}

const ADM = '/api/v1/administrador';

const ORG = '/api/v1/administrador/organizacion';
const PEN = '/api/v1/admin/enrutamientos-pendientes';
const ASI = '/api/v1/admin/asignaciones';
const enc = encodeURIComponent;

/** Telefono de contacto del informante (consolidacion-telefono-contacto). */
export type ContactoInformante =
  | { readonly modalidad: 'invitado' | 'cuenta'; readonly telefono: string; readonly motivo: null }
  | { readonly modalidad: 'invitado' | 'cuenta'; readonly telefono: null; readonly motivo: 'no_compartido' };

export interface DocumentoLegal {
  readonly estado: EstadoAprobacion;
  readonly secciones?: readonly { readonly titulo: string; readonly texto: string }[];
}

export interface ContenidoPublico {
  readonly version: number;
  readonly actualizadoAt?: string;
  readonly privacidad?: DocumentoLegal;
  readonly terminos?: DocumentoLegal;
  readonly app: { readonly estado: EstadoAprobacion; readonly finalidad?: string; readonly funcionamiento?: string };
  readonly piloto: { readonly estado: EstadoAprobacion; readonly texto?: string };
  readonly desarrolladores: {
    readonly estado: EstadoAprobacion;
    readonly personas?: readonly { readonly nombre: string; readonly rol: string }[];
  };
  /**
   * Contactos de emergencia publicados. La portada muestra los de todo el piloto (`distritoId` nulo) en
   * la franja de emergencia (portada-pasos-emergencia). Opcional para tolerar una respuesta sin la seccion.
   */
  readonly contactos?: { readonly estado: EstadoAprobacion; readonly items?: readonly ContactoPublico[] };
  /** Guia de uso de la portada (v6): aviso, cuatro pasos y nota del piloto. Ausente = pendiente. */
  readonly guia?: {
    readonly estado: EstadoAprobacion;
    readonly aviso?: string;
    readonly pasos?: readonly { readonly titulo: string; readonly texto: string }[];
    readonly notaPiloto?: string;
  };
}

/** Campos de un contacto publicado que usa la portada; el resto de la respuesta no se tipa. */
export interface ContactoPublico {
  readonly institucion: string;
  readonly nombre: string;
  readonly numero: string;
  readonly distritoId: string | null;
}

// --- P8: avisos, Inicio e Historial del panel ---------------------------------------------------

export type TipoAviso =
  | 'AUTOR_ESTADO' | 'AUTOR_VINCULO' | 'PREVENTIVA'
  | 'OPERADOR_CASO_NUEVO' | 'OPERADOR_INCORPORACION' | 'OPERADOR_ASIGNACION' | 'OPERADOR_REASIGNACION' | 'OPERADOR_LIBERACION'
  | 'ADMIN_DESIGNACION' | 'ADMIN_REASIGNACION';

export interface Aviso {
  readonly id: string;
  readonly tipo: TipoAviso;
  readonly titulo: string;
  readonly mensaje: string;
  readonly creadoEn: string;
  readonly leido: boolean;
  readonly incidenteId?: string;
  readonly distritoId?: string;
}

interface ConteoAbiertos { readonly REGISTRADO: number; readonly EN_REVISION: number; readonly EN_ATENCION: number }
interface ConteoCerrados { readonly ATENDIDO: number; readonly DESCARTADO: number }

/** Cambio 9: cifra visible (0 o 5 o mas) u oculta por el umbral de cinco. */
export type CeldaIndicador = { readonly valor: number } | { readonly oculto: true };
export type GrupoIndicador = { readonly id: string; readonly nombre: string } & CeldaIndicador;
export type PeriodoIndicadores = 7 | 30 | 90;
/** `porcentaje` entero; null si el periodo anterior no tuvo casos (no hay base para comparar). */
export interface VariacionIndicador {
  readonly anterior: number;
  readonly porcentaje: number | null;
}
export interface IndicadoresPanel {
  readonly rol: Rol;
  readonly ambito: 'sede' | 'area';
  /** `dias` es null cuando se consulto un rango de fechas. */
  readonly periodo: { readonly dias: PeriodoIndicadores | null; readonly desde: string; readonly hasta: string };
  /** Instante del calculo: puede venir de la cache de servidor (hasta 60 s de antiguedad). */
  readonly calculadoEn: string;
  /** Los expedientes eliminados por conservacion ya no se cuentan. */
  readonly limitadoAConservados?: true;
  readonly filtros?: Readonly<Record<string, string>>;
  readonly total: CeldaIndicador;
  readonly cerrados: { readonly ATENDIDO: CeldaIndicador; readonly DESCARTADO: CeldaIndicador };
  readonly minutosHastaAsignacion: number | null;
  readonly minutosHastaCierre?: { readonly promedio: number | null; readonly mediana: number | null };
  readonly abiertosMas90?: CeldaIndicador;
  readonly duplicados?: CeldaIndicador;
  readonly prioridadCorregida?: CeldaIndicador;
  /** Del periodo, todavia en revision (07/12/2026). */
  readonly enRevision?: CeldaIndicador;
  /** Solo el administrador: variacion frente al periodo anterior de igual duracion (07/12/2026). */
  readonly comparacion?: {
    readonly periodoAnterior: { readonly desde: string; readonly hasta: string };
    readonly total: VariacionIndicador;
    readonly atendidos: VariacionIndicador;
    readonly enRevision: VariacionIndicador;
  };
  readonly porDistrito: readonly GrupoIndicador[];
  readonly porCategoria: readonly GrupoIndicador[];
  readonly porDiaSemana: readonly GrupoIndicador[];
  readonly porFranja: readonly GrupoIndicador[];
  readonly porPrioridad?: readonly GrupoIndicador[];
  readonly serie?: { readonly unidad: 'dia' | 'semana'; readonly grupos: readonly GrupoIndicador[] };
  /** Solo el administrador. */
  readonly porInstitucion?: readonly GrupoIndicador[];
  readonly porSede?: readonly GrupoIndicador[];
}

/** panel-admin-reportes-periodo: periodo (7, 30 o 90) o rango de fechas de Lima, y filtros del rol. */
export interface FiltroIndicadores {
  readonly periodo?: PeriodoIndicadores;
  /** AAAA-MM-DD, con `hasta`. */
  readonly desde?: string;
  readonly hasta?: string;
  readonly distritoId?: string;
  readonly categoriaId?: string;
  readonly estado?: EstadoIncidente | '';
  readonly resultado?: ResultadoCierre | '';
  readonly prioridad?: Prioridad | '';
  /** Solo el administrador. */
  readonly institucion?: TipoInstitucion | '';
  readonly sedeId?: string;
}

function consultaIndicadores(f: FiltroIndicadores): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if ((typeof v === 'string' && v !== '') || typeof v === 'number') q.set(k, String(v));
  return q.toString();
}

export type ResumenPanel =
  | {
      readonly rol: 'operador';
      readonly periodo: { readonly desde: string; readonly hasta: string };
      readonly calculadoEn: string;
      readonly sinTomar: number;
      readonly mios: number;
      readonly porEstado: ConteoAbiertos;
      readonly cerrados7d: ConteoCerrados;
      readonly recientes: readonly {
        readonly id: string;
        readonly referencia: string;
        readonly estado: EstadoIncidente;
        readonly categoria: string | null;
        readonly prioridad: Prioridad;
        readonly registradoEn: string;
      }[];
    }
  | {
      readonly rol: 'administrador';
      readonly periodo: { readonly desde: string; readonly hasta: string };
      /** Instante del calculo: el resumen del administrador puede venir de la cache (hasta 30 s). */
      readonly calculadoEn: string;
      readonly designacionesPendientes: number;
      readonly reasignacionesPendientes: number;
      readonly sedesOperativas: number;
      readonly operadoresActivos: number;
      readonly porEstado: ConteoAbiertos;
      readonly cerrados7d: ConteoCerrados;
      readonly minutosHastaAsignacion: number | null;
    };

export type AccionHistorial =
  | 'asumir' | 'transicion' | 'verificacion' | 'liberar' | 'reasignar' | 'vincular' | 'prioridad' | 'publicar' | 'retirar' | 'reservar'
  | 'categoria';

export interface EntradaHistorialPanel {
  readonly id: string;
  readonly incidenteId: string | null;
  readonly referencia: string;
  readonly distrito: string | null;
  readonly accion: AccionHistorial;
  readonly institucion: TipoInstitucion;
  readonly actorTipo: 'operador' | 'administrador' | 'sistema';
  readonly actorNombre: string | null;
  readonly valorAnterior: string | null;
  readonly valorNuevo: string | null;
  readonly motivo: string | null;
  readonly instante: string;
}

export interface HistorialPanel {
  readonly periodo: { readonly desde: string; readonly hasta: string };
  readonly alcance: 'INCIDENTES';
  readonly datos: readonly EntradaHistorialPanel[];
  readonly siguiente: string | null;
}

/** Consolidacion 12 (RF17): auditoria de organizacion, solo para el administrador. */
export type AccionOrganizacion =
  | 'institucion_actualizada' | 'sede_creada' | 'sede_actualizada' | 'cobertura_reemplazada' | 'competencias_reemplazadas'
  | 'sede_habilitada' | 'sede_deshabilitada' | 'operador_agregado' | 'operador_suspendido' | 'operador_reactivado'
  | 'invitacion_reenviada' | 'restablecimiento_enviado';

export interface EntradaHistorialOrganizacion {
  readonly id: string;
  readonly accion: AccionOrganizacion;
  readonly instante: string;
  /** Nombres de los campos cambiados, nunca sus valores. */
  readonly campos: readonly string[];
  readonly institucion: TipoInstitucion | null;
  readonly sede: { readonly id: string; readonly nombre: string | null } | null;
  readonly operador: { readonly nombre: string | null } | null;
  readonly actorNombre: string | null;
  /** Solo en `restablecimiento_enviado`. */
  readonly motivo: string | null;
}

export interface HistorialOrganizacion {
  readonly periodo: { readonly desde: string; readonly hasta: string };
  readonly datos: readonly EntradaHistorialOrganizacion[];
  readonly siguiente: string | null;
}

export interface FiltroHistorialPanel {
  readonly desde?: string;
  readonly hasta?: string;
  readonly accion?: AccionHistorial | '';
  readonly institucion?: TipoInstitucion | '';
  readonly distritoId?: string;
  readonly cursor?: string | null;
}

/** panel-admin-reportes-periodo: informe mensual archivado de una sede. */
export interface InformeSede {
  readonly id: string;
  readonly sede: { readonly id: string; readonly nombre: string | null; readonly institucion: string | null };
  /** Primer dia del mes documentado (AAAA-MM-DD). */
  readonly periodo: string;
  readonly generadoEn: string;
  /** Casos detallados en esta parte. */
  readonly incidentes: number;
  readonly tamano: number;
  /** Tarea 5.6: un mes de mas de 2 000 incidentes se guarda en varias partes, una por elemento. */
  readonly parte: number;
  readonly partes: number;
}

export interface FiltroInformes {
  readonly sedeId?: string;
  /** AAAA-MM */
  readonly desde?: string;
  readonly hasta?: string;
}

/** Lista de metadatos de incidentes del administrador (sin contenido del reporte). */
export interface FilaIncidenteAdministrador {
  readonly id: string;
  readonly referencia: string;
  readonly categoria: { readonly id: string; readonly nombre: string | null };
  readonly distrito: { readonly id: string; readonly nombre: string | null } | null;
  readonly institucionPrincipal: TipoInstitucion | null;
  readonly sedes: readonly {
    readonly id: string;
    readonly nombre: string | null;
    readonly institucion: string;
    readonly papel: PapelInstitucion;
    readonly archivado: boolean;
    readonly restituidoHasta: string | null;
    /** Restitucion vigente en esa sede, para retirarla. */
    readonly restitucionId: string | null;
  }[];
  readonly estado: EstadoIncidente;
  readonly resultado: ResultadoCierre | null;
  readonly prioridad: Prioridad;
  readonly prioridadOrigen: 'propuesta' | 'revisada' | null;
  readonly registradoEn: string;
  readonly primeraAsignacionEn: string | null;
  readonly cerradoEn: string | null;
  readonly vinculado: boolean;
  readonly archivado: boolean;
}

export interface IncidentesAdministrador {
  readonly periodo: { readonly desde: string; readonly hasta: string };
  readonly filtros: Readonly<Record<string, string>>;
  readonly elementos: readonly FilaIncidenteAdministrador[];
  readonly siguiente: string | null;
}

export interface FiltroIncidentesAdministrador {
  readonly periodo?: '7' | '30' | '90';
  readonly desde?: string;
  readonly hasta?: string;
  readonly distritoId?: string;
  readonly categoriaId?: string;
  readonly estado?: EstadoIncidente | '';
  readonly resultado?: ResultadoCierre | '';
  readonly prioridad?: Prioridad | '';
  readonly institucion?: TipoInstitucion | '';
  readonly sedeId?: string;
  readonly cursor?: string | null;
}

/** Archivo descargado (PDF) con el nombre que propone la API. */
export interface ArchivoDescargado {
  readonly blob: Blob;
  readonly nombre: string;
  /** Cantidad de partes del informe si la API la informa (quincenal); 1 si no. */
  readonly partes: number;
}

/** Resultado tipado de una llamada: nunca lanza y nunca afirma un exito no confirmado. */
export type Resultado<T> =
  | { readonly tipo: 'ok'; readonly datos: T }
  /** La API respondio con un error del contrato (4xx). */
  | {
      readonly tipo: 'error';
      readonly estado: number;
      readonly codigo?: string;
      readonly campos?: Readonly<Record<string, string>>;
      /** Segundos de espera (Retry-After) cuando el estado es 429. */
      readonly reintentarEn?: number;
      /** Requisitos incumplidos cuando el codigo es REQUISITOS_HABILITACION. */
      readonly faltantes?: readonly string[];
      /** Requisitos incumplidos de la sede cuando el codigo es SEDE_NO_DESIGNABLE. */
      readonly requisitos?: readonly string[];
      /** Estado vigente del incidente en un conflicto de atencion (P6). */
      readonly estadoActual?: EstadoIncidente;
      /** Motivo de un 403 CONTACTO_RESTRINGIDO (consolidacion-telefono-contacto). */
      readonly motivo?: string;
    }
  /** Sin conexion o la solicitud no llego. */
  | { readonly tipo: 'red' }
  /** El servicio no esta disponible (5xx, incluidos 502/504 del proxy o un arranque en frio) o tardo demasiado. */
  | { readonly tipo: 'servicio' };

/** Margen para el arranque en frio de Render (~1 min): mas alla se informa «servicio no disponible». */
const TIEMPO_MAXIMO_MS = 45_000;

interface Opciones {
  readonly metodo?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  readonly cuerpo?: unknown;
  readonly senal?: AbortSignal;
}

async function llamar<T>(ruta: string, opciones: Opciones = {}): Promise<Resultado<T>> {
  const { metodo = 'GET', cuerpo, senal } = opciones;
  // Control propio de cancelacion y de tiempo maximo (sin depender de AbortSignal.timeout/any).
  const controlador = new AbortController();
  let vencido = false;
  const temporizador = setTimeout(() => {
    vencido = true;
    controlador.abort();
  }, TIEMPO_MAXIMO_MS);
  const alCancelar = (): void => controlador.abort();
  senal?.addEventListener('abort', alCancelar, { once: true });
  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: cuerpo !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      signal: controlador.signal,
    });
  } catch (error) {
    if (senal?.aborted) throw error; // cancelada por la propia pantalla: no es un fallo del servicio
    return vencido ? { tipo: 'servicio' } : { tipo: 'red' };
  } finally {
    clearTimeout(temporizador);
    senal?.removeEventListener('abort', alCancelar);
  }

  if (respuesta.status >= 500) return { tipo: 'servicio' };
  if (respuesta.ok) {
    if (respuesta.status === 204) return { tipo: 'ok', datos: undefined as T };
    try {
      return { tipo: 'ok', datos: (await respuesta.json()) as T };
    } catch {
      return { tipo: 'servicio' };
    }
  }
  let codigo: string | undefined;
  let campos: Record<string, string> | undefined;
  let faltantes: string[] | undefined;
  let requisitos: string[] | undefined;
  let estadoActual: EstadoIncidente | undefined;
  let motivo: string | undefined;
  try {
    const json = (await respuesta.json()) as {
      error?: { code?: string; fields?: Record<string, string>; faltantes?: string[]; requisitos?: string[]; estadoActual?: EstadoIncidente; motivo?: string };
    };
    motivo = typeof json.error?.motivo === 'string' ? json.error.motivo : undefined;
    codigo = json.error?.code;
    campos = json.error?.fields;
    faltantes = Array.isArray(json.error?.faltantes) ? json.error.faltantes : undefined;
    requisitos = Array.isArray(json.error?.requisitos) ? json.error.requisitos : undefined;
    estadoActual = json.error?.estadoActual;
  } catch {
    /* cuerpo no JSON */
  }
  const espera = Number(respuesta.headers.get('Retry-After'));
  return {
    tipo: 'error',
    estado: respuesta.status,
    codigo,
    campos,
    reintentarEn: respuesta.status === 429 && Number.isFinite(espera) && espera > 0 ? espera : undefined,
    faltantes,
    requisitos,
    ...(estadoActual ? { estadoActual } : {}),
    ...(motivo ? { motivo } : {}),
  };
}

/**
 * Contenido de una foto autorizada (P5.2): bytes por la API con la cookie institucional, sin cache.
 * Nunca se guarda en almacenamiento del navegador; la vista crea y revoca su URL de objeto.
 */
async function obtenerImagen(ruta: string, senal?: AbortSignal): Promise<Resultado<Blob>> {
  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, { credentials: 'same-origin', cache: 'no-store', signal: senal });
  } catch (error) {
    if (senal?.aborted) throw error;
    return { tipo: 'red' };
  }
  if (respuesta.status >= 500) return { tipo: 'servicio' };
  if (!respuesta.ok) return { tipo: 'error', estado: respuesta.status };
  try {
    return { tipo: 'ok', datos: await respuesta.blob() };
  } catch {
    return { tipo: 'servicio' };
  }
}

/**
 * Descarga de un PDF (informes de sede): bytes por la API con la cookie institucional, sin cache. Un error
 * del contrato conserva su codigo y campos; el archivo solo se entrega completo.
 */
async function obtenerArchivo(ruta: string, opciones: Opciones = {}): Promise<Resultado<ArchivoDescargado>> {
  const { metodo = 'GET', cuerpo, senal } = opciones;
  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: cuerpo !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/pdf' } : { Accept: 'application/pdf' },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
      signal: senal,
    });
  } catch (error) {
    if (senal?.aborted) throw error;
    return { tipo: 'red' };
  }
  if (respuesta.status >= 500) return { tipo: 'servicio' };
  if (!respuesta.ok) {
    let codigo: string | undefined;
    let campos: Record<string, string> | undefined;
    try {
      const json = (await respuesta.json()) as { error?: { code?: string; fields?: Record<string, string>; campos?: string[] } };
      codigo = json.error?.code;
      // Los informes nombran los campos rechazados en una lista (`campos`).
      campos = json.error?.fields ?? (Array.isArray(json.error?.campos) ? Object.fromEntries(json.error.campos.map((c) => [c, 'invalido'])) : undefined);
    } catch {
      /* cuerpo no JSON */
    }
    return { tipo: 'error', estado: respuesta.status, codigo, campos };
  }
  try {
    const blob = await respuesta.blob();
    const disposicion = respuesta.headers.get('Content-Disposition') ?? '';
    const nombre = /filename="?([^";]+)"?/.exec(disposicion)?.[1] ?? 'informe.pdf';
    const partes = Number(respuesta.headers.get('X-Informe-Partes') ?? '1');
    return { tipo: 'ok', datos: { blob, nombre, partes: Number.isInteger(partes) && partes > 0 ? partes : 1 } };
  } catch {
    return { tipo: 'servicio' };
  }
}

export const api = {
  // P8: avisos por usuario (campana), Inicio e Historial del panel.
  avisos: (noLeidos: boolean, senal?: AbortSignal) =>
    llamar<{ datos: readonly Aviso[] }>(`/api/v1/avisos?noLeidos=${noLeidos ? 'true' : 'false'}`, { senal }),
  contadorAvisos: (senal?: AbortSignal) => llamar<{ noLeidos: number }>('/api/v1/avisos/contador', { senal }),
  marcarAvisoLeido: (id: string) => llamar<undefined>(`/api/v1/avisos/${enc(id)}/lectura`, { metodo: 'POST' }),
  marcarAvisosLeidos: () => llamar<{ marcados: number }>('/api/v1/avisos/lectura', { metodo: 'POST' }),
  resumenPanel: (senal?: AbortSignal) => llamar<ResumenPanel>('/api/v1/panel/resumen', { senal }),
  indicadoresPanel: (f: FiltroIndicadores, senal?: AbortSignal) => {
    const texto = consultaIndicadores(f);
    return llamar<IndicadoresPanel>(`/api/v1/panel/indicadores${texto ? `?${texto}` : ''}`, { senal });
  },
  /** Solo el administrador: mismas cifras y filtros, en PDF. */
  exportarIndicadores: (f: FiltroIndicadores) => {
    const texto = consultaIndicadores(f);
    return obtenerArchivo(`/api/v1/panel/indicadores/pdf${texto ? `?${texto}` : ''}`);
  },
  historialPanel: (f: FiltroHistorialPanel, senal?: AbortSignal) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (typeof v === 'string' && v !== '') q.set(k, v);
    const texto = q.toString();
    return llamar<HistorialPanel>(`/api/v1/panel/historial${texto ? `?${texto}` : ''}`, { senal });
  },
  historialOrganizacion: (f: { readonly desde?: string; readonly hasta?: string; readonly cursor?: string | null }, senal?: AbortSignal) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (typeof v === 'string' && v !== '') q.set(k, v);
    const texto = q.toString();
    return llamar<HistorialOrganizacion>(`/api/v1/administrador/organizacion/historial${texto ? `?${texto}` : ''}`, { senal });
  },

  contenidoPublico: (senal?: AbortSignal) => llamar<ContenidoPublico>('/api/v1/publico/contenido', { senal }),

  /** Formulario de contacto de la portada; `sitio` es el campo trampa. */
  enviarContacto: (cuerpo: { readonly nombre: string; readonly correo: string; readonly mensaje: string; readonly sitio?: string }) =>
    llamar<{ recibido: true }>('/api/v1/publico/contacto', { metodo: 'POST', cuerpo }),

  iniciarSesion: (correo: string, contrasena: string) =>
    llamar<{ usuario: UsuarioInstitucional; expiresAt: string }>('/api/v1/auth/institucional/sesiones', {
      metodo: 'POST',
      cuerpo: { correo, contrasena },
    }),

  consultarSesion: (senal?: AbortSignal) =>
    llamar<{ usuario: UsuarioInstitucional; expiresAt: string }>('/api/v1/auth/institucional/sesion', { senal }),

  cerrarSesion: () => llamar<undefined>('/api/v1/auth/institucional/sesion', { metodo: 'DELETE' }),

  panel: (rol: Rol, senal?: AbortSignal) =>
    llamar<{ usuario: UsuarioInstitucional; secciones: readonly SeccionPanel[] }>(`/api/v1/${rol}/panel`, { senal }),

  consultarToken: (token: string) =>
    llamar<{ proposito: 'recuperacion' | 'activacion'; expiresAt: string }>('/api/v1/auth/tokens/consulta', {
      metodo: 'POST',
      cuerpo: { token },
    }),

  activarCuenta: (token: string, contrasena: string) =>
    llamar<undefined>('/api/v1/auth/activaciones', { metodo: 'POST', cuerpo: { token, contrasena } }),

  // Perfil institucional: nombre, contrasena y cambio de correo con verificacion (solo el propio usuario).
  perfilInstitucional: (senal?: AbortSignal) => llamar<PerfilInstitucional>('/api/v1/institucional/perfil', { senal }),
  actualizarNombrePerfil: (nombre: string) =>
    llamar<PerfilInstitucional>('/api/v1/institucional/perfil', { metodo: 'PATCH', cuerpo: { nombre } }),
  cambiarContrasenaPerfil: (contrasenaActual: string, contrasenaNueva: string) =>
    llamar<undefined>('/api/v1/institucional/perfil/contrasena', { metodo: 'POST', cuerpo: { contrasenaActual, contrasenaNueva } }),
  solicitarCambioCorreo: (contrasenaActual: string, correoNuevo: string) =>
    llamar<{ estado: string }>('/api/v1/institucional/perfil/correo', { metodo: 'POST', cuerpo: { contrasenaActual, correoNuevo } }),
  confirmarCambioCorreo: (token: string) =>
    llamar<undefined>('/api/v1/institucional/perfil/correo/confirmaciones', { metodo: 'POST', cuerpo: { token } }),

  // Organizacion: la API decide la autorizacion; el cliente solo traduce resultados.
  instituciones: (senal?: AbortSignal) => llamar<{ instituciones: readonly Institucion[] }>(`${ORG}/instituciones`, { senal }),
  actualizarInstitucion: (id: TipoInstitucion, cambios: { nombre?: string; contacto?: string | null }) =>
    llamar<{ institucion: Institucion }>(`${ORG}/instituciones/${enc(id)}`, { metodo: 'PATCH', cuerpo: cambios }),
  sedes: (senal?: AbortSignal) => llamar<{ sedes: readonly Sede[] }>(`${ORG}/sedes`, { senal }),
  crearSede: (alta: AltaSede) => llamar<{ sede: Sede; operador: OperadorSede }>(`${ORG}/sedes`, { metodo: 'POST', cuerpo: alta }),
  actualizarSede: (id: string, cambios: CambiosSede) =>
    llamar<{ sede: Sede }>(`${ORG}/sedes/${enc(id)}`, { metodo: 'PATCH', cuerpo: cambios }),
  guardarCobertura: (id: string, distritos: readonly string[]) =>
    llamar<{ sede: Sede }>(`${ORG}/sedes/${enc(id)}/cobertura`, { metodo: 'PUT', cuerpo: { distritos } }),
  guardarCompetencias: (id: string, categorias: readonly string[]) =>
    llamar<{ sede: Sede }>(`${ORG}/sedes/${enc(id)}/competencias`, { metodo: 'PUT', cuerpo: { categorias } }),
  habilitarSede: (id: string) => llamar<{ sede: Sede }>(`${ORG}/sedes/${enc(id)}/habilitacion`, { metodo: 'POST' }),
  deshabilitarSede: (id: string) => llamar<{ sede: Sede }>(`${ORG}/sedes/${enc(id)}/habilitacion`, { metodo: 'DELETE' }),
  operadores: (sedeId: string, senal?: AbortSignal) =>
    llamar<{ operadores: readonly OperadorSede[] }>(`${ORG}/sedes/${enc(sedeId)}/operadores`, { senal }),
  agregarOperador: (sedeId: string, datos: { nombre: string; correo: string }) =>
    llamar<{ operador: OperadorSede }>(`${ORG}/sedes/${enc(sedeId)}/operadores`, { metodo: 'POST', cuerpo: datos }),
  cambiarEstadoOperador: (id: string, estado: 'activo' | 'suspendido') =>
    llamar<{ operador: OperadorSede }>(`${ORG}/operadores/${enc(id)}`, { metodo: 'PATCH', cuerpo: { estado } }),
  reenviarInvitacion: (id: string) => llamar<{ estado: 'invitacion_encolada' }>(`${ORG}/operadores/${enc(id)}/invitacion`, { metodo: 'POST' }),
  restablecerContrasenaOperador: (id: string, motivo: string) =>
    llamar<{ estado: 'restablecimiento_encolado' }>(`${ORG}/operadores/${enc(id)}/restablecimiento`, { metodo: 'POST', cuerpo: { motivo } }),
  restablecerContrasena: (token: string, contrasena: string) =>
    llamar<undefined>('/api/v1/auth/contrasena/restablecer', { metodo: 'POST', cuerpo: { token, contrasena } }),
  distritos: (senal?: AbortSignal) =>
    llamar<{ distritos: readonly DistritoCatalogo[] }>('/api/v1/publico/territorio/distritos', { senal }),
  categorias: (senal?: AbortSignal) => llamar<{ categorias: readonly CategoriaCatalogo[] }>('/api/v1/publico/categorias', { senal }),

  // Bandeja del operador y pendientes del administrador (P4.2). Sin consultas periodicas.
  bandeja: (cursor: string | null, senal?: AbortSignal, responsable?: FiltroResponsable) => {
    const q = new URLSearchParams();
    if (responsable && responsable !== 'todos') q.set('responsable', responsable);
    if (cursor) q.set('cursor', cursor);
    const texto = q.toString();
    return llamar<Pagina<FilaBandeja>>(`/api/v1/operador/incidentes${texto ? `?${texto}` : ''}`, { senal });
  },
  resumenIncidente: (id: string, senal?: AbortSignal) => llamar<ResumenIncidente>(`/api/v1/operador/incidentes/${enc(id)}`, { senal }),
  contenidoEvidencia: (id: string, evidenciaId: string, senal?: AbortSignal) =>
    obtenerImagen(`/api/v1/operador/incidentes/${enc(id)}/evidencias/${enc(evidenciaId)}/contenido`, senal),
  // consolidacion-telefono-contacto: solo el responsable de la principal; cada entrega se audita.
  contactoInformante: (id: string, senal?: AbortSignal) =>
    llamar<ContactoInformante>(`/api/v1/operador/incidentes/${enc(id)}/contacto`, { senal }),
  // Evaluacion rapida (P5.1): el detalle solo responde al operador SAMU participante.
  evaluacionSanitaria: (id: string, senal?: AbortSignal) =>
    llamar<DetalleSanitario>(`/api/v1/operador/incidentes/${enc(id)}/evaluacion`, { senal }),
  precisarCondicion: (id: string, cuerpo: PrecisionCondicion) =>
    llamar<ResultadoPrecision>(`/api/v1/operador/incidentes/${enc(id)}/evaluacion`, { metodo: 'POST', cuerpo }),
  pendientesEnrutamiento: (cursor: string | null, senal?: AbortSignal) =>
    llamar<Pagina<PendienteEnrutamiento>>(`${PEN}${cursor ? `?cursor=${enc(cursor)}` : ''}`, { senal }),
  designarSede: (incidenteId: string, datos: { institucion: TipoInstitucion; sedeId: string; motivo: string }) =>
    llamar<ResultadoEnrutamiento>(`${PEN}/${enc(incidenteId)}/designaciones`, { metodo: 'POST', cuerpo: datos }),
  // Atencion institucional (P6): la API autoriza cada accion y decide las permitidas.
  asumirCaso: (id: string) =>
    llamar<{ asignacion: { id: string; institucion: TipoInstitucion; desde: string }; estado: EstadoIncidente }>(
      `/api/v1/operador/incidentes/${enc(id)}/asumir`,
      { metodo: 'POST' },
    ),
  transicionar: (
    id: string,
    cuerpo:
      | { accion: 'iniciar_atencion'; estadoEsperado: EstadoIncidente }
      | { accion: 'cerrar'; estadoEsperado: EstadoIncidente; resultado: ResultadoCierre; motivo: string; resumenCiudadano: string },
  ) =>
    llamar<{ estado: EstadoIncidente; resultado: ResultadoCierre | null }>(`/api/v1/operador/incidentes/${enc(id)}/transiciones`, {
      metodo: 'POST',
      cuerpo,
    }),
  verificar: (id: string, cuerpo: { valor: Exclude<Verificacion, 'SIN_VERIFICAR'>; motivo: string; estadoEsperado: EstadoIncidente }) =>
    llamar<{ verificacion: Verificacion; estado: EstadoIncidente }>(`/api/v1/operador/incidentes/${enc(id)}/verificacion`, {
      metodo: 'POST',
      cuerpo,
    }),
  revisarPrioridad: (id: string, valor: Exclude<Prioridad, 'SIN_EVALUAR'>, motivo: string) =>
    llamar<{ prioridad: Prioridad; origen: 'revisada' }>(`/api/v1/operador/incidentes/${enc(id)}/prioridad`, { metodo: 'POST', cuerpo: { valor, motivo } }),
  // Consolidacion 4 (RF11): correccion de categoria por el responsable de la principal.
  corregirCategoria: (id: string, categoriaId: string, motivo: string) =>
    llamar<{ categoria: string; prioridad: Prioridad; prioridadOrigen: 'propuesta' | 'revisada' | null; conservaAcceso: boolean }>(
      `/api/v1/operador/incidentes/${enc(id)}/categoria`,
      { metodo: 'POST', cuerpo: { categoriaId, motivo } },
    ),
  vincularDuplicado: (id: string, referenciaPrincipal: string, motivo: string) =>
    llamar<{ vinculado: true }>(`/api/v1/operador/incidentes/${enc(id)}/vinculo`, { metodo: 'POST', cuerpo: { referenciaPrincipal, motivo } }),
  // Consolidacion 5 (RF13, modulo Analisis): sugerencias de posibles duplicados del incidente.
  posiblesDuplicados: (id: string, senal?: AbortSignal) =>
    llamar<{ sugerencias: readonly SugerenciaDuplicado[] }>(`/api/v1/operador/incidentes/${enc(id)}/posibles-duplicados`, { senal }),
  descartarSugerencia: (id: string, sugerenciaId: string, motivo: string) =>
    llamar<{ descartada: true }>(
      `/api/v1/operador/incidentes/${enc(id)}/posibles-duplicados/${enc(sugerenciaId)}/descartar`,
      { metodo: 'POST', cuerpo: { motivo } },
    ),
  // Mapa operativo (P7 grupo B) y limites distritales.
  mapaOperativo: (f: { distrito?: string; categoria?: string; periodo: PeriodoOperativo }, senal?: AbortSignal) => {
    const q = new URLSearchParams({ ...(f.distrito ? { distrito: f.distrito } : {}), ...(f.categoria ? { categoria: f.categoria } : {}), periodo: f.periodo });
    return llamar<MapaOperativo>(`/api/v1/operador/mapa?${q.toString()}`, { senal });
  },
  limites: (senal?: AbortSignal) => llamar<LimitesDistritales>('/api/v1/publico/territorio/limites', { senal }),
  // Publicacion controlada (P7).
  publicarIncidente: (id: string, cuerpo: { estadoEsperado: EstadoIncidente; reservada?: boolean; motivoReserva?: string }) =>
    llamar<{ publicacion: { estado: 'VIGENTE'; reservada: boolean; publicadaEn: string; venceEn: string } }>(
      `/api/v1/operador/incidentes/${enc(id)}/publicacion`,
      { metodo: 'POST', cuerpo },
    ),
  retirarPublicacion: (id: string, motivo: string) =>
    llamar<{ retirada: true }>(`/api/v1/operador/incidentes/${enc(id)}/publicacion/retiro`, { metodo: 'POST', cuerpo: { motivo } }),
  reservarPublicacion: (id: string, reservada: boolean, motivo: string) =>
    llamar<{ reservada: boolean }>(`/api/v1/operador/incidentes/${enc(id)}/publicacion/reserva`, { metodo: 'POST', cuerpo: { reservada, motivo } }),
  asignaciones: (senal?: AbortSignal) => llamar<{ elementos: readonly AsignacionAdmin[] }>(ASI, { senal }),
  candidatosReasignacion: (id: string, senal?: AbortSignal) =>
    llamar<{ elementos: readonly CandidatoReasignacion[] }>(`${ASI}/${enc(id)}/candidatos`, { senal }),
  liberarAsignacion: (id: string, motivo: string) =>
    llamar<{ liberada: true }>(`${ASI}/${enc(id)}/liberar`, { metodo: 'POST', cuerpo: { motivo } }),
  reasignarAsignacion: (id: string, operadorId: string, motivo: string) =>
    llamar<{ asignacion: { id: string } }>(`${ASI}/${enc(id)}/reasignar`, { metodo: 'POST', cuerpo: { operadorId, motivo } }),
  reevaluarEnrutamiento: (incidenteId: string) =>
    llamar<ResultadoEnrutamiento>(`${PEN}/${enc(incidenteId)}/reevaluar`, { metodo: 'POST' }),
  // Consolidacion 11: panel del administrador.
  categoriasAdministrador: (senal?: AbortSignal) => llamar<CategoriasAdministracion>(`${ADM}/categorias`, { senal }),
  cambiarCategoria: (id: string, activa: boolean, motivo: string) =>
    llamar<{ categoria: CategoriaCatalogo }>(`${ADM}/categorias/${enc(id)}`, { metodo: 'PATCH', cuerpo: { activa, motivo } }),
  parametrosAlertas: (senal?: AbortSignal) => llamar<ParametrosAlertas>(`${ADM}/reglas/alertas`, { senal }),
  cambiarParametrosAlertas: (radioM: number, antiguedadH: number, motivo: string) =>
    llamar<ParametrosAlertas>(`${ADM}/reglas/alertas`, { metodo: 'PUT', cuerpo: { radioM, antiguedadH, motivo } }),
  parametrosDuplicados: (senal?: AbortSignal) => llamar<ParametrosDuplicados>(`${ADM}/reglas/duplicados`, { senal }),
  cambiarParametrosDuplicados: (distanciaM: number, ventanaMin: number, motivo: string) =>
    llamar<ParametrosDuplicados>(`${ADM}/reglas/duplicados`, { metodo: 'PUT', cuerpo: { distanciaM, ventanaMin, motivo } }),
  reglasEnrutamiento: (senal?: AbortSignal) => llamar<ReglasEnrutamiento>(`${ADM}/reglas/enrutamiento`, { senal }),
  contactosAdministrador: (senal?: AbortSignal) => llamar<ContactosAdministracion>(`${ADM}/contactos`, { senal }),
  crearContacto: (datos: DatosContacto) =>
    llamar<{ contacto: ContactoAdministracion }>(`${ADM}/contactos`, { metodo: 'POST', cuerpo: datos }),
  cambiarContacto: (id: string, cambios: Partial<DatosContacto> | { readonly activo: boolean }) =>
    llamar<{ contacto: ContactoAdministracion }>(`${ADM}/contactos/${enc(id)}`, { metodo: 'PATCH', cuerpo: cambios }),
  buscarCuenta: (correo: string, senal?: AbortSignal) =>
    llamar<{ cuenta: CuentaCiudadana }>(`${ADM}/cuentas?correo=${enc(correo)}`, { senal }),
  cambiarEstadoCuenta: (id: string, estado: 'activo' | 'suspendido', motivo: string) =>
    llamar<{ cuenta: CuentaCiudadana }>(`${ADM}/cuentas/${enc(id)}`, { metodo: 'PATCH', cuerpo: { estado, motivo } }),
  invitarAdministrador: (nombre: string, correo: string) =>
    llamar<{ estado: 'invitacion_encolada' }>(`${ADM}/administradores`, { metodo: 'POST', cuerpo: { nombre, correo } }),
  // panel-admin-reportes-periodo: informes de sede, lista del administrador y restitucion.
  informes: (f: FiltroInformes, senal?: AbortSignal) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (typeof v === 'string' && v !== '') q.set(k, v);
    const texto = q.toString();
    return llamar<{ elementos: readonly InformeSede[] }>(`/api/v1/panel/informes${texto ? `?${texto}` : ''}`, { senal });
  },
  descargarInforme: (id: string) => obtenerArchivo(`/api/v1/panel/informes/${enc(id)}`),
  informeQuincenal: (mes: string, quincena: 1 | 2, parte = 1) =>
    obtenerArchivo('/api/v1/panel/informes/quincenal', { metodo: 'POST', cuerpo: parte === 1 ? { mes, quincena } : { mes, quincena, parte } }),
  incidentesAdministrador: (f: FiltroIncidentesAdministrador, senal?: AbortSignal) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (typeof v === 'string' && v !== '') q.set(k, v);
    const texto = q.toString();
    return llamar<IncidentesAdministrador>(`/api/v1/panel/admin/incidentes${texto ? `?${texto}` : ''}`, { senal });
  },
  restituirIncidente: (id: string, sedeId: string, motivo: string) =>
    llamar<{ id: string; incidenteId: string; sedeId: string; vigenteHasta: string }>(`/api/v1/panel/admin/incidentes/${enc(id)}/restituciones`, {
      metodo: 'POST',
      cuerpo: { sedeId, motivo },
    }),
  retirarRestitucion: (id: string, restitucionId: string, motivo: string) =>
    llamar<{ id: string; incidenteId: string; sedeId: string; retiradaEn: string }>(
      `/api/v1/panel/admin/incidentes/${enc(id)}/restituciones/${enc(restitucionId)}/retiro`,
      { metodo: 'POST', cuerpo: { motivo } },
    ),
};
