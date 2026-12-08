import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilaBandeja, FilaIncidenteAdministrador, InformeSede } from '../src/api/cliente';
import { olvidarAdvertenciaInformes } from '../src/paginas/informes/InformesPanel';
import { admin, instalarApi, json, operador, renderizarApp, servidorFalso, type Falsa, type Llamada } from './api-falsa';

/**
 * panel-admin-reportes-periodo, tareas 7.3 a 7.5 (spec `web/informes-panel`): seccion Informes de ambos roles,
 * lista de incidentes del administrador con restitucion, y caso archivado en la web del operador. La API es un
 * doble: estas pruebas verifican la web, no la generacion real de los PDF.
 */

const SEDE_PNP = '11111111-1111-4111-8111-111111111111';
const SEDE_SER = '22222222-2222-4222-8222-222222222222';

const informe = (n: number, extra: Partial<InformeSede> = {}): InformeSede => ({
  id: `aaaaaaaa-0000-4000-8000-00000000000${n}`,
  sede: { id: SEDE_PNP, nombre: 'Comisaría Huamanga', institucion: 'pnp' },
  periodo: `2026-${String(12 - n).padStart(2, '0')}-01`,
  generadoEn: '2026-12-01T06:00:00.000Z',
  incidentes: 4,
  tamano: 48_000,
  parte: 1,
  partes: 1,
  ...extra,
});

const pdf = (nombre = 'informe-2026-11-11111111.pdf', partes?: number): Falsa => ({
  estado: 200,
  crudo: '%PDF-1.7 prueba',
  cabeceras: {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${nombre}"`,
    ...(partes ? { 'X-Informe-Partes': String(partes) } : {}),
  },
});

