/**
 * Restitucion de un incidente archivado al panel de una sede (spec `consultas/archivo-panel`, «Restitucion
 * por el administrador»). Solo el administrador, con motivo de 10 a 500 caracteres, por 30 dias y retirable
 * antes con motivo. No cambia el estado del incidente, ni sus plazos de conservacion, ni concede al
 * administrador permisos de atencion. La fila (Consultas) y su entrada del historial (Operaciones) se
 * escriben en una sola transaccion.
 */
import type { ContextoTransaccional, UnidadDeTrabajo } from '../../../compartido/transaccion';
import { estaArchivado, type ArchivoPanelPort } from './archivo-panel.port';
import type { Consultor } from './panel.use-case';

export const DIAS_RESTITUCION = 30;
const DIA_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface RestitucionVigente {
  readonly id: string;
  readonly incidenteId: string;
  readonly sedeId: string;
  readonly vigenteHasta: Date;
}

/** Tabla `restituciones_panel` (Consultas). Los metodos con `tx` corren dentro de la transaccion. */
export interface RestitucionesRepositorio {
  /** Serializa las altas y retiros del mismo incidente y sede (bloqueo de la transaccion). */
  bloquear(tx: ContextoTransaccional, incidenteId: string, sedeId: string): Promise<void>;
  vigente(tx: ContextoTransaccional, incidenteId: string, sedeId: string, ahora: Date): Promise<RestitucionVigente | null>;
  /** Bloquea la fila hasta el fin de la transaccion: dos retiros simultaneos no se pisan. */
  vigentePorId(tx: ContextoTransaccional, id: string, incidenteId: string, ahora: Date): Promise<RestitucionVigente | null>;
  crear(
    tx: ContextoTransaccional,
    r: { readonly incidenteId: string; readonly sedeId: string; readonly motivo: string; readonly actorUsuarioId: string; readonly vigenteHasta: Date },
  ): Promise<string>;
  retirar(tx: ContextoTransaccional, id: string, r: { readonly motivo: string; readonly actorUsuarioId: string; readonly retiradaEn: Date }): Promise<void>;
}

export interface DependenciasRestituciones {
  /** Operaciones: cierre efectivo y participaciones vigentes; null si el incidente no existe. */
  readonly incidente: (id: string) => Promise<{
    readonly cierre: Date | null;
    readonly sedes: readonly { readonly sedeId: string; readonly institucion: string }[];
  } | null>;
  /** Operaciones: entrada del historial en la misma transaccion. */
  readonly historial: {
    registrar(
      tx: ContextoTransaccional,
      e: {
        readonly incidenteId: string;
        readonly accion: 'restituir' | 'retirar_restitucion';
        readonly actorUsuarioId: string;
        readonly institucion: string;
        readonly vigenteHasta: Date;
        readonly motivo: string;
      },
    ): Promise<void>;
  };
  readonly archivo: ArchivoPanelPort;
  readonly repositorio: RestitucionesRepositorio;
  readonly unidad: UnidadDeTrabajo;
  readonly ahora?: () => Date;
}

export class RestitucionNoPermitidaError extends Error {
  constructor() {
    super('Solo el administrador restituye incidentes');
    this.name = 'RestitucionNoPermitidaError';
  }
}
export class RestitucionInvalidaError extends Error {
  constructor(readonly campos: readonly string[]) {
    super('Datos de restitucion no validos');
    this.name = 'RestitucionInvalidaError';
  }
}
export class IncidenteInexistenteError extends Error {
  constructor() {
    super('Incidente inexistente');
    this.name = 'IncidenteInexistenteError';
  }
}
export class SedeNoParticipanteError extends Error {
  constructor() {
    super('La sede no participa en el incidente');
    this.name = 'SedeNoParticipanteError';
  }
}
export class IncidenteNoArchivadoError extends Error {
  constructor() {
    super('El incidente no esta archivado para la sede');
    this.name = 'IncidenteNoArchivadoError';
  }
}
export class RestitucionVigenteError extends Error {
  constructor(readonly vigenteHasta: Date) {
    super('Ya hay una restitucion vigente');
    this.name = 'RestitucionVigenteError';
  }
}
export class RestitucionInexistenteError extends Error {
  constructor() {
    super('Restitucion inexistente o ya sin efecto');
    this.name = 'RestitucionInexistenteError';
  }
}

