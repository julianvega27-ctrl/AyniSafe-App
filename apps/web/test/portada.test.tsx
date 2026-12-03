import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { contenido, instalarApi, json, renderizarApp, servidorFalso, type Falsa } from './api-falsa';

describe('portada publica', () => {
  it('sin sesion: muestra finalidad, funcionamiento, alcance del piloto y desarrolladores, sin pedir credenciales', async () => {
    const s = servidorFalso({ contenido: contenido({ piloto: { estado: 'aprobado', texto: 'Alcance de prueba del piloto.' } }) });
    const { llamadas } = instalarApi(s.manejador);
    renderizarApp('/');
    expect(await screen.findByText('Finalidad de prueba de AyniSafe.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Finalidad' })).toBeInTheDocument();
    // Sin guía aprobada, «Cómo funciona» muestra el párrafo de funcionamiento aprobado.
    expect(screen.getByRole('heading', { name: 'Cómo funciona' })).toBeInTheDocument();
    expect(screen.getByText('Funcionamiento de prueba de AyniSafe.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Alcance del piloto' })).toBeInTheDocument();
    expect(screen.getByText('Alcance de prueba del piloto.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Desarrolladores' })).toBeInTheDocument();
    expect(screen.getByText(/Dev de Prueba — Desarrollador/)).toBeInTheDocument();
    // No hay panel ni formulario: la portada es publica y solo hay un acceso visible.
    expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta.includes('/panel'))).toBe(false);
  });

  it('el alcance del piloto pendiente se declara «aún no disponible» con icono, sin texto de reemplazo', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    const seccion = (await screen.findByRole('heading', { name: 'Alcance del piloto' })).closest('article')!;
    expect(seccion).toHaveTextContent('Aún no disponible');
    expect(seccion.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    expect(seccion.querySelectorAll('p')).toHaveLength(1);
  });

  it('una seccion de desarrolladores pendiente tambien se declara no disponible', async () => {
    instalarApi(servidorFalso({ contenido: contenido({ desarrolladores: { estado: 'pendiente' } }) }).manejador);
    renderizarApp('/');
    const seccion = (await screen.findByRole('heading', { name: 'Desarrolladores' })).closest('section')!;
    expect(seccion).toHaveTextContent('Aún no disponible');
  });

  it('sin contactos publicados no muestra numeros ni registro de personas', async () => {
    instalarApi(servidorFalso().manejador);
    const { container } = renderizarApp('/');
    await screen.findByText('Finalidad de prueba de AyniSafe.');
    const texto = container.textContent ?? '';
    expect(texto).not.toMatch(/\b(105|911|116|115|100)\b/);
    expect(screen.queryByRole('link', { name: /regist|crear cuenta|inscrib/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /regist|crear cuenta/i })).not.toBeInTheDocument();
  });

  it('el acceso institucional es visible, esta en el orden de tabulacion y lleva a /acceso', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/');
    const enlace = await screen.findByRole('link', { name: 'Acceso institucional' });
    expect(enlace).toHaveAttribute('href', '/acceso');
    const usuario = userEvent.setup();
    await usuario.tab(); // «Saltar al contenido»
    await usuario.tab(); // marca
    await usuario.tab(); // Cómo funciona, en la cabecera de referencia
    await usuario.tab();
    expect(enlace).toHaveFocus();
    await usuario.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: 'Acceso institucional' })).toBeInTheDocument();
  });

  it('con sesion vigente la portada sigue siendo publica y ofrece ir al panel sin repetir credenciales', async () => {
    const s = servidorFalso();
    s.estado.sesion = { id: 'x', nombre: 'Ana', correo: 'ana@ejemplo.com', rol: 'administrador', correoVerificado: true };
    instalarApi(s.manejador);
    renderizarApp('/');
    expect(await screen.findByText('Finalidad de prueba de AyniSafe.')).toBeInTheDocument();
    const enlace = await screen.findByRole('link', { name: 'Ir a mi panel' });
    expect(enlace).toHaveAttribute('href', '/panel');
    expect(screen.queryByRole('link', { name: 'Acceso institucional' })).not.toBeInTheDocument();
  });

  describe('estado de la plataforma (consolidacion-estado-real)', () => {
    const CAPACIDADES = [
      'Cuenta y perfil ciudadano',
      'Reporte de incidentes desde la app',
      'Seguimiento de reportes',
      'Mapa de incidentes en la app',
      'Alertas y avisos en la app',
      'Acceso institucional y panel',
    ];
    const filas = () =>
      Array.from(screen.getByRole('complementary', { name: 'Estado de la plataforma' }).querySelectorAll('li')).map((li) => ({
        texto: li.querySelector('.estado__texto')?.textContent,
        marca: li.querySelector('.estado__marca')?.textContent,
        icono: li.querySelector('svg[aria-hidden="true"]') !== null,
      }));

    it('lista exacta de capacidades implementadas como «En esta versión», con icono', async () => {
      instalarApi(servidorFalso().manejador);
      renderizarApp('/');
      await screen.findByText('Finalidad de prueba de AyniSafe.');
      const f = filas();
      expect(f.slice(0, CAPACIDADES.length)).toEqual(CAPACIDADES.map((texto) => ({ texto, marca: 'En esta versión', icono: true })));
    });

    it('sin contactos publicados: «Contactos de emergencia» figura como «Aún no disponible»', async () => {
      instalarApi(servidorFalso().manejador);
      renderizarApp('/');
      await screen.findByText('Finalidad de prueba de AyniSafe.');
      expect(filas()).toHaveLength(CAPACIDADES.length + 1);
      expect(filas().at(-1)).toEqual({ texto: 'Contactos de emergencia', marca: 'Aún no disponible', icono: true });
      // Ninguna capacidad implementada se declara pendiente.
      expect(filas().filter((x) => x.marca === 'Aún no disponible').map((x) => x.texto)).toEqual(['Contactos de emergencia']);
    });

    it('con un contacto de distrito publicado figura disponible; su numero no se muestra (solo van los de todo el piloto)', async () => {
      const contacto = { institucion: 'Prueba', nombre: 'Central de prueba', numero: '987654321', distritoId: 'carmen-alto' };
      instalarApi(servidorFalso({ contenido: contenido({ contactos: { estado: 'aprobado', items: [contacto] } }) }).manejador);
      const { container } = renderizarApp('/');
      await screen.findByText('Finalidad de prueba de AyniSafe.');
      expect(filas().at(-1)).toEqual({ texto: 'Contactos de emergencia', marca: 'En esta versión', icono: true });
      expect(container.textContent).not.toContain('987654321');
    });

    it('mientras carga y tras un fallo se omiten los contactos y se mantienen las capacidades', async () => {
      let liberar: (f: Falsa) => void = () => undefined;
      const s = servidorFalso();
      instalarApi((l) => (l.ruta === '/api/v1/publico/contenido' ? new Promise<Falsa>((r) => { liberar = r; }) : s.manejador(l)));
      renderizarApp('/');
      expect(await screen.findByText('Cargando información…')).toBeInTheDocument();
      expect(filas().map((x) => x.texto)).toEqual(CAPACIDADES);
      liberar('red');
      expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
      expect(filas().map((x) => x.texto)).toEqual(CAPACIDADES);
    });
  });

  describe('franja de emergencia y pasos (portada-pasos-emergencia)', () => {
    const GUIA = {
      estado: 'aprobado' as const,
      aviso: 'Aviso de prueba: AyniSafe no despacha emergencias.',
      pasos: [1, 2, 3, 4].map((n) => ({ titulo: `Paso ${n} de prueba`, texto: `Texto del paso ${n}.` })),
      notaPiloto: 'Nota de prueba del piloto.',
    };
    const PNP = { institucion: 'PNP', nombre: 'Central de la PNP', numero: '105', distritoId: null };
    const DISTRITO = { institucion: 'Serenazgo', nombre: 'Serenazgo de Carmen Alto', numero: '966111222', distritoId: 'carmen-alto' };
    const franja = () => screen.queryByRole('region', { name: 'En una emergencia' });
    const abrir = async (extra: Parameters<typeof contenido>[0]) => {
      instalarApi(servidorFalso({ contenido: contenido(extra) }).manejador);
      const r = renderizarApp('/');
      await screen.findByText('Finalidad de prueba de AyniSafe.');
      return r;
    };

    it('aviso y contactos de todo el piloto: cada uno con institucion, nombre y numero y un enlace tel:', async () => {
      await abrir({ guia: GUIA, contactos: { estado: 'aprobado', items: [PNP, DISTRITO] } });
      const region = franja()!;
      expect(region).toHaveTextContent(GUIA.aviso);
      const enlace = within(region).getByRole('link', { name: /105/ });
      expect(enlace).toHaveAttribute('href', 'tel:105');
      expect(enlace).toHaveAccessibleName('Llamar a PNP al 105 Central de la PNP');
      // Los contactos de distrito siguen en la app, no en la portada.
      expect(region).not.toHaveTextContent('966111222');
    });

    it('solo contactos de distrito: la franja muestra el aviso sin numeros', async () => {
      await abrir({ guia: GUIA, contactos: { estado: 'aprobado', items: [DISTRITO] } });
      expect(franja()).toHaveTextContent(GUIA.aviso);
      expect(within(franja()!).queryAllByRole('link')).toHaveLength(0);
    });

    it('guia pendiente y sin contactos: no hay franja ni numeros', async () => {
      const { container } = await abrir({ guia: { estado: 'pendiente' } });
      expect(franja()).not.toBeInTheDocument();
      expect(container.textContent).not.toMatch(/\b(105|116|106|115)\b/);
    });

    it('guia pendiente con contactos de todo el piloto: solo los contactos, sin aviso de reemplazo', async () => {
      await abrir({ guia: { estado: 'pendiente' }, contactos: { estado: 'aprobado', items: [PNP] } });
      expect(within(franja()!).getByRole('link', { name: /105/ })).toBeInTheDocument();
      expect(franja()!.querySelector('.franja-emergencia__aviso')).toBeNull();
    });

    it('guia aprobada: cuatro pasos en lista ordenada y la nota del piloto, sin el parrafo de funcionamiento', async () => {
      await abrir({ guia: GUIA });
      const lista = screen.getByRole('list', { name: 'Pasos para usar AyniSafe' });
      expect(lista.tagName).toBe('OL');
      expect(within(lista).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(GUIA.pasos.map((p) => p.titulo));
      expect(screen.getByText(GUIA.notaPiloto)).toBeInTheDocument();
      expect(screen.queryByText('Funcionamiento de prueba de AyniSafe.')).not.toBeInTheDocument();
    });
  });

  it('error de red o de servicio: muestra el problema con «Reintentar» y, al reintentar, carga', async () => {
    let falla: 'red' | 503 | null = 'red';
    const s = servidorFalso();
    instalarApi((l) => {
      if (l.ruta === '/api/v1/publico/contenido' && falla) return falla === 'red' ? 'red' : json(503, { error: { code: 'SERVICE_UNAVAILABLE' } });
      return s.manejador(l);
    });
    renderizarApp('/');
    expect(await screen.findByText('Sin conexión')).toBeInTheDocument();
    expect(screen.queryByText('Finalidad de prueba de AyniSafe.')).not.toBeInTheDocument();
    falla = 503;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('El servicio no está disponible')).toBeInTheDocument();
    falla = null;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByText('Finalidad de prueba de AyniSafe.')).toBeInTheDocument());
  });
});
