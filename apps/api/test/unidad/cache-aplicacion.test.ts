import { describe, expect, it } from '@jest/globals';
import { AlmacenMemoria } from '../../src/compartido/cache/almacen-memoria';
import { crearCache, VERSION_ESQUEMA_CACHE } from '../../src/compartido/cache/cache';
import type { AlmacenCache } from '../../src/compartido/cache/cache.port';
import type { EventoLog, Logger } from '../../src/compartido/logger';
import { cargarConfigCache } from '../../src/config/entorno';
import {
  ConsultarIndicadores,
  type ConteosIndicadores,
  type DependenciasIndicadores,
} from '../../src/modules/consultas/aplicacion/indicadores.use-case';
import { PanelInstitucional, type AmbitoPanel, type DependenciasPanel } from '../../src/modules/consultas/aplicacion/panel.use-case';

/** Cambio `cache-resumen-indice`: cache de aplicacion detras de un puerto (spec `plataforma/cache-aplicacion`). */

class Registro implements Logger {
  readonly eventos: EventoLog[] = [];
  registrar(e: EventoLog): void {
    this.eventos.push(e);
  }
}

const pausa = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

describe('cargarConfigCache', () => {
  it('sin Redis usa la memoria con los TTL por defecto', () => {
    expect(cargarConfigCache({})).toEqual({ adaptador: 'memoria', ttlResumenMs: 30_000, ttlIndicadoresMs: 60_000 });
  });

  it('con REDIS_URL usa Redis', () => {
    expect(cargarConfigCache({ REDIS_URL: 'redis://localhost:6379' })).toMatchObject({ adaptador: 'redis', urlRedis: 'redis://localhost:6379' });
  });

  it('redis forzado sin URL y URL invalida fallan sin mostrar la URL', () => {
    expect(() => cargarConfigCache({ CACHE_ADAPTADOR: 'redis' })).toThrow('REDIS_URL');
    let mensaje = '';
    try {
      cargarConfigCache({ REDIS_URL: 'http://usuario:clave-secreta@host' });
    } catch (e) {
      mensaje = (e as Error).message;
    }
    expect(mensaje).toContain('REDIS_URL');
    expect(mensaje).not.toContain('clave-secreta');
  });

  describe('varias instancias (despliegue-aws)', () => {
    const urlTls = 'rediss://usuario:clave-secreta@cache.interna:6379';
    const mensajeDe = (env: NodeJS.ProcessEnv): string => {
      try {
        cargarConfigCache(env);
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    };

    it('sin REDIS_URL no arranca y nombra la variable', () => {
      expect(mensajeDe({ API_INSTANCIAS_MULTIPLES: '1' })).toBe('Configuracion incompleta: API_INSTANCIAS_MULTIPLES=1 exige REDIS_URL');
    });

    it('no admite forzar la memoria ni Redis sin TLS, sin mostrar la URL', () => {
      expect(mensajeDe({ API_INSTANCIAS_MULTIPLES: '1', REDIS_URL: urlTls, CACHE_ADAPTADOR: 'memoria' })).toContain('CACHE_ADAPTADOR=memoria');
      const sinTls = mensajeDe({ API_INSTANCIAS_MULTIPLES: '1', REDIS_URL: 'redis://usuario:clave-secreta@cache.interna:6379' });
      expect(sinTls).toContain('rediss://');
      expect(sinTls).not.toContain('clave-secreta');
    });

    it('con Redis TLS usa el adaptador compartido', () => {
      expect(cargarConfigCache({ API_INSTANCIAS_MULTIPLES: '1', REDIS_URL: urlTls })).toMatchObject({ adaptador: 'redis', urlRedis: urlTls });
    });

    it('con una instancia (0 o sin definir) mantiene el comportamiento actual y rechaza otros valores', () => {
      expect(cargarConfigCache({ API_INSTANCIAS_MULTIPLES: '0' }).adaptador).toBe('memoria');
      expect(mensajeDe({ API_INSTANCIAS_MULTIPLES: 'si' })).toContain('API_INSTANCIAS_MULTIPLES');
    });
  });

  it('rechaza adaptador y TTL fuera de rango', () => {
    expect(() => cargarConfigCache({ CACHE_ADAPTADOR: 'otro' })).toThrow('CACHE_ADAPTADOR');
    expect(() => cargarConfigCache({ CACHE_TTL_RESUMEN_S: '0' })).toThrow('CACHE_TTL_RESUMEN_S');
    expect(cargarConfigCache({ CACHE_TTL_INDICADORES_S: '120' }).ttlIndicadoresMs).toBe(120_000);
  });
});

describe('AlmacenMemoria', () => {
  it('vence con el reloj controlado y descarta la entrada mas antigua al llenarse', async () => {
    let t = 1000;
    const a = new AlmacenMemoria(() => t, 2);
    await a.escribir('a', '1', 100);
    await a.escribir('b', '2', 1000);
    expect(await a.leer('a')).toBe('1');
    t += 101;
    expect(await a.leer('a')).toBeNull();
    await a.escribir('c', '3', 1000);
    await a.escribir('d', '4', 1000);
    expect(await a.leer('b')).toBeNull();
    expect(await a.leer('d')).toBe('4');
  });

  it('borra por prefijo', async () => {
    const a = new AlmacenMemoria();
    await a.escribir('resumen:x', '1', 1000);
    await a.escribir('indicadores:x', '2', 1000);
    await a.borrarPrefijo('resumen:');
    expect(await a.leer('resumen:x')).toBeNull();
    expect(await a.leer('indicadores:x')).toBe('2');
  });
});

describe('crearCache', () => {
  it('sirve la segunda lectura desde la cache y registra acierto y fallo sin la clave', async () => {
    const log = new Registro();
    const cache = crearCache(new AlmacenMemoria(), { logger: log });
    let calculos = 0;
    const cargar = async () => ({ n: ++calculos });
    expect(await cache.cargarSiFalta('resumen', 'resumen:administrador:piloto', 1000, cargar)).toEqual({ n: 1 });
    expect(await cache.cargarSiFalta('resumen', 'resumen:administrador:piloto', 1000, cargar)).toEqual({ n: 1 });
    expect(calculos).toBe(1);
    expect(log.eventos.map((e) => e.resultado)).toEqual(['fallo', 'acierto']);
    expect(JSON.stringify(log.eventos)).not.toContain('piloto');
    expect(log.eventos[0]).toMatchObject({ evento: 'cache', detalle: { tipo: 'resumen' } });
  });

  it('recalcula al vencer la entrada', async () => {
    let t = 0;
    const cache = crearCache(new AlmacenMemoria(() => t), { logger: new Registro() });
    let calculos = 0;
    const cargar = async () => ++calculos;
    await cache.cargarSiFalta('x', 'k', 30_000, cargar);
    t = 29_999;
    expect(await cache.cargarSiFalta('x', 'k', 30_000, cargar)).toBe(1);
    t = 30_001;
    expect(await cache.cargarSiFalta('x', 'k', 30_000, cargar)).toBe(2);
  });

  it('veinte llamadas concurrentes comparten un solo calculo', async () => {
    const cache = crearCache(new AlmacenMemoria(), { logger: new Registro() });
    let calculos = 0;
    const cargar = async () => {
      calculos++;
      await pausa(20);
      return 'ok';
    };
    const r = await Promise.all(Array.from({ length: 20 }, () => cache.cargarSiFalta('x', 'k', 1000, cargar)));
    expect(calculos).toBe(1);
    expect(new Set(r)).toEqual(new Set(['ok']));
  });

  it('descarta entradas de otra version del esquema', async () => {
    const almacen = new AlmacenMemoria();
    await almacen.escribir('k', JSON.stringify({ v: VERSION_ESQUEMA_CACHE + 1, d: 'viejo' }), 1000);
    const cache = crearCache(almacen, { logger: new Registro() });
    expect(await cache.cargarSiFalta('x', 'k', 1000, async () => 'nuevo')).toBe('nuevo');
  });

  it('con el almacen caido calcula directamente, sin error, y registra el fallo sin secretos', async () => {
    const caido: AlmacenCache = {
      leer: async () => {
        throw Object.assign(new Error('ECONNREFUSED redis://u:secreto@h'), { name: 'SocketClosedUnexpectedlyError' });
      },
      escribir: async () => {
        throw new Error('no');
      },
      borrarPrefijo: async () => {
        throw new Error('no');
      },
      cerrar: async () => undefined,
    };
    const log = new Registro();
    const cache = crearCache(caido, { logger: log });
    expect(await cache.cargarSiFalta('resumen', 'k', 1000, async () => 42)).toBe(42);
    await expect(cache.borrarPrefijo('resumen:')).resolves.toBeUndefined();
    expect(log.eventos.some((e) => e.resultado === 'error')).toBe(true);
    expect(JSON.stringify(log.eventos)).not.toContain('secreto');
  });

  it('con el almacen sin respuesta espera solo el plazo y calcula', async () => {
    const colgado: AlmacenCache = {
      leer: () => new Promise<string | null>(() => undefined),
      escribir: () => new Promise<void>(() => undefined),
      borrarPrefijo: async () => undefined,
      cerrar: async () => undefined,
    };
    const cache = crearCache(colgado, { logger: new Registro(), esperaMaximaMs: 30 });
    const t0 = Date.now();
    expect(await cache.cargarSiFalta('resumen', 'k', 1000, async () => 'directo')).toBe('directo');
    expect(Date.now() - t0).toBeLessThan(500);
  });

  it('un error del calculo se propaga y no se guarda', async () => {
    const cache = crearCache(new AlmacenMemoria(), { logger: new Registro() });
    await expect(cache.cargarSiFalta('x', 'k', 1000, async () => Promise.reject(new Error('base caida')))).rejects.toThrow('base caida');
    expect(await cache.cargarSiFalta('x', 'k', 1000, async () => 'bien')).toBe('bien');
  });
});

const AMBITO = (sedeId: string): AmbitoPanel => ({ sedeId, institucion: 'pnp', distritos: ['d1'], categorias: ['c1'] });
const ESTADOS = { REGISTRADO: 1, EN_REVISION: 2, EN_ATENCION: 3 };
const CERRADOS = { ATENDIDO: 4, DESCARTADO: 5 };

function panelConCache(hora: { t: number }, contadores: { area: number; sede: Record<string, number> }, ttlMs = 30_000) {
  const cache = crearCache(new AlmacenMemoria(() => hora.t), { logger: new Registro() });
  const deps = {
    ambito: { de: async (u: string) => AMBITO(u === 'op-b' ? 'sede-b' : 'sede-a') },
    lectura: {
      conteosArea: async () => {
        contadores.area++;
        return { porEstado: ESTADOS, cerrados7d: CERRADOS, designacionesPendientes: 0, minutosHastaAsignacion: null };
      },
      reasignacionesPendientes: async () => 0,
      conteosSede: async (a: AmbitoPanel, operadorId: string) => {
        contadores.sede[a.sedeId] = (contadores.sede[a.sedeId] ?? 0) + 1;
        return { sinTomar: 7, mios: operadorId === 'op-a' ? 3 : 0, porEstado: ESTADOS, cerrados7d: CERRADOS };
      },
      recientesSede: async () => [],
    },
    organizacion: { conteoOperativo: async () => ({ sedesOperativas: 2, operadoresActivos: 3 }) },
    nombres: { categorias: async () => new Map(), distritos: () => new Map(), operadores: async () => new Map() },
    ahora: () => new Date(hora.t),
    cache: { puerto: cache, ttlResumenMs: ttlMs, ttlIndicadoresMs: 60_000 },
  } as unknown as DependenciasPanel;
  return new PanelInstitucional(deps);
}

describe('PanelInstitucional.resumen con cache', () => {
  it('el administrador recibe el mismo instante de calculo dentro del TTL y uno nuevo al vencer', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const cont = { area: 0, sede: {} };
    const panel = panelConCache(hora, cont);
    const admin = { rol: 'administrador' as const, usuarioId: 'adm' };
    const a = await panel.resumen(admin);
    hora.t += 10_000;
    const b = await panel.resumen(admin);
    expect(b.calculadoEn).toBe(a.calculadoEn);
    expect(cont.area).toBe(1);
    hora.t += 21_000;
    const c = await panel.resumen(admin);
    expect(c.calculadoEn).not.toBe(a.calculadoEn);
    expect(cont.area).toBe(2);
  });

  it('el operador nunca se sirve de la cache: cada uno ve sus casos «mios» y su sede', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const cont = { area: 0, sede: {} as Record<string, number> };
    const panel = panelConCache(hora, cont);
    const a1 = await panel.resumen({ rol: 'operador', usuarioId: 'op-a' });
    const a2 = await panel.resumen({ rol: 'operador', usuarioId: 'op-a' });
    const b = await panel.resumen({ rol: 'operador', usuarioId: 'op-b' });
    expect(a1).toMatchObject({ rol: 'operador', mios: 3 });
    expect(b).toMatchObject({ rol: 'operador', mios: 0 });
    expect(a2.calculadoEn).toBe(a1.calculadoEn);
    expect(cont.sede['sede-a']).toBe(2);
    expect(cont.sede['sede-b']).toBe(1);
    expect(cont.area).toBe(0);
  });

  it('el administrador tras un operador recibe las cifras del area, no las de la sede', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const cont = { area: 0, sede: {} };
    const panel = panelConCache(hora, cont);
    await panel.resumen({ rol: 'operador', usuarioId: 'op-a' });
    const admin = await panel.resumen({ rol: 'administrador', usuarioId: 'adm' });
    expect(admin).toMatchObject({ rol: 'administrador', sedesOperativas: 2, operadoresActivos: 3 });
    expect(admin).not.toHaveProperty('mios');
  });
});

