import type { ConsumidorEventos, EventoPersistido } from '../../../compartido/eventos/eventos';
import { EDAD_MAXIMA_PUSH_MS, HORA_MS, preventivaVigente, VENTANA_PREVENTIVA_MS } from '../dominio/avisos';
import type { ParametrosAlertasPort } from './parametros-alertas';
import { EVENTO_AVISO_CREADO } from './generador-avisos';
import type { AvisosRepositorio, IncidentesAvisoPort, ProveedorPush, UsuariosAvisoPort } from './puertos';

export const CONSUMIDOR_PUSH = 'alertas.push';

/** Fallo transitorio del proveedor: el Outbox reintenta la entrega con espera creciente. */
export class PushTransitorioError extends Error {
  constructor() {
    super('Proveedor push no disponible');
    this.name = 'PushTransitorioError';
  }
}

/**
 * Consumidor `alertas.push` (spec `alertas/push`). Se registra solo con un proveedor configurado.
 * Antes de enviar vuelve a comprobar la caducidad: sin push pasadas 24 h, si el aviso ya se leyo o si
 * el preventivo dejo de estar vigente. Envia solo titulo, mensaje, `avisoId` y `tipo`.
 */
export class EntregaPush {
  constructor(
    private readonly d: {
      readonly repositorio: AvisosRepositorio;
      readonly incidentes: IncidentesAvisoPort;
      readonly usuarios: UsuariosAvisoPort;
      readonly proveedor: ProveedorPush;
      /** Consolidacion 11: la caducidad del preventivo usa la antiguedad vigente tambien al entregar. */
      readonly parametros?: ParametrosAlertasPort;
      readonly ahora?: () => Date;
    },
  ) {}

  consumidor(): ConsumidorEventos {
    return { nombre: CONSUMIDOR_PUSH, tipos: [EVENTO_AVISO_CREADO], manejar: (e) => this.manejar(e) };
  }

  async manejar(evento: EventoPersistido): Promise<void> {
    const ahora = this.d.ahora ? this.d.ahora() : new Date();
    const aviso = await this.d.repositorio.aviso(evento.agregadoId);
    // Repetir una entrega ya resuelta no reenvia (idempotencia por aviso).
    if (!aviso || aviso.pushEstado !== 'pendiente') return;
    if (aviso.leidoEn !== null || ahora.getTime() - aviso.creadoEn.getTime() > EDAD_MAXIMA_PUSH_MS) {
      return this.d.repositorio.marcarPush(aviso.id, 'omitido');
    }
    if (aviso.tipo === 'PREVENTIVA' && aviso.incidenteId) {
      const [pub, datos] = await Promise.all([this.d.incidentes.publicacion(aviso.incidenteId), this.d.incidentes.datos(aviso.incidenteId)]);
      const antiguedadH = (await this.d.parametros?.vigentes())?.antiguedadH ?? VENTANA_PREVENTIVA_MS / HORA_MS;
      if (!preventivaVigente(pub, datos?.estado ?? null, ahora, antiguedadH * HORA_MS)) return this.d.repositorio.marcarPush(aviso.id, 'omitido');
    }
    const todos = await this.d.repositorio.tokens(aviso.usuarioId);
    const vigentes = await this.d.usuarios.sesionesVigentes([...new Set(todos.map((t) => t.sesionId))]);
    const tokens = todos.filter((t) => vigentes.has(t.sesionId));
    if (tokens.length === 0) return this.d.repositorio.marcarPush(aviso.id, 'sin_dispositivo');
    const r = await this.d.proveedor.enviar(
      tokens.map((t) => t.token),
      { titulo: aviso.titulo, mensaje: aviso.mensaje, datos: { avisoId: aviso.id, tipo: aviso.tipo } },
    );
    const invalidos = r.invalidos.map((i) => tokens[i]?.id).filter((x): x is string => x !== undefined);
    if (invalidos.length) await this.d.repositorio.borrarDispositivos(invalidos);
    if (r.exito) return this.d.repositorio.marcarPush(aviso.id, 'enviado');
    if (r.transitorio) throw new PushTransitorioError();
    await this.d.repositorio.marcarPush(aviso.id, invalidos.length === tokens.length ? 'sin_dispositivo' : 'fallido');
  }
}
