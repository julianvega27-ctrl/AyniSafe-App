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
  variacion,
  FiltroIndicadoresNoPermitidoError,
  PeriodoIndicadoresInvalidoError,
  type ConteosIndicadores,
  type DependenciasIndicadores,
  type LecturaIndicadores,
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
  const llamadas: ({ ambito: AmbitoPanel | null } & LecturaIndicadores)[] = [];
  const d: DependenciasIndicadores = {
    ambito: { de: async () => ambito },
    lectura: {
      async indicadores(a, consulta) {
        llamadas.push({ ambito: a, ...consulta });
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
          ...conteos,
        };
      },
    },
    nombres: {
      categorias: async () => new Map([['robo', 'Robo'], ['incendio', 'Incendio']]),
      distritos: () => new Map([['DIS-01', 'Ayacucho'], ['DIS-02', 'Carmen Alto']]),
      sedes: async () => new Map([['11111111-1111-4111-8111-111111111111', 'Comisaría Centro']]),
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
    expect(llamadas[0]).toMatchObject({ ambito: AMBITO, desde: new Date('2026-11-22T15:00:00.000Z'), hasta: null, serie: 'day', porInstitucionYSede: false });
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
    }).caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, 90);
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

  it('administrador: compara con el periodo anterior de igual duracion; el operador no recibe comparacion', async () => {
    const { caso, llamadas } = crear({ total: 18, atendidos: 3, enRevision: 6 }, null);
    const r = await caso.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, 7);
    expect(llamadas).toHaveLength(2);
    expect(llamadas[1]).toMatchObject({ desde: new Date('2026-11-15T15:00:00.000Z'), hasta: new Date('2026-11-22T15:00:00.000Z'), porInstitucionYSede: false });
    expect(r.enRevision).toEqual({ valor: 6 });
    expect(r.comparacion).toEqual({
      periodoAnterior: { desde: '2026-11-15T15:00:00.000Z', hasta: '2026-11-22T14:59:59.999Z' },
      total: { anterior: 18, porcentaje: 0 },
      atendidos: { anterior: 3, porcentaje: 0 },
      enRevision: { anterior: 6, porcentaje: 0 },
    });
    const rango = crear();
    await rango.caso.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, rango.caso.consulta({ desde: '2026-11-01', hasta: '2026-11-30' }, 'administrador'));
    expect(rango.llamadas[1]).toMatchObject({ desde: new Date('2026-10-02T05:00:00.000Z'), hasta: new Date('2026-11-01T05:00:00.000Z') });
    const op = crear({ total: 9 });
    const ro = await op.caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, 7);
    expect(op.llamadas).toHaveLength(1);
    expect(ro).not.toHaveProperty('comparacion');
  });

  it('variacion: porcentaje entero y null sin base en el periodo anterior', () => {
    expect(variacion(18, 16)).toEqual({ anterior: 16, porcentaje: 13 });
    expect(variacion(6, 7)).toEqual({ anterior: 7, porcentaje: -14 });
    expect(variacion(4, 0)).toEqual({ anterior: 0, porcentaje: null });
    expect(variacion(0, 0)).toEqual({ anterior: 0, porcentaje: null });
  });

  it('la respuesta solo contiene periodo, cifras, ocultacion y nombres de grupo', async () => {
    const r = await crear({ total: 5, porDistrito: [{ distritoId: 'DIS-01', conteo: 5 }] }).caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, 30);
    expect(Object.keys(r).sort()).toEqual(
      [
        'abiertosMas90', 'ambito', 'calculadoEn', 'cerrados', 'duplicados', 'filtros', 'limitadoAConservados', 'minutosHastaAsignacion',
        'enRevision', 'minutosHastaCierre', 'periodo', 'porCategoria', 'porDiaSemana', 'porDistrito', 'porFranja', 'porPrioridad', 'prioridadCorregida',
        'rol', 'serie', 'total',
      ].sort(),
    );
    expect(Object.keys(r.porDistrito[0]!).sort()).toEqual(['id', 'nombre', 'valor']);
  });
});

