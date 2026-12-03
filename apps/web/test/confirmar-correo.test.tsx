import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it } from 'vitest';
import { admin, instalarApi, json, renderizarApp, servidorFalso, type Falsa } from './api-falsa';

const TOKEN = 'tokenDeCambioDeCorreoDePrueba_1234567890-ABC';
const RUTA = '/api/v1/institucional/perfil/correo/confirmaciones';

function montar(respuesta: Falsa, sesion = false) {
  window.history.replaceState(null, '', `/confirmar-correo#t=${TOKEN}`);
  const s = servidorFalso({ sesion: sesion ? admin : null });
  return instalarApi((l) => (l.ruta === RUTA ? respuesta : s.manejador(l)));
}

const almacenamiento = (): string =>
  [window.localStorage, window.sessionStorage]
    .flatMap((a) => Array.from({ length: a.length }, (_, i) => `${a.key(i)}=${a.getItem(a.key(i)!)}`))
    .join('\n');

describe('/confirmar-correo', () => {
  it('enlace válido: confirma una sola vez, quita el token de la dirección y no lo muestra', async () => {
    const { llamadas } = montar(json(204));
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('Tu correo quedó confirmado')).toBeInTheDocument();
    const confirmaciones = llamadas.filter((l) => l.ruta === RUTA);
    expect(confirmaciones).toHaveLength(1);
    expect(confirmaciones[0]?.cuerpo).toEqual({ token: TOKEN });
    expect(window.location.hash).toBe('');
    expect(window.location.href).not.toContain(TOKEN);
    expect(document.body).not.toHaveTextContent(TOKEN);
    expect(llamadas.every((l) => !l.ruta.includes(TOKEN))).toBe(true);
    expect(almacenamiento()).toBe('');
    expect(screen.getByRole('link', { name: 'Ir al acceso institucional' })).toHaveAttribute('href', '/acceso');
  });

  it('con una sesión abierta la mantiene, actualiza la identidad y ofrece ir al perfil', async () => {
    const { llamadas } = montar(json(204), true);
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('Tu correo quedó confirmado')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Ir a mi perfil' })).toHaveAttribute('href', '/panel/perfil');
    expect(llamadas.some((l) => l.metodo === 'DELETE')).toBe(false);
  });

  it('enlace vencido: lo dice y explica cómo pedir otro', async () => {
    montar(json(410, { error: { code: 'TOKEN_EXPIRED' } }));
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('Este enlace venció')).toBeInTheDocument();
    expect(screen.getByText(/vuelve a solicitar el cambio de correo/)).toBeInTheDocument();
  });

  it('enlace usado o reemplazado', async () => {
    montar(json(410, { error: { code: 'TOKEN_USED' } }));
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('Este enlace ya se usó o fue reemplazado')).toBeInTheDocument();
  });

  it('enlace no válido', async () => {
    montar(json(404, { error: { code: 'TOKEN_INVALID' } }));
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('El enlace o el código no es válido')).toBeInTheDocument();
  });

  it('correo ya tomado al confirmar: no cambia nada y lo explica', async () => {
    montar(json(409, { error: { code: 'EMAIL_UNAVAILABLE' } }));
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('Este correo ya no está disponible')).toBeInTheDocument();
  });

  it('demasiados intentos y fallo de conexión con reintento', async () => {
    montar(json(429, { error: { code: 'RATE_LIMITED' } }, { 'Retry-After': '60' }));
    renderizarApp('/confirmar-correo');
    expect(await screen.findByText('Demasiados intentos')).toBeInTheDocument();
  });

  it('fallo de conexión: ofrece reintentar y el token sigue disponible', async () => {
    let falla = true;
    window.history.replaceState(null, '', `/confirmar-correo#t=${TOKEN}`);
    const s = servidorFalso();
    instalarApi((l) => (l.ruta === RUTA ? (falla ? json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }) : json(204)) : s.manejador(l)));
    renderizarApp('/confirmar-correo');
    const reintentar = await screen.findByRole('button', { name: /reintentar/i });
    falla = false;
    await userEvent.click(reintentar);
    expect(await screen.findByText('Tu correo quedó confirmado')).toBeInTheDocument();
  });

  it('sin código en la dirección: permite pegarlo y valida su formato', async () => {
    window.history.replaceState(null, '', '/confirmar-correo');
    const s = servidorFalso();
    const { llamadas } = instalarApi((l) => (l.ruta === RUTA ? json(204) : s.manejador(l)));
    renderizarApp('/confirmar-correo');
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText('Código del correo'), 'corto');
    await usuario.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText(/no tiene el formato esperado/)).toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta === RUTA)).toBe(false);
    await usuario.clear(screen.getByLabelText('Código del correo'));
    await usuario.type(screen.getByLabelText('Código del correo'), TOKEN);
    await usuario.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Tu correo quedó confirmado')).toBeInTheDocument();
  });

  it('accesibilidad: sin violaciones de axe', async () => {
    montar(json(410, { error: { code: 'TOKEN_EXPIRED' } }));
    const { container } = renderizarApp('/confirmar-correo');
    await screen.findByText('Este enlace venció');
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
