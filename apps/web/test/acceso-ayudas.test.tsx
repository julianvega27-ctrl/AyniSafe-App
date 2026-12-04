import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';
import { instalarApi, json, renderizarApp, servidorFalso } from './api-falsa';

const TOKEN = 'tokenDeActivacionDePrueba_1234567890-ABCDEFG';

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('/acceso: ayudas (panel-web-cuenta-historial)', () => {
  it('error de campo: el foco va al primer campo con error', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/acceso');
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByText('Ingresa tu correo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo')).toHaveFocus();
    // Con el correo escrito, el primer error pasa a la contraseña.
    await usuario.type(screen.getByLabelText('Correo'), 'ana@ejemplo.com');
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByText('Ingresa tu contraseña.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Contraseña')).toHaveFocus());
  });

  it('explica que las cuentas se crean por invitación y que no hay recuperación pública', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/acceso');
    await screen.findByLabelText('Correo');
    expect(screen.getByText(/Las cuentas se crean por invitación/)).toBeInTheDocument();
    expect(screen.getByText(/no recupera contraseñas/)).toBeInTheDocument();
    expect(screen.getByText(/te envíe un enlace para restablecerla/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /olvid/i })).not.toBeInTheDocument();
  });

  it('espera por demasiados intentos en lenguaje claro y sin reintentar solo', async () => {
    const s = servidorFalso();
    const { llamadas } = instalarApi((l) =>
      l.ruta === '/api/v1/auth/institucional/sesiones' ? json(429, { error: { code: 'RATE_LIMITED' } }, { 'Retry-After': '600' }) : s.manejador(l),
    );
    renderizarApp('/acceso');
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText('Correo'), 'ana@ejemplo.com');
    await usuario.type(screen.getByLabelText('Contraseña'), 'contraseña-correcta-123');
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByText(/Alcanzaste el límite de intentos. Espera unos 10 minutos/)).toBeInTheDocument();
    expect(llamadas.filter((l) => l.ruta === '/api/v1/auth/institucional/sesiones')).toHaveLength(1);
  });

  it('accesibilidad: sin violaciones de axe con el error mostrado', async () => {
    instalarApi(servidorFalso().manejador);
    const { container } = renderizarApp('/acceso');
    await userEvent.click(await screen.findByRole('button', { name: 'Ingresar' }));
    await screen.findByText('Ingresa tu correo.');
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});

describe('/activar: ayudas (panel-web-cuenta-historial)', () => {
  function api(consulta: ReturnType<typeof json>) {
    const s = servidorFalso();
    window.history.replaceState(null, '', `/activar#t=${TOKEN}`);
    return instalarApi((l) => (l.ruta === '/api/v1/auth/tokens/consulta' ? consulta : s.manejador(l)));
  }

  it('muestra la política de contraseña antes de enviar y enfoca el campo con error', async () => {
    api(json(200, { proposito: 'activacion', expiresAt: '2026-11-25T00:00:00.000Z' }));
    renderizarApp('/activar');
    const campo = await screen.findByLabelText('Contraseña nueva');
    expect(screen.getByText('Entre 15 y 128 caracteres. Puedes usar espacios.')).toBeInTheDocument();
    await userEvent.type(campo, 'corta');
    await userEvent.click(screen.getByRole('button', { name: 'Activar cuenta' }));
    expect(await screen.findByText(/debe tener entre 15 y 128 caracteres/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Contraseña nueva')).toHaveFocus());
  });

  it('enlace vencido: indica que debe pedirse una invitación nueva a un administrador', async () => {
    api(json(410, { error: { code: 'TOKEN_EXPIRED' } }));
    renderizarApp('/activar');
    expect(await screen.findByText('Este enlace venció')).toBeInTheDocument();
    expect(screen.getByText(/Pide a un administrador de AyniSafe que te envíe una invitación nueva/)).toBeInTheDocument();
  });
});
