import { createClient } from 'redis';
import type { ContadorVentana } from '../limites/contador-ventana';
import type { AlmacenCache } from './cache.port';

export interface OpcionesRedis {
  readonly url: string;
  /** Prefijo de todas las claves, para compartir un Redis con otros servicios. */
  readonly prefijo?: string;
  /** Recibe solo el nombre del error, nunca su mensaje (puede incluir la URL). */
  readonly alError?: (nombre: string) => void;
}

/**
 * Almacen sobre Redis. Sin cola offline: si el servicio no esta disponible, las operaciones fallan de
 * inmediato y la cache degrada al calculo directo. Reconexion con espera creciente acotada.
 */
export class AlmacenRedis implements AlmacenCache, ContadorVentana {
  private readonly cliente;
  private readonly prefijo: string;
  private cerrado = false;

  constructor(o: OpcionesRedis) {
    this.prefijo = o.prefijo ?? 'ayni:';
    this.cliente = createClient({
      url: o.url,
      disableOfflineQueue: true,
      // Devolver un Error detiene la reconexion: tras cerrar no debe quedar ningun intento pendiente.
      socket: {
        connectTimeout: 2000,
        reconnectStrategy: (intentos: number) => (this.cerrado ? new Error('cache cerrada') : Math.min(intentos * 200, 5000)),
      },
    });
    this.cliente.on('error', (e: unknown) => o.alError?.(e instanceof Error ? e.name : 'desconocido'));
    // La conexion no bloquea el arranque: hasta que haya enlace, la cache degrada.
    this.cliente.connect().catch((e: unknown) => o.alError?.(e instanceof Error ? e.name : 'desconocido'));
  }

  async leer(clave: string): Promise<string | null> {
    return this.cliente.get(this.prefijo + clave);
  }

  async escribir(clave: string, valor: string, ttlMs: number): Promise<void> {
    await this.cliente.set(this.prefijo + clave, valor, { PX: ttlMs });
  }

  /**
   * Contador de ventana fija para los limitadores compartidos (despliegue-aws). INCR, PEXPIRE NX (la ventana
   * empieza con el primer incremento) y PTTL en una sola transaccion. Sin enlace, rechaza de inmediato.
   */
  async incrementar(clave: string, ventanaMs: number): Promise<{ cantidad: number; restanteMs: number }> {
    const llave = `${this.prefijo}limite:${clave}`;
    const [cantidad, , restante] = (await this.cliente.multi().incr(llave).pExpire(llave, ventanaMs, 'NX').pTTL(llave).exec()) as unknown as [
      number,
      unknown,
      number,
    ];
    return { cantidad: Number(cantidad), restanteMs: Number(restante) > 0 ? Number(restante) : ventanaMs };
  }

  async borrarPrefijo(prefijo: string): Promise<void> {
    const llaves: string[] = [];
    for await (const lote of this.cliente.scanIterator({ MATCH: `${this.prefijo}${prefijo}*`, COUNT: 100 })) {
      llaves.push(...(Array.isArray(lote) ? lote : [lote]));
    }
    if (llaves.length > 0) await this.cliente.unlink(llaves);
  }

  async cerrar(): Promise<void> {
    if (this.cerrado) return;
    this.cerrado = true;
    // Sin enlace listo (reconectando) no hay a quien despedirse: se destruye el cliente y se detiene la reconexion.
    if (this.cliente.isReady) {
      await this.cliente.quit().catch(() => undefined);
    }
    // Siempre se destruye: aun con el cliente cerrado limpia el intento de conexion y la reconexion pendientes.
    try {
      this.cliente.destroy();
    } catch {
      /* ya estaba destruido */
    }
  }
}
