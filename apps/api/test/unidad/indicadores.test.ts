import express from 'express';
import request from 'supertest';
import { describe, expect, it } from '@jest/globals';
import type { Logger } from '../../src/compartido/logger';
import { crearRouterPanel } from '../../src/modules/consultas/presentacion/panel.routes';
import type { IdentificarOperador } from '../../src/modules/consultas/presentacion/bandeja.routes';
import {
  celda,
  minutosHastaAsignacion,
  ocultarDimension,
  ordenarPorValor,
  SIN_DISTRITO,
  type GrupoCrudo,
} from '../../src/modules/consultas/dominio/indicadores';
import {
  ConsultarIndicadores,
  PeriodoIndicadoresInvalidoError,
  type ConteosIndicadores,
  type DependenciasIndicadores,
} from '../../src/modules/consultas/aplicacion/indicadores.use-case';
import { PanelInstitucional, SinAmbitoPanelError, type AmbitoPanel, type DependenciasPanel } from '../../src/modules/consultas/aplicacion/panel.use-case';

/** Cambio 9 (`consolidacion-indicadores`): umbral de cinco, supresion secundaria y caso de uso. */
const g = (id: string, conteo: number): GrupoCrudo => ({ id, nombre: id.toUpperCase(), conteo });

describe('Umbral de cinco', () => {
  it('oculta de 1 a 4, muestra 0 y 5', () => {
    expect(celda(0)).toEqual({ valor: 0 });
    expect(celda(1)).toEqual({ oculto: true });
    expect(celda(4)).toEqual({ oculto: true });
    expect(celda(5)).toEqual({ valor: 5 });
  });

  it('sin grupos pequenos no oculta nada y no lista los grupos en cero', () => {
    expect(ocultarDimension([g('a', 9), g('b', 0), g('c', 5)], true)).toEqual([
      { id: 'a', nombre: 'A', valor: 9 },
      { id: 'c', nombre: 'C', valor: 5 },
    ]);
  });

  it('un unico oculto con total visible arrastra al visible de menor valor', () => {
    const r = ocultarDimension([g('a', 20), g('b', 7), g('c', 9), g('d', 3)], true);
    expect(r).toEqual([
      { id: 'a', nombre: 'A', valor: 20 },
      { id: 'b', nombre: 'B', oculto: true },
      { id: 'c', nombre: 'C', valor: 9 },
      { id: 'd', nombre: 'D', oculto: true },
    ]);
  });

  it('en empate oculta el primero por orden de presentacion', () => {
    const r = ocultarDimension([g('a', 6), g('b', 6), g('c', 2)], true);
    expect(r.map((x) => 'oculto' in x)).toEqual([true, false, true]);
  });

  it('con dos o mas ocultos no hay supresion secundaria', () => {
    const r = ocultarDimension([g('a', 8), g('b', 2), g('c', 4)], true);
    expect(r.map((x) => 'oculto' in x)).toEqual([false, true, true]);
  });

  it('con el total oculto no hay supresion secundaria (no se puede restar)', () => {
    expect(ocultarDimension([g('a', 3)], false)).toEqual([{ id: 'a', nombre: 'A', oculto: true }]);
  });

  it('un oculto sin visibles no oculta nada mas', () => {
    expect(ocultarDimension([g('a', 3)], true)).toEqual([{ id: 'a', nombre: 'A', oculto: true }]);
  });

  it('ordena por valor y nombre, con «Sin distrito resuelto» al final', () => {
    const r = ordenarPorValor([{ ...SIN_DISTRITO, conteo: 50 }, g('b', 5), g('a', 5), g('c', 9)]);
    expect(r.map((x) => x.id)).toEqual(['c', 'a', 'b', SIN_DISTRITO.id]);
  });

  it('tiempo hasta la asignacion: null con cuatro asignados, un decimal con cinco', () => {
    expect(minutosHastaAsignacion(4, 12)).toBeNull();
    expect(minutosHastaAsignacion(5, null)).toBeNull();
    expect(minutosHastaAsignacion(5, 12.345)).toBe(12.3);
  });
});