let descargas: string[];
beforeEach(() => {
  descargas = [];
  olvidarAdvertenciaInformes();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:prueba/1'),
      revokeObjectURL: vi.fn(),
    }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    descargas.push(this.download);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function montar(sesion: typeof admin, extra: (l: Llamada) => Falsa | undefined) {
  const s = servidorFalso({ sesion });
  return instalarApi((l) => extra(l) ?? s.manejador(l));
}

describe('Informes del operador', () => {
  it('sin informes: lo indica y explica que los cerrados anteriores estan en los informes', async () => {
    montar(operador, () => undefined);
    renderizarApp('/panel/operador/informes');
    expect(await screen.findByRole('heading', { name: 'Informes', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('Tu sede aún no tiene informes mensuales archivados.')).toBeInTheDocument();
    expect(screen.getByText(/se consultan en estos informes/)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('lista del mas reciente al mas antiguo y descarga sin advertencia', async () => {
    const { llamadas } = montar(operador, (l) => {
      if (l.ruta === '/api/v1/panel/informes') return json(200, { elementos: [informe(1), informe(2)] });
      if (l.ruta.startsWith('/api/v1/panel/informes/')) return pdf();
      return undefined;
    });
    renderizarApp('/panel/operador/informes');
    expect(await screen.findByText('noviembre de 2026', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('octubre de 2026', { selector: 'strong' })).toBeInTheDocument();
    const textos = screen.getAllByRole('row').slice(1).map((f) => f.textContent ?? '');
    expect(textos[0]).toContain('noviembre');
    expect(textos[1]).toContain('octubre');
    await userEvent.click(screen.getByRole('button', { name: 'Descargar el informe de noviembre de 2026' }));
    await vi.waitFor(() => expect(descargas).toEqual(['informe-2026-11-11111111.pdf']));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(llamadas.filter((l) => l.ruta === `/api/v1/panel/informes/${informe(1).id}`)).toHaveLength(1);
  });

  it('descarga fallida: error con «Reintentar» y ningun archivo; al reintentar descarga', async () => {
    let n = 0;
    montar(operador, (l) => {
      if (l.ruta === '/api/v1/panel/informes') return json(200, { elementos: [informe(1)] });
      if (l.ruta.startsWith('/api/v1/panel/informes/')) return n++ === 0 ? json(503) : pdf();
      return undefined;
    });
    renderizarApp('/panel/operador/informes');
    await userEvent.click(await screen.findByRole('button', { name: /^Descargar el informe/ }));
    expect(await screen.findByText('No se descargó el informe')).toBeInTheDocument();
    expect(screen.getByText(/No se descargó ningún archivo/)).toBeInTheDocument();
    expect(descargas).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await vi.waitFor(() => expect(descargas).toHaveLength(1));
    expect(screen.queryByText('No se descargó el informe')).not.toBeInTheDocument();
  });

  it('error de la lista: «Reintentar» sin mostrar filas', async () => {
    let n = 0;
    montar(operador, (l) => (l.ruta === '/api/v1/panel/informes' ? (n++ === 0 ? 'red' : json(200, { elementos: [informe(1)] })) : undefined));
    renderizarApp('/panel/operador/informes');
    await userEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('noviembre de 2026', { selector: 'strong' })).toBeInTheDocument();
  });

  it('quincenal de la quincena en curso: descarga, avisa que es parcial y no lo agrega a la lista', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 7 de diciembre de 2026, 10:00 en Lima: primera quincena en curso.
    vi.setSystemTime(new Date('2026-12-07T15:00:00.000Z'));
    const { llamadas } = montar(operador, (l) =>
      l.ruta === '/api/v1/panel/informes/quincenal' ? pdf('informe-quincenal-2026-12-01-a-2026-12-15.pdf') : undefined,
    );
    renderizarApp('/panel/operador/informes');
    const form = await screen.findByRole('form', { name: 'Generar informe quincenal' });
    expect(within(form).getByLabelText('Mes')).toHaveValue('2026-12');
    expect(within(form).getByLabelText('Quincena')).toHaveValue('1');
    await screen.findByText('Tu sede aún no tiene informes mensuales archivados.');
    await userEvent.click(within(form).getByRole('button', { name: 'Generar informe quincenal' }));
    expect(await screen.findByText('Informe parcial descargado')).toBeInTheDocument();
    expect(descargas).toEqual(['informe-quincenal-2026-12-01-a-2026-12-15.pdf']);
    const q = llamadas.filter((l) => l.ruta === '/api/v1/panel/informes/quincenal');
    expect(q.map((l) => [l.metodo, l.cuerpo])).toEqual([['POST', { mes: '2026-12', quincena: 1 }]]);
    // La lista de archivados no cambia ni se vuelve a pedir.
    expect(llamadas.filter((l) => l.ruta === '/api/v1/panel/informes')).toHaveLength(1);
    expect(screen.getByText('Tu sede aún no tiene informes mensuales archivados.')).toBeInTheDocument();
  });

  it('informe mensual en partes: cada parte en su fila, rotulada y con su propia descarga', async () => {
    montar(operador, (l) => {
      if (l.ruta === '/api/v1/panel/informes') {
        return json(200, { elementos: [informe(1, { partes: 2 }), informe(1, { id: 'aaaaaaaa-0000-4000-8000-000000000009', parte: 2, partes: 2 })] });
      }
      if (l.ruta.startsWith('/api/v1/panel/informes/')) return pdf('informe-2026-11-11111111-parte-2-de-2.pdf');
      return undefined;
    });
    renderizarApp('/panel/operador/informes');
    expect(await screen.findByText('· parte 1 de 2', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('· parte 2 de 2', { exact: false })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Descargar el informe de noviembre de 2026, parte 2 de 2' }));
    await vi.waitFor(() => expect(descargas).toEqual(['informe-2026-11-11111111-parte-2-de-2.pdf']));
  });

  it('quincenal en partes: descarga todas las partes una tras otra y lo explica', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T15:00:00.000Z'));
    const { llamadas } = montar(operador, (l) => {
      if (l.ruta !== '/api/v1/panel/informes/quincenal') return undefined;
      const parte = (l.cuerpo as { parte?: number }).parte ?? 1;
      return pdf(`informe-quincenal-2026-12-01-a-2026-12-15-parte-${parte}-de-3.pdf`, 3);
    });
    renderizarApp('/panel/operador/informes');
    const form = await screen.findByRole('form', { name: 'Generar informe quincenal' });
    await userEvent.selectOptions(within(form).getByLabelText('Quincena'), '1');
    await userEvent.click(within(form).getByRole('button', { name: 'Generar informe quincenal' }));
    expect(await screen.findByText(/se descargó en 3 partes/)).toBeInTheDocument();
    expect(descargas).toEqual([1, 2, 3].map((k) => `informe-quincenal-2026-12-01-a-2026-12-15-parte-${k}-de-3.pdf`));
    expect(llamadas.filter((l) => l.ruta === '/api/v1/panel/informes/quincenal').map((l) => l.cuerpo)).toEqual([
      { mes: '2026-12', quincena: 1 },
      { mes: '2026-12', quincena: 1, parte: 2 },
      { mes: '2026-12', quincena: 1, parte: 3 },
    ]);
  });

  it('quincenal en partes con un fallo a mitad: dice cuantas partes se descargaron', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-20T15:00:00.000Z'));
    montar(operador, (l) => {
      if (l.ruta !== '/api/v1/panel/informes/quincenal') return undefined;
      const parte = (l.cuerpo as { parte?: number }).parte ?? 1;
      return parte === 3 ? json(503) : pdf(`parte-${parte}.pdf`, 3);
    });
    renderizarApp('/panel/operador/informes');
    const form = await screen.findByRole('form', { name: 'Generar informe quincenal' });
    await userEvent.click(within(form).getByRole('button', { name: 'Generar informe quincenal' }));
    expect(await screen.findByText('El informe quedó incompleto')).toBeInTheDocument();
    expect(screen.getByText(/Se descargaron 2 de 3 partes/)).toBeInTheDocument();
    expect(descargas).toEqual(['parte-1.pdf', 'parte-2.pdf']);
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('quincenal futura: la web no la envia', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T15:00:00.000Z'));
    const { llamadas } = montar(operador, () => undefined);
    renderizarApp('/panel/operador/informes');
    const form = await screen.findByRole('form', { name: 'Generar informe quincenal' });
    await userEvent.selectOptions(within(form).getByLabelText('Quincena'), '2');
    expect(within(form).getByText('La segunda quincena empieza el día 16.')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Generar informe quincenal' })).toBeDisabled();
    expect(llamadas.some((l) => l.ruta === '/api/v1/panel/informes/quincenal')).toBe(false);
  });
});

describe('Informes del administrador', () => {
  function montarAdmin() {
    return montar(admin, (l) => {
      if (l.ruta.startsWith('/api/v1/panel/informes?') || l.ruta === '/api/v1/panel/informes')
        return json(200, { elementos: [informe(1), informe(2, { sede: { id: SEDE_SER, nombre: 'Serenazgo Central', institucion: 'serenazgo' } })] });
      if (l.ruta.startsWith('/api/v1/panel/informes/')) return pdf();
      if (l.ruta === '/api/v1/administrador/organizacion/sedes')
        return json(200, {
          sedes: [
            { id: SEDE_PNP, institucionId: 'pnp', nombre: 'Comisaría Huamanga' },
            { id: SEDE_SER, institucionId: 'serenazgo', nombre: 'Serenazgo Central' },
          ],
        });
      return undefined;
    });
  }

  it('cifras de la lista y tabla con tamaño y casos en columnas propias', async () => {
    montarAdmin();
    renderizarApp('/panel/administrador/informes');
    const resumen = await screen.findByRole('group', { name: 'Resumen de los informes listados' });
    expect(within(resumen).getByText('Informes listados').parentElement).toHaveTextContent('2');
    expect(within(resumen).getByText('Sedes con informes').parentElement).toHaveTextContent('2');
    expect(within(resumen).getByText('Casos en los informes').parentElement).toHaveTextContent('8');
    expect(within(resumen).getByText('Último periodo').parentElement).toHaveTextContent('nov. 2026');
    expect(screen.getByText('2 informes')).toBeInTheDocument();
    const tabla = within(screen.getByRole('region', { name: 'Tabla de informes mensuales' })).getByRole('table');
    expect(within(tabla).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Periodo', 'Sede', 'Tamaño', 'Casos', 'Generado', 'Acción']);
    const fila = within(tabla).getAllByRole('row')[1]!;
    expect(within(fila).getByText('47 KB')).toBeInTheDocument();
    expect(within(fila).getByText('4')).toHaveClass('estado-chip');
  });

  it('el operador no ve la cifra de sedes: solo consulta la suya', async () => {
    montar(operador, (l) => (l.ruta.startsWith('/api/v1/panel/informes') ? json(200, { elementos: [informe(1)] }) : undefined));
    renderizarApp('/panel/operador/informes');
    const resumen = await screen.findByRole('group', { name: 'Resumen de los informes listados' });
    expect(within(resumen).queryByText('Sedes con informes')).not.toBeInTheDocument();
    expect(within(resumen).getByText('Informes listados')).toBeInTheDocument();
  });

  it('advierte antes de la primera descarga de la sesion; cancelar no descarga y confirmar si', async () => {
    const { llamadas } = montarAdmin();
    renderizarApp('/panel/administrador/informes');
    await userEvent.click(await screen.findByRole('button', { name: 'Descargar el informe de noviembre de 2026 de Comisaría Huamanga' }));
    const aviso = await screen.findByRole('alertdialog', { name: 'El informe contiene datos personales' });
    expect(aviso).toHaveTextContent('La descarga queda registrada');
    await userEvent.click(within(aviso).getByRole('button', { name: 'Cancelar' }));
    expect(llamadas.some((l) => l.ruta.startsWith('/api/v1/panel/informes/'))).toBe(false);
    expect(descargas).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'Descargar el informe de noviembre de 2026 de Comisaría Huamanga' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Entiendo, descargar' }));
    await vi.waitFor(() => expect(descargas).toHaveLength(1));
    // Segunda descarga de la misma sesion: sin advertencia.
    await userEvent.click(screen.getByRole('button', { name: 'Descargar el informe de octubre de 2026 de Serenazgo Central' }));
    await vi.waitFor(() => expect(descargas).toHaveLength(2));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('filtra por sede e institucion, y muestra la sede de cada informe', async () => {
    const { llamadas } = montarAdmin();
    renderizarApp('/panel/administrador/informes');
    expect(await screen.findByRole('cell', { name: /Serenazgo Central/ })).toBeInTheDocument();
    await screen.findByRole('option', { name: 'Serenazgo Central' });
    await userEvent.selectOptions(screen.getByLabelText('Sede'), SEDE_SER);
    await vi.waitFor(() => expect(llamadas.some((l) => l.ruta === `/api/v1/panel/informes?sedeId=${SEDE_SER}`)).toBe(true));
    await userEvent.selectOptions(screen.getByLabelText('Institución'), 'pnp');
    // La sede de otra institucion deja de valer.
    await vi.waitFor(() => expect(llamadas.at(-1)?.ruta).toBe('/api/v1/panel/informes'));
    expect(within(screen.getByLabelText('Sede')).queryByRole('option', { name: 'Serenazgo Central' })).not.toBeInTheDocument();
  });

  it('sin infracciones de axe con la lista', async () => {
    montarAdmin();
    const { container } = renderizarApp('/panel/administrador/informes');
    await screen.findByRole('cell', { name: /Serenazgo Central/ });
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations).toEqual([]);
  });
});

const sede = (id: string, extra: Partial<FilaIncidenteAdministrador['sedes'][number]> = {}) => ({
  id,
  nombre: id === SEDE_PNP ? 'Comisaría Huamanga' : 'Serenazgo Central',
  institucion: id === SEDE_PNP ? 'pnp' : 'serenazgo',
  papel: id === SEDE_PNP ? ('principal' as const) : ('simultanea' as const),
  archivado: false,
  restituidoHasta: null,
  restitucionId: null,
  ...extra,
});

const filaAdmin = (n: number, extra: Partial<FilaIncidenteAdministrador> = {}): FilaIncidenteAdministrador => ({
  id: `bbbbbbbb-0000-4000-8000-00000000000${n}`,
  referencia: `AYS-2026-00000${n}`,
  categoria: { id: 'robo', nombre: 'Robo' },
  distrito: { id: 'DIS-01', nombre: 'Ayacucho' },
  institucionPrincipal: 'pnp',
  sedes: [sede(SEDE_PNP)],
  estado: 'CERRADO',
  resultado: 'ATENDIDO',
  prioridad: 'ALTA',
  prioridadOrigen: 'propuesta',
  registradoEn: `2026-10-2${n}T15:00:00.000Z`,
  primeraAsignacionEn: null,
  cerradoEn: `2026-10-2${n}T18:00:00.000Z`,
  vinculado: false,
  archivado: false,
  ...extra,
});

const pagina = (elementos: FilaIncidenteAdministrador[], siguiente: string | null = null) =>
  json(200, { periodo: { desde: '2026-10-29T05:00:00.000Z', hasta: '2026-11-28T15:00:00.000Z' }, filtros: {}, elementos, siguiente });

describe('Incidentes del administrador', () => {
  it('lista de metadatos con marca «Archivado» y sin enlace al caso; filtro «Cerrado – Atendido» conserva el orden', async () => {
    const { llamadas } = montar(admin, (l) => {
      if (!l.ruta.startsWith('/api/v1/panel/admin/incidentes')) return undefined;
      return l.ruta.includes('resultado=ATENDIDO')
        ? pagina([filaAdmin(3), filaAdmin(1)])
        : pagina([filaAdmin(2, { archivado: true, sedes: [sede(SEDE_PNP, { archivado: true })] }), filaAdmin(1)]);
    });
    renderizarApp('/panel/administrador/incidentes');
    expect(await screen.findByRole('heading', { name: 'Incidentes', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('AYS-2026-000002', { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText('Archivado').length).toBeGreaterThan(0);
    expect(within(screen.getByRole('table')).queryByRole('link')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Estado'), 'ATENDIDO');
    await vi.waitFor(() => expect(llamadas.at(-1)?.ruta).toBe('/api/v1/panel/admin/incidentes?resultado=ATENDIDO'));
    await screen.findByText('AYS-2026-000003', { exact: false });
    const refs = screen.getAllByRole('row').slice(1).map((f) => /AYS-2026-\d+/.exec(f.textContent ?? '')?.[0]);
    expect(refs).toEqual(['AYS-2026-000003', 'AYS-2026-000001']);
  });

  it('«Cargar más» pide la pagina siguiente con el cursor y agrega las filas', async () => {
    const { llamadas } = montar(admin, (l) => {
      if (!l.ruta.startsWith('/api/v1/panel/admin/incidentes')) return undefined;
      return l.ruta.includes('cursor=') ? pagina([filaAdmin(1)]) : pagina([filaAdmin(2)], 'c1');
    });
    renderizarApp('/panel/administrador/incidentes');
    await userEvent.click(await screen.findByRole('button', { name: 'Cargar más' }));
    await screen.findByText('AYS-2026-000001', { exact: false });
    expect(llamadas.at(-1)?.ruta).toBe('/api/v1/panel/admin/incidentes?cursor=c1');
    expect(screen.getAllByRole('row')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Cargar más' })).not.toBeInTheDocument();
  });

  it('filas en tarjetas (08/12/2026): cuenta, celdas con nombre de su columna, estado como chip y «Más filtros» con categoria e institucion', async () => {
    const { llamadas } = montar(admin, (l) => (l.ruta.startsWith('/api/v1/panel/admin/incidentes') ? pagina([filaAdmin(2), filaAdmin(1)]) : undefined));
    const { container } = renderizarApp('/panel/administrador/incidentes');
    expect(await screen.findByText('2 incidentes registrados')).toBeInTheDocument();
    // Los rotulos visibles repiten la cabecera: no se leen dos veces.
    const fila = screen.getAllByRole('row')[1]!;
    expect(within(fila).getAllByRole('cell')).toHaveLength(5);
    expect(fila.querySelectorAll('.fila-tarjeta__rotulo[aria-hidden="true"]')).toHaveLength(4);
    expect(within(screen.getByRole('table')).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Incidente', 'Distrito', 'Sedes', 'Estado', 'Registro']);
    expect(fila.querySelector('.estado-chip')).not.toBeNull();
    expect(fila.querySelector('.fila-tarjeta__categoria[aria-hidden="true"] svg')).not.toBeNull();
    // Categoria e institucion siguen disponibles detras de «Más filtros».
    expect(screen.getByLabelText('Categoría')).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Más filtros' }));
    expect(screen.getByRole('button', { name: 'Menos filtros' })).toHaveAttribute('aria-expanded', 'true');
    await userEvent.selectOptions(screen.getByLabelText('Institución principal'), 'pnp');
    await vi.waitFor(() => expect(llamadas.at(-1)?.ruta).toBe('/api/v1/panel/admin/incidentes?institucion=pnp'));
    expect(screen.getByRole('button', { name: /Menos filtros \(1 activos\)/ })).toBeInTheDocument();
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations).toEqual([]);
  });

  it('restitucion: sede y motivo, una sola solicitud y «Restituido en <sede> hasta <fecha>»; luego retiro con motivo', async () => {
    const archivada = filaAdmin(2, { archivado: true, sedes: [sede(SEDE_PNP, { archivado: true }), sede(SEDE_SER)] });
    const { llamadas } = montar(admin, (l) => {
      if (l.ruta === `/api/v1/panel/admin/incidentes/${archivada.id}/restituciones`)
        return json(201, { id: 'cccccccc-0000-4000-8000-000000000001', incidenteId: archivada.id, sedeId: SEDE_PNP, vigenteHasta: '2027-01-06T15:00:00.000Z' });
      if (l.ruta.endsWith('/retiro')) return json(200, { id: 'cccccccc-0000-4000-8000-000000000001', incidenteId: archivada.id, sedeId: SEDE_PNP, retiradaEn: '2026-12-08T15:00:00.000Z' });
      if (l.ruta.startsWith('/api/v1/panel/admin/incidentes')) return pagina([archivada]);
      return undefined;
    });
    renderizarApp('/panel/administrador/incidentes');
    await userEvent.click(await screen.findByRole('button', { name: 'Restituir AYS-2026-000002 al panel' }));
    const dialogo = await screen.findByRole('dialog');
    // Solo se ofrece la sede archivada (ya elegida por ser la unica).
    expect(within(dialogo).getByLabelText('Sede')).toHaveValue(SEDE_PNP);
    expect(within(within(dialogo).getByLabelText('Sede')).queryByRole('option', { name: /Serenazgo/ })).not.toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Restituir' }));
    expect(within(dialogo).getByText(/Escribe un motivo de 10 a 500/)).toBeInTheDocument();
    await userEvent.type(within(dialogo).getByLabelText(/Motivo/), 'La sede pidió revisar el cierre');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Restituir' }));
    expect(await screen.findByText(/Restituido en Comisaría Huamanga hasta/)).toBeInTheDocument();
    const altas = llamadas.filter((l) => l.metodo === 'POST' && l.ruta.endsWith('/restituciones'));
    expect(altas.map((l) => l.cuerpo)).toEqual([{ sedeId: SEDE_PNP, motivo: 'La sede pidió revisar el cierre' }]);
    expect(screen.queryByRole('button', { name: 'Restituir AYS-2026-000002 al panel' })).not.toBeInTheDocument();
    expect(screen.queryByText('Archivado')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Retirar la restitución de AYS-2026-000002 en Comisaría Huamanga' }));
    const retiro = await screen.findByRole('dialog');
    await userEvent.type(within(retiro).getByLabelText(/Motivo/), 'Ya se revisó el cierre del caso');
    await userEvent.click(within(retiro).getByRole('button', { name: 'Retirar restitución' }));
    expect(await screen.findByText('Restitución retirada')).toBeInTheDocument();
    expect(llamadas.filter((l) => l.ruta.endsWith('/retiro')).map((l) => [l.ruta, l.cuerpo])).toEqual([
      [`/api/v1/panel/admin/incidentes/${archivada.id}/restituciones/cccccccc-0000-4000-8000-000000000001/retiro`, { motivo: 'Ya se revisó el cierre del caso' }],
    ]);
    expect(screen.getByRole('button', { name: 'Restituir AYS-2026-000002 al panel' })).toBeInTheDocument();
  });

  it('conflicto: la restitucion ya vigente se explica dentro del dialogo, sin cerrar', async () => {
    const archivada = filaAdmin(2, { archivado: true, sedes: [sede(SEDE_PNP, { archivado: true })] });
    montar(admin, (l) => {
      if (l.ruta.endsWith('/restituciones')) return json(409, { error: { code: 'RESTITUCION_VIGENTE' } });
      if (l.ruta.startsWith('/api/v1/panel/admin/incidentes')) return pagina([archivada]);
      return undefined;
    });
    renderizarApp('/panel/administrador/incidentes');
    await userEvent.click(await screen.findByRole('button', { name: 'Restituir AYS-2026-000002 al panel' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(within(dialogo).getByLabelText(/Motivo/), 'La sede pidió revisar el cierre');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Restituir' }));
    expect(await within(dialogo).findByText(/Ya hay una restitución vigente/)).toBeInTheDocument();
  });

  it('periodo rechazado por la API (422): lo explica sin filas anteriores', async () => {
    montar(admin, (l) => (l.ruta.startsWith('/api/v1/panel/admin/incidentes') ? json(422, { error: { code: 'VALIDATION_ERROR' } }) : undefined));
    renderizarApp('/panel/administrador/incidentes');
    expect(await screen.findByText('El periodo puede abarcar como máximo 366 días.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('caso archivado en la web del operador', () => {
  const ID = '00000000-0000-4000-8000-000000000009';

  it('enlace antiguo: explica el archivo y enlaza con los informes, sin datos del caso', async () => {
    montar(operador, (l) =>
      l.ruta === `/api/v1/operador/incidentes/${ID}`
        ? json(404, { error: { code: 'INCIDENTE_ARCHIVADO', message: 'Este incidente ya se documentó en el informe mensual de tu sede.' } })
        : undefined,
    );
    renderizarApp(`/panel/operador/incidentes/${ID}`);
    expect(await screen.findByText('Este incidente está en el informe mensual')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver los informes de tu sede' })).toHaveAttribute('href', '/panel/operador/informes');
    expect(screen.queryByText('Incidente no disponible')).not.toBeInTheDocument();
  });

  it('bandeja: un caso restituido muestra «Restituido hasta»', async () => {
    const fila: FilaBandeja = {
      id: ID,
      referencia: 'AYS-2026-000009',
      categoria: { id: 'robo', nombre: 'Robo' },
      distrito: { id: 'DIS-01', nombre: 'Ayacucho' },
      estado: 'CERRADO',
      registradoEn: '2026-10-20T15:00:00.000Z',
      papel: 'principal',
      condicionMedicaPorConfirmar: false,
      verificacion: 'VERIFICADO',
      resultado: 'ATENDIDO',
      responsable: { asignado: true, esUsted: false },
      vinculado: false,
      prioridad: 'NORMAL',
      prioridadOrigen: 'propuesta',
      restituidoHasta: '2027-01-06T15:00:00.000Z',
    };
    montar(operador, (l) => (l.ruta.startsWith('/api/v1/operador/incidentes?') || l.ruta === '/api/v1/operador/incidentes' ? json(200, { elementos: [fila], siguiente: null }) : undefined));
    renderizarApp('/panel/operador/incidentes');
    expect(await screen.findByText(/^Restituido hasta /)).toBeInTheDocument();
  });
});
