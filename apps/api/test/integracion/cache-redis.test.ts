import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { AlmacenRedis } from '../../src/compartido/cache/almacen-redis';
import { crearCache } from '../../src/compartido/cache/cache';
import type { EventoLog, Logger } from '../../src/compartido/logger';

/**
 * Cambio `cache-resumen-indice` (2.2): adaptador Redis contra un servicio real. Opcional: solo corre con
 * `REDIS_TEST_URL` (por ejemplo `redis://127.0.0.1:6380`). Sin ella, se omite y la evidencia lo declara.
 */
const url = process.env.REDIS_TEST_URL;
const prueba = url ? describe : describe.skip;

class Registro implements Logger {
  readonly eventos: EventoLog[] = [];
  registrar(e: EventoLog): void {
    this.eventos.push(e);
  }
}

const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

prueba('AlmacenRedis (servicio real)', () => {
  // Se crea en beforeAll: el cuerpo de un describe omitido tambien se ejecuta y no debe abrir conexiones.
  const prefijo = `prueba-${Date.now()}:`;
  let almacen: AlmacenRedis;
  beforeAll(() => {
    almacen = new AlmacenRedis({ url: url!, prefijo });
  });
  afterAll(() => almacen.cerrar());

  it('guarda con vencimiento, lee, vence y borra por prefijo', async () => {
    await pausa(300);
    await almacen.escribir('resumen:uno', 'a', 300);
    await almacen.escribir('indicadores:uno', 'b', 5000);
    expect(await almacen.leer('resumen:uno')).toBe('a');
    await pausa(450);
    expect(await almacen.leer('resumen:uno')).toBeNull();
    await almacen.borrarPrefijo('indicadores:');
    expect(await almacen.leer('indicadores:uno')).toBeNull();
  });

  it('la cache comparte un solo calculo entre consultas simultaneas y sirve la segunda desde Redis', async () => {
    const log = new Registro();
    const cache = crearCache(almacen, { logger: log });
    let calculos = 0;
    const cargar = async () => {
      calculos++;
      await pausa(30);
      return { cifras: [1, 2, 3] };
    };
    const r = await Promise.all(Array.from({ length: 20 }, () => cache.cargarSiFalta('resumen', 'resumen:administrador:piloto', 5000, cargar)));
    expect(calculos).toBe(1);
    expect(r.every((x) => x.cifras.length === 3)).toBe(true);
    expect(await cache.cargarSiFalta('resumen', 'resumen:administrador:piloto', 5000, cargar)).toEqual({ cifras: [1, 2, 3] });
    expect(calculos).toBe(1);
    expect(log.eventos.filter((e) => e.resultado === 'acierto')).toHaveLength(1);
    await cache.borrarPrefijo('resumen:');
  });
});

describe('AlmacenRedis sin servicio', () => {
  it('degrada al calculo directo sin error y sin exponer la URL', async () => {
    const log = new Registro();
    const errores: string[] = [];
    const almacen = new AlmacenRedis({ url: 'redis://usuario:clave-secreta@127.0.0.1:1', alError: (n) => errores.push(n) });
    try {
      const cache = crearCache(almacen, { logger: log });
      expect(await cache.cargarSiFalta('resumen', 'k', 1000, async () => 'directo')).toBe('directo');
      expect(JSON.stringify([log.eventos, errores])).not.toContain('clave-secreta');
    } finally {
      await almacen.cerrar();
    }
  });
});
