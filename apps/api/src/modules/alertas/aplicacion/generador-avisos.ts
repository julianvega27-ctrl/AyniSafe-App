import type { ConsumidorEventos, EventoPersistido, PublicadorEventos } from '../../../compartido/eventos/eventos';
import type { Logger } from '../../../compartido/logger';
import type { UnidadDeTrabajo } from '../../../compartido/transaccion';
import {
  claveAviso,
  plantillaAviso,
  preventivaVigente,
  RADIO_CERCANIA_INICIAL_M,
  HORA_MS,
  VENTANA_PREVENTIVA_MS,
  VIGENCIA_AVISO_MS,
  type ContextoAviso,
  type DatosPlantilla,
  type PrefijoClave,
} from '../dominio/avisos';
import type {
  AvisosRepositorio,
  CatalogosAvisoPort,
  DatosIncidenteAviso,
  IncidentesAvisoPort,
  NuevoAviso,
  UsuariosAvisoPort,
} from './puertos';
import type { ParametrosAlertasPort } from './parametros-alertas';

export const CONSUMIDOR_AVISOS = 'alertas.avisos';
export const EVENTO_AVISO_CREADO = 'AvisoCreado';
const HECHO = 'HechoIncidente';
const ENRUTAMIENTO = 'EnrutamientoResuelto';
/** Consolidacion 12 (C5): eventos de Identidad al retirar la disponibilidad de atencion. */
const OPERADOR_SUSPENDIDO = 'OperadorSuspendido';
const SEDE_DESHABILITADA = 'SedeDeshabilitada';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export interface DependenciasGenerador {
  readonly repositorio: AvisosRepositorio;
  readonly incidentes: IncidentesAvisoPort;
  readonly usuarios: UsuariosAvisoPort;
  readonly catalogos: CatalogosAvisoPort;
  readonly unidadDeTrabajo: UnidadDeTrabajo;
  readonly eventos: PublicadorEventos;
  readonly logger: Logger;
  /** Publica `AvisoCreado` por aviso insertado (solo con proveedor push configurado). */
  readonly conPush?: boolean;
  /**
   * Consolidacion 11: radio y antiguedad vigentes, leidos en cada hecho. Sin el (pruebas sin BD) se usan
   * los valores iniciales del documento 11 §6.
   */
  readonly parametros?: ParametrosAlertasPort;
  readonly ahora?: () => Date;
  /** Despierta el procesador tras confirmar avisos con push. */
  readonly despertarEntregas?: () => void;
}

interface Destinatario {
  readonly usuarioId: string;
  readonly datos: DatosPlantilla;
  readonly prefijo: PrefijoClave;
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/**
 * Consumidor `alertas.avisos` (spec `alertas/avisos`): crea avisos por usuario y hecho a partir de
 * `HechoIncidente` y `EnrutamientoResuelto`. Idempotente: la clave es unica por usuario, asi que una
 * entrega repetida no duplica. Los destinatarios se resuelven con los datos vigentes al procesar.
 */
export class GeneradorAvisos {
  constructor(private readonly d: DependenciasGenerador) {}

  consumidor(): ConsumidorEventos {
    return {
      nombre: CONSUMIDOR_AVISOS,
      tipos: [HECHO, ENRUTAMIENTO, OPERADOR_SUSPENDIDO, SEDE_DESHABILITADA],
      manejar: (e) => this.manejar(e),
    };
  }

  private ahora(): Date {
    return this.d.ahora ? this.d.ahora() : new Date();
  }

  async manejar(evento: EventoPersistido): Promise<void> {
    if (evento.tipo === OPERADOR_SUSPENDIDO || evento.tipo === SEDE_DESHABILITADA) return this.reasignacionPendiente(evento);
    const incidenteId = texto(evento.carga.incidenteId) ?? evento.agregadoId;
    if (!UUID.test(incidenteId)) return;
    if (evento.tipo === ENRUTAMIENTO) return this.enrutamiento(evento, incidenteId);
    if (evento.tipo !== HECHO) return;
    const accion = texto(evento.carga.accion);
    if (accion === 'publicar') return this.preventiva(evento, incidenteId);
    const destinatarios = this.destinatariosDeHecho(accion, evento);
    if (!destinatarios) return;
    const datos = await this.d.incidentes.datos(incidenteId);
    if (!datos) return;
    const lista = destinatarios === 'autor' ? await this.autor(datos, accion, evento) : destinatarios;
    await this.guardar(evento, incidenteId, null, datos, lista);
  }

