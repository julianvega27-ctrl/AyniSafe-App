import type { ConfigCache } from '../../config/entorno';
import type { Logger } from '../logger';
import { AlmacenMemoria } from './almacen-memoria';
import { AlmacenRedis } from './almacen-redis';
import { crearCache } from './cache';
import type { CachePort } from './cache.port';
import type { ContadorVentana } from '../limites/contador-ventana';

/**
 * Elige el adaptador segun la configuracion ya validada. Nunca registra la URL de Redis. Con Redis devuelve
 * tambien su contador de ventana para los limitadores compartidos (despliegue-aws); con memoria, null.
 */
export function crearCacheAplicacion(config: ConfigCache, logger: Logger): { readonly cache: CachePort; readonly contador: ContadorVentana | null } {
  const almacen =
    config.adaptador === 'redis' && config.urlRedis
      ? new AlmacenRedis({
          url: config.urlRedis,
          alError: (nombre) => logger.registrar({ evento: 'cache', resultado: 'error', error: nombre, detalle: { tipo: 'redis' } }),
        })
      : new AlmacenMemoria();
  logger.registrar({ evento: 'arranque', resultado: config.adaptador === 'redis' ? 'cache_redis' : 'cache_memoria' });
  return { cache: crearCache(almacen, { logger }), contador: almacen instanceof AlmacenRedis ? almacen : null };
}
