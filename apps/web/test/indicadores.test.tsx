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
    expect(await api.indicadoresPanel({ periodo: 7 })).toEqual({ tipo: 'ok', datos: CON_DATOS });
    expect(llamadas.map((l) => [l.metodo, l.ruta])).toEqual([['GET', '/api/v1/panel/indicadores?periodo=7']]);
  });
});

describe('seccion Indicadores', () => {
  it('operador: ambito de su sede, cifras, «Menos de 5» y listas nombre-cifra', async () => {
    montar(() => json(200, CON_DATOS));
    renderizarApp(RUTA_OP);
    expect(await screen.findByRole('heading', { name: 'Indicadores', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/en que participa tu sede dentro de su ámbito/)).toBeInTheDocument();
    expect(await screen.findByText('23', { selector: '.kpi__valor' })).toBeInTheDocument();
    // Cache de servidor: el instante de calculo se muestra para que la antiguedad no sea invisible.
    expect(screen.getByText(/Calculado: /)).toBeInTheDocument();
    expect(screen.getByText('12', { selector: '.kpi__valor' })).toBeInTheDocument();
    expect(screen.getByText('Menos de 5', { selector: '.kpi__valor' })).toBeInTheDocument();
    // Tarjetas del Dashboard (07/12/2026): la nota da la proporcion del total cuando ambas cifras se ven.
    expect(screen.getByText(/^52[,.]2 % del total$/)).toBeInTheDocument();
    expect(document.querySelector('.variacion')).toBeNull();
    expect(screen.getByText(/^18[,.]4 min$/)).toBeInTheDocument();
    // Grafico con resumen escrito y tabla equivalente con cada grupo y su cifra.
    const distrito = within(screen.getByRole('region', { name: 'Por distrito' }));
    expect(distrito.getByRole('img').getAttribute('aria-label')).toContain('el mayor es Ayacucho con 14');
    // La tabla equivalente se abre desde la cabecera del grafico (Dashboard, 07/12/2026).
    const verTabla = distrito.getByRole('button', { name: /Ver como tabla/ });
    expect(verTabla).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(verTabla);
    expect(verTabla).toHaveAttribute('aria-expanded', 'true');
    const filas = within(distrito.getByRole('table', { name: 'Por distrito' })).getAllByRole('row').slice(1);
    expect(filas.map((f) => [within(f).getByRole('rowheader').textContent, within(f).getByRole('cell').textContent])).toEqual([
      ['Ayacucho', '14'],
      ['Carmen Alto', 'Menos de 5'],
    ]);
    expect(document.body.textContent).not.toMatch(/DEMO|INC-/);
  });

  it('administrador: la seccion esta disponible y declara el area piloto', async () => {
    const { llamadas } = montar(() => json(200, { ...indicadoresVacios('administrador'), total: { valor: 0 } }), admin);
    renderizarApp('/panel/administrador');
    expect(await screen.findByText(/de toda el área piloto/)).toBeInTheDocument();
    expect(await screen.findByText('No hay incidentes registrados en este periodo.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta === '/api/v1/panel/indicadores?periodo=30')).toBe(true);
  });

  it('cambiar el periodo vuelve a consultar con el elegido (teclado)', async () => {
    const { llamadas } = montar((l) => json(200, { ...CON_DATOS, periodo: { ...CON_DATOS.periodo, dias: Number(/periodo=(\d+)/.exec(l.ruta)![1]) } }));
    renderizarApp(RUTA_OP);
    const periodo = await screen.findByRole('combobox', { name: 'Periodo' });
    expect(periodo).toHaveValue('30');
    periodo.focus();
    await userEvent.selectOptions(periodo, 'Últimos 7 días');
    await screen.findByText('23', { selector: '.kpi__valor' });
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
    expect(screen.queryByText('0', { selector: '.kpi__valor' })).not.toBeInTheDocument();
    await userEvent.click(reintentar);
    expect(await screen.findByText('23', { selector: '.kpi__valor' })).toBeInTheDocument();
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
    await screen.findByText('23', { selector: '.kpi__valor' });
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});

/** panel-admin-reportes-periodo, tarea 7.2 (spec `web/panel-institucional`, seccion Indicadores ampliada). */
describe('Indicadores ampliados', () => {
  const AMPLIADOS: IndicadoresPanel = {
    ...CON_DATOS,
    rol: 'administrador',
    ambito: 'area',
    limitadoAConservados: true,
    filtros: {},
    minutosHastaCierre: { promedio: 3000, mediana: null },
    abiertosMas90: { valor: 2 },
    duplicados: { valor: 1 },
    prioridadCorregida: { valor: 3 },
    porPrioridad: [
      { id: 'URGENTE', nombre: 'URGENTE', valor: 2 },
      { id: 'ALTA', nombre: 'ALTA', valor: 9 },
      { id: 'NORMAL', nombre: 'NORMAL', valor: 12 },
    ],
    serie: {
      unidad: 'dia',
      grupos: [
        { id: '2026-11-26', nombre: '26/11/2026', valor: 3 },
        { id: '2026-11-27', nombre: '27/11/2026', valor: 0 },
        { id: '2026-11-28', nombre: '28/11/2026', valor: 7 },
      ],
    },
    porInstitucion: [{ id: 'pnp', nombre: 'pnp', valor: 23 }],
    porSede: [{ id: 's1', nombre: 'Comisaría Huamanga', valor: 23 }],
  };
  const RUTA_ADM = '/panel/administrador';
  const rutasInd = (ll: Llamada[]) => ll.filter((l) => l.ruta.startsWith('/api/v1/panel/indicadores?')).map((l) => l.ruta);

  afterEach(() => vi.useRealTimers());

  it('Dashboard: cuatro tarjetas con variacion escrita, operadores activos y «Más filtros» plegable', async () => {
    const conComparacion = {
      ...AMPLIADOS,
      total: { valor: 18 },
      cerrados: { ATENDIDO: { valor: 3 }, DESCARTADO: { valor: 0 } },
      enRevision: { valor: 6 },
      comparacion: {
        periodoAnterior: { desde: '2026-10-09T05:00:00.000Z', hasta: '2026-11-08T04:59:59.999Z' },
        total: { anterior: 16, porcentaje: 13 },
        atendidos: { anterior: 3, porcentaje: 0 },
        enRevision: { anterior: 0, porcentaje: null },
      },
    };
    montar(() => json(200, conComparacion), admin);
    renderizarApp(RUTA_ADM);
    const valores = await screen.findAllByText(/^\d+$/, { selector: '.kpi-grid .kpi__valor' });
    expect(valores.map((v) => v.textContent)).toEqual(['18', '3', '6', expect.stringMatching(/^\d+$/)]);
    expect(screen.getByText('Operadores activos')).toBeInTheDocument();
    // La variacion va escrita, con su sentido en texto para lectores de pantalla.
    const sube = document.querySelector('.variacion--sube')!;
    expect(sube.textContent).toBe('+13 % frente al periodo anterior (16)');
    expect(document.querySelector('.variacion--igual')!.textContent).toBe('0 % frente al periodo anterior (3)');
    expect(screen.getByText('Sin base')).toBeInTheDocument();
    expect(screen.getByText(/^16[,.]7 % del total$/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Indicadores complementarios', level: 2 })).toBeInTheDocument();
    // Periodo, distrito y categoria a la vista; el resto tras «Más filtros», que dice cuantos estan activos.
    const mas = screen.getByRole('button', { name: 'Más filtros' });
    expect(mas).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('combobox', { name: 'Estado' })).not.toBeInTheDocument();
    await userEvent.click(mas);
    expect(screen.getByRole('button', { name: 'Menos filtros' })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Prioridad' }), 'URGENTE');
    expect(await screen.findByRole('button', { name: 'Menos filtros (1 activos)' })).toBeInTheDocument();
  });

  it('administrador: metricas nuevas, cifras completas, grafico por prioridad (variante B), serie e institucion', async () => {
    montar(() => json(200, AMPLIADOS), admin);
    renderizarApp(RUTA_ADM);
    expect(await screen.findByText('Ves las cifras completas, también las menores de cinco.', { exact: false })).toBeInTheDocument();
    expect(await screen.findByText(/^2[,.]1 días$/, { selector: '.kpi__valor' })).toBeInTheDocument();
    expect(screen.getByText(/Mediana: Sin datos suficientes/)).toBeInTheDocument();
    expect(screen.getByText('Abiertos más de 90 días')).toBeInTheDocument();
    expect(screen.getByText(/Solo cuentan los incidentes que aún se conservan/)).toBeInTheDocument();
    const prioridad = within(screen.getByRole('region', { name: 'Por prioridad' }));
    // Variante B: color de la insignia, siempre con el nombre y la cifra escritos.
    expect(prioridad.getByText('Urgente', { selector: '.grafico__etiqueta' })).toBeInTheDocument();
    expect(document.querySelector('.grafico__barra--urgente')).not.toBeNull();
    expect(document.querySelector('.grafico__barra--alta')).not.toBeNull();
    // La longitud llega como variable CSS por CSSOM (sin atributo style, que la CSP bloquea), sobre el tope
    // redondeado del eje: con un maximo de 12 el eje va de 0 a 15 de 5 en 5.
    expect(document.querySelector<HTMLElement>('.grafico__barra--normal')!.style.getPropertyValue('--v')).toBe('80%');
    expect(document.querySelector<HTMLElement>('.grafico__barra--urgente')!.style.getPropertyValue('--v')).toBe('13.3%');
    expect([...prioridad.getByRole('img').querySelectorAll('.grafico__marca')].map((m) => m.textContent)).toEqual(['15', '10', '5', '0']);
    const serie = within(screen.getByRole('region', { name: 'Incidentes registrados en el tiempo' }));
    expect(serie.getByRole('img').getAttribute('aria-label')).toContain('máximo 7 el 28/11/2026');
    // Detalle en ventana emergente con calendario (07/12/2026): la tarjeta no crece.
    expect(serie.queryByRole('table')).not.toBeInTheDocument();
    const abrir = serie.getByRole('button', { name: /Ver calendario/ });
    expect(abrir).toHaveAttribute('aria-haspopup', 'dialog');
    await userEvent.click(abrir);
    const dialogo = within(screen.getByRole('dialog', { name: 'Incidentes registrados en el tiempo' }));
    const mes = dialogo.getByRole('table', { name: 'noviembre de 2026' });
    expect(within(mes).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']);
    const celda = (texto: RegExp) => within(mes).getAllByRole('cell').find((c) => texto.test(c.textContent ?? ''));
    expect(celda(/^28 de noviembre: 7 incidentes$/)).toHaveClass('calendario-serie__con');
    expect(celda(/^27 de noviembre: 0 incidentes$/)).not.toHaveClass('calendario-serie__con');
    expect(celda(/^25 de noviembre: fuera del periodo$/)).toHaveClass('calendario-serie__fuera');
    await userEvent.click(dialogo.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Por institución principal' })).getByText('PNP', { selector: '.grafico__etiqueta' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Por sede participante' })).toBeInTheDocument();
  });

  it('operador: sin filtros de institucion ni sede, ni exportacion', async () => {
    montar(() => json(200, CON_DATOS));
    renderizarApp(RUTA_OP);
    await screen.findByText('23', { selector: '.kpi__valor' });
    expect(screen.queryByLabelText('Institución principal')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Sede participante')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Exportar PDF' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Prioridad')).toBeInTheDocument();
  });

  it('filtros: vuelve a consultar con el filtro y el resultado elegidos', async () => {
    const { llamadas } = montar(() => json(200, AMPLIADOS), admin);
    renderizarApp(RUTA_ADM);
    await screen.findByText('23', { selector: '.kpi__valor' });
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'ATENDIDO');
    await userEvent.selectOptions(screen.getByLabelText('Institución principal'), 'pnp');
    await vi.waitFor(() => expect(rutasInd(llamadas).at(-1)).toBe('/api/v1/panel/indicadores?periodo=30&resultado=ATENDIDO&institucion=pnp'));
  });

  it('rango personalizado: no consulta hasta elegir ambos dias y muestra los limites devueltos', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T15:00:00.000Z'));
    const { llamadas } = montar((l) =>
      json(200, l.ruta.includes('desde=') ? { ...AMPLIADOS, periodo: { dias: null, desde: '2026-12-01T05:00:00.000Z', hasta: '2026-12-06T04:59:59.999Z' } } : AMPLIADOS),
    admin);
    renderizarApp(RUTA_ADM);
    await screen.findByText('23', { selector: '.kpi__valor' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Periodo' }), 'Rango de fechas');
    expect(await screen.findByText(/Elige el día inicial y el final/)).toBeInTheDocument();
    const antes = rutasInd(llamadas).length;
    await userEvent.click(screen.getByRole('button', { name: /^Fechas/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Elegir fechas' });
    await userEvent.click(dialogo.querySelector<HTMLButtonElement>('[data-dia="2026-12-01"]')!);
    expect(rutasInd(llamadas)).toHaveLength(antes);
    await userEvent.click(dialogo.querySelector<HTMLButtonElement>('[data-dia="2026-12-05"]')!);
    await vi.waitFor(() => expect(rutasInd(llamadas).at(-1)).toBe('/api/v1/panel/indicadores?desde=2026-12-01&hasta=2026-12-05'));
    await vi.waitFor(() => expect([...document.querySelectorAll('.map-note')].some((n) => /^Del 1 dic\.? 2026/.test(n.textContent ?? ''))).toBe(true));
  });

  it('rango rechazado (422): explica el limite junto al selector y no muestra las cifras anteriores', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T15:00:00.000Z'));
    montar((l) => (l.ruta.includes('desde=') ? json(422, { error: { code: 'VALIDATION_ERROR', campos: ['rango'] } }) : json(200, AMPLIADOS)), admin);
    renderizarApp(RUTA_ADM);
    await screen.findByText('23', { selector: '.kpi__valor' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Periodo' }), 'Rango de fechas');
    await userEvent.click(screen.getByRole('button', { name: /^Fechas/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Elegir fechas' });
    await userEvent.click(dialogo.querySelector<HTMLButtonElement>('[data-dia="2026-12-01"]')!);
    await userEvent.click(dialogo.querySelector<HTMLButtonElement>('[data-dia="2026-12-05"]')!);
    expect(await screen.findByText('Revisa el rango de fechas')).toBeInTheDocument();
    expect(screen.getByText('El rango debe tener entre 1 y 366 días.')).toBeInTheDocument();
    expect(screen.queryByText('23', { selector: '.kpi__valor' })).not.toBeInTheDocument();
  });

  it('exportar PDF: usa los filtros vigentes, indica el progreso y el error con «Reintentar»', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:prueba/1'), revokeObjectURL: vi.fn() }));
    const descargas: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      descargas.push(this.download);
    });
    let n = 0;
    const s = servidorFalso({ sesion: admin });
    const { llamadas } = instalarApi((l) => {
      if (l.ruta.startsWith('/api/v1/panel/indicadores/pdf'))
        return n++ === 0
          ? json(503)
          : { estado: 200, crudo: '%PDF-1.7', cabeceras: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="indicadores.pdf"' } };
      if (l.ruta.startsWith('/api/v1/panel/indicadores')) return json(200, AMPLIADOS);
      return s.manejador(l);
    });
    renderizarApp(RUTA_ADM);
    await screen.findByText('23', { selector: '.kpi__valor' });
    await userEvent.selectOptions(screen.getByLabelText('Prioridad'), 'URGENTE');
    await userEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    expect(await screen.findByText('No se exportó el PDF')).toBeInTheDocument();
    expect(descargas).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await vi.waitFor(() => expect(descargas).toEqual(['indicadores.pdf']));
    expect(llamadas.filter((l) => l.ruta.startsWith('/api/v1/panel/indicadores/pdf')).map((l) => l.ruta)).toEqual([
      '/api/v1/panel/indicadores/pdf?periodo=30&prioridad=URGENTE',
      '/api/v1/panel/indicadores/pdf?periodo=30&prioridad=URGENTE',
    ]);
  });

  it('sin infracciones de axe con graficos y tablas', async () => {
    montar(() => json(200, AMPLIADOS), admin);
    const { container } = renderizarApp(RUTA_ADM);
    await screen.findByText('23', { selector: '.kpi__valor' });
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