const CONTEOS: ConteosIndicadores = {
  total: 20,
  porDistrito: [{ distritoId: 'd1', conteo: 20 }],
  porCategoria: [{ categoriaId: 'c1', conteo: 3 }, { categoriaId: 'c2', conteo: 17 }],
  porDiaSemana: [],
  porFranja: [],
  atendidos: 12,
  descartados: 2,
  asignados: 20,
  promedioMinutosAsignacion: 4.5,
  porPrioridad: [],
  serie: [],
  cerradosConTiempo: 0,
  promedioMinutosCierre: null,
  medianaMinutosCierre: null,
  abiertosMas90: 0,
  duplicados: 0,
  prioridadCorregida: 0,
  enRevision: 0,
  porInstitucion: [],
  porSede: [],
};

function indicadoresConCache(hora: { t: number }, llamadas: { n: number }, conteos: ConteosIndicadores = CONTEOS) {
  const cache = crearCache(new AlmacenMemoria(() => hora.t), { logger: new Registro() });
  const deps = {
    ambito: { de: async (u: string) => AMBITO(u === 'op-b' ? 'sede-b' : 'sede-a') },
    lectura: {
      // Cuenta calculos: la lectura del periodo anterior del administrador (sin ambito ni institucion y sede) no suma.
      indicadores: async (ambito: unknown, consulta: { porInstitucionYSede: boolean }) => {
        if (ambito !== null || consulta.porInstitucionYSede) llamadas.n++;
        return conteos;
      },
    },
    nombres: { categorias: async () => new Map([['c1', 'Robo'], ['c2', 'Incendio']]), distritos: () => new Map([['d1', 'Ayacucho']]) },
    ahora: () => new Date(hora.t),
    cache: { puerto: cache, ttlResumenMs: 30_000, ttlIndicadoresMs: 60_000 },
  } as unknown as DependenciasIndicadores;
  return new ConsultarIndicadores(deps);
}

