import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';
import type { PerfilInstitucional } from '../src/api/cliente';
import { admin, instalarApi, json, operador, renderizarApp, servidorFalso, type Falsa, type Llamada } from './api-falsa';

const PERFIL_OPERADOR: PerfilInstitucional = {
  id: operador.id,
  nombre: operador.nombre,
  correo: operador.correo,
  correoVerificado: true,
  correoVerificadoEn: '2026-11-25T15:00:00.000Z',
  rol: 'operador',
  institucion: { id: 'pnp', nombre: 'Policía Nacional del Perú' },
  sede: { id: 's1', nombre: 'Comisaría Norte' },
  cambioCorreoPendiente: false,
};
const PERFIL_ADMIN: PerfilInstitucional = {
  ...PERFIL_OPERADOR,
  id: admin.id,
  nombre: admin.nombre,
  correo: admin.correo,
  rol: 'administrador',
  institucion: null,
  sede: null,
};

const CLAVE_ACTUAL = 'contraseña-correcta-123';
const CLAVE_NUEVA = 'una-contraseña-nueva-bien-larga';

function montar(opciones: { perfil?: PerfilInstitucional; extra?: (l: Llamada) => Falsa | undefined } = {}) {
  const perfil = { ...(opciones.perfil ?? PERFIL_OPERADOR) };
  const s = servidorFalso({ sesion: perfil.rol === 'operador' ? operador : admin });
  const api = instalarApi((l) => {
    const propia = opciones.extra?.(l);
    if (propia) return propia;
    if (l.ruta === '/api/v1/institucional/perfil' && l.metodo === 'GET') return json(200, perfil);
    if (l.ruta === '/api/v1/institucional/perfil' && l.metodo === 'PATCH') {
      Object.assign(perfil, { nombre: (l.cuerpo as { nombre: string }).nombre });
      return json(200, perfil);
    }
    return s.manejador(l);
  });
  return { ...api, perfil };
}

const seccion = (titulo: string) => screen.getByRole('heading', { name: titulo, level: 2 }).closest('section') as HTMLElement;

async function abrir(opciones?: Parameters<typeof montar>[0]) {
  const conexion = montar(opciones);
  renderizarApp('/panel/perfil');
  expect(await screen.findByRole('heading', { name: 'Mi perfil', level: 1 })).toBeInTheDocument();
  await screen.findByRole('heading', { name: 'Información personal', level: 2 });
  return { ...conexion, usuario: userEvent.setup() };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
});


const personal = () => seccion('Información personal');
const seguridad = () => seccion('Seguridad');