describe('Indicadores, segunda version (rango, filtros, metricas y umbral por rol)', () => {
  const ADMIN = { rol: 'administrador' as const, usuarioId: 'a1' };
  const OPERADOR = { rol: 'operador' as const, usuarioId: 'u1' };

  it('rango libre: limites de Lima, 366 dias como maximo y exclusion con periodo', () => {
    const { caso } = crear();
    expect(caso.consulta({ desde: '2026-01-01', hasta: '2026-06-30' }, 'administrador')).toMatchObject({ tipo: 'rango', desde: '2026-01-01', hasta: '2026-06-30' });
    expect(caso.consulta({ desde: '2025-01-01', hasta: '2025-12-31' }, 'administrador')).toMatchObject({ tipo: 'rango' });
    const fallo = (q: Record<string, unknown>) => {
      try {
        caso.consulta(q, 'administrador');
      } catch (e) {
        return (e as PeriodoIndicadoresInvalidoError).campos;
      }
      return null;
    };
    expect(fallo({ desde: '2025-01-01', hasta: '2026-02-04' })).toEqual(['rango']);
    expect(fallo({ desde: '2026-06-30', hasta: '2026-01-01' })).toEqual(['rango']);
    expect(fallo({ desde: '2026-02-30', hasta: '2026-03-01' })).toEqual(['desde']);
    expect(fallo({ desde: '2026-01-01' })).toEqual(['hasta']);
    expect(fallo({ periodo: '7', desde: '2026-01-01', hasta: '2026-01-02' })).toEqual(['periodo']);
  });

  it('el rango cubre de las 00:00 del primer dia a las 23:59:59.999 del ultimo, en Lima', async () => {
    const { caso, llamadas } = crear();
    const r = await caso.ejecutar(ADMIN, caso.consulta({ desde: '2026-01-01', hasta: '2026-06-30' }, 'administrador'));
    expect(llamadas[0]).toMatchObject({ desde: new Date('2026-01-01T05:00:00.000Z'), hasta: new Date('2026-07-01T05:00:00.000Z'), serie: 'week' });
    expect(r.periodo).toEqual({ dias: null, desde: '2026-01-01T05:00:00.000Z', hasta: '2026-07-01T04:59:59.999Z' });
    expect(r.limitadoAConservados).toBe(true);
  });

  it('filtros: valores admitidos, 422 para los demas y 403 para institucion o sede del operador', async () => {
    const { caso, llamadas } = crear();
    const q = { resultado: 'ATENDIDO', distritoId: 'DIS-01', prioridad: 'ALTA', estado: 'CERRADO', categoriaId: 'robo', institucion: 'bomberos', sedeId: '11111111-1111-4111-8111-111111111111' };
    const r = await caso.ejecutar(ADMIN, caso.consulta(q, 'administrador'));
    expect(llamadas[0]!.filtros).toEqual({ ...q });
    expect(r.filtros).toEqual(q);
    expect(() => caso.consulta({ resultado: 'ABIERTO' }, 'administrador')).toThrow(PeriodoIndicadoresInvalidoError);
    expect(() => caso.consulta({ distritoId: 'DIS-99' }, 'administrador')).toThrow(PeriodoIndicadoresInvalidoError);
    expect(() => caso.consulta({ sedeId: 'no-uuid' }, 'administrador')).toThrow(PeriodoIndicadoresInvalidoError);
    expect(() => caso.consulta({ institucion: 'pnp' }, 'operador')).toThrow(FiltroIndicadoresNoPermitidoError);
    expect(() => caso.consulta({ sedeId: '11111111-1111-4111-8111-111111111111' }, 'operador')).toThrow(FiltroIndicadoresNoPermitidoError);
    expect(caso.consulta({ resultado: 'DESCARTADO' }, 'operador')).toMatchObject({ tipo: 'periodo', dias: 30 });
  });

  it('administrador: cifras completas aunque sean menores de cinco, institucion y sede', async () => {
    const r = await crear({
      total: 3,
      porDistrito: [{ distritoId: 'DIS-01', conteo: 3 }],
      atendidos: 2,
      porInstitucion: [{ institucion: 'bomberos', conteo: 2 }, { institucion: null, conteo: 1 }],
      porSede: [{ sedeId: '11111111-1111-4111-8111-111111111111', conteo: 3 }],
      abiertosMas90: 1,
      duplicados: 2,
      prioridadCorregida: 1,
    }).caso.ejecutar(ADMIN, 30);
    expect(r.total).toEqual({ valor: 3 });
    expect(r.porDistrito).toEqual([{ id: 'DIS-01', nombre: 'Ayacucho', valor: 3 }]);
    expect(r.cerrados.ATENDIDO).toEqual({ valor: 2 });
    expect(r.abiertosMas90).toEqual({ valor: 1 });
    expect(r.duplicados).toEqual({ valor: 2 });
    expect(r.porInstitucion).toEqual([
      { id: 'bomberos', nombre: 'Bomberos', valor: 2 },
      { id: 'sin-principal', nombre: 'Sin institución principal', valor: 1 },
    ]);
    expect(r.porSede).toEqual([{ id: '11111111-1111-4111-8111-111111111111', nombre: 'Comisaría Centro', valor: 3 }]);
  });

  it('operador: umbral en las metricas nuevas y sin distribucion por institucion ni sede', async () => {
    const r = await crear({ total: 12, abiertosMas90: 2, duplicados: 0, prioridadCorregida: 7, porPrioridad: [{ prioridad: 'ALTA', conteo: 9 }, { prioridad: 'URGENTE', conteo: 3 }] }).caso.ejecutar(OPERADOR, 30);
    expect(r.abiertosMas90).toEqual({ oculto: true });
    expect(r.duplicados).toEqual({ valor: 0 });
    expect(r.prioridadCorregida).toEqual({ valor: 7 });
    expect(r.porPrioridad).toEqual([
      { id: 'URGENTE', nombre: 'Urgente', oculto: true },
      { id: 'ALTA', nombre: 'Alta', oculto: true },
    ]);
    expect(r).not.toHaveProperty('porInstitucion');
    expect(r).not.toHaveProperty('porSede');
  });

  it('tiempo hasta el cierre: null con menos de cinco cierres, un decimal con cinco', async () => {
    expect((await crear({ cerradosConTiempo: 4, promedioMinutosCierre: 30, medianaMinutosCierre: 20 }).caso.ejecutar(ADMIN, 30)).minutosHastaCierre).toEqual({ promedio: null, mediana: null });
    expect((await crear({ cerradosConTiempo: 8, promedioMinutosCierre: 30.06, medianaMinutosCierre: 20.44 }).caso.ejecutar(ADMIN, 30)).minutosHastaCierre).toEqual({ promedio: 30.1, mediana: 20.4 });
  });

  it('serie: dias del periodo con ceros y semanas en rangos de mas de 90 dias', async () => {
    const r7 = await crear({ serie: [{ inicio: '2026-11-25', conteo: 6 }] }).caso.ejecutar(ADMIN, 7);
    expect(r7.serie.unidad).toBe('dia');
    expect(r7.serie.grupos).toHaveLength(8);
    expect(r7.serie.grupos.find((g) => g.id === '2026-11-25')).toEqual({ id: '2026-11-25', nombre: '25/11/2026', valor: 6 });
    expect(r7.serie.grupos.filter((g) => 'valor' in g && g.valor === 0)).toHaveLength(7);
    const { caso } = crear();
    const semanal = await caso.ejecutar(ADMIN, caso.consulta({ desde: '2026-06-03', hasta: '2026-12-02' }, 'administrador'));
    expect(semanal.serie.unidad).toBe('semana');
    expect(semanal.serie.grupos[0]).toEqual({ id: '2026-06-01', nombre: 'Semana del 01/06/2026', valor: 0 });
  });

  it('serie del operador: oculta de 1 a 4 sin perder los ceros', async () => {
    const r = await crear({ total: 9, serie: [{ inicio: '2026-11-25', conteo: 6 }, { inicio: '2026-11-27', conteo: 3 }] }).caso.ejecutar(OPERADOR, 7);
    const porId = new Map(r.serie.grupos.map((g) => [g.id, g]));
    expect(porId.get('2026-11-27')).toMatchObject({ oculto: true });
    expect(porId.get('2026-11-25')).toMatchObject({ oculto: true });
    expect(porId.get('2026-11-26')).toMatchObject({ valor: 0 });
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

  it('403 FILTRO_NO_PERMITIDO si el operador filtra por sede', async () => {
    const r = await request(servir(operador)).get('/panel/indicadores?sedeId=11111111-1111-4111-8111-111111111111');
    expect(r.status).toBe(403);
    expect(r.body.error).toMatchObject({ code: 'FILTRO_NO_PERMITIDO', campos: ['sedeId'] });
  });

  it('422 con un rango de mas de 366 dias', async () => {
    const r = await request(servir(operador)).get('/panel/indicadores?desde=2025-01-01&hasta=2026-02-04');
    expect(r.status).toBe(422);
    expect(r.body.error.campos).toEqual(['rango']);
    expect(r.body).not.toHaveProperty('total');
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
