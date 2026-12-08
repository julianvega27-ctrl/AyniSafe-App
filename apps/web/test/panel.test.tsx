import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { admin, instalarApi, json, operador, renderizarApp, SECCIONES_ADMIN, servidorFalso } from './api-falsa';

// El lienzo Leaflet del inicio del operador se sustituye por un doble (jsdom no dibuja teselas).
vi.mock('../src/paginas/incidentes/MapaLeaflet', () => ({
  default: ({ elementos }: { elementos: readonly unknown[] }) => <div data-testid="lienzo">{elementos.length} marcadores</div>,
}));

describe('restauracion de la sesion (refrescar el navegador)', () => {
  it('con sesion vigente restaura el panel del rol tras consultar al servidor', async () => {
    const s = servidorFalso({ sesion: admin });
    const { llamadas } = instalarApi(s.manejador);
    renderizarApp('/panel');
    expect(await screen.findByRole('heading', { name: 'Panel del administrador' })).toBeInTheDocument();
    expect(llamadas[0]?.ruta).toBe('/api/v1/auth/institucional/sesion'); // consulta antes de mostrar nada privado
    expect(screen.getByText('Ana Torres')).toBeInTheDocument();
  });

  it('mientras consulta muestra «Comprobando tu sesión…» y no revela contenido del panel', async () => {
    let liberar: () => void = () => undefined;
    const espera = new Promise<void>((r) => {
      liberar = r;
    });
    const s = servidorFalso({ sesion: admin });
    instalarApi(async (l) => {
      if (l.ruta.endsWith('/institucional/sesion')) await espera;
      return s.manejador(l);
    });
    renderizarApp('/panel/administrador');
    expect(await screen.findByText('Comprobando tu sesión…')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Panel del administrador' })).not.toBeInTheDocument();
    liberar();
    expect(await screen.findByRole('heading', { name: 'Panel del administrador' })).toBeInTheDocument();
  });

  it('401: vuelve a /acceso con aviso y sin conservar datos del panel', async () => {
    instalarApi(servidorFalso({ sesion: null }).manejador);
    renderizarApp('/panel/administrador');
    expect(await screen.findByText('Tu sesión no es válida o venció')).toBeInTheDocument();
    expect(screen.queryByText('Instituciones y sedes')).not.toBeInTheDocument();
  });

  it('red caida al restaurar: no asume sesion valida ni invalida y ofrece «Reintentar»', async () => {
    const s = servidorFalso({ sesion: admin });
    let sinRed = true;
    instalarApi((l) => (l.ruta.endsWith('/institucional/sesion') && sinRed ? 'red' : s.manejador(l)));
    renderizarApp('/panel/administrador');
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Panel del administrador' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Acceso institucional' })).not.toBeInTheDocument();
    sinRed = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Panel del administrador' })).toBeInTheDocument();
  });

  it('servicio no disponible al restaurar (arranque en frio): ofrece «Reintentar»', async () => {
    const s = servidorFalso({ sesion: admin });
    let caido = true;
    instalarApi((l) => (l.ruta.endsWith('/institucional/sesion') && caido ? json(504, { error: { code: 'X' } }) : s.manejador(l)));
    renderizarApp('/panel');
    expect(await screen.findByText('El servicio no está disponible')).toBeInTheDocument();
    caido = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Panel del administrador' })).toBeInTheDocument();
  });
});

