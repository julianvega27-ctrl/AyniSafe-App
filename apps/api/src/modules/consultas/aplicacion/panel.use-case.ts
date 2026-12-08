/**
 * Inicio e Historial del panel (P8, specs `consultas/resumen-panel` y `consultas/historial-auditoria`).
 * Cifras calculadas en el ambito de cada rol, sin datos de ejemplo. El historial cubre solo acciones
 * sobre incidentes: la auditoria de organizacion esta pendiente y se declara asi.
 */

import type { CachePort } from '../../../compartido/cache/cache.port';
import { ACCIONES_INFORME, type AccionInforme, type AuditoriaInformesPort } from './auditoria-informes.port';

/** Cache de servidor del resumen y los indicadores (spec `plataforma/cache-aplicacion`). Sin ella se calcula siempre. */
export interface CacheConsultas {
  readonly puerto: CachePort;
  readonly ttlResumenMs: number;
  readonly ttlIndicadoresMs: number;
}

export interface AmbitoPanel {
  readonly sedeId: string;
  readonly institucion: string;
  readonly distritos: readonly string[];
  readonly categorias: readonly string[];
}

type PorEstado = { readonly REGISTRADO: number; readonly EN_REVISION: number; readonly EN_ATENCION: number };
type Cerrados = { readonly ATENDIDO: number; readonly DESCARTADO: number };

export interface RecientePanel {
  readonly incidenteId: string;
  readonly referencia: string;
  readonly estado: string;
  readonly categoriaId: string;
  readonly prioridad: string | null;
  readonly registradoEn: Date;
}

export interface FilaHistorialLectura {
  readonly id: string;
  readonly incidenteId: string;
  readonly referencia: string;
  readonly distritoId: string | null;
  readonly accion: string;
  readonly institucion: string;
  readonly actorTipo: 'operador' | 'administrador' | 'sistema';
  readonly actorUsuarioId: string | null;
  readonly valorAnterior: string | null;
  readonly valorNuevo: string | null;
  readonly motivo: string | null;
  readonly creadoEn: Date;
}

export interface FiltroHistorialPanel {
  readonly desde: Date;
  readonly hasta: Date;
  /** Sin `hasta` explicito no hay limite superior: el reloj de la BD puede ir por delante. */
  readonly hastaAbierto?: boolean;
  readonly accion: string | null;
  readonly institucion: string | null;
  readonly distritoId: string | null;
  readonly despuesDe: { readonly creadoEn: Date; readonly id: string } | null;
  readonly limite: number;
  /** Segunda version: INFORMES lista la auditoria de informes y exportaciones en lugar de los incidentes. */
  readonly alcance?: 'INCIDENTES' | 'INFORMES';
}

export interface DependenciasPanel {
  readonly ambito: { de(usuarioId: string): Promise<AmbitoPanel | null> };
  readonly lectura: {
    conteosSede(ambito: AmbitoPanel, operadorId: string, desde: Date): Promise<{
      readonly sinTomar: number;
      readonly mios: number;
      readonly porEstado: PorEstado;
      readonly cerrados7d: Cerrados;
    }>;
    recientesSede(ambito: AmbitoPanel, limite: number): Promise<readonly RecientePanel[]>;
    conteosArea(desde: Date): Promise<{
      readonly porEstado: PorEstado;
      readonly cerrados7d: Cerrados;
      readonly designacionesPendientes: number;
      readonly minutosHastaAsignacion: number | null;
    }>;
    reasignacionesPendientes(): Promise<number>;
    historial(f: FiltroHistorialPanel, ambito: AmbitoPanel | null): Promise<readonly FilaHistorialLectura[]>;
  };
  readonly organizacion: { conteoOperativo(): Promise<{ readonly sedesOperativas: number; readonly operadoresActivos: number }> };
  readonly nombres: {
    categorias(): Promise<ReadonlyMap<string, string>>;
    distritos(): ReadonlyMap<string, string>;
    operadores(ids: readonly string[]): Promise<ReadonlyMap<string, { readonly nombre: string; readonly institucion: string }>>;
    sedes?(): Promise<ReadonlyMap<string, string>>;
  };
  /** Segunda version: auditoria de informes. Sin ella, el alcance INFORMES responde vacio. */
  readonly auditoriaInformes?: AuditoriaInformesPort;
  readonly ahora?: () => Date;
  readonly cache?: CacheConsultas;
}

