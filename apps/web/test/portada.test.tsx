import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { contenido, instalarApi, json, renderizarApp, servidorFalso, type Falsa } from './api-falsa';

const APK = 'https://ejemplo.test/aynisafe.apk';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('pagina de inicio publica', () => {
  it('muestra las secciones del mockup en orden, con cuatro beneficios y tres pasos', () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Reporta incidentes en tu localidad, rápido y seguro' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim())).toEqual([
      '¿Por qué usar AyniSafe?',
      '¿Cómo funciona?',
      'Panel web para operadores',
      'Contáctanos',
    ]);
    expect(within(screen.getByRole('region', { name: '¿Por qué usar AyniSafe?' })).getAllByRole('heading', { level: 3 })).toHaveLength(4);
    expect(within(screen.getByRole('region', { name: '¿Cómo funciona?' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['Reporta', 'Se atiende', 'Se resuelve']);
    const nav = screen.getByRole('navigation', { name: 'Secciones' });
    expect(within(nav).getByRole('link', { name: 'Beneficios' })).toHaveAttribute('href', '#beneficios');
    expect(within(nav).getByRole('link', { name: 'Contacto' })).toHaveAttribute('href', '#contacto');
  });

  it('se muestra sin llamar al contenido publico y sin prometer despacho ni convenios', () => {
    const { llamadas } = instalarApi(() => 'red');
    const { container } = renderizarApp('/');
    const texto = container.textContent ?? '';
    expect(texto).toContain('Tu reporte se dirige según tu distrito y el tipo de incidente.');
    expect(texto).not.toMatch(/de inmediato|se movilizan|Trabajo conjunto/i);
    expect(llamadas.some((l) => l.ruta.includes('/publico/'))).toBe(false);
    expect(screen.queryByText('Sin conexión')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /regist|crear cuenta|inscrib/i })).not.toBeInTheDocument();
  });

  it('aviso de emergencia con los tres numeros como enlaces telefonicos', () => {
    instalarApi(servidorFalso().manejador);
    const { container } = renderizarApp('/');
    expect(container.querySelector('.sitio-emergencia')).toHaveTextContent('AyniSafe no reemplaza al 105, 106 ni 116. En una emergencia, llama.');
    for (const n of ['105', '106', '116']) expect(screen.getByRole('link', { name: n })).toHaveAttribute('href', `tel:${n}`);
  });

  it('sin enlace de APK la descarga se declara «Aún no disponible» y no navega; no hay tiendas', () => {
    vi.stubEnv('VITE_APK_URL', '');
    instalarApi(servidorFalso().manejador);
    const { container } = renderizarApp('/');
    for (const nombre of [/Descargar app/, /Descargar la app/]) {
      const boton = screen.getByRole('button', { name: nombre });
      expect(boton).toHaveAttribute('aria-disabled', 'true');
      expect(boton).toHaveTextContent('Aún no disponible');
    }
    expect(container.textContent).not.toMatch(/Google Play|App Store/);
  });

  it('un enlace que no es https tampoco se publica', () => {
    vi.stubEnv('VITE_APK_URL', 'javascript:alert(1)');
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    expect(screen.queryByRole('link', { name: /Descargar/ })).not.toBeInTheDocument();
  });

  it('con enlace configurado ambas descargas apuntan a la APK', () => {
    vi.stubEnv('VITE_APK_URL', APK);
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    expect(screen.getByRole('link', { name: 'Descargar app' })).toHaveAttribute('href', APK);
    expect(screen.getByRole('link', { name: 'Descargar la app' })).toHaveAttribute('href', APK);
    expect(screen.getByText('APK para Android · GitHub Releases')).toBeInTheDocument();
  });

  it('el menu del telefono declara su estado y se cierra con Escape o al elegir un destino', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    const u = userEvent.setup();
    const boton = screen.getByRole('button', { name: 'Menú' });
    const nav = screen.getByRole('navigation', { name: 'Secciones' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(boton).toHaveAttribute('aria-controls', nav.id);
    await u.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    expect(nav).toHaveAttribute('data-abierto');
    await u.keyboard('{Escape}');
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(boton).toHaveFocus();
    await u.click(boton);
    await u.click(within(nav).getByRole('link', { name: 'Beneficios' }));
    expect(boton).toHaveAttribute('aria-expanded', 'false');
  });

  it('sin sesion los accesos al panel llevan a /acceso', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    for (const nombre of ['Panel Operador', 'Ir al panel operador', 'Conocer el panel']) {
      expect(screen.getByRole('link', { name: nombre })).toHaveAttribute('href', '/acceso');
    }
    await userEvent.click(screen.getByRole('link', { name: 'Ir al panel operador' }));
    expect(await screen.findByRole('heading', { name: 'Acceso institucional' })).toBeInTheDocument();
  });

  it('con sesion vigente la portada sigue publica y los accesos van al panel', async () => {
    const s = servidorFalso();
    s.estado.sesion = { id: 'x', nombre: 'Ana', correo: 'ana@ejemplo.com', rol: 'administrador', correoVerificado: true };
    instalarApi(s.manejador);
    renderizarApp('/');
    await waitFor(() => expect(screen.getByRole('link', { name: 'Ir al panel operador' })).toHaveAttribute('href', '/panel'));
    expect(screen.getByRole('link', { name: 'Conocer el panel' })).toHaveAttribute('href', '/panel');
  });

  it('datos de contacto como enlaces y sin redes sociales', () => {
    instalarApi(servidorFalso().manejador);
    const { container } = renderizarApp('/');
    const datos = screen.getByRole('list', { name: 'Datos de contacto' });
    expect(within(datos).getByRole('link', { name: 'julian.vega.27@unsch.edu.pe' })).toHaveAttribute('href', 'mailto:julian.vega.27@unsch.edu.pe');
    expect(within(datos).getByRole('link', { name: '+51 989 755 849' })).toHaveAttribute('href', 'tel:+51989755849');
    expect(datos).toHaveTextContent('Ayacucho, Perú');
    expect(container.textContent).not.toMatch(/facebook|instagram|youtube|linkedin/i);
  });
});

