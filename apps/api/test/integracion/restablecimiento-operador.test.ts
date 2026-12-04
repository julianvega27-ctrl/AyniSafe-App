import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import {
  CLAVE,
  ORIGEN_WEB_PRUEBA,
  RUTA_INST_SESIONES,
  RUTA_ORG,
  crearArnes,
  crearCuentaDePrueba,
  ingresarInstitucional,
  limpiarBd,
  pedirComo,
} from './arnes';

/**
 * Cambio restablecimiento-contrasena-operador, contra PostgreSQL aislado: el administrador envia a un operador
 * activo un enlace de un solo uso; la contrasena solo cambia al usarlo y la recuperacion publica no se abre.
 */
const { app, prisma, modulo, correo } = crearArnes();
const NUEVA = 'contraseña restablecida bien larga 91';
const MOTIVO = 'La operadora llamó: olvidó su contraseña.';
const RUTA_CONSUMO = '/api/v1/auth/contrasena/restablecer';
const RUTA_SOLICITUD = '/api/v1/auth/recuperaciones';
const rutaDe = (id: string): string => `${RUTA_ORG}/operadores/${id}/restablecimiento`;

afterAll(async () => {
  await modulo.gestorEnvios.detener();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await modulo.gestorEnvios.esperarReposo();
  await limpiarBd(prisma);
  correo.enviados.length = 0;
});

async function esperarCorreos(n: number): Promise<void> {
  for (let i = 0; i < 100 && correo.enviados.length < n; i++) await new Promise((r) => setTimeout(r, 10));
  await modulo.gestorEnvios.esperarReposo();
  expect(correo.enviados).toHaveLength(n);
}

const tokenDe = (texto: string): string => /#t=(\S+)/.exec(texto)![1]!;
const ingresar = (correoCuenta: string, contrasena: string) =>
  request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: correoCuenta, contrasena });
const consumir = (token: string) => request(app).post(RUTA_CONSUMO).send({ token, contrasena: NUEVA });

/** Administrador con sesion y operador activo con sede y sesion abierta. */
async function escenario() {
  const admin = await ingresarInstitucional(app, prisma, 'administrador');
  const operador = await ingresarInstitucional(app, prisma, 'operador');
  const sede = await prisma.sede.create({
    data: { institucionId: 'pnp', nombre: 'Comisaría Sur', nombreNormalizado: 'comisaría sur', creadoPor: admin.id },
  });
  await prisma.pertenenciaOperador.create({ data: { usuarioId: operador.id, sedeId: sede.id } });
  const { correoNormalizado } = await prisma.usuario.findUniqueOrThrow({ where: { id: operador.id } });
  return { admin: pedirComo(app, admin.cookie), adminId: admin.id, operador: { ...operador, correo: correoNormalizado }, sedeId: sede.id };
}

