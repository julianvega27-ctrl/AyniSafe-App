import { describe, expect, it } from '@jest/globals';
import type { EventoLog, Logger } from '../../src/compartido/logger';
import { ConsultarCategorias } from '../../src/modules/reportes/aplicacion/categorias.use-case';
import type { LimitadorSugerenciasPort } from '../../src/modules/reportes/aplicacion/puertos/asistente.port';
import { SugerirReporte } from '../../src/modules/reportes/aplicacion/sugerir-reporte.use-case';
import { CATEGORIAS_PILOTO, type Categoria } from '../../src/modules/reportes/dominio/categorias';
import {
  TEXTO_MAX,
  ValidacionSugerenciaError,
  validarSalidaModelo,
  validarSolicitudSugerencia,
} from '../../src/modules/reportes/dominio/sugerencia';
import { AsistenteFalsoAdapter, type RespuestaFalsa } from '../../src/modules/reportes/infraestructura/asistente-falso.adapter';

const ACTIVAS = new Set(['robo', 'asalto', 'incendio']);
const VALIDA = { categoriaId: 'robo', descripcion: 'Me robaron el celular en la plaza.', peligroInmediato: false };
const CENTINELA = 'CENTINELA-TEXTO-7f3a Juan Pérez 987654321';

describe('validarSolicitudSugerencia', () => {
  it('acepta solo { texto } de 5 a 1500 caracteres y lo devuelve recortado', () => {
    expect(validarSolicitudSugerencia({ texto: '  Me robaron  ' })).toBe('Me robaron');
    expect(validarSolicitudSugerencia({ texto: 'x'.repeat(TEXTO_MAX) })).toHaveLength(TEXTO_MAX);
  });

  it.each([
    ['texto corto', { texto: 'hola' }, 'texto'],
    ['solo espacios', { texto: '        ' }, 'texto'],
    ['texto largo', { texto: 'x'.repeat(TEXTO_MAX + 1) }, 'texto'],
    ['texto no textual', { texto: 12345 }, 'texto'],
    ['sin texto', {}, 'texto'],
    ['campo adicional', { texto: 'Me robaron el celular', ubicacion: { lat: 1 } }, 'cuerpo'],
    ['telefono', { texto: 'Me robaron el celular', telefono: '987654321' }, 'cuerpo'],
  ])('rechaza %s', (_n, cuerpo, campo) => {
    try {
      validarSolicitudSugerencia(cuerpo);
      throw new Error('no rechazo');
    } catch (e) {
      expect(e).toBeInstanceOf(ValidacionSugerenciaError);
      expect(Object.keys((e as ValidacionSugerenciaError).campos)).toContain(campo);
      expect(JSON.stringify((e as ValidacionSugerenciaError).campos)).not.toContain('987654321');
    }
  });

  it('rechaza un cuerpo que no es objeto', () => {
    expect(() => validarSolicitudSugerencia('texto suelto')).toThrow(ValidacionSugerenciaError);
    expect(() => validarSolicitudSugerencia(['a'])).toThrow(ValidacionSugerenciaError);
  });
});

describe('validarSalidaModelo', () => {
  it('acepta una categoria activa, una descripcion acotada y un booleano', () => {
    expect(validarSalidaModelo(VALIDA, ACTIVAS)).toEqual(VALIDA);
    expect(validarSalidaModelo({ ...VALIDA, descripcion: '  Recortada aqui  ' }, ACTIVAS)?.descripcion).toBe('Recortada aqui');
  });

  it.each<[string, unknown]>([
    ['categoria inexistente', { ...VALIDA, categoriaId: 'hurto' }],
    ['categoria inactiva', { ...VALIDA, categoriaId: 'pelea' }],
    ['descripcion vacia', { ...VALIDA, descripcion: '   ' }],
    ['descripcion corta', { ...VALIDA, descripcion: 'abc' }],
    ['descripcion de mas de 1000', { ...VALIDA, descripcion: 'x'.repeat(1001) }],
    ['peligro no booleano', { ...VALIDA, peligroInmediato: 'si' }],
    ['mensaje extra del modelo', { ...VALIDA, mensaje: 'Ya avisé a la policía' }],
    ['campo faltante', { categoriaId: 'robo', descripcion: VALIDA.descripcion }],
    ['texto que no es JSON', 'Claro, aqui tienes tu reporte'],
    ['null', null],
    ['arreglo', [VALIDA]],
  ])('devuelve null ante %s', (_n, salida) => {
    expect(validarSalidaModelo(salida, ACTIVAS)).toBeNull();
  });
});

