import type { ConfigCache } from '../../config/entorno';
import type { Logger } from '../logger';
import { AlmacenMemoria } from './almacen-memoria';
import { AlmacenRedis } from './almacen-redis';
import { crearCache } from './cache';
import type { CachePort } from './cache.port';

/** Elige el adaptador segun la configuracion ya validada. Nunca registra la URL de Redis. */
export function crearCacheAplicacion(config: ConfigCache, logger: Logger): CachePort {
  const almacen =
    config.adaptador === 'redis' && config.urlRedis
      ? new AlmacenRedis({
          url: config.urlRedis,
          alError: (nombre) => logger.registrar({ evento: 'cache', resultado: 'error', error: nombre, detalle: { tipo: 'redis' } }),
        })
      : new AlmacenMemoria();
  logger.registrar({ evento: 'arranque', resultado: config.adaptador === 'redis' ? 'cache_redis' : 'cache_memoria' });
  return crearCache(almacen, { logger });
}