describe('formulario de contacto', () => {
  const rellenar = async (correo = 'rosa@ejemplo.com') => {
    const u = userEvent.setup();
    await u.type(screen.getByLabelText('Nombre completo'), 'Rosa Quispe');
    await u.type(screen.getByLabelText('Correo electrónico'), correo);
    await u.type(screen.getByLabelText('Mensaje'), 'Quisiera saber más del proyecto.');
    return u;
  };
  const enviar = (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: 'Enviar mensaje' }));
  const conContacto = (respuesta: Falsa) => {
    const s = servidorFalso();
    return instalarApi((l) => (l.ruta === '/api/v1/publico/contacto' ? respuesta : s.manejador(l)));
  };
  const envios = (llamadas: { ruta: string }[]) => llamadas.filter((l) => l.ruta === '/api/v1/publico/contacto');

  it('envio correcto: confirma, vacia el formulario y no manda el campo trampa vacio', async () => {
    const { llamadas } = conContacto(json(202, { recibido: true }));
    renderizarApp('/');
    await enviar(await rellenar());
    expect(await screen.findByText('Mensaje enviado')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('');
    expect(envios(llamadas)).toHaveLength(1);
    expect((envios(llamadas)[0] as unknown as { cuerpo: unknown }).cuerpo).toEqual({ nombre: 'Rosa Quispe', correo: 'rosa@ejemplo.com', mensaje: 'Quisiera saber más del proyecto.' });
  });

  it('correo mal escrito: error junto al campo, con foco, sin enviar', async () => {
    const { llamadas } = conContacto(json(202, { recibido: true }));
    renderizarApp('/');
    await enviar(await rellenar('mal'));
    const correo = screen.getByLabelText('Correo electrónico');
    expect(correo).toHaveAttribute('aria-invalid', 'true');
    expect(correo).toHaveFocus();
    expect(envios(llamadas)).toHaveLength(0);
  });

  it('422 de la API: muestra el error del campo', async () => {
    conContacto(json(422, { error: { code: 'VALIDATION_ERROR', fields: { mensaje: 'Mensaje rechazado por la API.' } } }));
    renderizarApp('/');
    await enviar(await rellenar());
    expect(await screen.findByText('Mensaje rechazado por la API.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mensaje')).toHaveFocus();
  });

  it.each([
    ['429', json(429, { error: { code: 'RATE_LIMITED' } }, { 'Retry-After': '600' }), 'Demasiados mensajes'],
    ['503', json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }), 'No pudimos enviar tu mensaje'],
    ['sin red', 'red' as const, 'Sin conexión'],
  ])('%s: explica el problema, conserva lo escrito y no declara el envio', async (_n, respuesta, titulo) => {
    conContacto(respuesta);
    renderizarApp('/');
    await enviar(await rellenar());
    expect(await screen.findByText(titulo)).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre completo')).toHaveValue('Rosa Quispe');
    expect(screen.queryByText('Mensaje enviado')).not.toBeInTheDocument();
  });
});

