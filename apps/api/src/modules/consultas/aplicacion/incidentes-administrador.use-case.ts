/**
 * Lista de incidentes del administrador (spec `consultas/incidentes-administrador`, cambio
 * panel-admin-reportes-periodo). Metadatos no sensibles de todo incidente conservado, incluidos los
 * archivados del panel de las sedes, con la indicacion de archivo por sede. Lista cerrada de campos:
 * nunca descripcion, ubicacion, contacto, autor, codigo, fotos, datos sanitarios, motivos ni operadores.
 */
import { codificarCursorFifo, decodificarCursorFifo } from '../../../compartido/cursor-fifo';
import { inicioDiaLima } from '../dominio/indicadores';
import { estaArchivado, SIN_ARCHIVO, type ArchivoPanelPort } from './archivo-panel.port';
import { PeriodoIndicadoresInvalidoError, type ConsultarIndicadores, type FiltrosIndicadores } from './indicadores.use-case';
import type { Consultor } from './panel.use-case';

export const PAGINA_INCIDENTES_ADMIN = 50;
const DIA_MS = 24 * 60 * 60 * 1000;

export interface FilaIncidenteAdmin {
  readonly id: string;
  readonly referencia: string;
  readonly categoriaId: string;
  readonly distritoId: string | null;
  readonly estado: string;
  readonly resultado: string | null;
  readonly prioridad: string;
  readonly prioridadOrigen: string | null;
  readonly registradoEn: Date;
  readonly primeraAsignacion: Date | null;
  readonly cierre: Date | null;
  readonly vinculado: boolean;
  readonly sedes: readonly { readonly sedeId: string; readonly institucion: string; readonly papel: string }[];
}

export interface DependenciasIncidentesAdmin {
  readonly lectura: {
    incidentesAdministrador(f: {
      readonly desde: Date;
      readonly hasta: Date | null;
      readonly filtros: FiltrosIndicadores;
      readonly despuesDe: { readonly registradoEn: Date; readonly id: string } | null;
      readonly limite: number;
    }): Promise<readonly FilaIncidenteAdmin[]>;
  };
  readonly archivo: ArchivoPanelPort;
  readonly nombres: {
    categorias(): Promise<ReadonlyMap<string, string>>;
    distritos(): ReadonlyMap<string, string>;
    sedes?(): Promise<ReadonlyMap<string, string>>;
  };
  readonly ahora?: () => Date;
}

export class ListaAdministradorNoPermitidaError extends Error {
  constructor() {
    super('Solo el administrador consulta la lista de incidentes');
    this.name = 'ListaAdministradorNoPermitidaError';
  }
}

export class ListarIncidentesAdministrador {
  constructor(
    private readonly d: DependenciasIncidentesAdmin,
    /** Reutiliza la validacion de periodo, rango y filtros de los indicadores (mismos parametros). */
    private readonly indicadores: ConsultarIndicadores,
  ) {}

  async ejecutar(c: Consultor, q: Record<string, unknown>) {
    if (c.rol !== 'administrador') throw new ListaAdministradorNoPermitidaError();
    const { cursor: cursorCrudo, ...resto } = q;
    const cursor = cursorCrudo === undefined ? null : decodificarCursorFifo(cursorCrudo);
    const consulta = this.indicadores.consulta(resto, 'administrador');
    if (cursorCrudo !== undefined && !cursor) throw new PeriodoIndicadoresInvalidoError(['cursor']);

    const ahora = this.d.ahora ? this.d.ahora() : new Date();
    const desde = consulta.tipo === 'periodo' ? new Date(ahora.getTime() - consulta.dias * DIA_MS) : inicioDiaLima(consulta.desde);
    const hasta = consulta.tipo === 'periodo' ? null : new Date(inicioDiaLima(consulta.hasta).getTime() + DIA_MS);
    const [filas, archivo, categorias, sedes] = await Promise.all([
      this.d.lectura.incidentesAdministrador({
        desde,
        hasta,
        filtros: consulta.filtros,
        despuesDe: cursor ? { registradoEn: cursor.instante, id: cursor.id } : null,
        limite: PAGINA_INCIDENTES_ADMIN + 1,
      }),
      this.d.archivo.deTodas(ahora),
      this.d.nombres.categorias(),
      this.d.nombres.sedes ? this.d.nombres.sedes() : Promise.resolve(new Map<string, string>()),
    ]);
    const distritos = this.d.nombres.distritos();
    const pagina = filas.slice(0, PAGINA_INCIDENTES_ADMIN);
    const ultima = pagina.at(-1);
    return {
      periodo: { desde: desde.toISOString(), hasta: (hasta ? new Date(hasta.getTime() - 1) : ahora).toISOString() },
      filtros: Object.fromEntries(Object.entries(consulta.filtros).filter(([, v]) => v !== null)),
      elementos: pagina.map((f) => {
        const participaciones = f.sedes.map((s) => {
          const estado = archivo.get(s.sedeId) ?? SIN_ARCHIVO;
          const restituido = estado.restituciones.get(f.id);
          return {
            id: s.sedeId,
            nombre: sedes.get(s.sedeId) ?? null,
            institucion: s.institucion,
            papel: s.papel,
            archivado: estaArchivado(estado, f.id, f.cierre),
            restituidoHasta: restituido ? restituido.toISOString() : null,
            restitucionId: restituido ? (estado.restitucionIds?.get(f.id) ?? null) : null,
          };
        });
        return {
          id: f.id,
          referencia: f.referencia,
          categoria: { id: f.categoriaId, nombre: categorias.get(f.categoriaId) ?? null },
          distrito: f.distritoId ? { id: f.distritoId, nombre: distritos.get(f.distritoId) ?? null } : null,
          institucionPrincipal: f.sedes.find((s) => s.papel === 'principal')?.institucion ?? null,
          sedes: participaciones,
          estado: f.estado,
          resultado: f.resultado,
          prioridad: f.prioridad,
          prioridadOrigen: f.prioridadOrigen,
          registradoEn: f.registradoEn.toISOString(),
          primeraAsignacionEn: f.primeraAsignacion ? f.primeraAsignacion.toISOString() : null,
          cerradoEn: f.cierre ? f.cierre.toISOString() : null,
          vinculado: f.vinculado,
          archivado: participaciones.some((p) => p.archivado),
        };
      }),
      siguiente: filas.length > PAGINA_INCIDENTES_ADMIN && ultima ? codificarCursorFifo({ instante: ultima.registradoEn, id: ultima.id }) : null,
    };
  }
}