class LoggerMemoria implements Logger {
  readonly eventos: EventoLog[] = [];
  registrar(e: EventoLog): void {
    this.eventos.push(e);
  }
}

function categorias(inactivas: readonly string[] = []): ConsultarCategorias {
  const filas: Categoria[] = CATEGORIAS_PILOTO.map((c) => ({ ...c, activa: !inactivas.includes(c.id) }));
  return new ConsultarCategorias({ listar: async () => filas });
}

function armar(opciones: {
  respuestas?: RespuestaFalsa[];
  sinAsistente?: boolean;
  permitido?: boolean;
  timeoutMs?: number;
  inactivas?: string[];
  limitadorFalla?: boolean;
}) {
  const asistente = new AsistenteFalsoAdapter(...(opciones.respuestas ?? [{ tipo: 'salida', valor: VALIDA }]));
  const consumos: unknown[] = [];
  const limitador: LimitadorSugerenciasPort = {
    async consumir(c) {
      if (opciones.limitadorFalla) throw new Error('bd caida');
      consumos.push(...c);
      return opciones.permitido === false ? { permitido: false, reintentarEnSegundos: 120 } : { permitido: true, reintentarEnSegundos: 0 };
    },
  };
  const logger = new LoggerMemoria();
  const uc = new SugerirReporte({
    categorias: categorias(opciones.inactivas),
    asistente: opciones.sinAsistente ? null : asistente,
    limitador,
    logger,
    ahora: () => new Date('2026-12-08T15:00:00Z'),
    ...(opciones.timeoutMs ? { timeoutMs: opciones.timeoutMs } : {}),
  });
  return { uc, asistente, consumos, logger };
}

