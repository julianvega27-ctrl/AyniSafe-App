import type { Logger } from '../logger';
import type { AlmacenCache, CachePort } from './cache.port';

/** Cambiar al modificar la forma de un valor guardado: las entradas de otra version se descartan. */
export const VERSION_ESQUEMA_CACHE = 1;

export interface OpcionesCache {
  readonly logger: Logger;
  /** Espera maxima por una operacion del almacen (spec: 200 ms). */
  readonly esperaMaximaMs?: number;
}

class TiempoAgotado extends Error {
  constructor() {
    super('cache sin respuesta');
    this.name = 'CacheTiempoAgotado';
  }
}

function conPlazo<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: NodeJS.Timeout | undefined;
  const plazo = new Promise<never>((_, rechazar) => {
    t = setTimeout(() => rechazar(new TiempoAgotado()), ms);
  });
  return Promise.race([p, plazo]).finally(() => clearTimeout(t));
}

/**
 * Cache sobre un almacen: una sola ejecucion por clave, degradacion sin errores y registro de aciertos y
 * fallos por tipo de entrada (nunca la clave completa). Los valores van como JSON con la version del esquema.
 */
export function crearCache(almacen: AlmacenCache, o: OpcionesCache): CachePort {
  const espera = o.esperaMaximaMs ?? 200;
  const enCurso = new Map<string, Promise<unknown>>();
  const registrar = (tipo: string, resultado: 'acierto' | 'fallo' | 'error', error?: string): void =>
    o.logger.registrar({ evento: 'cache', resultado, detalle: { tipo }, ...(error ? { error } : {}) });

  async function leer<T>(tipo: string, clave: string): Promise<{ valor: T } | null> {
    try {
      const texto = await conPlazo(almacen.leer(clave), espera);
      if (texto === null) return null;
      const sobre = JSON.parse(texto) as { v?: number; d?: T };
      return sobre.v === VERSION_ESQUEMA_CACHE && sobre.d !== undefined ? { valor: sobre.d } : null;
    } catch (e) {
      registrar(tipo, 'error', e instanceof Error ? e.name : 'desconocido');
      return null;
    }
  }

  return {
    async cargarSiFalta<T>(tipo: string, clave: string, ttlMs: number, cargar: () => Promise<T>): Promise<T> {
      const previo = enCurso.get(clave);
      if (previo) return previo as Promise<T>;
      const trabajo = (async (): Promise<T> => {
        const guardado = await leer<T>(tipo, clave);
        if (guardado) {
          registrar(tipo, 'acierto');
          return guardado.valor;
        }
        registrar(tipo, 'fallo');
        const valor = await cargar();
        try {
          await conPlazo(almacen.escribir(clave, JSON.stringify({ v: VERSION_ESQUEMA_CACHE, d: valor }), ttlMs), espera);
        } catch (e) {
          registrar(tipo, 'error', e instanceof Error ? e.name : 'desconocido');
        }
        return valor;
      })().finally(() => enCurso.delete(clave));
      enCurso.set(clave, trabajo);
      return trabajo;
    },
    async borrarPrefijo(prefijo: string): Promise<void> {
      try {
        await conPlazo(almacen.borrarPrefijo(prefijo), espera * 5);
      } catch (e) {
        registrar('prefijo', 'error', e instanceof Error ? e.name : 'desconocido');
      }
    },
    cerrar: () => almacen.cerrar(),
  };
}
