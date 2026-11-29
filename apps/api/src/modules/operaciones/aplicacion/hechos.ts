import type { PublicadorEventos } from '../../../compartido/eventos/eventos';
import type { ContextoTransaccional, UnidadDeTrabajo } from '../../../compartido/transaccion';
import type { AtencionRepositorio, EntradaHistorial } from './atencion';

/** Evento de cada entrada del historial del incidente (P8, spec `operaciones/atencion-institucional`). */
export const EVENTO_HECHO_INCIDENTE = 'HechoIncidente';

/** Valores admitidos en la carga: enumerados e identificadores, sin espacios (validacion del Outbox). */
const VALOR = /^[A-Za-z0-9_.:-]{1,64}$/;
const valor = (v: string | null | undefined): string | null => (v && VALOR.test(v) ? v : null);

/**
 * Decora el repositorio de la atencion: cada `registrar` inserta la fila del historial y, con la misma
 * transaccion, publica `HechoIncidente`. Si la transaccion se revierte no queda ni la entrada ni el
 * evento. La carga nunca lleva el motivo (texto libre). Lo usan la atencion y la publicacion, que
 * escriben su historial por este repositorio.
 */
export function conEventosDeHecho<R extends AtencionRepositorio>(repositorio: R, eventos: PublicadorEventos): R {
  const registrar = async (tx: ContextoTransaccional, entrada: EntradaHistorial): Promise<void> => {
    await repositorio.registrar(tx, entrada);
    await eventos.publicar(tx, {
      tipo: EVENTO_HECHO_INCIDENTE,
      version: 1,
      agregadoId: entrada.incidenteId,
      carga: {
        incidenteId: entrada.incidenteId,
        accion: entrada.accion,
        institucion: entrada.institucion,
        actorTipo: entrada.actorTipo,
        valorAnterior: valor(entrada.valorAnterior),
        valorNuevo: valor(entrada.valorNuevo),
      },
    });
  };
  return new Proxy(repositorio, {
    get(objetivo, propiedad, receptor) {
      if (propiedad === 'registrar') return registrar;
      const v: unknown = Reflect.get(objetivo, propiedad, receptor);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(objetivo) : v;
    },
  });
}

/** Unidad de trabajo que despierta el procesador de entregas tras confirmar cada transaccion. */
export function conDespertar(unidad: UnidadDeTrabajo, despertar: () => void): UnidadDeTrabajo {
  return {
    async enTransaccion<T>(fn: (tx: ContextoTransaccional) => Promise<T>): Promise<T> {
      const r = await unidad.enTransaccion(fn);
      despertar();
      return r;
    },
  };
}