describe('ConsultarIndicadores con cache', () => {
  it('mismo rol, ambito y periodo comparten el resultado; otro periodo o sede lo recalcula', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const llamadas = { n: 0 };
    const ind = indicadoresConCache(hora, llamadas);
    const op = { rol: 'operador' as const, usuarioId: 'op-a' };
    const a = await ind.ejecutar(op, 30);
    hora.t += 20_000;
    const b = await ind.ejecutar(op, 30);
    expect(b.calculadoEn).toBe(a.calculadoEn);
    expect(llamadas.n).toBe(1);
    await ind.ejecutar(op, 7);
    expect(llamadas.n).toBe(2);
    await ind.ejecutar({ rol: 'operador', usuarioId: 'op-b' }, 30);
    expect(llamadas.n).toBe(3);
    await ind.ejecutar({ rol: 'administrador', usuarioId: 'adm' }, 30);
    expect(llamadas.n).toBe(4);
  });

  it('el resultado guardado ya trae el umbral aplicado: la dimension oculta sigue oculta', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const ind = indicadoresConCache(hora, { n: 0 });
    const op = { rol: 'operador' as const, usuarioId: 'op-a' };
    const primera = await ind.ejecutar(op, 30);
    const segunda = await ind.ejecutar(op, 30);
    expect(segunda).toEqual(primera);
    expect(segunda.porCategoria.some((c) => 'oculto' in c && c.oculto)).toBe(true);
    expect(JSON.stringify(segunda)).not.toContain('"valor":3,');
  });

  it('el rango y los filtros forman parte de la clave; con y sin cache el resultado es el mismo', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const llamadas = { n: 0 };
    const ind = indicadoresConCache(hora, llamadas);
    const admin = { rol: 'administrador' as const, usuarioId: 'adm' };
    const atendidos = ind.consulta({ periodo: '30', resultado: 'ATENDIDO' }, 'administrador');
    const conCache = await ind.ejecutar(admin, atendidos);
    await ind.ejecutar(admin, atendidos);
    expect(llamadas.n).toBe(1);
    await ind.ejecutar(admin, ind.consulta({ periodo: '30', resultado: 'DESCARTADO' }, 'administrador'));
    await ind.ejecutar(admin, ind.consulta({ desde: '2026-01-01', hasta: '2026-01-31' }, 'administrador'));
    expect(llamadas.n).toBe(3);
    const sinCache = await ind.calcular(admin, atendidos, null);
    expect(sinCache).toEqual(conCache);
    // El administrador recibe las cifras completas (sin umbral); el operador, ocultas.
    expect(JSON.stringify(conCache)).toContain('"valor":3');
  });

  it('vencido el TTL recalcula', async () => {
    const hora = { t: Date.parse('2026-12-02T10:00:00Z') };
    const llamadas = { n: 0 };
    const ind = indicadoresConCache(hora, llamadas);
    const admin = { rol: 'administrador' as const, usuarioId: 'adm' };
    await ind.ejecutar(admin, 30);
    hora.t += 61_000;
    await ind.ejecutar(admin, 30);
    expect(llamadas.n).toBe(2);
  });
});
