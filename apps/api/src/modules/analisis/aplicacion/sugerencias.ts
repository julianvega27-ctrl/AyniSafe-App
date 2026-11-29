import type { ConsumidorEventos, EventoPersistido } from '../../../compartido/eventos/eventos';
import { distanciaExpuesta, otroDelPar, parCanonico, validarDescarte } from '../dominio/duplicados';
import type {
  AnalisisRepositorio,
  CatalogosAnalisisPort,
  EnviosAnalisisPort,
  OperacionesAnalisisPort,
  ParticipacionAnalisis,
} from './puertos';

export const CONSUMIDOR_DUPLICADOS = 'analisis.duplicados';
const ENRUTAMIENTO = 'EnrutamientoResuelto';
const HECHO = 'HechoIncidente';
/** Acciones del historial que pueden cerrar o vincular el incidente. */
const ACCIONES_DE_ESTADO: ReadonlySet<string> = new Set(['vincular', 'transicion']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class SinAmbitoAnalisisError extends Error {
  constructor() {
    super('El operador no tiene una sede habilitada');
    this.name = 'SinAmbitoAnalisisError';
  }
}

/** Incidente o sugerencia inexistente o no visible: el mismo 404. */
export class SugerenciaNoDisponibleError extends Error {
  constructor() {
    super('No disponible');
    this.name = 'SugerenciaNoDisponibleError';
  }
}

export class NoResponsableAnalisisError extends Error {
  constructor() {
    super('Solo el responsable de la principal');
    this.name = 'NoResponsableAnalisisError';
  }
}

export class SugerenciaNoPendienteError extends Error {
  constructor() {
    super('La sugerencia ya no esta pendiente');
    this.name = 'SugerenciaNoPendienteError';
  }
}

export interface DependenciasAnalisis {
  readonly repositorio: AnalisisRepositorio;
  readonly operaciones: OperacionesAnalisisPort;
  readonly envios: EnviosAnalisisPort;
  readonly catalogos: CatalogosAnalisisPort;
}

/** Vista de una sugerencia para el operador: sin coordenadas ni datos del informante. */
export interface VistaSugerencia {
  readonly id: string;
  readonly incidente: {
    readonly id: string;
    readonly referencia: string;
    readonly categoria: { readonly id: string; readonly nombre: string | null };
    readonly distrito: { readonly id: string; readonly nombre: string | null } | null;
    readonly estado: string;
    readonly registradoEn: string;
  };
  readonly distanciaM: number;
  readonly diferenciaMin: number;
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const atendible = (p: ParticipacionAnalisis) => p.estado !== 'CERRADO' && !p.vinculado;

/**
 * Sugerencia de posibles duplicados (consolidacion 5, RF13, spec `analisis/sugerencia-duplicados`).
 * El consumidor mantiene la instantanea propia y las sugerencias leyendo el estado actual por las
 * fachadas, de modo que una entrega repetida o un evento antiguo no reescribe un estado pasado.
 */
export class ServicioSugerencias {
  constructor(private readonly d: DependenciasAnalisis) {}

  consumidor(): ConsumidorEventos {
    return { nombre: CONSUMIDOR_DUPLICADOS, tipos: [ENRUTAMIENTO, HECHO], manejar: (e) => this.manejar(e) };
  }

  async manejar(evento: EventoPersistido): Promise<void> {
    const incidenteId = texto(evento.carga.incidenteId) ?? evento.agregadoId;
    if (!UUID.test(incidenteId)) return;
    if (evento.tipo === HECHO) {
      const accion = texto(evento.carga.accion);
      if (!accion || !ACCIONES_DE_ESTADO.has(accion)) return;
      if (accion === 'vincular') {
        // Primero confirma el par: la reevaluacion siguiente deja obsoletas las demas pendientes.
        const principalId = texto(evento.carga.valorNuevo);
        if (principalId && UUID.test(principalId) && principalId !== incidenteId) {
          await this.d.repositorio.confirmar(parCanonico(incidenteId, principalId));
        }
      }
    } else if (evento.tipo !== ENRUTAMIENTO) {
      return;
    }
    await this.evaluar(incidenteId);
  }

  /** Refresca la instantanea y recalcula las sugerencias pendientes del incidente. */
  async evaluar(incidenteId: string): Promise<void> {
    const [estado, ubicacion] = await Promise.all([this.d.operaciones.estado(incidenteId), this.d.envios.ubicacion(incidenteId)]);
    if (!estado || !ubicacion) return;
    const hecho = { incidenteId, categoriaId: estado.categoriaId, ...ubicacion, abierto: estado.abierto, vinculado: estado.vinculado };
    await this.d.repositorio.guardarHecho(hecho);
    if (!estado.abierto || estado.vinculado) {
      await this.d.repositorio.obsoletarPendientes(incidenteId, []);
      return;
    }
    const parametros = await this.d.repositorio.parametrosVigentes();
    const candidatos = await this.d.repositorio.candidatos(hecho, parametros);
    await this.d.repositorio.obsoletarPendientes(incidenteId, candidatos.map((c) => c.incidenteId));
    for (const c of candidatos) {
      await this.d.repositorio.sugerir(parCanonico(incidenteId, c.incidenteId), c, parametros.version);
    }
  }

  /** Sugerencias pendientes del incidente cuyo otro incidente tambien ve la sede del operador. */
  async consultar(operadorId: string, incidenteId: string): Promise<readonly VistaSugerencia[]> {
    const propia = await this.participacion(operadorId, incidenteId);
    if (!atendible(propia)) return [];
    const pendientes = await this.d.repositorio.pendientesDe(incidenteId);
    if (pendientes.length === 0) return [];
    const otros = await this.d.operaciones.visibles(operadorId, pendientes.map((s) => s.otroId));
    if (otros === 'sin_ambito') throw new SinAmbitoAnalisisError();
    const visibles = pendientes.filter((s) => {
      const o = otros.get(s.otroId);
      return o !== undefined && atendible(o);
    });
    if (visibles.length === 0) return [];
    const [categorias, distritos] = await Promise.all([this.d.catalogos.categorias(), this.d.catalogos.distritos()]);
    return visibles.map((s) => {
      const o = otros.get(s.otroId)!;
      return {
        id: s.id,
        incidente: {
          id: s.otroId,
          referencia: o.referencia,
          categoria: { id: o.categoriaId, nombre: categorias.get(o.categoriaId) ?? null },
          distrito: o.distritoId ? { id: o.distritoId, nombre: distritos.get(o.distritoId) ?? null } : null,
          estado: o.estado,
          registradoEn: o.registradoEn.toISOString(),
        },
        distanciaM: distanciaExpuesta(s.distanciaM),
        diferenciaMin: s.diferenciaMin,
      };
    });
  }

  /** Descarte auditado por el responsable activo de la principal (RF13). No cambia el incidente. */
  async descartar(operadorId: string, incidenteId: string, sugerenciaId: string, entrada: unknown): Promise<{ readonly descartada: true }> {
    const { motivo } = validarDescarte(entrada);
    const propia = await this.participacion(operadorId, incidenteId);
    const sugerencia = UUID.test(sugerenciaId) ? await this.d.repositorio.sugerencia(sugerenciaId) : null;
    if (!sugerencia || (sugerencia.menor !== incidenteId && sugerencia.mayor !== incidenteId)) throw new SugerenciaNoDisponibleError();
    const otros = await this.d.operaciones.visibles(operadorId, [otroDelPar(sugerencia, incidenteId)]);
    if (otros === 'sin_ambito') throw new SinAmbitoAnalisisError();
    if (otros.size === 0) throw new SugerenciaNoDisponibleError();
    if (propia.papel !== 'principal' || propia.responsableId !== operadorId || !atendible(propia)) throw new NoResponsableAnalisisError();
    if (sugerencia.estado !== 'pendiente') throw new SugerenciaNoPendienteError();
    if ((await this.d.repositorio.descartar(sugerenciaId, operadorId, motivo)) === 'no_pendiente') throw new SugerenciaNoPendienteError();
    return { descartada: true };
  }

  private async participacion(operadorId: string, incidenteId: string): Promise<ParticipacionAnalisis> {
    if (!UUID.test(incidenteId)) throw new SugerenciaNoDisponibleError();
    const vis = await this.d.operaciones.visibles(operadorId, [incidenteId]);
    if (vis === 'sin_ambito') throw new SinAmbitoAnalisisError();
    const p = vis.get(incidenteId);
    if (!p) throw new SugerenciaNoDisponibleError();
    return p;
  }
}
