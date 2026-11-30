import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { admin, instalarApi, json, operador, renderizarApp, SECCIONES_ADMIN, servidorFalso } from './api-falsa';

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
      'Inicio',
      'Instituciones y sedes',
      'Operadores',
      'Coberturas',
      'Categorías',
      'Reglas',
      'Contactos',
      'Cuentas',
      'Indicadores',
      'Historial',
    ]);
    // Consolidacion 11: todas las secciones del administrador son operativas.
    items.forEach((item) => expect(item).not.toHaveTextContent('Aún no disponible'));
    // Inicio: cifras de la API (aqui ceros calculados por el doble) y pendientes reales.
    expect(within(nav).getByRole('link', { name: /^Inicio/ })).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 })).toBeInTheDocument();
    expect(await screen.findByText('No hay casos sin asignar.')).toBeInTheDocument();
    expect(await screen.findByText('Designaciones pendientes')).toBeInTheDocument();
    expect(screen.getByText('Sin datos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Cuenta de Ana Torres/ })).toHaveTextContent('Administrador');
    expect(document.body.textContent).not.toMatch(/\d{2,}\s*(reportes|incidentes)/i);
    expect(document.body.textContent).not.toMatch(/DEMO/);
  });

  it('operador: Inicio, Incidentes, Mapa, Indicadores e Historial, todas operativas', async () => {
    instalarApi(servidorFalso({ sesion: operador }).manejador);
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Centro de operaciones' });
    const nav = await screen.findByRole('navigation', { name: /secciones del panel del operador/i });
    expect(within(nav).getAllByRole('listitem').map((i) => i.querySelector('.nav-text')?.firstChild?.textContent)).toEqual([
      'Inicio',
      'Incidentes',
      'Mapa',
      'Indicadores',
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
    expect(screen.getByText(/auditoría de cambios de sedes, coberturas y cuentas está pendiente/)).toBeInTheDocument();
    expect(await screen.findByText('Cambio de estado · INC-AAAA1-BBBBB')).toBeInTheDocument();
    expect(screen.getByText(/Registrado → En revisión/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir caso' })).toHaveAttribute('href', '/panel/operador/incidentes/i1');
    await userEvent.selectOptions(screen.getByLabelText('Acción'), 'reasignar');
    await waitFor(() => expect(llamadas.some((l) => l.ruta.includes('accion=reasignar'))).toBe(true));
  });

  it('Inicio del operador: cifras de la API, recientes y accesos a la bandeja', async () => {
    const s = servidorFalso({ sesion: operador });
    instalarApi((l) =>
      l.ruta === '/api/v1/panel/resumen'
        ? json(200, {
            rol: 'operador', periodo: { desde: '2026-11-21T00:00:00.000Z', hasta: '2026-11-28T00:00:00.000Z' },
            sinTomar: 2, mios: 1, porEstado: { REGISTRADO: 2, EN_REVISION: 1, EN_ATENCION: 3 }, cerrados7d: { ATENDIDO: 4, DESCARTADO: 1 },
            recientes: [{ id: 'i1', referencia: 'INC-AAAA1-BBBBB', estado: 'EN_REVISION', categoria: 'Robo', prioridad: 'ALTA', registradoEn: '2026-11-27T15:00:00.000Z' }],
          })
        : s.manejador(l),
    );
    renderizarApp('/panel');
    expect(await screen.findByRole('heading', { name: 'Centro de operaciones', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('Sin tomar')).toBeInTheDocument();
    expect(screen.getByText('Atendidos: 4 · Descartados: 1 · últimos 7 días')).toBeInTheDocument();
    const reciente = screen.getByRole('link', { name: /Robo/ });
    expect(reciente).toHaveAttribute('href', '/panel/operador/incidentes/i1');
    expect(reciente).toHaveTextContent('Prioridad: Alta');
  });

  it('una seccion inexistente vuelve a Inicio del rol', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel/administrador/no-existe');
    expect(await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 })).toBeInTheDocument();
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
    await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 });
    const campana = screen.getByRole('button', { name: 'Avisos' });
    expect(campana.querySelector('.notification-count')).toBeNull();
    await userEvent.click(campana);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron actualizar los avisos.');
    expect(screen.queryByText('No tienes avisos pendientes.')).not.toBeInTheDocument();
  });

  it('menu de cuenta operable con teclado: identidad autorizada, Escape devuelve el foco', async () => {
    instalarApi(servidorFalso({ sesion: admin }).manejador);
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 });
    const cuenta = screen.getByRole('button', { name: /^Cuenta de Ana Torres/ });
    cuenta.focus();
    await userEvent.keyboard('{Enter}');
    expect(cuenta).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('ana@ejemplo.com')).toBeInTheDocument();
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
    await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 });
    await userEvent.click(screen.getByRole('button', { name: /^Cuenta de Ana Torres/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findByRole('heading', { name: 'Finalidad' })).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'DELETE' && l.ruta === '/api/v1/auth/institucional/sesion')).toBe(true);
    expect(s.estado.sesion).toBeNull();
    expect(screen.queryByText('Instituciones y sedes')).not.toBeInTheDocument();
    expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
    // «Atrás» (volver a la ruta protegida): el guard envia al acceso y no se muestra nada privado.
    await userEvent.click(await screen.findByRole('link', { name: 'Acceso institucional' }));
    expect(await screen.findByLabelText('Correo')).toBeInTheDocument();
  });

  it('si el servidor no confirma el cierre, no afirma haber cerrado y ofrece reintentar', async () => {
    const s = servidorFalso({ sesion: admin });
    let sinRed = true;
    instalarApi((l) => (l.metodo === 'DELETE' && sinRed ? 'red' : s.manejador(l)));
    renderizarApp('/panel');
    await screen.findByRole('heading', { name: 'Enrutamiento pendiente', level: 2 });
    await userEvent.click(screen.getByRole('button', { name: /^Cuenta de Ana Torres/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent('No pudimos cerrar tu sesión');
    expect(screen.getByRole('heading', { name: 'Panel del administrador' })).toBeInTheDocument();
    sinRed = false;
    await userEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Finalidad' })).toBeInTheDocument());
  });
});
