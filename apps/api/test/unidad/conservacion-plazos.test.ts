import {
  esperaReintentoConservacion,
  MARCA_MOTIVO,
  plazosVencidos,
  sumarMeses,
  vencimiento,
} from '../../src/compartido/conservacion/plazos';

const DIA = 24 * 60 * 60 * 1000;
const cierre = new Date('2026-01-10T15:00:00.000Z');
const tras = (ms: number) => new Date(cierre.getTime() + ms);

describe('plazos de conservacion (documento 11 §7)', () => {
  it('un incidente abierto no vence nunca', () => {
    expect(plazosVencidos({ base: null, resultado: null }, new Date('2030-01-01T00:00:00Z'))).toEqual([]);
  });

  it('29 dias: nada vence; 30 dias exactos: sanitario y analisis; 31: igual', () => {
    const b = { base: cierre, resultado: 'ATENDIDO' };
    expect(plazosVencidos(b, tras(29 * DIA))).toEqual([]);
    expect(plazosVencidos(b, tras(30 * DIA - 1))).toEqual([]);
    expect(plazosVencidos(b, tras(30 * DIA))).toEqual(['analisis', 'sanitario']);
    expect(plazosVencidos(b, tras(31 * DIA))).toEqual(['analisis', 'sanitario']);
  });

  it('fotos de un atendido a los 90 dias (89 no)', () => {
    const b = { base: cierre, resultado: 'ATENDIDO' };
    expect(plazosVencidos(b, tras(89 * DIA))).not.toContain('fotos');
    expect(plazosVencidos(b, tras(90 * DIA))).toContain('fotos');
  });

  it('un descarte vence descartado y fotos a los 30 dias; un atendido nunca vence descartado', () => {
    const d = { base: cierre, resultado: 'DESCARTADO' };
    expect(plazosVencidos(d, tras(30 * DIA))).toEqual(['analisis', 'sanitario', 'fotos', 'descartado']);
    expect(vencimiento('descartado', { base: cierre, resultado: 'ATENDIDO' })).toBeNull();
  });

  it('expediente a los 12 meses de calendario: un minuto antes no, exacto si', () => {
    const b = { base: cierre, resultado: 'ATENDIDO' };
    const doce = new Date('2027-01-10T15:00:00.000Z');
    expect(vencimiento('expediente', b)).toEqual(doce);
    expect(plazosVencidos(b, new Date(doce.getTime() - 60_000))).not.toContain('expediente');
    expect(plazosVencidos(b, doce)).toEqual(['analisis', 'sanitario', 'fotos', 'expediente']);
  });

  it('29 de febrero mas 12 meses es el 28 de febrero, sin desbordar a marzo', () => {
    expect(sumarMeses(new Date('2028-02-29T10:00:00Z'), 12)).toEqual(new Date('2029-02-28T10:00:00Z'));
    expect(sumarMeses(new Date('2026-01-31T00:00:00Z'), 3)).toEqual(new Date('2026-04-30T00:00:00Z'));
    expect(sumarMeses(new Date('2027-03-31T00:00:00Z'), -12)).toEqual(new Date('2026-03-31T00:00:00Z'));
  });

  it('la espera crece de 1 min hasta 6 h', () => {
    expect(esperaReintentoConservacion(1)).toBe(60_000);
    expect(esperaReintentoConservacion(2)).toBe(120_000);
    expect(esperaReintentoConservacion(50)).toBe(6 * 60 * 60 * 1000);
  });

  it('la marca cumple el CHECK de 10 a 500 caracteres del historial', () => {
    expect(MARCA_MOTIVO.length).toBeGreaterThanOrEqual(10);
    expect(MARCA_MOTIVO.length).toBeLessThanOrEqual(500);
  });
});