describe('shell por rol', () => {
  it('administrador: secciones de administracion; Inicio (pendientes) y organizacion disponibles, sin datos de ejemplo', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Panel del administrador' });
    const nav = await screen.findByRole('navigation', { name: /secciones del panel del administrador/i });
    const items = within(nav).getAllByRole('listitem');
    expect(items.map((i) => i.querySelector('.nav-text')?.firstChild?.textContent)).toEqual([
      'Dashboard',
      'Incidentes',
      'Instituciones y sedes',
      'Operadores',
      'Coberturas',
      'Categorías',
      'Reglas',
      'Contactos',
      'Cuentas',
      'Informes',
      'Historial',
    ]);
    // Consolidacion 11: todas las secciones del administrador son operativas.
    items.forEach((item) => expect(item).not.toHaveTextContent('Aún no disponible'));
    // Dashboard (propuesta del 07/12/2026): cuatro tarjetas del periodo y el analisis; sin las cifras del
    // resumen anterior. Los bloques de asignacion estan en Incidentes.
    expect(within(nav).getByRole('link', { name: /^Dashboard/ })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 })).toBeInTheDocument();
    expect(await screen.findByText('Incidentes registrados')).toBeInTheDocument();
    expect(screen.getByText('Operadores activos')).toBeInTheDocument();
    expect(screen.queryByText('Designaciones pendientes')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Enrutamiento pendiente' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Responsables activos' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cuenta de Ana Torres/ })).toHaveTextContent('Administrador');
    expect(document.body.textContent).not.toMatch(/\d{2,}\s*(reportes|incidentes)/i);
    expect(document.body.textContent).not.toMatch(/DEMO/);
  });

  it('operador: Inicio, Incidentes, Mapa, Indicadores, Informes e Historial, todas operativas', async () => {
    instalarApi(servidorFalso({ sesion: operador }).manejador);
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Centro de operaciones' });
    const nav = await screen.findByRole('navigation', { name: /secciones del panel del operador/i });
    expect(within(nav).getAllByRole('listitem').map((i) => i.querySelector('.nav-text')?.firstChild?.textContent)).toEqual([
      'Inicio',
      'Incidentes',
      'Mapa',
      'Indicadores',
      'Informes',
      'Historial',
    ]);
    within(nav).getAllByRole('listitem').forEach((item) => expect(item).not.toHaveTextContent('Aún no disponible'));
  });

  it('una seccion que la API marca no disponible abre su explicacion pendiente sin consultar servicios futuros', async () => {
    const base = servidorFalso({ sesion: admin }).manejador;
    const { llamadas } = instalarApi((l) =>
      l.ruta === '/api/v1/administrador/panel'
        ? json(200, { usuario: admin, secciones: SECCIONES_ADMIN.map((x) => (x.id === 'categorias' ? { ...x, disponible: false } : x)) })
        : base(l),
    );
    renderizarApp('/panel/administrador/historial');
    const nav = await screen.findByRole('navigation', { name: /secciones del panel del administrador/i });
    await userEvent.click(within(nav).getByRole('link', { name: /^Categorías/ }));
    expect(await screen.findByRole('heading', { name: 'Categorías', level: 2 })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /^Categorías/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('Aún no disponible', { selector: '.mensaje__titulo' })).toBeInTheDocument();
    expect(document.title).toBe('Categorías · Panel del administrador · AyniSafe');
    expect(llamadas.some((l) => /\/(admin|administrador)\/categorias/i.test(l.ruta))).toBe(false);
  });

  it('Historial del operador: alcance declarado, filtros y entradas sin identificadores internos', async () => {
    const s = servidorFalso({ sesion: operador });
    const { llamadas } = instalarApi((l) => {
      if (l.ruta.startsWith('/api/v1/panel/historial')) {
        return json(200, {
          periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' },
          alcance: 'INCIDENTES',
          siguiente: null,
          datos: [{
            id: 'h1', incidenteId: 'i1', referencia: 'INC-AAAA1-BBBBB', distrito: 'Ayacucho', accion: 'transicion', institucion: 'pnp',
            actorTipo: 'operador', actorNombre: 'Omar Quispe', valorAnterior: 'REGISTRADO', valorNuevo: 'EN_REVISION', motivo: null,
            instante: '2026-11-27T15:00:00.000Z',
          }],
        });
      }
      return s.manejador(l);
    });
    renderizarApp('/panel/operador/historial');
    expect(await screen.findByRole('heading', { name: 'Historial', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Muestra las acciones sobre incidentes en que participa tu sede.')).toBeInTheDocument();
    expect(await screen.findByText('Cambio de estado · INC-AAAA1-BBBBB')).toBeInTheDocument();
    // Consolidacion 12: la auditoria de organizacion es solo del administrador.
    expect(screen.queryByRole('heading', { name: 'Cambios de organización' })).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta.includes('/organizacion/historial'))).toBe(false);
    expect(screen.getByText(/Registrado → En revisión/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir caso' })).toHaveAttribute('href', '/panel/operador/incidentes/i1');
    await userEvent.selectOptions(screen.getByLabelText('Acción'), 'reasignar');
    await waitFor(() => expect(llamadas.some((l) => l.ruta.includes('accion=reasignar'))).toBe(true));
  });

  it('Historial: atajos de periodo, resumen de filtros y agrupacion por dia', async () => {
    const s = servidorFalso({ sesion: operador });
    const { llamadas } = instalarApi((l) => {
      if (l.ruta.startsWith('/api/v1/panel/historial')) {
        const base = { incidenteId: null, referencia: 'INC-AAAA1-BBBBB', distrito: 'Ayacucho', accion: 'prioridad', institucion: 'pnp', actorTipo: 'sistema', actorNombre: null, valorAnterior: null, valorNuevo: null, motivo: null };
        return json(200, {
          periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, alcance: 'INCIDENTES', siguiente: null,
          datos: [
            { ...base, id: 'h1', instante: '2026-11-27T15:00:00.000Z' },
            { ...base, id: 'h2', instante: '2026-11-26T15:00:00.000Z' },
          ],
        });
      }
      return s.manejador(l);
    });
    renderizarApp('/panel/operador/historial');
    expect(await screen.findAllByText(/· 1 acción$/)).toHaveLength(2);
    expect(screen.getByRole('region', { name: /Cambios realizados, desplazable/ })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Agrupar por'), 'distrito');
    expect(screen.getByText('Ayacucho · 2 acciones')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Agrupar por'), 'dia');
    expect(screen.getByTestId('filtros-activos')).toHaveTextContent(/Sin filtros activos/);
    await userEvent.click(screen.getByRole('button', { name: 'Últimos 7 días' }));
    await waitFor(() => expect(llamadas.some((l) => l.ruta.includes('desde=') && l.ruta.includes('hasta='))).toBe(true));
    expect(screen.getByTestId('filtros-activos')).toHaveTextContent(/Filtros activos: Periodo: \d{4}-\d{2}-\d{2} a \d{4}-\d{2}-\d{2}/);
    await userEvent.selectOptions(screen.getByLabelText('Acción'), 'reasignar');
    expect(screen.getByTestId('filtros-activos')).toHaveTextContent('Acción: Reasignar');
  });

  it('Historial en tarjetas: cifras de lo mostrado, filas con hora y autor, pestañas con teclado y sin fallos de axe', async () => {
    const s = servidorFalso({ sesion: admin });
    const { llamadas } = instalarApi((l) => {
      if (l.ruta.startsWith('/api/v1/panel/historial')) {
        const base = { incidenteId: 'i1', referencia: 'INC-AAAA1-BBBBB', distrito: 'Ayacucho', institucion: 'pnp', valorAnterior: null, valorNuevo: null, motivo: null };
        return json(200, {
          periodo: { desde: '2026-12-01T05:00:00.000Z', hasta: '2026-12-08T05:00:00.000Z' }, alcance: 'INCIDENTES', siguiente: 'c2',
          datos: [
            { ...base, id: 'h1', accion: 'prioridad', actorTipo: 'operador', actorNombre: 'Omar Quispe', instante: '2026-12-07T15:00:00.000Z' },
            { ...base, id: 'h2', accion: 'asumir', actorTipo: 'operador', actorNombre: 'Omar Quispe', instante: '2026-12-07T14:00:00.000Z' },
            { ...base, id: 'h3', accion: 'prioridad', actorTipo: 'sistema', actorNombre: null, instante: '2026-12-06T14:00:00.000Z' },
          ],
        });
      }
      return s.manejador(l);
    });
    renderizarApp('/panel/administrador/historial');
    const resumen = await screen.findByRole('group', { name: 'Resumen de la actividad mostrada' });
    // Se cuenta lo mostrado: la API pagina por cursor y no da totales.
    expect(within(resumen).getByText('Acciones mostradas').closest('.kpi')).toHaveTextContent(/3.*hay más con «Siguiente»/);
    expect(within(resumen).getByText('Personas involucradas').closest('.kpi')).toHaveTextContent('2');
    expect(within(resumen).getByText('Tipos de acción').closest('.kpi')).toHaveTextContent('2');
    expect(within(resumen).getByText('Periodo consultado').closest('.kpi')).toHaveTextContent(/1 dic\.? – 7 dic\.? 2026/);
    // Cada fila: hora, acción con referencia y autor; el icono es decorativo.
    const fila = screen.getAllByText('Prioridad · INC-AAAA1-BBBBB', { selector: 'strong' })[0]!.closest('li')!;
    expect(within(fila).getByText('Omar Quispe')).toBeInTheDocument();
    expect(fila.querySelector('time')).toHaveAttribute('datetime', '2026-12-07T15:00:00.000Z');
    expect(fila.querySelector('.actividad-item__icono')).toHaveAttribute('aria-hidden', 'true');
    // Pestañas: flechas mueven el foco y la selección; los filtros de cada vista se conservan al volver.
    const panelActividad = document.getElementById('panel-actividad')!;
    await userEvent.selectOptions(within(panelActividad).getByLabelText('Agrupar por'), 'distrito');
    const actividad = screen.getByRole('tab', { name: 'Actividad de incidentes' });
    actividad.focus();
    await userEvent.keyboard('{ArrowRight}');
    const organizacion = screen.getByRole('tab', { name: 'Cambios de organización' });
    expect(organizacion).toHaveFocus();
    expect(organizacion).toHaveAttribute('aria-selected', 'true');
    expect(actividad).toHaveAttribute('tabindex', '-1');
    expect(await screen.findByRole('heading', { name: 'Cambios de organización' })).toBeInTheDocument();
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await userEvent.keyboard('{Home}');
    expect(actividad).toHaveFocus();
    expect(within(panelActividad).getByLabelText('Agrupar por')).toHaveValue('distrito');
    expect(llamadas.filter((l) => l.ruta.startsWith('/api/v1/panel/historial'))).toHaveLength(1);
  });

  it('Historial del administrador: cambios de organizacion con campos sin valores y paginacion', async () => {
    const s = servidorFalso({ sesion: admin });
    const { llamadas } = instalarApi((l) => {
      if (l.ruta.startsWith('/api/v1/administrador/organizacion/historial')) {
        const segunda = l.ruta.includes('cursor=');
        return json(200, {
          periodo: { desde: '2026-11-24T00:00:00.000Z', hasta: '2026-12-01T00:00:00.000Z' },
          siguiente: segunda ? null : '2026-11-30T10:00:00.000Z_o1',
          datos: segunda
            ? [{ id: 'o2', accion: 'sede_deshabilitada', instante: '2026-11-29T10:00:00.000Z', campos: [], institucion: 'pnp', sede: { id: 's1', nombre: 'Comisaría Norte' }, operador: null, actorNombre: 'Ana Torres' }]
            : [{ id: 'o1', accion: 'sede_actualizada', instante: '2026-11-30T10:00:00.000Z', campos: ['contacto', 'nombre'], institucion: 'pnp', sede: { id: 's1', nombre: 'Comisaría Norte' }, operador: null, actorNombre: 'Ana Torres' },
               { id: 'o3', accion: 'operador_suspendido', instante: '2026-11-30T09:00:00.000Z', campos: [], institucion: 'pnp', sede: { id: 's1', nombre: 'Comisaría Norte' }, operador: { nombre: 'Omar Quispe' }, actorNombre: 'Ana Torres' }],
        });
      }
      return s.manejador(l);
    });
    renderizarApp('/panel/administrador/historial');
    // Pestañas (DESIGN.md «Historial en tarjetas»): la actividad de incidentes se ve primero.
    const pestana = await screen.findByRole('tab', { name: 'Cambios de organización' });
    expect(screen.getByRole('tab', { name: 'Actividad de incidentes' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('heading', { name: 'Cambios de organización' })).not.toBeInTheDocument();
    expect(screen.getByText(/y, en su pestaña, los cambios de organización/)).toBeInTheDocument();
    await userEvent.click(pestana);
    expect(pestana).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: 'Cambios de organización', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Cambios realizados' })).not.toBeInTheDocument();
    expect(screen.queryByText(/está pendiente/)).not.toBeInTheDocument();
    const seccion = screen.getByRole('heading', { name: 'Cambios de organización' }).closest('section')!;
    expect(await within(seccion).findByText('Sede actualizada')).toBeInTheDocument();
    expect(within(seccion).getByText('Campos: contacto, nombre')).toBeInTheDocument();
    expect(within(seccion).getByText('Operador: Omar Quispe · Sede: Comisaría Norte · PNP')).toBeInTheDocument();
    await userEvent.click(within(seccion).getByRole('button', { name: 'Siguiente' }));
    expect(await within(seccion).findByText('Sede deshabilitada para atención')).toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta.includes('/organizacion/historial?cursor=2026-11-30T10%3A00%3A00.000Z_o1'))).toBe(true);
    await userEvent.click(within(seccion).getByRole('button', { name: 'Anterior' }));
    expect(await within(seccion).findByText('Sede actualizada')).toBeInTheDocument();
  });

  it('Historial del administrador: vacio, periodo invalido y fallo con reintento en cambios de organizacion', async () => {
    const s = servidorFalso({ sesion: admin });
    let respuesta: 'vacio' | 'invalido' | 'fallo' = 'vacio';
    instalarApi((l) => {
      if (l.ruta.startsWith('/api/v1/administrador/organizacion/historial')) {
        if (respuesta === 'invalido') return json(422, { error: { code: 'VALIDATION_ERROR' } });
        if (respuesta === 'fallo') return json(503, { error: { code: 'SERVICE_UNAVAILABLE' } });
        return json(200, { periodo: { desde: '2026-11-24T00:00:00.000Z', hasta: '2026-12-01T00:00:00.000Z' }, datos: [], siguiente: null });
      }
      return s.manejador(l);
    });
    renderizarApp('/panel/administrador/historial');
    await userEvent.click(await screen.findByRole('tab', { name: 'Cambios de organización' }));
    const seccion = (await screen.findByRole('heading', { name: 'Cambios de organización' })).closest('section')!;
    expect(await within(seccion).findByText('No hay cambios de organización en este periodo.')).toBeInTheDocument();
    respuesta = 'invalido';
    // Un solo control de periodo: se abre el calendario, se elige el inicio y luego el final.
    const elegirPeriodo = async (inicio: number, final: number) => {
      await userEvent.click(within(seccion).getByRole('button', { name: /^Periodo/ }));
      const dialogo = await screen.findByRole('dialog', { name: 'Elegir periodo' });
      const dias = within(dialogo).getAllByRole('button', { name: /\d{4}$/ });
      await userEvent.click(dias[inicio]!);
      expect(within(dialogo).getByText(/Elige la fecha final/)).toBeInTheDocument();
      await userEvent.click(dias[final]!);
      expect(screen.queryByRole('dialog', { name: 'Elegir periodo' })).not.toBeInTheDocument();
    };
    await elegirPeriodo(0, 2);
    expect(await within(seccion).findByText('Revisa el periodo')).toBeInTheDocument();
    respuesta = 'fallo';
    await elegirPeriodo(0, 3);
    const reintentar = await within(seccion).findByRole('button', { name: /reintentar/i });
    respuesta = 'vacio';
    await userEvent.click(reintentar);
    expect(await within(seccion).findByText('No hay cambios de organización en este periodo.')).toBeInTheDocument();
  });

  it('Inicio del operador: cifras de la API, bandeja reciente, mapa, accesos y actividad', async () => {
    const s = servidorFalso({ sesion: operador });
    instalarApi((l) => {
      if (l.ruta === '/api/v1/panel/resumen')
        return json(200, {
          rol: 'operador', periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, calculadoEn: '2026-11-28T00:00:00.000Z',
          sinTomar: 2, mios: 1, porEstado: { REGISTRADO: 2, EN_REVISION: 1, EN_ATENCION: 3 }, cerrados7d: { ATENDIDO: 4, DESCARTADO: 1 },
          recientes: [{ id: 'i1', referencia: 'INC-AAAA1-BBBBB', estado: 'EN_REVISION', categoria: 'Robo', prioridad: 'ALTA', registradoEn: '2026-11-27T15:00:00.000Z' }],
        });
      if (l.ruta.startsWith('/api/v1/operador/mapa'))
        return json(200, {
          filtros: { distrito: null, categoria: null, periodo: '7d' }, truncado: false,
          elementos: [{
            id: 'i1', referencia: 'INC-AAAA1-BBBBB', categoria: { id: 'robo', nombre: 'Robo' }, distrito: { id: 'DIS-01', nombre: 'Huamanga' }, estado: 'EN_REVISION',
            prioridad: 'ALTA', registradoEn: '2026-11-27T15:00:00.000Z', punto: { lat: -13.16, lon: -74.22 }, publicacion: { vigente: false, reservada: false },
          }],
        });
      if (l.ruta.startsWith('/api/v1/panel/historial'))
        return json(200, {
          periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' }, alcance: 'INCIDENTES', siguiente: null,
          datos: [{
            id: 'h1', incidenteId: 'i1', referencia: 'INC-AAAA1-BBBBB', distrito: 'Huamanga', accion: 'transicion', institucion: 'pnp',
            actorTipo: 'operador', actorNombre: 'Omar Quispe', valorAnterior: 'REGISTRADO', valorNuevo: 'EN_REVISION', motivo: null, instante: '2026-11-27T16:00:00.000Z',
          }],
        });
      return s.manejador(l);
    });
    renderizarApp('/panel');
    expect(await screen.findByRole('heading', { name: 'Centro de operaciones', level: 1 })).toBeInTheDocument();
    const resumen = await screen.findByRole('group', { name: 'Resumen de tu sede' });
    expect(within(resumen).getByText('Sin tomar').closest('.kpi')).toHaveTextContent('2');
    expect(within(resumen).getByText('Atendidos: 4 · Descartados: 1 · últimos 7 días')).toBeInTheDocument();
    expect(screen.getByText('Últimos 7 días')).toBeInTheDocument();
    // Bandeja reciente en filas-tarjeta; el distrito sale del mapa de la sede.
    const reciente = screen.getByRole('link', { name: /Robo/ });
    expect(reciente).toHaveAttribute('href', '/panel/operador/incidentes/i1');
    const fila = reciente.closest('tr')!;
    expect(await within(fila).findByText('Huamanga')).toBeInTheDocument();
    expect(within(fila).getByText('Alta')).toBeInTheDocument();
    expect(within(fila).getByText('En revisión')).toBeInTheDocument();
    // Mapa real (doble del lienzo) con los casos de los últimos 7 días.
    expect(await screen.findByTestId('lienzo')).toHaveTextContent('1 marcadores');
    expect(screen.getByText('1 incidente en los últimos 7 días')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver mapa →' })).toHaveAttribute('href', '/panel/operador/mapa');
    // Accesos solo a secciones que el operador ya tiene: sin registrar, asignar ni generar informes.
    const accesos = screen.getByRole('navigation', { name: 'Acciones rápidas' });
    expect(within(accesos).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/panel/operador/incidentes',
      '/panel/operador/indicadores',
      '/panel/operador/informes',
    ]);
    const actividad = await screen.findByRole('list', { name: 'Actividad reciente' });
    expect(within(actividad).getByText('Cambio de estado · INC-AAAA1-BBBBB')).toBeInTheDocument();
    expect(within(actividad).getByText('Omar Quispe')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver historial completo →' })).toHaveAttribute('href', '/panel/operador/historial');
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });

  it('Inicio del operador: si fallan el mapa y la actividad, las cifras y la bandeja siguen disponibles', async () => {
    const s = servidorFalso({ sesion: operador });
    instalarApi((l) =>
      l.ruta.startsWith('/api/v1/operador/mapa') || l.ruta.startsWith('/api/v1/panel/historial') ? json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }) : s.manejador(l),
    );
    renderizarApp('/panel');
    expect(await screen.findByText('No se pudo cargar el mapa. Ábrelo desde «Ver mapa».')).toBeInTheDocument();
    expect(await screen.findByText('No se pudo cargar la actividad. Consúltala en Historial.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Resumen de tu sede' })).toBeInTheDocument();
    expect(screen.getByText('No hay incidentes recientes para tu sede.')).toBeInTheDocument();
  });

  it('una seccion inexistente vuelve a Inicio del rol', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel/administrador/no-existe');
    expect(await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 })).toBeInTheDocument();
  });

  it('la antigua seccion Indicadores del administrador lleva al Dashboard', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel/administrador/indicadores');
    expect(await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 })).toBeInTheDocument();
    expect(await screen.findByText('Incidentes registrados')).toBeInTheDocument();
  });

  it('Incidentes del administrador reune enrutamiento pendiente, responsables activos y la lista', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel/administrador/incidentes');
    expect(await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 })).toBeInTheDocument();
    expect(await screen.findByText('No hay casos sin asignar.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Incidentes registrados', level: 2 })).toBeInTheDocument();
    // Orden pedido el 07/12/2026: filtros y lista primero; debajo, enrutamiento pendiente y responsables activos.
    expect(await screen.findByRole('heading', { name: 'Responsables activos', level: 2 })).toBeInTheDocument();
    const orden = screen
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent)
      .filter((t) => ['Incidentes registrados', 'Enrutamiento pendiente', 'Responsables activos'].includes(t ?? ''));
    expect(orden).toEqual(['Incidentes registrados', 'Enrutamiento pendiente', 'Responsables activos']);
    // 08/12/2026: los filtros van dentro de la tarjeta de la lista, como un grupo con nombre.
    const lista = screen.getByRole('heading', { name: 'Incidentes registrados', level: 2 }).closest('section')!;
    expect(within(lista).getByRole('group', { name: 'Periodo y filtros' })).toBeInTheDocument();
    expect(within(lista).getByRole('button', { name: 'Más filtros' })).toHaveAttribute('aria-expanded', 'false');
  });

  it('campana: contador real, abrir marca como leido y lleva al caso; Escape devuelve el foco', async () => {
    const s = servidorFalso({ sesion: operador });
    let avisos = [
      { id: 'a1', tipo: 'OPERADOR_CASO_NUEVO', titulo: 'Nuevo caso: Robo', mensaje: 'INC-AAAA1-BBBBB · Robo · Ayacucho.', creadoEn: '2026-11-27T15:00:00.000Z', leido: false, incidenteId: 'i1' },
    ];
    const { llamadas } = instalarApi((l) => {
      if (l.ruta === '/api/v1/avisos?noLeidos=true') return json(200, { datos: avisos });
      if (l.ruta === '/api/v1/avisos/a1/lectura' && l.metodo === 'POST') {
        avisos = [];
        return json(204);
      }
      return s.manejador(l);
    });
    renderizarApp('/panel/operador/mapa');
    const campana = await screen.findByRole('button', { name: 'Avisos: 1 sin leer' });
    expect(campana).toHaveTextContent('1');
    await userEvent.click(campana);
    const region = screen.getByRole('region', { name: 'Avisos sin leer' });
    expect(within(region).getByText('Nuevo caso: Robo')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(campana).toHaveFocus();
    await userEvent.click(campana);
    await userEvent.click(screen.getByRole('button', { name: /Nuevo caso: Robo/ }));
    expect(llamadas.some((l) => l.ruta === '/api/v1/avisos/a1/lectura' && l.metodo === 'POST')).toBe(true);
    expect(await screen.findByRole('button', { name: 'Avisos: 0 sin leer' })).toBeInTheDocument();
    await waitFor(() => expect(llamadas.some((l) => l.ruta === '/api/v1/operador/incidentes/i1')).toBe(true));
  });

  it('campana: sin respuesta no muestra contador ni cero inventado y avisa del error', async () => {
    const s = servidorFalso({ sesion: admin });
    instalarApi((l) => (l.ruta.startsWith('/api/v1/avisos') ? json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }) : s.manejador(l)));
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 });
    const campana = screen.getByRole('button', { name: 'Avisos' });
    expect(campana.querySelector('.notification-count')).toBeNull();
    await userEvent.click(campana);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron actualizar los avisos.');
    expect(screen.queryByText('No tienes avisos pendientes.')).not.toBeInTheDocument();
  });

  it('menu de cuenta operable con teclado: identidad autorizada, Escape devuelve el foco', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 });
    const cuenta = screen.getByRole('button', { name: /^Cuenta de Ana Torres/ });
    cuenta.focus();
    await userEvent.keyboard('{Enter}');
    expect(cuenta).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('ana@ejemplo.com')).toBeInTheDocument();
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Mi perfil' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument();
    expect(cuenta).toHaveFocus();
  });

  it('un operador que abre la ruta del administrador no ve sus secciones: la API responde 403', async () => {
    const { llamadas } = instalarApi(servidorFalso({ sesion: operador }).manejador);
    renderizarApp('/panel/administrador');
    expect(await screen.findByText('No tienes permiso para ver este panel')).toBeInTheDocument();
    expect(screen.queryByText('Instituciones y sedes')).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta === '/api/v1/administrador/panel')).toBe(true); // lo decide la API, no el cliente
    expect(screen.getByRole('link', { name: 'Ir a mi panel' })).toHaveAttribute('href', '/panel');
  });

  it('manipular el estado del cliente no concede nada: las respuestas de la API mandan', async () => {
    // Un cliente alterado cree ser administrador, pero la API (sesion de operador) responde 403.
    const s = servidorFalso({ sesion: operador });
    instalarApi((l) => {
      if (l.ruta.endsWith('/institucional/sesion') && l.metodo === 'GET') return json(200, { usuario: { ...operador, rol: 'administrador' }, expiresAt: 'x' });
      return s.manejador(l);
    });
    renderizarApp('/panel');
    expect(await screen.findByText('No tienes permiso para ver este panel')).toBeInTheDocument();
    expect(screen.queryByText('Operadores')).not.toBeInTheDocument();
  });

  it('401 de la API durante el uso lleva al acceso', async () => {
    const s = servidorFalso({ sesion: admin });
    instalarApi((l) => (l.ruta === '/api/v1/administrador/panel' ? json(401, { error: { code: 'UNAUTHENTICATED' } }) : s.manejador(l)));
    renderizarApp('/panel/administrador');
    expect(await screen.findByText('Tu sesión no es válida o venció')).toBeInTheDocument();
  });

  it('fallo de red al cargar el panel: «Reintentar» vuelve a pedirlo', async () => {
    const s = servidorFalso({ sesion: admin });
    let sinRed = true;
    instalarApi((l) => (l.ruta === '/api/v1/administrador/panel' && sinRed ? 'red' : s.manejador(l)));
    renderizarApp('/panel/administrador');
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    sinRed = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Instituciones y sedes')).toBeInTheDocument();
  });
});