describe('paginas legales', () => {
  const documentos = {
    privacidad: { estado: 'aprobado' as const, secciones: [{ titulo: 'Formulario de contacto de prueba', texto: 'Texto de privacidad.' }] },
    terminos: { estado: 'aprobado' as const, secciones: [{ titulo: 'Uso permitido de prueba', texto: 'Texto de términos.' }] },
  };

  it.each([
    ['/privacidad', 'Política de privacidad', 'Formulario de contacto de prueba'],
    ['/terminos', 'Términos y condiciones', 'Uso permitido de prueba'],
  ])('%s muestra las secciones publicadas y la fecha', async (ruta, titulo, seccion) => {
    instalarApi(servidorFalso({ contenido: contenido({ ...documentos, actualizadoAt: '2026-12-04' }) }).manejador);
    renderizarApp(ruta);
    expect(await screen.findByRole('heading', { level: 2, name: seccion })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeInTheDocument();
    expect(screen.getByText('Actualizado el 04/12/2026')).toBeInTheDocument();
  });

  it('desde el pie de la portada se llega a terminos', async () => {
    instalarApi(servidorFalso({ contenido: contenido(documentos) }).manejador);
    renderizarApp('/');
    const pie = screen.getByRole('navigation', { name: 'Información legal' });
    expect(within(pie).getByRole('link', { name: 'Política de privacidad' })).toHaveAttribute('href', '/privacidad');
    await userEvent.click(within(pie).getByRole('link', { name: 'Términos y condiciones' }));
    expect(await screen.findByRole('heading', { name: 'Uso permitido de prueba' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Beneficios' })).toHaveAttribute('href', '/#beneficios');
  });

  it('una respuesta sin el documento se declara «Aún no disponible»', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/terminos');
    await waitFor(() => expect(screen.queryByText('Cargando información…')).not.toBeInTheDocument());
    expect(screen.getByRole('article')).toHaveTextContent('Aún no disponible');
  });

  it('error de red o de servicio: muestra el problema con «Reintentar» y, al reintentar, carga', async () => {
    let falla: 'red' | 503 | null = 'red';
    const s = servidorFalso({ contenido: contenido(documentos) });
    instalarApi((l) => {
      if (l.ruta === '/api/v1/publico/contenido' && falla) return falla === 'red' ? 'red' : json(503, { error: { code: 'SERVICE_UNAVAILABLE' } });
      return s.manejador(l);
    });
    renderizarApp('/privacidad');
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    falla = 503;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('El servicio no está disponible')).toBeInTheDocument();
    falla = null;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Formulario de contacto de prueba' })).toBeInTheDocument();
  });
});