describe('/panel/perfil', () => {
  it('composición de la referencia: ruta, avatar, rol y formulario visible sin botones «Editar»', async () => {
    await abrir();
    const miga = screen.getByRole('navigation', { name: 'Ruta de navegación' });
    expect(within(miga).getByRole('link', { name: 'Inicio' })).toBeInTheDocument();
    expect(within(miga).getByText('Mi perfil')).toHaveAttribute('aria-current', 'page');
    expect(document.querySelector('.perfil-avatar')).toHaveTextContent('O');
    expect(document.querySelector('.perfil-titular')).toHaveTextContent('Operador');
    expect(within(personal()).getByLabelText('Nombre')).toHaveValue(operador.nombre);
    expect(within(personal()).getByLabelText('Correo electrónico')).toHaveValue(operador.correo);
    expect(screen.queryByRole('button', { name: /^Editar/ })).not.toBeInTheDocument();
    expect(within(personal()).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(within(personal()).getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument();
    // La contraseña actual del correo solo se pide cuando el correo cambia.
    expect(within(personal()).queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
  });

  it('muestra el vencimiento de la sesión en hora de Perú, de solo lectura', async () => {
    await abrir();
    const vence = within(personal()).getByLabelText('Tu sesión vence');
    expect(vence).toHaveValue('21 de noviembre de 2026 a las 19:00');
    expect(vence).toHaveAttribute('readonly');
    expect(within(personal()).getByLabelText('Zona horaria')).toHaveValue('Hora de Perú (UTC-5)');
    expect(within(personal()).getByText(/cierra sesión al terminar/)).toBeInTheDocument();
  });

  it('muestra los datos propios: correo verificado, rol, institución y sede', async () => {
    const { llamadas } = await abrir();
    const cuenta = seccion('Información de la cuenta');
    expect(within(cuenta).getByText('Correo verificado')).toBeInTheDocument();
    expect(within(cuenta).getByText(/Verificado el/)).toBeInTheDocument();
    expect(within(cuenta).getByText('Operador')).toBeInTheDocument();
    expect(within(cuenta).getByText('Policía Nacional del Perú')).toBeInTheDocument();
    expect(within(cuenta).getByText('Comisaría Norte')).toBeInTheDocument();
    expect(llamadas.some((l) => l.ruta === '/api/v1/institucional/perfil' && l.metodo === 'GET')).toBe(true);
    expect(llamadas.every((l) => !/institucional\/perfil[/?]/.test(l.ruta) || l.ruta.includes('/contrasena') || l.ruta.includes('/correo'))).toBe(true);
  });

  it('el administrador no ve institución ni sede', async () => {
    await abrir({ perfil: PERFIL_ADMIN });
    const cuenta = seccion('Información de la cuenta');
    expect(within(cuenta).getByText('Administrador')).toBeInTheDocument();
    expect(within(cuenta).queryByText('Sede')).not.toBeInTheDocument();
    expect(within(cuenta).queryByText('Institución')).not.toBeInTheDocument();
  });

  it('un correo sin verificar se declara en texto', async () => {
    await abrir({ perfil: { ...PERFIL_OPERADOR, correoVerificado: false, correoVerificadoEn: null } });
    expect(within(seccion('Información de la cuenta')).getByText('Correo sin verificar')).toBeInTheDocument();
  });

  it('cambia el nombre con «Guardar cambios» y el menú de cuenta lo refleja sin recargar', async () => {
    const { usuario, llamadas } = await abrir();
    const campo = within(personal()).getByLabelText('Nombre');
    await usuario.clear(campo);
    await usuario.type(campo, 'Omar Mamani');
    await usuario.click(within(personal()).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Nombre guardado.')).toBeInTheDocument();
    expect(llamadas.find((l) => l.metodo === 'PATCH')?.cuerpo).toEqual({ nombre: 'Omar Mamani' });
    expect(llamadas.some((l) => l.ruta.endsWith('/perfil/correo'))).toBe(false);
    expect(within(document.querySelector('.account-trigger') as HTMLElement).getByText('Omar Mamani')).toBeInTheDocument();
  });

  it('el nombre vacío se rechaza en línea sin llamar a la API; «Cancelar» restaura los valores', async () => {
    const { usuario, llamadas } = await abrir();
    await usuario.clear(within(personal()).getByLabelText('Nombre'));
    await usuario.click(within(personal()).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('Ingresa tu nombre.')).toBeInTheDocument();
    expect(within(personal()).getByLabelText('Nombre')).toHaveFocus();
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false);
    await usuario.click(within(personal()).getByRole('button', { name: 'Cancelar' }));
    expect(within(personal()).getByLabelText('Nombre')).toHaveValue(operador.nombre);
    expect(screen.queryByText('Ingresa tu nombre.')).not.toBeInTheDocument();
  });

  it('sin cambios no llama a la API', async () => {
    const { usuario, llamadas } = await abrir();
    await usuario.click(within(personal()).getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText('No hay cambios por guardar.')).toBeInTheDocument();
    expect(llamadas.some((l) => l.metodo === 'PATCH' || l.ruta.endsWith('/perfil/correo'))).toBe(false);
  });

  it('cambio de contraseña: valida en línea, envía y vacía los campos', async () => {
    const { usuario, llamadas } = await abrir({ extra: (l) => (l.ruta.endsWith('/perfil/contrasena') ? json(204) : undefined) });
    const bloque = seguridad();
    expect(within(bloque).getByText(/Cámbiala si crees que tu cuenta puede estar en riesgo/)).toBeInTheDocument();
    await usuario.click(within(bloque).getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await within(bloque).findByText('Ingresa tu contraseña actual.')).toBeInTheDocument();
    expect(within(bloque).getByLabelText('Contraseña actual')).toHaveFocus();
    expect(llamadas.some((l) => l.ruta.endsWith('/perfil/contrasena'))).toBe(false);

    await usuario.type(within(bloque).getByLabelText('Contraseña actual'), CLAVE_ACTUAL);
    await usuario.type(within(bloque).getByLabelText('Contraseña nueva'), 'corta');
    await usuario.type(within(bloque).getByLabelText('Confirmar contraseña nueva'), 'otra');
    await usuario.click(within(bloque).getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await within(bloque).findByText(/entre 15 y 128 caracteres/)).toBeInTheDocument();
    expect(within(bloque).getByText('La confirmación no coincide con la contraseña nueva.')).toBeInTheDocument();

    await usuario.clear(within(bloque).getByLabelText('Contraseña nueva'));
    await usuario.type(within(bloque).getByLabelText('Contraseña nueva'), CLAVE_NUEVA);
    await usuario.clear(within(bloque).getByLabelText('Confirmar contraseña nueva'));
    await usuario.type(within(bloque).getByLabelText('Confirmar contraseña nueva'), CLAVE_NUEVA);
    await usuario.click(within(bloque).getByRole('button', { name: 'Cambiar contraseña' }));
    expect(await within(bloque).findByText(/Contraseña cambiada/)).toBeInTheDocument();
    expect(llamadas.find((l) => l.ruta.endsWith('/perfil/contrasena'))?.cuerpo).toEqual({ contrasenaActual: CLAVE_ACTUAL, contrasenaNueva: CLAVE_NUEVA });
    expect(within(bloque).getByLabelText('Contraseña actual')).toHaveValue('');
    expect(within(bloque).getByLabelText('Contraseña nueva')).toHaveValue('');
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });

  it('contraseña actual incorrecta: tarjeta de error con «Aceptar» y el foco vuelve al formulario', async () => {
    const { usuario } = await abrir({
      extra: (l) => (l.ruta.endsWith('/perfil/contrasena') ? json(422, { error: { code: 'INVALID_CURRENT_PASSWORD', message: 'x' } }) : undefined),
    });
    const bloque = seguridad();
    await usuario.type(within(bloque).getByLabelText('Contraseña actual'), 'incorrecta-incorrecta');
    await usuario.type(within(bloque).getByLabelText('Contraseña nueva'), CLAVE_NUEVA);
    await usuario.type(within(bloque).getByLabelText('Confirmar contraseña nueva'), CLAVE_NUEVA);
    await usuario.click(within(bloque).getByRole('button', { name: 'Cambiar contraseña' }));
    const tarjeta = await screen.findByRole('alert');
    expect(within(tarjeta).getByText('No se pudo cambiar la contraseña')).toBeInTheDocument();
    expect(tarjeta).not.toHaveTextContent(/422|INVALID/);
    await usuario.click(within(tarjeta).getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    await waitFor(() => expect(within(bloque).getByLabelText('Contraseña actual')).toHaveFocus());
  });

  async function escribirCorreo(usuario: ReturnType<typeof userEvent.setup>, correo: string, clave?: string) {
    const bloque = personal();
    await usuario.clear(within(bloque).getByLabelText('Correo electrónico'));
    await usuario.type(within(bloque).getByLabelText('Correo electrónico'), correo);
    if (clave !== undefined) await usuario.type(within(bloque).getByLabelText('Contraseña actual'), clave);
    return bloque;
  }

  it('cambio de correo: pide la contraseña solo al cambiarlo, informa del enlace y el correo vigente no cambia', async () => {
    let pendiente = false;
    const { usuario, llamadas } = await abrir({
      extra: (l) => {
        if (l.ruta === '/api/v1/institucional/perfil' && l.metodo === 'GET') return json(200, { ...PERFIL_OPERADOR, cambioCorreoPendiente: pendiente });
        if (l.ruta.endsWith('/perfil/correo')) {
          pendiente = true;
          return json(202, { estado: 'solicitud_recibida' });
        }
        return undefined;
      },
    });
    let bloque = await escribirCorreo(usuario, 'nuevo@ejemplo.com');
    expect(within(bloque).getByText(/Tu correo vigente no cambia hasta que lo confirmes/)).toBeInTheDocument();
    await usuario.click(within(bloque).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(bloque).findByText('Ingresa tu contraseña actual para cambiar el correo.')).toBeInTheDocument();
    expect(within(bloque).getByLabelText('Contraseña actual')).toHaveFocus();
    expect(llamadas.some((l) => l.ruta.endsWith('/perfil/correo'))).toBe(false);

    await usuario.type(within(bloque).getByLabelText('Contraseña actual'), CLAVE_ACTUAL);
    await usuario.click(within(bloque).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(bloque).findByText('Solicitud recibida')).toBeInTheDocument();
    expect(llamadas.find((l) => l.ruta.endsWith('/perfil/correo'))?.cuerpo).toEqual({ contrasenaActual: CLAVE_ACTUAL, correoNuevo: 'nuevo@ejemplo.com' });
    bloque = personal();
    // El campo vuelve a mostrar el correo vigente.
    expect(within(bloque).getByLabelText('Correo electrónico')).toHaveValue(operador.correo);
    expect(within(bloque).queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
  });

  it('un cambio de correo pendiente se avisa en el formulario', async () => {
    await abrir({ perfil: { ...PERFIL_OPERADOR, cambioCorreoPendiente: true } });
    expect(within(personal()).getByText('Hay un cambio de correo pendiente')).toBeInTheDocument();
  });

  it('cambio de correo con contraseña incorrecta: tarjeta con «Aceptar»', async () => {
    const { usuario } = await abrir({
      extra: (l) => (l.ruta.endsWith('/perfil/correo') ? json(422, { error: { code: 'INVALID_CURRENT_PASSWORD' } }) : undefined),
    });
    const bloque = await escribirCorreo(usuario, 'nuevo@ejemplo.com', 'incorrecta-incorrecta');
    await usuario.click(within(bloque).getByRole('button', { name: 'Guardar cambios' }));
    const tarjeta = await screen.findByRole('alert');
    expect(within(tarjeta).getByText('No se pudo pedir el cambio de correo')).toBeInTheDocument();
    await usuario.click(within(tarjeta).getByRole('button', { name: 'Aceptar' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('un error de campo del servidor aparece en línea y no como tarjeta', async () => {
    const { usuario } = await abrir({
      extra: (l) => (l.ruta.endsWith('/perfil/correo') ? json(400, { error: { code: 'VALIDATION_ERROR', fields: { correoNuevo: 'Ingresa un correo válido.' } } }) : undefined),
    });
    const bloque = await escribirCorreo(usuario, 'no-es-correo', CLAVE_ACTUAL);
    await usuario.click(within(bloque).getByRole('button', { name: 'Guardar cambios' }));
    expect(await within(bloque).findByText('Ingresa un correo válido.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('fallo al cargar: error con reintento', async () => {
    let falla = true;
    montar({ extra: (l) => (l.ruta === '/api/v1/institucional/perfil' && l.metodo === 'GET' && falla ? json(503, { error: { code: 'SERVICE_UNAVAILABLE' } }) : undefined) });
    renderizarApp('/panel/perfil');
    const reintentar = await screen.findByRole('button', { name: /reintentar/i });
    falla = false;
    await userEvent.click(reintentar);
    expect(await screen.findByRole('heading', { name: 'Información personal', level: 2 })).toBeInTheDocument();
  });

  it('sin sesión lleva al acceso', async () => {
    instalarApi(servidorFalso().manejador);
    renderizarApp('/panel/perfil');
    expect(await screen.findByRole('heading', { name: 'Acceso institucional' })).toBeInTheDocument();
  });

  it('el menú de cuenta ofrece «Mi perfil» y lleva a /panel/perfil', async () => {
    const s = servidorFalso({ sesion: operador });
    instalarApi((l) => (l.ruta === '/api/v1/institucional/perfil' ? json(200, PERFIL_OPERADOR) : s.manejador(l)));
    renderizarApp('/panel/operador');
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: /Cuenta de Omar Quispe/ }));
    await usuario.click(screen.getByRole('link', { name: 'Mi perfil' }));
    expect(await screen.findByRole('heading', { name: 'Mi perfil', level: 1 })).toBeInTheDocument();
  });

  it('accesibilidad: sin violaciones de axe en el perfil, también con el correo cambiado', async () => {
    const { usuario } = await abrir();
    await escribirCorreo(usuario, 'nuevo@ejemplo.com');
    const r = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, resultTypes: ['violations'] });
    expect(r.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
});