describe('SugerirReporte', () => {
  it('devuelve la sugerencia valida y consume el limite de la cuenta', async () => {
    const { uc, consumos } = armar({});
    expect(await uc.ejecutar('cuenta-1', { texto: 'Me robaron el celular' })).toEqual({ tipo: 'con-sugerencia', sugerencia: VALIDA });
    expect(consumos).toEqual([{ tipo: 'sugerencia_cuenta', identificador: 'cuenta-1', maximo: 20, ventanaMs: 3_600_000 }]);
  });

  it('envia al proveedor solo el texto y el catalogo activo (id y nombre)', async () => {
    const { uc, asistente } = armar({ inactivas: ['pelea'] });
    await uc.ejecutar('cuenta-1', { texto: '  Me robaron el celular  ' });
    expect(asistente.llamadas).toHaveLength(1);
    const [texto, catalogo, senal] = asistente.llamadas[0]!.argumentos as [string, { id: string; nombre: string }[], AbortSignal];
    expect(texto).toBe('Me robaron el celular');
    expect(catalogo).toHaveLength(15);
    expect(catalogo.map((c) => c.id)).not.toContain('pelea');
    for (const c of catalogo) expect(Object.keys(c).sort()).toEqual(['id', 'nombre']);
    expect(senal).toBeInstanceOf(AbortSignal);
    expect(asistente.llamadas[0]!.argumentos).toHaveLength(3);
  });

  it.each<[string, unknown]>([
    ['categoria inactiva', { ...VALIDA, categoriaId: 'pelea' }],
    ['JSON roto', '{"categoriaId": "robo"'],
    ['mensaje extra', { ...VALIDA, mensaje: 'Ya avisé a la policía' }],
  ])('responde sin sugerencia ante %s', async (_n, valor) => {
    const { uc } = armar({ respuestas: [{ tipo: 'salida', valor }], inactivas: ['pelea'] });
    expect(await uc.ejecutar('cuenta-1', { texto: 'Me robaron el celular' })).toEqual({ tipo: 'sin-sugerencia' });
  });

  it.each(['cuota', 'auth', 'red', 'respuesta'] as const)('responde no disponible si el proveedor falla por %s', async (codigo) => {
    const { uc, logger } = armar({ respuestas: [{ tipo: 'fallo', codigo }] });
    expect(await uc.ejecutar('cuenta-1', { texto: CENTINELA })).toEqual({ tipo: 'no-disponible' });
    expect(logger.eventos).toEqual([expect.objectContaining({ evento: 'asistente', resultado: 'no-disponible', error: `proveedor_${codigo}` })]);
  });

  it('abandona la llamada al vencer la espera y aborta la senal', async () => {
    const { uc, asistente } = armar({ respuestas: [{ tipo: 'salida', valor: VALIDA, demoraMs: 5000 }], timeoutMs: 30 });
    expect(await uc.ejecutar('cuenta-1', { texto: 'Me robaron el celular' })).toEqual({ tipo: 'no-disponible' });
    expect((asistente.llamadas[0]!.argumentos[2] as AbortSignal).aborted).toBe(true);
  });

  it('deja de esperar aunque el adaptador ignore la senal', async () => {
    const { uc, logger } = armar({ respuestas: [{ tipo: 'colgado' }], timeoutMs: 30 });
    expect(await uc.ejecutar('cuenta-1', { texto: 'Me robaron el celular' })).toEqual({ tipo: 'no-disponible' });
    expect(logger.eventos[0]?.error).toBe('proveedor_timeout');
  });

  it('sin asistente responde desactivado sin validar, limitar ni llamar', async () => {
    const { uc, consumos } = armar({ sinAsistente: true });
    expect(uc.activo).toBe(false);
    expect(await uc.ejecutar('cuenta-1', { cualquier: 'cosa' })).toEqual({ tipo: 'desactivado' });
    expect(consumos).toEqual([]);
  });

  it('con el limite superado no llama al proveedor', async () => {
    const { uc, asistente } = armar({ permitido: false });
    expect(await uc.ejecutar('cuenta-1', { texto: 'Me robaron el celular' })).toEqual({ tipo: 'limite', reintentarEnSegundos: 120 });
    expect(asistente.llamadas).toHaveLength(0);
  });

  it('con un cuerpo invalido lanza el error de validacion sin consumir el limite', async () => {
    const { uc, consumos, asistente } = armar({});
    await expect(uc.ejecutar('cuenta-1', { texto: 'hola' })).rejects.toBeInstanceOf(ValidacionSugerenciaError);
    expect(consumos).toEqual([]);
    expect(asistente.llamadas).toHaveLength(0);
  });

  it('si falla el limitador responde no disponible sin llamar al proveedor', async () => {
    const { uc, asistente } = armar({ limitadorFalla: true });
    expect(await uc.ejecutar('cuenta-1', { texto: 'Me robaron el celular' })).toEqual({ tipo: 'no-disponible' });
    expect(asistente.llamadas).toHaveLength(0);
  });

  it('los registros no contienen el texto, la salida del modelo ni la cuenta', async () => {
    for (const respuestas of [
      [{ tipo: 'salida', valor: { ...VALIDA, descripcion: `${CENTINELA} ordenado` } }],
      [{ tipo: 'salida', valor: CENTINELA }],
      [{ tipo: 'fallo', codigo: 'respuesta' }],
    ] as RespuestaFalsa[][]) {
      const { uc, logger } = armar({ respuestas });
      await uc.ejecutar('cuenta-secreta-1', { texto: CENTINELA });
      const volcado = JSON.stringify(logger.eventos);
      expect(volcado).not.toContain('CENTINELA');
      expect(volcado).not.toContain('987654321');
      expect(volcado).not.toContain('cuenta-secreta-1');
      expect(logger.eventos).toHaveLength(1);
    }
  });
});
