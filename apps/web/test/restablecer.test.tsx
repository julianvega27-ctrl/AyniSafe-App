import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { instalarApi, json, renderizarApp, servidorFalso } from './api-falsa';

const TOKEN = 'tokenDeRestablecimientoDePrueba_1234567890-ABC';
const CLAVE = 'contraseña-restablecida-del-operador-77';

function api(consulta = json(200, { proposito: 'recuperacion', expiresAt: '2026-12-04T00:00:00.000Z' })) {
  window.history.replaceState(null, '', `/restablecer#t=${TOKEN}`);
  const base = servidorFalso().manejador;
  return instalarApi((l) => {
    if (l.ruta === '/api/v1/auth/tokens/consulta') return consulta;
    if (l.ruta === '/api/v1/auth/contrasena/restablecer') return json(204);
    return base(l);
  });
}

describe('/restablecer', () => {
  it('quita el token de la direccion, cambia la contrasena y lleva a /acceso sin iniciar sesion', async () => {
    const { llamadas } = api();
    renderizarApp('/restablecer');
    const campo = await screen.findByLabelText('Contraseña nueva');
    expect(window.location.href).not.toContain(TOKEN);
    const usuario = userEvent.setup();
    await usuario.type(campo, CLAVE);
    await usuario.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await screen.findByText('Tu contraseña cambió')).toBeInTheDocument();
    expect(llamadas.find((l) => l.ruta === '/api/v1/auth/contrasena/restablecer')?.cuerpo).toEqual({ token: TOKEN, contrasena: CLAVE });
    expect(llamadas.some((l) => l.ruta.endsWith('/institucional/sesiones') || l.ruta.endsWith('/activaciones'))).toBe(false);
    expect(document.body.innerHTML).not.toContain(CLAVE);
    await usuario.click(screen.getByRole('link', { name: 'Ir al acceso institucional' }));
    expect(await screen.findByRole('heading', { name: 'Acceso institucional' })).toBeInTheDocument();
  });

  it('enlace vencido: lo explica sin pedir contrasena', async () => {
    api(json(410, { error: { code: 'TOKEN_EXPIRED' } }));
    renderizarApp('/restablecer');
    expect(await screen.findByText('Este enlace venció')).toBeInTheDocument();
    expect(screen.getByText(/administrador de AyniSafe que te envíe un enlace nuevo/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Contraseña nueva')).not.toBeInTheDocument();
  });

  it('un enlace de activacion no sirve aqui', async () => {
    api(json(200, { proposito: 'activacion', expiresAt: '2026-12-04T00:00:00.000Z' }));
    renderizarApp('/restablecer');
    expect(await screen.findByText('Este enlace no sirve para restablecer una contraseña')).toBeInTheDocument();
    expect(screen.queryByLabelText('Contraseña nueva')).not.toBeInTheDocument();
  });
});