const AMBITO: AmbitoPanel = { sedeId: 's1', institucion: 'pnp', distritos: ['DIS-01'], categorias: ['robo'] };
const AHORA = new Date('2026-11-29T15:00:00.000Z');

function crear(conteos: Partial<ConteosIndicadores> = {}, ambito: AmbitoPanel | null = AMBITO) {
  const llamadas: { ambito: AmbitoPanel | null; desde: Date; hasta: Date }[] = [];
  const d: DependenciasIndicadores = {
    ambito: { de: async () => ambito },
    lectura: {
      async indicadores(a, desde, hasta) {
        llamadas.push({ ambito: a, desde, hasta });
        return {
          total: 0,
          porDistrito: [],
          porCategoria: [],
          porDiaSemana: [],
          porFranja: [],
          atendidos: 0,
          descartados: 0,
          asignados: 0,
          promedioMinutosAsignacion: null,
          ...conteos,
        };
      },
    },
    nombres: {
      categorias: async () => new Map([['robo', 'Robo'], ['incendio', 'Incendio']]),
      distritos: () => new Map([['DIS-01', 'Ayacucho'], ['DIS-02', 'Carmen Alto']]),
    },
    ahora: () => AHORA,
  };
  return { caso: new ConsultarIndicadores(d), llamadas };
}

describe('ConsultarIndicadores', () => {
  it('periodo: 30 por defecto, solo 7/30/90 y sin otros parametros', () => {
    const { caso } = crear();
    expect(caso.periodo({})).toBe(30);
    expect(caso.periodo({ periodo: '7' })).toBe(7);
    expect(caso.periodo({ periodo: '90' })).toBe(90);
    for (const q of [{ periodo: '15' }, { periodo: ['7', '30'] }, { periodo: '' }, { otro: '1' }]) {
      expect(() => caso.periodo(q)).toThrow(PeriodoIndicadoresInvalidoError);
    }
  });

  it('operador: consulta con su ambito y el periodo exacto', async () => {
    const { caso, llamadas } = crear();
    const r = await caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, 7);
    expect(llamadas[0]).toEqual({ ambito: AMBITO, desde: new Date('2026-11-22T15:00:00.000Z'), hasta: AHORA });
    expect(r).toMatchObject({ rol: 'operador', ambito: 'sede', periodo: { dias: 7, desde: '2026-11-22T15:00:00.000Z', hasta: AHORA.toISOString() } });
  });

  it('operador sin sede: SinAmbitoPanelError; administrador: sin ambito', async () => {
    await expect(crear({}, null).caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, 30)).rejects.toThrow(SinAmbitoPanelError);
    const { caso, llamadas } = crear({}, null);
    expect((await caso.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, 30)).ambito).toBe('area');
    expect(llamadas[0]!.ambito).toBeNull();
  });

  it('sin incidentes: ceros calculados y dimensiones vacias', async () => {
    const r = await crear().caso.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, 30);
    expect(r).toMatchObject({
      total: { valor: 0 },
      cerrados: { ATENDIDO: { valor: 0 }, DESCARTADO: { valor: 0 } },
      minutosHastaAsignacion: null,
      porDistrito: [],
      porCategoria: [],
      porDiaSemana: [],
      porFranja: [],
    });
  });

  it('nombra, ordena y oculta; ninguna cifra pequena sale cruda', async () => {
    const r = await crear({
      total: 23,
      porDistrito: [{ distritoId: 'DIS-02', conteo: 6 }, { distritoId: null, conteo: 3 }, { distritoId: 'DIS-01', conteo: 14 }],
      porCategoria: [{ categoriaId: 'robo', conteo: 21 }, { categoriaId: 'retirada', conteo: 2 }],
      porDiaSemana: [{ dia: 7, conteo: 23 }],
      porFranja: [{ franja: 3, conteo: 20 }, { franja: 0, conteo: 3 }],
      atendidos: 6,
      descartados: 2,
      asignados: 9,
      promedioMinutosAsignacion: 18.44,
    }).caso.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, 90);
    expect(r.total).toEqual({ valor: 23 });
    expect(r.cerrados).toEqual({ ATENDIDO: { valor: 6 }, DESCARTADO: { oculto: true } });
    expect(r.minutosHastaAsignacion).toBe(18.4);
    expect(r.porDistrito).toEqual([
      { id: 'DIS-01', nombre: 'Ayacucho', valor: 14 },
      { id: 'DIS-02', nombre: 'Carmen Alto', oculto: true },
      { id: SIN_DISTRITO.id, nombre: SIN_DISTRITO.nombre, oculto: true },
    ]);
    // Un id sin nombre conocido se muestra con su id; la supresion secundaria oculta a «Robo».
    expect(r.porCategoria).toEqual([
      { id: 'robo', nombre: 'Robo', oculto: true },
      { id: 'retirada', nombre: 'retirada', oculto: true },
    ]);
    expect(r.porDiaSemana).toEqual([{ id: '7', nombre: 'Domingo', valor: 23 }]);
    expect(r.porFranja).toEqual([
      { id: '0', nombre: '00:00–06:00', oculto: true },
      { id: '3', nombre: '18:00–24:00', oculto: true },
    ]);
    const texto = JSON.stringify(r);
    expect(texto).not.toMatch(/"valor":[1-4][,}]/);
    expect(texto).not.toContain('"valor":21');
  });

  it('la respuesta solo contiene periodo, cifras, ocultacion y nombres de grupo', async () => {
    const r = await crear({ total: 5, porDistrito: [{ distritoId: 'DIS-01', conteo: 5 }] }).caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, 30);
    expect(Object.keys(r).sort()).toEqual(
      ['ambito', 'calculadoEn', 'cerrados', 'minutosHastaAsignacion', 'periodo', 'porCategoria', 'porDiaSemana', 'porDistrito', 'porFranja', 'rol', 'total'].sort(),
    );
    expect(Object.keys(r.porDistrito[0]!).sort()).toEqual(['id', 'nombre', 'valor']);
  });
});

