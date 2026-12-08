import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ElementoMapaOperativo, MapaOperativo } from '../src/api/cliente';
import { instalarApi, json, operador, renderizarApp, servidorFalso, type Llamada } from './api-falsa';

/**
 * P7, tarea B3: sección Mapa del operador. El lienzo Leaflet se sustituye por un doble (jsdom no
 * dibuja teselas); un modo lo hace fallar para comprobar que la consulta sigue disponible.
 */
const lienzo = vi.hoisted(() => ({ fallar: false, elementos: 0 }));
vi.mock('../src/paginas/incidentes/MapaLeaflet', () => ({
  default: ({ elementos }: { elementos: readonly unknown[] }) => {
    if (lienzo.fallar) throw new Error('leaflet roto');
    lienzo.elementos = elementos.length;
    return <div data-testid="lienzo">{elementos.length} marcadores</div>;
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  lienzo.fallar = false;
});

const elemento = (extra: Partial<ElementoMapaOperativo> = {}): ElementoMapaOperativo => ({
  id: '00000000-0000-4000-8000-000000000001',
  referencia: 'INC-AAAA1-BBBBB',
  categoria: { id: 'robo', nombre: 'Robo' },
  distrito: { id: 'DIS-01', nombre: 'Ayacucho' },
  estado: 'EN_REVISION',
  prioridad: 'ALTA',
  registradoEn: '2026-11-27T10:00:00.000Z',
  punto: { lat: -13.16, lon: -74.22 },
  publicacion: { vigente: true, reservada: false },
  ...extra,
});

const mapa = (elementos: ElementoMapaOperativo[], truncado = false): MapaOperativo => ({
  filtros: { distrito: null, categoria: null, periodo: '7d' },
  truncado,
  elementos,
});

function montar(respuesta: (l: Llamada) => ReturnType<typeof json>) {
  const s = servidorFalso({ sesion: operador });
  return instalarApi((l) => {
    if (l.ruta.startsWith('/api/v1/operador/mapa')) return respuesta(l);
    if (l.ruta === '/api/v1/publico/territorio/distritos') return json(200, { estado: 'pendiente', version: null, distritos: [{ id: 'DIS-01', nombre: 'Ayacucho', ubigeo: null }, { id: 'DIS-02', nombre: 'Carmen Alto', ubigeo: null }] });
    if (l.ruta === '/api/v1/publico/categorias') return json(200, { categorias: [{ id: 'robo', nombre: 'Robo' }, { id: 'incendio', nombre: 'Incendio' }] });
    if (l.ruta === '/api/v1/publico/territorio/limites') return json(503, { error: { code: 'TERRITORY_UNAVAILABLE' } });
    return s.manejador(l);
  });
}

describe('sección Mapa del operador', () => {
  it('muestra resumen, leyenda, lienzo y una lista con enlace al detalle', async () => {
    montar(() => json(200, mapa([elemento(), elemento({ id: '00000000-0000-4000-8000-000000000002', referencia: 'INC-CCCC2-DDDDD', estado: 'CERRADO', publicacion: { vigente: false, reservada: false } })])));
    renderizarApp('/panel/operador/mapa');
    expect(await screen.findByRole('heading', { name: 'Mapa de incidencias', level: 1 })).toBeInTheDocument();
    // Mapa en tarjetas (DESIGN.md): cifras, mapa y lista del período con cada caso como tarjeta enlazada.
    const resumen = await screen.findByRole('group', { name: 'Resumen del mapa' });
    expect(within(resumen).getByText('Incidentes visibles').closest('.kpi')).toHaveTextContent('2');
    expect(screen.getByText(/2 incidentes visibles en el área piloto/)).toHaveTextContent('2 incidentes visibles en el área piloto de Ayacucho (últimos 7 días).');
    expect(within(resumen).getByText('En seguimiento').closest('.kpi')).toHaveTextContent('1');
    expect(within(resumen).getByText('Publicados en el mapa ciudadano').closest('.kpi')).toHaveTextContent('1');
    expect(within(resumen).getByText('Período consultado').closest('.kpi')).toHaveTextContent('Últimos 7 días');
    expect(await screen.findByTestId('lienzo')).toHaveTextContent('2 marcadores');
    const lista = screen.getByRole('list', { name: 'Incidentes del mapa, del más reciente al más antiguo' });
    const enlace = within(lista).getByRole('link', { name: /INC-AAAA1-BBBBB/ });
    expect(enlace).toHaveAttribute('href', '/panel/operador/incidentes/00000000-0000-4000-8000-000000000001');
    expect(enlace).toHaveTextContent('Robo');
    expect(enlace).toHaveTextContent('Ayacucho · En revisión · Publicado');
    expect(enlace).toHaveTextContent('Prioridad: Alta');
    expect(screen.getByText('2 incidentes encontrados')).toBeInTheDocument();
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    expect(within(screen.getByLabelText('Tipos de incidentes visibles')).getByRole('button', { name: /Robo/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('los filtros vuelven a consultar con distrito, categoría y período', async () => {
    const { llamadas } = montar(() => json(200, mapa([])));
    renderizarApp('/panel/operador/mapa');
    expect(await screen.findByText('Sin incidentes para estos filtros.')).toBeInTheDocument();
    await screen.findByRole('option', { name: 'Carmen Alto' });
    await userEvent.selectOptions(screen.getByLabelText('Distrito'), 'DIS-02');
    await userEvent.selectOptions(screen.getByLabelText('Tipo de incidente'), 'robo');
    await userEvent.selectOptions(screen.getByLabelText('Período'), '24h');
    await waitFor(() => {
      const rutas = llamadas.filter((l) => l.ruta.startsWith('/api/v1/operador/mapa')).map((l) => l.ruta);
      expect(rutas.at(-1)).toBe('/api/v1/operador/mapa?distrito=DIS-02&categoria=robo&periodo=24h');
    });
    // «Limpiar» vuelve a todos los tipos y distritos de los últimos 7 días.
    await userEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    await waitFor(() => expect(llamadas.filter((l) => l.ruta.startsWith('/api/v1/operador/mapa')).at(-1)?.ruta).toBe('/api/v1/operador/mapa?periodo=7d'));
    expect(screen.getByRole('button', { name: 'Limpiar' })).toBeDisabled();
  });

  it('si el mapa falla, la lista y los filtros siguen disponibles', async () => {
    lienzo.fallar = true;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    montar(() => json(200, mapa([elemento()])));
    renderizarApp('/panel/operador/mapa');
    expect(await screen.findByText('El mapa no está disponible')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /INC-AAAA1-BBBBB/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Distrito')).toBeEnabled();
  });

  it('un error de la API se muestra con reintento', async () => {
    let n = 0;
    montar(() => (n++ === 0 ? json(503, {}) : json(200, mapa([elemento()], true))));
    renderizarApp('/panel/operador/mapa');
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/1 incidente visible en el área piloto/)).toBeInTheDocument();
    expect(screen.getByText('Se muestran los 500 más recientes')).toBeInTheDocument();
  });
});
