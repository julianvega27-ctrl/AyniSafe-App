import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import {
  CLAVE,
  crearArnes,
  crearCuentaDePrueba,
  ingresarInstitucional,
  limpiarBd,
  ORIGEN_WEB_PRUEBA,
  pedirComo,
  RUTA_INST_SESIONES,
  RUTA_LOGIN,
  RUTA_SESION,
} from './arnes';

/**
 * Consolidacion 11 (RF22, RF01): cuentas ciudadanas e invitacion de administradores contra
 * PostgreSQL aislado, y nombres de actores institucionales para los historiales de otros modulos.
 */
const { app, prisma, modulo, correo } = crearArnes();
const CUENTAS = '/api/v1/administrador/cuentas';
const ADMINISTRADORES = '/api/v1/administrador/administradores';
const MOTIVO = 'Uso indebido reiterado del servicio';
const NUEVA = 'contraseña de administrador larga 4d1';

afterAll(async () => {
  await modulo.gestorEnvios.detener();
});

beforeEach(async () => {
  await modulo.gestorEnvios.esperarReposo();
  await limpiarBd(prisma);
  correo.enviados.length = 0;
});

async function ciudadanoConSesion(correoCuenta = 'ana@correo.pe'): Promise<{ id: string; token: string }> {
  const c = await crearCuentaDePrueba(prisma, { rol: 'ciudadano', correo: correoCuenta });
  const r = await request(app).post(RUTA_LOGIN).send({ correo: correoCuenta, contrasena: CLAVE });
  expect(r.status).toBe(200);
  return { id: c.id, token: r.body.token as string };
}

describe('nombres de cuentas institucionales (fachada de Identidad)', () => {
  it('devuelve operadores y administradores, sin ciudadanos ni ids invalidos', async () => {
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const op = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    const ciu = await crearCuentaDePrueba(prisma, { rol: 'ciudadano' });
    const nombres = await modulo.cuentasInstitucionales.nombres([admin.id, op.id, ciu.id, 'no-es-uuid']);
    expect([...nombres.keys()].sort()).toEqual([admin.id, op.id].sort());
    expect(nombres.get(admin.id)).toBe('Cuenta de prueba');
  });
});

describe('GET /administrador/cuentas', () => {
  it('encuentra la cuenta ciudadana por correo exacto normalizado, sin telefono ni reportes', async () => {
    const { id } = await ciudadanoConSesion();
    await prisma.usuario.update({ where: { id }, data: { telefono: '987654321' } });
    const admin = await ingresarInstitucional(app, prisma, 'administrador');
    const r = await pedirComo(app, admin.cookie).get(`${CUENTAS}?correo=${encodeURIComponent(' Ana@Correo.pe ')}`);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(Object.keys(r.body.cuenta).sort()).toEqual(['correo', 'creadaEn', 'estado', 'historial', 'id', 'nombre']);
    expect(r.body.cuenta).toMatchObject({ id, correo: 'ana@correo.pe', estado: 'activo', historial: [] });
    expect(JSON.stringify(r.body)).not.toContain('987654321');
  });

  it('404 identico para un correo inexistente y para el de otro rol', async () => {
    const op = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    const admin = await ingresarInstitucional(app, prisma, 'administrador');
    const inexistente = await pedirComo(app, admin.cookie).get(`${CUENTAS}?correo=nadie@correo.pe`);
    const otroRol = await pedirComo(app, admin.cookie).get(`${CUENTAS}?correo=${op.correo}`);
    expect(inexistente.status).toBe(404);
    expect(otroRol.status).toBe(404);
    expect(otroRol.body.error.message).toBe(inexistente.body.error.message);
  });

  it('422 con correo parcial, sin parametro o con parametros extra', async () => {
    await ciudadanoConSesion();
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    for (const consulta of ['?correo=ana', '?correo=correo.pe', '', '?correo=ana@correo.pe&nombre=Ana']) {
      const r = await admin.get(`${CUENTAS}${consulta}`);
      expect(r.status).toBe(422);
      expect(r.body.cuenta).toBeUndefined();
    }
  });

  it('401 sin sesion y 403 para operador o ciudadano', async () => {
    const { token } = await ciudadanoConSesion();
    expect((await request(app).get(`${CUENTAS}?correo=ana@correo.pe`)).status).toBe(401);
    const op = await ingresarInstitucional(app, prisma, 'operador');
    expect((await pedirComo(app, op.cookie).get(`${CUENTAS}?correo=ana@correo.pe`)).status).toBe(403);
    const ciu = await request(app).get(`${CUENTAS}?correo=ana@correo.pe`).set('Authorization', `Bearer ${token}`);
    expect(ciu.status).toBe(401);
  });

  it('no existe un listado: otros metodos responden 405', async () => {
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    const r = await admin.post(CUENTAS, {});
    expect(r.status).toBe(405);
    expect(r.headers.allow).toBe('GET, HEAD');
  });
});