export class SinAmbitoPanelError extends Error {
  constructor() {
    super('Sede no habilitada');
    this.name = 'SinAmbitoPanelError';
  }
}

export class FiltroHistorialInvalidoError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Filtro de historial no valido');
    this.name = 'FiltroHistorialInvalidoError';
  }
}

export type Consultor = { readonly rol: 'operador' | 'administrador'; readonly usuarioId: string };

const DIA_MS = 24 * 60 * 60 * 1000;
export const PERIODO_MAXIMO_HISTORIAL_MS = 31 * DIA_MS;
export const PAGINA_HISTORIAL = 25;
export const ACCIONES_HISTORIAL = [
  'asumir', 'transicion', 'verificacion', 'liberar', 'reasignar', 'vincular', 'prioridad', 'publicar', 'retirar', 'reservar', 'categoria',
  'restituir', 'retirar_restitucion',
] as const;
const INSTITUCIONES = ['pnp', 'bomberos', 'samu', 'serenazgo'];
/** Acciones cuyo valor es un identificador interno (operador o incidente): no se muestra. */
const SIN_VALORES: ReadonlySet<string> = new Set(['asumir', 'reasignar', 'liberar', 'vincular']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class PanelInstitucional {
  constructor(private readonly d: DependenciasPanel) {}

  private ahora(): Date {
    return this.d.ahora ? this.d.ahora() : new Date();
  }

  async resumen(c: Consultor) {
    const ahora = this.ahora();
    const desde = new Date(ahora.getTime() - 7 * DIA_MS);
    const periodo = { desde: desde.toISOString(), hasta: ahora.toISOString() };
    if (c.rol === 'administrador') {
      const calcular = async () => {
        const [area, reasignaciones, org] = await Promise.all([
          this.d.lectura.conteosArea(desde),
          this.d.lectura.reasignacionesPendientes(),
          this.d.organizacion.conteoOperativo(),
        ]);
        return this.resumenAdministrador(periodo, ahora, area, reasignaciones, org);
      };
      // Solo el resumen del administrador se guarda: es el que recorre toda el area. El del operador incluye
      // sus casos «mios» y se consulta justo despues de actuar, asi que se calcula siempre.
      const k = this.d.cache;
      return k ? k.puerto.cargarSiFalta('resumen', 'resumen:administrador:piloto', k.ttlResumenMs, calcular) : calcular();
    }
    return this.resumenOperador(c, periodo, ahora, desde);
  }

  private resumenAdministrador(
    periodo: { desde: string; hasta: string },
    ahora: Date,
    area: Awaited<ReturnType<DependenciasPanel['lectura']['conteosArea']>>,
    reasignaciones: number,
    org: Awaited<ReturnType<DependenciasPanel['organizacion']['conteoOperativo']>>,
  ) {
    return {
      rol: 'administrador' as const,
      periodo,
      calculadoEn: ahora.toISOString(),
      designacionesPendientes: area.designacionesPendientes,
      reasignacionesPendientes: reasignaciones,
      sedesOperativas: org.sedesOperativas,
      operadoresActivos: org.operadoresActivos,
      porEstado: area.porEstado,
      cerrados7d: area.cerrados7d,
      minutosHastaAsignacion: area.minutosHastaAsignacion,
    };
  }

  private async resumenOperador(c: Consultor, periodo: { desde: string; hasta: string }, ahora: Date, desde: Date) {
    const ambito = await this.d.ambito.de(c.usuarioId);
    if (!ambito) throw new SinAmbitoPanelError();
    const [conteos, recientes, categorias] = await Promise.all([
      this.d.lectura.conteosSede(ambito, c.usuarioId, desde),
      this.d.lectura.recientesSede(ambito, 6),
      this.d.nombres.categorias(),
    ]);
    return {
      rol: 'operador' as const,
      periodo,
      calculadoEn: ahora.toISOString(),
      ...conteos,
      recientes: recientes.map((r) => ({
        id: r.incidenteId,
        referencia: r.referencia,
        estado: r.estado,
        categoria: categorias.get(r.categoriaId) ?? null,
        prioridad: r.prioridad ?? 'SIN_EVALUAR',
        registradoEn: r.registradoEn.toISOString(),
      })),
    };
  }

  /** Valida el filtro de consulta (texto de la URL). Periodo por defecto: ultimos 7 dias. */
  filtro(q: Record<string, unknown>): FiltroHistorialPanel {
    const campos: string[] = [];
    const ahora = this.ahora();
    const fecha = (v: unknown, k: string): Date | null => {
      if (v === undefined) return null;
      const t = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) ? new Date(v) : null;
      if (!t || Number.isNaN(t.getTime())) campos.push(k);
      return t;
    };
    const hastaPedido = fecha(q.hasta, 'hasta');
    const hasta = hastaPedido ?? ahora;
    const desde = fecha(q.desde, 'desde') ?? new Date(hasta.getTime() - 7 * DIA_MS);
    if (desde.getTime() >= hasta.getTime() || hasta.getTime() - desde.getTime() > PERIODO_MAXIMO_HISTORIAL_MS) campos.push('periodo');
    const enumerado = (v: unknown, k: string, validos: readonly string[]): string | null => {
      if (v === undefined || v === '') return null;
      if (typeof v !== 'string' || !validos.includes(v)) campos.push(k);
      return typeof v === 'string' ? v : null;
    };
    const alcance = q.alcance === undefined ? 'INCIDENTES' : enumerado(q.alcance, 'alcance', ['INCIDENTES', 'INFORMES']);
    const informes = alcance === 'INFORMES';
    const accion = enumerado(q.accion, 'accion', informes ? ACCIONES_INFORME : ACCIONES_HISTORIAL);
    const institucion = enumerado(q.institucion, 'institucion', INSTITUCIONES);
    const distritoId = enumerado(q.distritoId, 'distritoId', [...this.d.nombres.distritos().keys()]);
    // La auditoria de informes no tiene institucion ni distrito.
    if (informes && institucion) campos.push('institucion');
    if (informes && distritoId) campos.push('distritoId');
    let despuesDe: FiltroHistorialPanel['despuesDe'] = null;
    if (q.cursor !== undefined) {
      const [instante, id] = typeof q.cursor === 'string' ? q.cursor.split('_') : [];
      const t = instante ? new Date(instante) : null;
      if (!t || Number.isNaN(t.getTime()) || !id || !UUID.test(id)) campos.push('cursor');
      else despuesDe = { creadoEn: t, id };
    }
    for (const k of Object.keys(q)) if (!['desde', 'hasta', 'accion', 'institucion', 'distritoId', 'cursor', 'alcance'].includes(k)) campos.push(k);
    if (campos.length) throw new FiltroHistorialInvalidoError(campos);
    return {
      desde, hasta, hastaAbierto: hastaPedido === null, accion, institucion, distritoId, despuesDe, limite: PAGINA_HISTORIAL,
      alcance: informes ? 'INFORMES' : 'INCIDENTES',
    };
  }

  /**
   * Auditoria de informes (spec `consultas/informes-sede`, «Auditoria de informes»): el operador ve solo las
   * entradas de su sede; el administrador, todas, incluidas las exportaciones de indicadores. Sin contenido
   * de los documentos.
   */
  private async historialInformes(c: Consultor, f: FiltroHistorialPanel) {
    const ambito = c.rol === 'operador' ? await this.d.ambito.de(c.usuarioId) : null;
    if (c.rol === 'operador' && !ambito) throw new SinAmbitoPanelError();
    const a = this.d.auditoriaInformes;
    const filas = a
      ? await a.listar({
          sedeId: ambito?.sedeId ?? null,
          desde: f.desde,
          hasta: f.hastaAbierto ? null : f.hasta,
          accion: f.accion as AccionInforme | null,
          despuesDe: f.despuesDe,
          limite: f.limite + 1,
        })
      : [];
    const pagina = filas.slice(0, f.limite);
    const actores = [...new Set(pagina.map((h) => h.actorUsuarioId).filter((x): x is string => x !== null))];
    const [nombres, sedes] = await Promise.all([
      this.d.nombres.operadores(actores),
      this.d.nombres.sedes ? this.d.nombres.sedes() : Promise.resolve(new Map<string, string>()),
    ]);
    const ultimo = pagina[pagina.length - 1];
    return {
      periodo: { desde: f.desde.toISOString(), hasta: f.hasta.toISOString() },
      alcance: 'INFORMES' as const,
      datos: pagina.map((h) => ({
        id: h.id,
        accion: h.accion,
        sede: h.sedeId ? { id: h.sedeId, nombre: sedes.get(h.sedeId) ?? null } : null,
        periodoDesde: h.periodoDesde,
        periodoHasta: h.periodoHasta,
        actorTipo: h.actorTipo,
        // El operador no ve el nombre del administrador; el administrador ve los nombres de los operadores.
        actorNombre: h.actorTipo === 'operador' && h.actorUsuarioId ? (nombres.get(h.actorUsuarioId)?.nombre ?? null) : null,
        instante: h.creadoEn.toISOString(),
      })),
      siguiente: filas.length > f.limite && ultimo ? `${ultimo.creadoEn.toISOString()}_${ultimo.id}` : null,
    };
  }

  async historial(c: Consultor, f: FiltroHistorialPanel) {
    if (f.alcance === 'INFORMES') return this.historialInformes(c, f);
    const ambito = c.rol === 'operador' ? await this.d.ambito.de(c.usuarioId) : null;
    if (c.rol === 'operador' && !ambito) throw new SinAmbitoPanelError();
    const filas = await this.d.lectura.historial({ ...f, limite: f.limite + 1 }, ambito);
    const pagina = filas.slice(0, f.limite);
    const actores = [...new Set(pagina.map((h) => h.actorUsuarioId).filter((x): x is string => x !== null))];
    const nombres = await this.d.nombres.operadores(actores);
    const distritos = this.d.nombres.distritos();
    const ultimo = pagina[pagina.length - 1];
    return {
      periodo: { desde: f.desde.toISOString(), hasta: f.hasta.toISOString() },
      alcance: 'INCIDENTES' as const,
      datos: pagina.map((h) => {
        const propio = c.rol === 'administrador' || h.institucion === ambito?.institucion;
        const actor = h.actorUsuarioId ? nombres.get(h.actorUsuarioId) : undefined;
        // Motivo: solo la institucion que lo escribio; al administrador, solo los de administradores.
        const motivo = c.rol === 'administrador' ? (h.actorTipo === 'administrador' ? h.motivo : null) : h.institucion === ambito?.institucion ? h.motivo : null;
        return {
          id: h.id,
          incidenteId: c.rol === 'operador' ? h.incidenteId : null,
          referencia: h.referencia,
          distrito: h.distritoId ? (distritos.get(h.distritoId) ?? null) : null,
          accion: h.accion,
          institucion: h.institucion,
          actorTipo: h.actorTipo,
          actorNombre: propio && actor ? actor.nombre : null,
          valorAnterior: SIN_VALORES.has(h.accion) ? null : h.valorAnterior,
          valorNuevo: SIN_VALORES.has(h.accion) ? null : h.valorNuevo,
          motivo,
          instante: h.creadoEn.toISOString(),
        };
      }),
      siguiente: filas.length > f.limite && ultimo ? `${ultimo.creadoEn.toISOString()}_${ultimo.id}` : null,
    };
  }
}