  /** Destinatarios fijos del hecho, `'autor'` si corresponde al autor o null si no avisa. */
  private destinatariosDeHecho(accion: string | null, e: EventoPersistido): readonly Destinatario[] | 'autor' | null {
    const nuevo = texto(e.carga.valorNuevo);
    const anterior = texto(e.carga.valorAnterior);
    const uuid = (v: string | null): v is string => v !== null && UUID.test(v);
    switch (accion) {
      case 'transicion':
      case 'vincular':
        return 'autor';
      case 'asumir':
        // Solo la asignacion automatica avisa: quien asume ya lo sabe.
        return e.carga.actorTipo === 'sistema' && uuid(nuevo) ? [{ usuarioId: nuevo, datos: { tipo: 'OPERADOR_ASIGNACION' }, prefijo: 'asig' }] : null;
      case 'reasignar':
        return [
          ...(uuid(nuevo) ? [{ usuarioId: nuevo, datos: { tipo: 'OPERADOR_ASIGNACION' } as const, prefijo: 'asig' as const }] : []),
          ...(uuid(anterior) ? [{ usuarioId: anterior, datos: { tipo: 'OPERADOR_REASIGNACION' } as const, prefijo: 'asig' as const }] : []),
        ];
      case 'liberar':
        return uuid(anterior) ? [{ usuarioId: anterior, datos: { tipo: 'OPERADOR_LIBERACION' }, prefijo: 'asig' }] : null;
      default:
        return null;
    }
  }

  /** Autor con cuenta activa y seguimiento activado; el invitado no recibe avisos. */
  private async autor(datos: DatosIncidenteAviso, accion: string | null, e: EventoPersistido): Promise<readonly Destinatario[]> {
    const autor = datos.autorUsuarioId;
    if (!autor) return [];
    const [activos, desactivado] = await Promise.all([
      this.d.usuarios.ciudadanosActivos([autor]),
      this.d.repositorio.seguimientoDesactivado([autor]),
    ]);
    if (!activos.has(autor) || desactivado.has(autor)) return [];
    if (accion === 'vincular') return [{ usuarioId: autor, datos: { tipo: 'AUTOR_VINCULO' }, prefijo: 'autor' }];
    const estado = texto(e.carga.valorNuevo);
    return estado ? [{ usuarioId: autor, datos: { tipo: 'AUTOR_ESTADO', estado }, prefijo: 'autor' }] : [];
  }

  /**
   * Avisos del enrutamiento: operadores activos de las sedes participantes (uno por usuario e
   * incidente: solo los recien incorporados reciben aviso) y administradores si queda pendiente.
   */
  private async enrutamiento(e: EventoPersistido, incidenteId: string): Promise<void> {
    const datos = await this.d.incidentes.datos(incidenteId);
    if (!datos || datos.estado === 'CERRADO') return;
    const participantes = await this.d.incidentes.participantes(incidenteId);
    const operadores = await this.d.usuarios.operadoresDeSedes([...new Set(participantes.map((p) => p.sedeId))]);
    const porSede = new Map(participantes.map((p) => [p.sedeId, p]));
    const porUsuario = new Map<string, Destinatario>();
    for (const o of operadores) {
      const p = porSede.get(o.sedeId);
      if (!p || porUsuario.has(o.usuarioId)) continue;
      porUsuario.set(o.usuarioId, {
        usuarioId: o.usuarioId,
        datos: { tipo: p.origen === 'regla' ? 'OPERADOR_CASO_NUEVO' : 'OPERADOR_INCORPORACION', institucion: p.institucion, papel: p.papel },
        prefijo: 'ruta',
      });
    }
    const lista: Destinatario[] = [...porUsuario.values()];
    if (e.carga.resultado === 'ENRUTAMIENTO_PENDIENTE') {
      for (const admin of await this.d.usuarios.administradoresActivos()) {
        lista.push({ usuarioId: admin, datos: { tipo: 'ADMIN_DESIGNACION', sinDistrito: datos.distritoId === null }, prefijo: 'designa' });
      }
    }
    // Clave por incidente: un aviso por usuario aunque el incidente se reevalue o se designe.
    await this.guardar(e, incidenteId, null, datos, lista, incidenteId);
  }

  /**
   * Consolidacion 12 (C5, design.md D2): aviso a cada administrador activo por cada asignacion del operador
   * suspendido o de la sede deshabilitada que SIGA requiriendo reasignacion al procesar. Clave por asignacion:
   * repetir la entrega o recibir los dos eventos no duplica. El texto no nombra al operador ni la sede.
   */
  private async reasignacionPendiente(e: EventoPersistido): Promise<void> {
    if (!UUID.test(e.agregadoId) || !this.d.incidentes.asignacionesPorReasignar) return;
    const porOperador = e.tipo === OPERADOR_SUSPENDIDO;
    const tareas = (await this.d.incidentes.asignacionesPorReasignar()).filter((a) =>
      porOperador ? a.operadorId === e.agregadoId : a.sedeId === e.agregadoId,
    );
    if (tareas.length === 0) return;
    const admins = await this.d.usuarios.administradoresActivos();
    if (admins.length === 0) return;
    for (const t of tareas) {
      const datos = await this.d.incidentes.datos(t.incidenteId);
      if (!datos || datos.estado === 'CERRADO') continue;
      const lista: Destinatario[] = admins.map((usuarioId) => ({ usuarioId, datos: { tipo: 'ADMIN_REASIGNACION' }, prefijo: 'reasig' }));
      await this.guardar(e, t.incidenteId, null, datos, lista, t.asignacionId);
    }
  }