describe('restablecimiento de contraseña iniciado por el administrador', () => {
  it('encola el enlace sin cambiar la contraseña ni cerrar sesiones, y audita con el motivo', async () => {
    const e = await escenario();
    const r = await e.admin.post(rutaDe(e.operador.id), { motivo: `  ${MOTIVO}  ` });
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ estado: 'restablecimiento_encolado' });
    await esperarCorreos(1);

    const mensaje = correo.enviados[0]!;
    expect(mensaje.para).toBe(e.operador.correo);
    expect(mensaje.texto).toContain('/restablecer#t=');
    expect(mensaje.texto).not.toContain(MOTIVO);
    expect((await pedirComo(app, e.operador.cookie).get('/api/v1/operador/panel')).status).toBe(200);
    expect((await ingresar(e.operador.correo, CLAVE)).status).toBe(200);

    // La auditoria fecha con el reloj de la base: se pide un periodo alrededor del instante real.
    const dia = 24 * 60 * 60 * 1000;
    const periodo = `desde=${new Date(Date.now() - dia).toISOString()}&hasta=${new Date(Date.now() + dia).toISOString()}`;
    const historial = await e.admin.get(`${RUTA_ORG}/historial?${periodo}`);
    expect(historial.status).toBe(200);
    expect(historial.body.datos).toHaveLength(1);
    expect(historial.body.datos[0]).toMatchObject({ accion: 'restablecimiento_enviado', motivo: MOTIVO });
    expect(JSON.stringify(historial.body)).not.toContain(e.operador.correo);
  });

  it('al usar el enlace cambia la contraseña, cierra las sesiones y no sirve dos veces', async () => {
    const e = await escenario();
    await e.admin.post(rutaDe(e.operador.id), { motivo: MOTIVO });
    await esperarCorreos(1);
    const token = tokenDe(correo.enviados[0]!.texto);

    const consulta = await request(app).post('/api/v1/auth/tokens/consulta').send({ token });
    expect(consulta.body.proposito).toBe('recuperacion');
    expect((await consumir(token)).status).toBe(204);
    expect((await pedirComo(app, e.operador.cookie).get('/api/v1/operador/panel')).status).toBe(401);
    expect((await ingresar(e.operador.correo, CLAVE)).status).toBe(401);
    expect((await ingresar(e.operador.correo, NUEVA)).status).toBe(200);
    expect((await consumir(token)).status).toBe(410);
  });

  it('repetirlo invalida el enlace anterior', async () => {
    const e = await escenario();
    await e.admin.post(rutaDe(e.operador.id), { motivo: MOTIVO });
    await esperarCorreos(1);
    await e.admin.post(rutaDe(e.operador.id), { motivo: MOTIVO });
    await esperarCorreos(2);
    expect((await consumir(tokenDe(correo.enviados[0]!.texto))).status).toBe(410);
    expect((await consumir(tokenDe(correo.enviados[1]!.texto))).status).toBe(204);
  });

  it('suspender invalida el enlace, también tras reactivar', async () => {
    const e = await escenario();
    await e.admin.post(rutaDe(e.operador.id), { motivo: MOTIVO });
    await esperarCorreos(1);
    const ruta = `${RUTA_ORG}/operadores/${e.operador.id}`;
    expect((await e.admin.patch(ruta, { estado: 'suspendido' })).status).toBe(200);
    expect((await e.admin.patch(ruta, { estado: 'activo' })).status).toBe(200);
    expect((await consumir(tokenDe(correo.enviados[0]!.texto))).status).toBe(410);
    expect((await ingresar(e.operador.correo, CLAVE)).status).toBe(200);
  });

  it.each(['pendiente_activacion', 'suspendido'] as const)('no aplica a un operador %s: 409 sin correo ni auditoría', async (estado) => {
    const e = await escenario();
    const otro = await crearCuentaDePrueba(prisma, { rol: 'operador', estado });
    await prisma.pertenenciaOperador.create({ data: { usuarioId: otro.id, sedeId: e.sedeId } });
    const r = await e.admin.post(rutaDe(otro.id), { motivo: MOTIVO });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('RESTABLECIMIENTO_NO_APLICABLE');
    expect(await prisma.envioCorreo.count()).toBe(0);
    expect(await prisma.historialOrganizacion.count()).toBe(0);
  });

  it.each([{}, { motivo: 'corto' }, { motivo: 'x'.repeat(501) }, { motivo: MOTIVO, contrasena: NUEVA }])(
    'rechaza el cuerpo %j con 400 sin cambios',
    async (cuerpo) => {
      const e = await escenario();
      expect((await e.admin.post(rutaDe(e.operador.id), cuerpo)).status).toBe(400);
      expect(await prisma.envioCorreo.count()).toBe(0);
    },
  );

  it('404 para quien no es operador; 403 al operador y sin origen web; 401 sin sesión', async () => {
    const e = await escenario();
    expect((await e.admin.post(rutaDe(e.adminId), { motivo: MOTIVO })).status).toBe(404);
    expect((await e.admin.post(rutaDe('no-es-uuid'), { motivo: MOTIVO })).status).toBe(404);
    expect((await pedirComo(app, e.operador.cookie).post(rutaDe(e.operador.id), { motivo: MOTIVO })).status).toBe(403);
    expect((await request(app).post(rutaDe(e.operador.id)).set('Origin', ORIGEN_WEB_PRUEBA).send({ motivo: MOTIVO })).status).toBe(401);
    const sinOrigen = await ingresarInstitucional(app, prisma, 'administrador');
    expect((await request(app).post(rutaDe(e.operador.id)).set('Cookie', sinOrigen.cookie).send({ motivo: MOTIVO })).status).toBe(403);
    expect(await prisma.envioCorreo.count()).toBe(0);
  });

  it('la solicitud pública sigue sin alcanzar a operadores', async () => {
    const e = await escenario();
    expect((await request(app).post(RUTA_SOLICITUD).send({ correo: e.operador.correo })).status).toBe(202);
    await modulo.gestorEnvios.esperarReposo();
    expect(await prisma.envioCorreo.count()).toBe(0);
    expect(await prisma.tokenCuenta.count()).toBe(0);
  });
});
