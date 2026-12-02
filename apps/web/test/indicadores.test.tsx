import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type IndicadoresPanel } from '../src/api/cliente';
import { admin, indicadoresVacios, instalarApi, json, operador, renderizarApp, servidorFalso, type Falsa, type Llamada } from './api-falsa';

/** consolidacion-indicadores, tareas 3.1 y 3.3: seccion Indicadores del panel (RF21, RF27). */
afterEach(() => vi.restoreAllMocks());

const RUTA_OP = '/panel/operador/indicadores';
const CON_DATOS: IndicadoresPanel = {
  rol: 'operador',
  ambito: 'sede',
  periodo: { dias: 30, desde: '2026-10-29T15:00:00.000Z', hasta: '2026-11-28T15:00:00.000Z' },
  calculadoEn: '2026-11-28T15:00:00.000Z',
  total: { valor: 23 },
  cerrados: { ATENDIDO: { valor: 12 }, DESCARTADO: { oculto: true } },
  minutosHastaAsignacion: 18.4,
  porDistrito: [
    { id: 'DIS-01', nombre: 'Ayacucho', valor: 14 },
    { id: 'DIS-02', nombre: 'Carmen Alto', oculto: true },
  ],
  porCategoria: [{ id: 'robo', nombre: 'Robo', valor: 23 }],
  porDiaSemana: [{ id: '7', nombre: 'Domingo', valor: 23 }],
  porFranja: [{ id: '3', nombre: '18:00–24:00', valor: 23 }],
};

function montar(indicadores: (l: Llamada, n: number) => Falsa, sesion = operador) {
  const s = servidorFalso({ sesion });
  let n = 0;
  return instalarApi((l) => (l.ruta.startsWith('/api/v1/panel/indicadores') ? indicadores(l, n++) : s.manejador(l)));
}

describe('cliente de indicadores', () => {
  it('consulta con el periodo elegido', async () => {
    const { llamadas } = instalarApi(() => json(200, CON_DATOS));
    expect(await api.indicadoresPanel(7)).toEqual({ tipo: 'ok', datos: CON_DATOS });
    expect(llamadas.map((l) => [l.metodo, l.ruta])).toEqual([['GET', '/api/v1/panel/indicadores?periodo=7']]);
  });
});

describe('seccion Indicadores', () => {
  it('operador: ambito de su sede, cifras, «Menos de 5» y listas nombre-cifra', async () => {
    montar(() => json(200, CON_DATOS));
    renderizarApp(RUTA_OP);
    expect(await screen.findByRole('heading', { name: 'Indicadores', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/en que participa tu sede dentro de su ámbito/)).toBeInTheDocument();
    expect(await screen.findByText('23', { selector: '.metric strong' })).toBeInTheDocument();
    // Cache de servidor: el instante de calculo se muestra para que la antiguedad no sea invisible.
    expect(screen.getByText(/Calculado: /)).toBeInTheDocument();
    expect(screen.getByText('12', { selector: '.metric strong' })).toBeInTheDocument();
    expect(screen.getByText('Menos de 5', { selector: '.metric strong' })).toBeInTheDocument();
    expect(screen.getByText('De los incidentes del periodo, cerrados como atendidos')).toBeInTheDocument();
    expect(screen.getByText(/^18[,.]4 min$/)).toBeInTheDocument();
    const distrito = within(screen.getByRole('region', { name: 'Por distrito' }));
    const terminos = distrito.getAllByRole('term').map((t) => t.textContent);
    const valores = distrito.getAllByRole('definition').map((d) => d.textContent);
    expect(terminos).toEqual(['Ayacucho', 'Carmen Alto']);
    expect(valores).toEqual(['14', 'Menos de 5']);
    expect(document.body.textContent).not.toMatch(/DEMO|INC-/);
  });

  it('administrador: la seccion esta disponible y declara el area piloto', async () => {
    const { llamadas } = montar(() => json(200, { ...indicadoresVacios('administrador'), total: { valor: 0 } }), admin);
    renderizarApp('/panel/administrador/indicadores');
    expect(await screen.findByText(/de toda el área piloto/)).toBeInTheDocument();
    expect(await screen.findByText('No hay incidentes registrados en este periodo.')).toBeInTheDocument();
    expect(screen.queryByRole('term')).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta === '/api/v1/panel/indicadores?periodo=30')).toBe(true);
  });

  it('cambiar el periodo vuelve a consultar con el elegido (teclado)', async () => {
    const { llamadas } = montar((l) => json(200, { ...CON_DATOS, periodo: { ...CON_DATOS.periodo, dias: Number(/periodo=(\d+)/.exec(l.ruta)![1]) } }));
    renderizarApp(RUTA_OP);
    const periodo = await screen.findByRole('combobox', { name: 'Periodo' });
    expect(periodo).toHaveValue('30');
    periodo.focus();
    await userEvent.selectOptions(periodo, 'Últimos 7 días');
    await screen.findByText('23', { selector: '.metric strong' });
    expect(llamadas.filter((l) => l.ruta.startsWith('/api/v1/panel/indicadores')).map((l) => l.ruta)).toEqual([
      '/api/v1/panel/indicadores?periodo=30',
      '/api/v1/panel/indicadores?periodo=7',
    ]);
    expect(periodo).toHaveFocus();
  });

  it('tiempo null: «Sin datos suficientes»', async () => {
    montar(() => json(200, { ...CON_DATOS, minutosHastaAsignacion: null }));
    renderizarApp(RUTA_OP);
    expect(await screen.findByText('Sin datos suficientes')).toBeInTheDocument();
  });

  it('fallo del servicio: «Reintentar» sin ceros como datos reales', async () => {
    montar((_l, n) => (n === 0 ? json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }) : json(200, CON_DATOS)));
    renderizarApp(RUTA_OP);
    const reintentar = await screen.findByRole('button', { name: 'Reintentar' });
    expect(screen.queryByText('0', { selector: '.metric strong' })).not.toBeInTheDocument();
    await userEvent.click(reintentar);
    expect(await screen.findByText('23', { selector: '.metric strong' })).toBeInTheDocument();
  });

  it('sin sede habilitada lo explica', async () => {
    montar(() => json(403, { error: { code: 'SIN_AMBITO' } }));
    renderizarApp(RUTA_OP);
    expect(await screen.findByText(/no tiene una sede habilitada/)).toBeInTheDocument();
  });

  it('401 en la consulta expira la sesion', async () => {
    montar(() => json(401, { error: { code: 'UNAUTHENTICATED' } }));
    renderizarApp(RUTA_OP);
    expect(await screen.findByText('Tu sesión no es válida o venció')).toBeInTheDocument();
  });

  it('sin infracciones de axe con datos', async () => {
    montar(() => json(200, CON_DATOS));
    const { container } = renderizarApp(RUTA_OP);
    await screen.findByText('23', { selector: '.metric strong' });
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