  /** Preventivo al publicarse (spec `alertas/alertas-preventivas`), con caducidad al generar. */
  private async preventiva(e: EventoPersistido, incidenteId: string): Promise<void> {
    const ahora = this.ahora();
    const [pub, datos, parametros] = await Promise.all([
      this.d.incidentes.publicacion(incidenteId),
      this.d.incidentes.datos(incidenteId),
      this.d.parametros?.vigentes(),
    ]);
    const ventanaMs = (parametros?.antiguedadH ?? VENTANA_PREVENTIVA_MS / HORA_MS) * HORA_MS;
    if (!datos || !pub || !preventivaVigente(pub, datos.estado, ahora, ventanaMs)) {
      this.d.logger.registrar({ evento: 'avisos', resultado: 'preventiva_omitida', detalle: { eventoId: e.id } });
      return;
    }
    const candidatos = (
      await this.d.repositorio.suscriptores({
        categoriaId: pub.categoriaId,
        distritoId: pub.distritoId,
        latitud: pub.latitud,
        longitud: pub.longitud,
        radioM: parametros?.radioM ?? RADIO_CERCANIA_INICIAL_M,
        ahora,
      })
    ).filter((id) => id !== datos.autorUsuarioId);
    const activos = await this.d.usuarios.ciudadanosActivos(candidatos);
    const lista: Destinatario[] = candidatos
      .filter((id) => activos.has(id))
      .map((usuarioId) => ({ usuarioId, datos: { tipo: 'PREVENTIVA', ocurridoEn: pub.ocurridoEn, ahora }, prefijo: 'prev' }));
    await this.guardar(e, incidenteId, pub.distritoId, { ...datos, categoriaId: pub.categoriaId, distritoId: pub.distritoId }, lista, incidenteId);
  }

  /**
   * Inserta los avisos en una transaccion; con push, publica `AvisoCreado` por cada aviso nuevo en la
   * misma transaccion. `idClave` fija la clave (por incidente); si falta, la clave es el evento.
   */
  private async guardar(
    e: EventoPersistido,
    incidenteId: string,
    distritoAviso: string | null,
    datos: DatosIncidenteAviso,
    lista: readonly Destinatario[],
    idClave?: string,
  ): Promise<void> {
    if (lista.length === 0) return;
    const [distritos, categorias] = await Promise.all([this.d.catalogos.distritos(), this.d.catalogos.categorias()]);
    const contexto: ContextoAviso = {
      referencia: datos.referencia,
      categoria: categorias.get(datos.categoriaId) ?? 'Incidente',
      distrito: datos.distritoId ? (distritos.get(datos.distritoId) ?? null) : null,
    };
    const vistos = new Set<string>();
    const avisos: NuevoAviso[] = [];
    for (const x of lista) {
      const clave = claveAviso(x.prefijo, idClave ?? e.id);
      if (vistos.has(`${x.usuarioId}|${clave}`)) continue;
      vistos.add(`${x.usuarioId}|${clave}`);
      const { titulo, mensaje } = plantillaAviso(contexto, x.datos);
      avisos.push({
        usuarioId: x.usuarioId,
        tipo: x.datos.tipo,
        clave,
        incidenteId,
        referencia: x.datos.tipo.startsWith('AUTOR_') ? datos.referencia : null,
        distritoId: distritoAviso,
        titulo,
        mensaje,
      });
    }
    // El aviso se fecha con el instante del hecho: orden fiel y caducidad contada desde el hecho.
    const venceEn = new Date(e.ocurridoEn.getTime() + VIGENCIA_AVISO_MS);
    const insertados = await this.d.unidadDeTrabajo.enTransaccion(async (tx) => {
      const ids = await this.d.repositorio.insertar(tx, { id: e.id, ocurridoEn: e.ocurridoEn }, avisos, venceEn);
      if (this.d.conPush) {
        for (const id of ids) {
          await this.d.eventos.publicar(tx, { tipo: EVENTO_AVISO_CREADO, version: 1, agregadoId: id, carga: { avisoId: id } });
        }
      }
      return ids;
    });
    if (this.d.conPush && insertados.length) this.d.despertarEntregas?.();
  }
}