function motivoDe(cuerpo: unknown, campos: string[]): string {
  const v = cuerpo && typeof cuerpo === 'object' ? (cuerpo as Record<string, unknown>).motivo : undefined;
  const m = typeof v === 'string' ? v.trim() : '';
  if (m.length < 10 || m.length > 500) campos.push('motivo');
  return m;
}

export class RestituirIncidentes {
  constructor(private readonly d: DependenciasRestituciones) {}

  private ahora() {
    return this.d.ahora ? this.d.ahora() : new Date();
  }

  async restituir(c: Consultor, incidenteId: string, cuerpo: unknown) {
    if (c.rol !== 'administrador') throw new RestitucionNoPermitidaError();
    if (!UUID.test(incidenteId)) throw new IncidenteInexistenteError();
    const campos: string[] = [];
    const extra = cuerpo && typeof cuerpo === 'object' ? Object.keys(cuerpo).filter((k) => k !== 'sedeId' && k !== 'motivo') : [];
    campos.push(...extra);
    const sedeId = cuerpo && typeof cuerpo === 'object' ? (cuerpo as Record<string, unknown>).sedeId : undefined;
    if (typeof sedeId !== 'string' || !UUID.test(sedeId)) campos.push('sedeId');
    const motivo = motivoDe(cuerpo, campos);
    if (campos.length) throw new RestitucionInvalidaError(campos);
    const sede = sedeId as string;

    const inc = await this.d.incidente(incidenteId);
    if (!inc) throw new IncidenteInexistenteError();
    const participacion = inc.sedes.find((s) => s.sedeId === sede);
    if (!participacion) throw new SedeNoParticipanteError();
    const ahora = this.ahora();
    const archivo = await this.d.archivo.deSede(sede, ahora);
    const previa = archivo.restituciones.get(incidenteId);
    if (previa) throw new RestitucionVigenteError(previa);
    if (!estaArchivado(archivo, incidenteId, inc.cierre)) throw new IncidenteNoArchivadoError();

    const vigenteHasta = new Date(ahora.getTime() + DIAS_RESTITUCION * DIA_MS);
    const id = await this.d.unidad.enTransaccion(async (tx) => {
      await this.d.repositorio.bloquear(tx, incidenteId, sede);
      const otra = await this.d.repositorio.vigente(tx, incidenteId, sede, ahora);
      if (otra) throw new RestitucionVigenteError(otra.vigenteHasta);
      const nueva = await this.d.repositorio.crear(tx, { incidenteId, sedeId: sede, motivo, actorUsuarioId: c.usuarioId, vigenteHasta });
      await this.d.historial.registrar(tx, {
        incidenteId, accion: 'restituir', actorUsuarioId: c.usuarioId, institucion: participacion.institucion, vigenteHasta, motivo,
      });
      return nueva;
    });
    return { id, incidenteId, sedeId: sede, vigenteHasta: vigenteHasta.toISOString() };
  }

  async retirar(c: Consultor, incidenteId: string, restitucionId: string, cuerpo: unknown) {
    if (c.rol !== 'administrador') throw new RestitucionNoPermitidaError();
    if (!UUID.test(incidenteId) || !UUID.test(restitucionId)) throw new RestitucionInexistenteError();
    const campos: string[] = [];
    if (cuerpo && typeof cuerpo === 'object') campos.push(...Object.keys(cuerpo).filter((k) => k !== 'motivo'));
    const motivo = motivoDe(cuerpo, campos);
    if (campos.length) throw new RestitucionInvalidaError(campos);
    const inc = await this.d.incidente(incidenteId);
    if (!inc) throw new RestitucionInexistenteError();
    const ahora = this.ahora();
    const r = await this.d.unidad.enTransaccion(async (tx) => {
      const actual = await this.d.repositorio.vigentePorId(tx, restitucionId, incidenteId, ahora);
      if (!actual) throw new RestitucionInexistenteError();
      await this.d.repositorio.retirar(tx, restitucionId, { motivo, actorUsuarioId: c.usuarioId, retiradaEn: ahora });
      const institucion = inc.sedes.find((s) => s.sedeId === actual.sedeId)?.institucion;
      if (institucion) {
        await this.d.historial.registrar(tx, {
          incidenteId, accion: 'retirar_restitucion', actorUsuarioId: c.usuarioId, institucion, vigenteHasta: actual.vigenteHasta, motivo,
        });
      }
      return actual;
    });
    return { id: r.id, incidenteId, sedeId: r.sedeId, retiradaEn: ahora.toISOString() };
  }
}
