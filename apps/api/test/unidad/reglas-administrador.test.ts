import { describe, expect, it, jest } from '@jest/globals';
import {
  AdministrarParametrosAlertas,
  type ParametrosAlertasRepositorio,
} from '../../src/modules/alertas/aplicacion/parametros-alertas';
import { preventivaVigente, HORA_MS } from '../../src/modules/alertas/dominio/avisos';
import {
  AdministrarParametrosDuplicados,
  type ParametrosDuplicadosRepositorio,
} from '../../src/modules/analisis/aplicacion/parametros-duplicados';
import { ConsultarReglas } from '../../src/modules/operaciones/aplicacion/consulta-reglas';
import { reglasMatriz, resolverDestinatarios, CATEGORIAS_CON_REGLA } from '../../src/modules/operaciones/dominio/matriz';
import { DatosInvalidosError } from '../../src/compartido/errores-administracion';

const ACTOR = '22222222-2222-4222-8222-222222222222';
const MOTIVO = 'Motivo suficiente para el cambio';
const AHORA = new Date('2026-11-29T15:00:00Z');

describe('preventivaVigente con antiguedad configurable', () => {
  const pub = (horas: number) => ({ vigente: true, reservada: false, ocurridoEn: new Date(AHORA.getTime() - horas * HORA_MS) });
  it('usa la ventana recibida y, sin ella, las 24 h iniciales', () => {
    expect(preventivaVigente(pub(8), 'EN_REVISION', AHORA, 6 * HORA_MS)).toBe(false);
    expect(preventivaVigente(pub(5), 'EN_REVISION', AHORA, 6 * HORA_MS)).toBe(true);
    expect(preventivaVigente(pub(23), 'EN_REVISION', AHORA)).toBe(true);
    expect(preventivaVigente(pub(24), 'EN_REVISION', AHORA)).toBe(false);
  });
});

describe('AdministrarParametrosAlertas', () => {
  const vigente = { version: 'alertas-v1', radioM: 1000, antiguedadH: 24, vigenteDesde: AHORA, motivo: 'Inicial', actorUsuarioId: null };
  const repo = (): ParametrosAlertasRepositorio => ({
    vigentes: jest.fn(async () => vigente),
    registrar: jest.fn(async () => vigente),
    historial: jest.fn(async () => [vigente]),
  });

  it('rechaza limites, decimales y valores iguales sin registrar', async () => {
    const r = repo();
    const uc = new AdministrarParametrosAlertas(r, async () => new Map(), () => AHORA);
    for (const cuerpo of [
      { radioM: 99, antiguedadH: 24, motivo: MOTIVO },
      { radioM: 10001, antiguedadH: 24, motivo: MOTIVO },
      { radioM: 1000, antiguedadH: 25, motivo: MOTIVO },
      { radioM: 1000, antiguedadH: 0.5, motivo: MOTIVO },
      { radioM: 1000, antiguedadH: 24, motivo: MOTIVO },
    ]) {
      await expect(uc.cambiar(cuerpo, ACTOR)).rejects.toBeInstanceOf(DatosInvalidosError);
    }
    expect(r.registrar).not.toHaveBeenCalled();
  });

  it('registra una version con el actor y una version basada en la fecha', async () => {
    const r = repo();
    await new AdministrarParametrosAlertas(r, async () => new Map(), () => AHORA).cambiar({ radioM: 100, antiguedadH: 1, motivo: MOTIVO }, ACTOR);
    expect(r.registrar).toHaveBeenCalledWith({ version: `alertas-${AHORA.getTime()}`, radioM: 100, antiguedadH: 1, motivo: MOTIVO, actorUsuarioId: ACTOR });
  });
});

describe('AdministrarParametrosDuplicados', () => {
  const v = { version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120, vigenteDesde: AHORA, motivo: 'Inicial', actorUsuarioId: null };
  it('no admite misma categoria ni valores fuera de 100-1000 m y 30-360 min', async () => {
    const r: ParametrosDuplicadosRepositorio = { historialParametros: jest.fn(async () => [v]), registrarParametros: jest.fn(async () => {}) };
    const uc = new AdministrarParametrosDuplicados(r, async () => new Map(), () => AHORA);
    for (const cuerpo of [
      { distanciaM: 99, ventanaMin: 120, motivo: MOTIVO },
      { distanciaM: 300, ventanaMin: 361, motivo: MOTIVO },
      { distanciaM: 300, ventanaMin: 90, motivo: MOTIVO, mismaCategoria: true },
    ]) {
      await expect(uc.cambiar(cuerpo, ACTOR)).rejects.toBeInstanceOf(DatosInvalidosError);
    }
    expect(r.registrarParametros).not.toHaveBeenCalled();
    await uc.cambiar({ distanciaM: 1000, ventanaMin: 30, motivo: MOTIVO }, ACTOR);
    expect(r.registrarParametros).toHaveBeenCalledWith({ version: `dup-${AHORA.getTime()}`, distanciaM: 1000, ventanaMin: 30, motivo: MOTIVO, actorUsuarioId: ACTOR });
  });
});

describe('ConsultarReglas', () => {
  it('expone las 16 reglas de la matriz vigente, coherentes con resolverDestinatarios', async () => {
    expect(reglasMatriz().map((r) => r.categoriaId)).toEqual(CATEGORIAS_CON_REGLA);
    for (const r of reglasMatriz()) {
      const d = resolverDestinatarios(r.categoriaId, 'no', 'no').destinatarios;
      expect(d[0]).toEqual({ institucion: r.principal, papel: 'principal' });
    }
    const vista = await new ConsultarReglas({ categorias: async () => new Map([['robo', 'Robo']]), instituciones: async () => new Map([['pnp', 'PNP']]) }).ejecutar();
    expect(vista.matriz.reglas.find((r) => r.categoriaId === 'robo')).toMatchObject({ categoria: 'Robo', principal: { id: 'pnp', nombre: 'PNP' } });
    expect(vista.prioridad.tabla).toHaveLength(16);
  });
});