describe('PATCH /administrador/cuentas/{id}', () => {
  it('suspender revoca las sesiones, registra el historial y conserva los datos', async () => {
    const { id, token } = await ciudadanoConSesion();
    const admin = await ingresarInstitucional(app, prisma, 'administrador', 'Admin Uno');
    const r = await pedirComo(app, admin.cookie).patch(`${CUENTAS}/${id}`, { estado: 'suspendido', motivo: MOTIVO });
    expect(r.status).toBe(200);
    expect(r.body.cuenta).toMatchObject({ estado: 'suspendido' });
    expect(r.body.cuenta.historial).toEqual([
      expect.objectContaining({ estadoAnterior: 'activo', estadoNuevo: 'suspendido', motivo: MOTIVO, actorNombre: 'Admin Uno' }),
    ]);
    expect((await request(app).get(RUTA_SESION).set('Authorization', `Bearer ${token}`)).status).toBe(401);
    expect((await request(app).post(RUTA_LOGIN).send({ correo: 'ana@correo.pe', contrasena: CLAVE })).status).toBe(401);
  });

  it('reactivar permite volver a iniciar sesion; el historial queda en orden descendente', async () => {
    const { id } = await ciudadanoConSesion();
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    await admin.patch(`${CUENTAS}/${id}`, { estado: 'suspendido', motivo: MOTIVO });
    const r = await admin.patch(`${CUENTAS}/${id}`, { estado: 'activo', motivo: 'Aclarado con la persona titular' });
    expect(r.status).toBe(200);
    expect(r.body.cuenta.historial.map((h: { estadoNuevo: string }) => h.estadoNuevo)).toEqual(['activo', 'suspendido']);
    expect((await request(app).post(RUTA_LOGIN).send({ correo: 'ana@correo.pe', contrasena: CLAVE })).status).toBe(200);
  });

  it('409 SIN_CAMBIOS sin registrar historial', async () => {
    const { id } = await ciudadanoConSesion();
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    const r = await admin.patch(`${CUENTAS}/${id}`, { estado: 'activo', motivo: MOTIVO });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('SIN_CAMBIOS');
    expect(await prisma.historialEstadoCuenta.count()).toBe(0);
  });

  it('404 para un operador, un administrador o un id inexistente, sin cambios', async () => {
    const op = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    const admin = await ingresarInstitucional(app, prisma, 'administrador');
    const a = pedirComo(app, admin.cookie);
    for (const id of [op.id, admin.id, '00000000-0000-4000-8000-000000000000', 'x']) {
      expect((await a.patch(`${CUENTAS}/${id}`, { estado: 'suspendido', motivo: MOTIVO })).status).toBe(404);
    }
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id: op.id } })).estado).toBe('activo');
  });

  it('422 sin motivo valido o con estado desconocido', async () => {
    const { id } = await ciudadanoConSesion();
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    for (const cuerpo of [{ estado: 'suspendido' }, { estado: 'suspendido', motivo: 'corto' }, { estado: 'borrado', motivo: MOTIVO }, { estado: 'suspendido', motivo: MOTIVO, nombre: 'x' }]) {
      const r = await admin.patch(`${CUENTAS}/${id}`, cuerpo);
      expect(r.status).toBe(422);
    }
    expect((await prisma.usuario.findUniqueOrThrow({ where: { id } })).estado).toBe('activo');
  });

  it('403 de origen sin la cabecera Origin del panel y 403 para el operador', async () => {
    const { id } = await ciudadanoConSesion();
    const admin = await ingresarInstitucional(app, prisma, 'administrador');
    const sinOrigen = await request(app).patch(`${CUENTAS}/${id}`).set('Cookie', admin.cookie).send({ estado: 'suspendido', motivo: MOTIVO });
    expect(sinOrigen.status).toBe(403);
    const op = await ingresarInstitucional(app, prisma, 'operador');
    expect((await pedirComo(app, op.cookie).patch(`${CUENTAS}/${id}`, { estado: 'suspendido', motivo: MOTIVO })).status).toBe(403);
  });
});