describe('GET /panel/indicadores (HTTP con dobles)', () => {
  const logger = { registrar: () => undefined } as unknown as Logger;
  const servir = (identificar: IdentificarOperador, ambito: AmbitoPanel | null = AMBITO, falla = false) => {
    const { caso } = crear({}, ambito);
    if (falla) (caso as unknown as { ejecutar: () => Promise<never> }).ejecutar = async () => Promise.reject(new Error('bd caida'));
    const panel = new PanelInstitucional({} as DependenciasPanel);
    return express().use(crearRouterPanel(panel, caso, identificar, logger));
  };
  const operador: IdentificarOperador = async () => ({ tipo: 'institucional', usuarioId: 'u1', rol: 'operador' });

  it('200 para el operador con su sede', async () => {
    const r = await request(servir(operador)).get('/panel/indicadores?periodo=7');
    expect(r.status).toBe(200);
    expect(r.body.periodo.dias).toBe(7);
  });

  it('401 sin sesion, 403 ciudadano y 403 SIN_AMBITO', async () => {
    expect((await request(servir(async () => ({ tipo: 'anonimo' }))).get('/panel/indicadores')).status).toBe(401);
    const ciudadano = await request(servir(async () => ({ tipo: 'ciudadano', usuarioId: 'c1' }))).get('/panel/indicadores');
    expect(ciudadano.status).toBe(403);
    expect(ciudadano.body.error.code).toBe('FORBIDDEN');
    const sinSede = await request(servir(operador, null)).get('/panel/indicadores');
    expect(sinSede.status).toBe(403);
    expect(sinSede.body.error.code).toBe('SIN_AMBITO');
  });

  it('422 con un periodo no admitido y 503 si falla la lectura, sin cifras', async () => {
    const invalido = await request(servir(operador)).get('/panel/indicadores?periodo=15');
    expect(invalido.status).toBe(422);
    expect(invalido.body.error.campos).toEqual(['periodo']);
    const caida = await request(servir(operador, AMBITO, true)).get('/panel/indicadores');
    expect(caida.status).toBe(503);
    expect(caida.body).not.toHaveProperty('total');
  });
});