describe('cierre de sesion', () => {
  it('revoca en el servidor, vuelve a la portada y Atrás no reabre contenido privado', async () => {
    const s = servidorFalso({ sesion: admin });
    const { llamadas } = instalarApi(s.manejador);
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 });
    await userEvent.click(screen.getByRole('button', { name: /^Cuenta de Ana Torres/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByRole('heading', { name: /Reporta incidentes/ })).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'DELETE' && l.ruta === '/api/v1/auth/institucional/sesion')).toBe(true);
    expect(s.estado.sesion).toBeNull();
    expect(screen.queryByText('Instituciones y sedes')).not.toBeInTheDocument();
    expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
    // «Atrás» (volver a la ruta protegida): el guard envia al acceso y no se muestra nada privado.
    await userEvent.click(await screen.findByRole('link', { name: 'Ir al panel operador' }));
    expect(await screen.findByLabelText('Correo')).toBeInTheDocument();
  });

  it('si el servidor no confirma el cierre, no afirma haber cerrado y ofrece reintentar', async () => {
    const s = servidorFalso({ sesion: admin });
    let sinRed = true;
    instalarApi((l) => (l.metodo === 'DELETE' && sinRed ? 'red' : s.manejador(l)));
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Análisis de incidentes', level: 2 });
    await userEvent.click(screen.getByRole('button', { name: /^Cuenta de Ana Torres/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('No pudimos cerrar tu sesión');
    expect(screen.getByRole('heading', { name: 'Panel del administrador' })).toBeInTheDocument();
    sinRed = false;
    await userEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /Reporta incidentes/ })).toBeInTheDocument());
  });
});