describe('POST /administrador/administradores', () => {
  it('crea la cuenta pendiente, encola la activacion y la persona entra al panel tras activarla', async () => {
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    const r = await admin.post(ADMINISTRADORES, { nombre: 'Nueva Administradora', correo: 'Nuevo@Muni.gob.pe' });
    expect(r.status).toBe(202);
    const cuenta = await prisma.usuario.findUniqueOrThrow({ where: { correoNormalizado: 'nuevo@muni.gob.pe' } });
    expect(cuenta).toMatchObject({ rol: 'administrador', estado: 'pendiente_activacion', passwordHash: null });

    await modulo.gestorEnvios.esperarReposo();
    const mensaje = correo.enviados.find((m) => m.para === 'nuevo@muni.gob.pe');
    const token = /#t=([A-Za-z0-9_-]+)/.exec(mensaje?.texto ?? '')?.[1];
    expect(token).toBeDefined();
    expect((await request(app).post('/api/v1/auth/activaciones').send({ token, contrasena: NUEVA })).status).toBe(204);
    const login = await request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: 'nuevo@muni.gob.pe', contrasena: NUEVA });
    expect(login.status).toBe(200);
    expect(login.body.usuario.rol).toBe('administrador');
  });

  it('409 generico si el correo ya existe, sin modificar esa cuenta ni encolar correo', async () => {
    const { id } = await ciudadanoConSesion();
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    const r = await admin.post(ADMINISTRADORES, { nombre: 'Otra', correo: 'ana@correo.pe' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('CORREO_NO_DISPONIBLE');
    expect(JSON.stringify(r.body)).not.toMatch(/ciudadan|activo/);
    expect(await prisma.usuario.findUniqueOrThrow({ where: { id } })).toMatchObject({ rol: 'ciudadano', estado: 'activo' });
    expect(await prisma.envioCorreo.count()).toBe(0);
  });

  it('422 con datos invalidos o campos extra, y 403 para el operador', async () => {
    const admin = pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador')).cookie);
    for (const cuerpo of [{ nombre: 'Sin correo' }, { nombre: 'X', correo: 'no-es-correo' }, { nombre: 'X', correo: 'x@muni.gob.pe', esDemostracion: true }]) {
      expect((await admin.post(ADMINISTRADORES, cuerpo)).status).toBe(422);
    }
    const op = await ingresarInstitucional(app, prisma, 'operador');
    expect((await pedirComo(app, op.cookie).post(ADMINISTRADORES, { nombre: 'X', correo: 'x@muni.gob.pe' })).status).toBe(403);
    expect(await prisma.usuario.count({ where: { correoNormalizado: 'x@muni.gob.pe' } })).toBe(0);
  });
});
