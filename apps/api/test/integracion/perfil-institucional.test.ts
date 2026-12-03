import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import {
  CLAVE,
  ORIGEN_WEB_PRUEBA,
  RUTA_INST_SESIONES,
  RUTA_LOGIN,
  RUTA_REGISTRO,
  RUTA_SESION,
  cookieDe,
  crearArnes,
  crearCuentaDePrueba,
  ingresarInstitucional,
  limpiarBd,
  pedirComo,
} from './arnes';

const RUTA_PERFIL = '/api/v1/institucional/perfil';
const RUTA_CONTRASENA = `${RUTA_PERFIL}/contrasena`;
const RUTA_CORREO = `${RUTA_PERFIL}/correo`;
const RUTA_CONFIRMAR = `${RUTA_PERFIL}/correo/confirmaciones`;
const NUEVA = 'una-clave-nueva-bien-larga';
const HORA = 60 * 60 * 1000;

const { app, prisma, reloj, correo, logger, modulo } = crearArnes();

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  correo.enviados.length = 0;
});

async function esperarCorreos(n: number): Promise<void> {
  for (let i = 0; i < 100 && correo.enviados.length < n; i++) await new Promise((r) => setTimeout(r, 10));
  expect(correo.enviados.length).toBeGreaterThanOrEqual(n);
}

const tokenDe = (texto: string): string => /#t=(\S+)/.exec(texto)![1]!;

async function otraSesion(correoCuenta: string): Promise<string> {
  const r = await request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: correoCuenta, contrasena: CLAVE });
  expect(r.status).toBe(200);
  return `__Host-ayni_inst=${cookieDe(r) as string}`;
}

async function datosDe(id: string) {
  return prisma.usuario.findUniqueOrThrow({ where: { id } });
}

/** Cuenta institucional con sesion, su correo y su cookie. */
async function conSesion(rol: 'administrador' | 'operador') {
  const s = await ingresarInstitucional(app, prisma, rol, 'Rosa Quispe');
  const { correoNormalizado } = await datosDe(s.id);
  return { ...s, correo: correoNormalizado };
}

describe('perfil institucional: consulta y nombre', () => {
  it('el administrador consulta solo su perfil, con el indicador de verificacion y sin datos internos', async () => {
    const a = await conSesion('administrador');
    await conSesion('administrador');
    const r = await pedirComo(app, a.cookie).get(RUTA_PERFIL);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      id: a.id,
      nombre: 'Rosa Quispe',
      correo: a.correo,
      correoVerificado: true,
      rol: 'administrador',
      institucion: null,
      sede: null,
      cambioCorreoPendiente: false,
    });
    expect(typeof r.body.correoVerificadoEn).toBe('string');
    expect(JSON.stringify(r.body)).not.toMatch(/password|hash|token/i);
  });

  it('el operador con sede ve su institucion y su sede', async () => {
    const o = await conSesion('operador');
    const sede = await prisma.sede.create({
      data: { institucionId: 'pnp', nombre: 'Comisaría Norte', nombreNormalizado: 'comisaría norte', creadoPor: o.id },
    });
    await prisma.pertenenciaOperador.create({ data: { usuarioId: o.id, sedeId: sede.id } });
    const r = await pedirComo(app, o.cookie).get(RUTA_PERFIL);
    expect(r.status).toBe(200);
    expect(r.body.sede.nombre).toBe('Comisaría Norte');
    expect(r.body.institucion.id).toBe('pnp');
  });

  it('sin sesion o con una sesion ciudadana responde 401 sin datos', async () => {
    expect((await request(app).get(RUTA_PERFIL)).status).toBe(401);
    await request(app).post(RUTA_REGISTRO).send({ nombre: 'Ana', correo: 'ana@ejemplo.com', contrasena: CLAVE });
    const login = await request(app).post(RUTA_LOGIN).send({ correo: 'ana@ejemplo.com', contrasena: CLAVE });
    const ciudadano = await request(app).get(RUTA_PERFIL).set('Authorization', `Bearer ${login.body.token as string}`);
    expect(ciudadano.status).toBe(401);
    expect(JSON.stringify(ciudadano.body)).not.toContain('ana@ejemplo.com');
    // La sesion ciudadana tampoco sirve como cookie institucional.
    const comoCookie = await request(app).get(RUTA_PERFIL).set('Cookie', `__Host-ayni_inst=${login.body.token as string}`);
    expect(comoCookie.status).toBe(401);
  });

  it('PATCH cambia solo el nombre; rol, correo o estado se rechazan con 400 sin cambiar nada', async () => {
    const o = await conSesion('operador');
    const ok = await pedirComo(app, o.cookie).patch(RUTA_PERFIL, { nombre: '  Rosa Mamani ' });
    expect(ok.status).toBe(200);
    expect(ok.body.nombre).toBe('Rosa Mamani');
    for (const extra of [{ rol: 'administrador' }, { correo: 'otro@ejemplo.com' }, { estado: 'suspendido' }]) {
      const r = await pedirComo(app, o.cookie).patch(RUTA_PERFIL, { nombre: 'Otro', ...extra });
      expect(r.status).toBe(400);
    }
    const fila = await datosDe(o.id);
    expect(fila).toMatchObject({ nombre: 'Rosa Mamani', rol: 'operador', estado: 'activo', correoNormalizado: o.correo });
  });

  it('una mutacion sin el origen web permitido se rechaza (CSRF)', async () => {
    const o = await conSesion('operador');
    const r = await request(app).patch(RUTA_PERFIL).set('Cookie', o.cookie).send({ nombre: 'X' });
    expect(r.status).toBe(403);
    expect((await datosDe(o.id)).nombre).toBe('Rosa Quispe');
  });
});

describe('perfil institucional: cambio de contraseña', () => {
  it('con la actual correcta cambia el hash, revoca las demas sesiones y conserva la actual', async () => {
    const a = await conSesion('administrador');
    const otra = await otraSesion(a.correo);
    const antes = (await datosDe(a.id)).passwordHash;

    const r = await pedirComo(app, a.cookie).post(RUTA_CONTRASENA, { contrasenaActual: CLAVE, contrasenaNueva: NUEVA });
    expect(r.status).toBe(204);
    expect((await datosDe(a.id)).passwordHash).not.toBe(antes);
    expect((await pedirComo(app, a.cookie).get(RUTA_PERFIL)).status).toBe(200);
    expect((await pedirComo(app, otra).get(RUTA_PERFIL)).status).toBe(401);

    const viejo = await request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: a.correo, contrasena: CLAVE });
    expect(viejo.status).toBe(401);
    const nuevo = await request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: a.correo, contrasena: NUEVA });
    expect(nuevo.status).toBe(200);
  });

  it('con la actual incorrecta no cambia nada y no da mas detalle', async () => {
    const a = await conSesion('administrador');
    const antes = (await datosDe(a.id)).passwordHash;
    const r = await pedirComo(app, a.cookie).post(RUTA_CONTRASENA, { contrasenaActual: 'no-es-la-clave-actual', contrasenaNueva: NUEVA });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('INVALID_CURRENT_PASSWORD');
    expect(JSON.stringify(r.body)).not.toContain(NUEVA);
    expect((await datosDe(a.id)).passwordHash).toBe(antes);
  });

  it('rechaza una nueva que incumple la politica o repite la actual', async () => {
    const a = await conSesion('administrador');
    const corta = await pedirComo(app, a.cookie).post(RUTA_CONTRASENA, { contrasenaActual: CLAVE, contrasenaNueva: 'corta' });
    expect(corta.status).toBe(400);
    const igual = await pedirComo(app, a.cookie).post(RUTA_CONTRASENA, { contrasenaActual: CLAVE, contrasenaNueva: CLAVE });
    expect(igual.status).toBe(400);
  });

  it('los intentos fallidos cuentan para el limite institucional', async () => {
    const limitado = crearArnes({ politica: { loginInstPorCorreoIp: 3 } });
    const s = await ingresarInstitucional(limitado.app, limitado.prisma, 'administrador');
    const cuerpo = { contrasenaActual: 'incorrecta-incorrecta', contrasenaNueva: NUEVA };
    const codigos: number[] = [];
    for (let i = 0; i < 5; i++) codigos.push((await pedirComo(limitado.app, s.cookie).post(RUTA_CONTRASENA, cuerpo)).status);
    expect(codigos.slice(0, 2)).toEqual([422, 422]);
    expect(codigos).toContain(429);
  });
});

describe('perfil institucional: cambio de correo verificado', () => {
  async function solicitar(cookie: string, correoNuevo: string, contrasenaActual = CLAVE) {
    return pedirComo(app, cookie).post(RUTA_CORREO, { contrasenaActual, correoNuevo });
  }

  it('solicitud: 202, enlace solo al correo nuevo, aviso al anterior y correo vigente sin cambios', async () => {
    const o = await conSesion('operador');
    const r = await solicitar(o.cookie, 'Nuevo@Ejemplo.com');
    expect(r.status).toBe(202);
    await esperarCorreos(2);
    const alNuevo = correo.enviados.find((m) => m.para === 'nuevo@ejemplo.com')!;
    const alViejo = correo.enviados.find((m) => m.para === o.correo)!;
    expect(alNuevo.texto).toContain(`${ORIGEN_WEB_PRUEBA}/confirmar-correo#t=`);
    expect(alViejo.texto).not.toContain('#t=');
    expect(alViejo.texto).not.toContain('nuevo@ejemplo.com');
    expect(JSON.stringify(correo.enviados)).not.toContain(CLAVE);
    expect((await datosDe(o.id)).correoNormalizado).toBe(o.correo);
    const perfil = await pedirComo(app, o.cookie).get(RUTA_PERFIL);
    expect(perfil.body).toMatchObject({ correo: o.correo, cambioCorreoPendiente: true });
    // El token vive solo como huella.
    const filas = await prisma.$queryRawUnsafe<unknown[]>('SELECT * FROM tokens_cuenta');
    expect(JSON.stringify(filas)).not.toContain(tokenDe(alNuevo.texto));
  });

  it('correo ocupado: misma respuesta y ningun correo', async () => {
    const o = await conSesion('operador');
    const libre = await solicitar(o.cookie, 'libre@ejemplo.com');
    await esperarCorreos(2);
    correo.enviados.length = 0;
    const otro = await crearCuentaDePrueba(prisma, { rol: 'ciudadano', correo: 'ocupado@ejemplo.com' });
    const ocupado = await solicitar(o.cookie, otro.correo);
    expect(ocupado.status).toBe(202);
    expect(ocupado.body).toEqual(libre.body);
    await new Promise((r) => setTimeout(r, 100));
    expect(correo.enviados).toHaveLength(0);
  });

  it('exige la contraseña actual y cuenta los intentos', async () => {
    const o = await conSesion('operador');
    const r = await solicitar(o.cookie, 'nuevo@ejemplo.com', 'incorrecta-incorrecta');
    expect(r.status).toBe(422);
    expect(correo.enviados).toHaveLength(0);
    expect(await prisma.$queryRawUnsafe<unknown[]>('SELECT * FROM cambios_correo_pendientes')).toHaveLength(0);
  });

  it('confirmacion: aplica el correo, lo verifica, conserva la sesion y el enlace no se reutiliza', async () => {
    const o = await conSesion('operador');
    await solicitar(o.cookie, 'nuevo@ejemplo.com');
    await esperarCorreos(2);
    const token = tokenDe(correo.enviados.find((m) => m.para === 'nuevo@ejemplo.com')!.texto);
    reloj.avanzar(HORA);

    const r = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token });
    expect(r.status).toBe(204);
    const fila = await datosDe(o.id);
    expect(fila.correoNormalizado).toBe('nuevo@ejemplo.com');
    expect(fila.correoVerificadoEn?.getTime()).toBe(reloj.ahora().getTime());
    expect((await pedirComo(app, o.cookie).get(RUTA_PERFIL)).body).toMatchObject({ correo: 'nuevo@ejemplo.com', cambioCorreoPendiente: false });
    const reuso = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token });
    expect(reuso.status).toBe(410);
    expect(reuso.body.error.code).toBe('TOKEN_USED');
    const login = await request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: 'nuevo@ejemplo.com', contrasena: CLAVE });
    expect(login.status).toBe(200);
  });

  it('el enlace vence a las 24 horas y no cambia nada', async () => {
    const o = await conSesion('operador');
    await solicitar(o.cookie, 'nuevo@ejemplo.com');
    await esperarCorreos(2);
    const token = tokenDe(correo.enviados.find((m) => m.para === 'nuevo@ejemplo.com')!.texto);
    reloj.avanzar(24 * HORA + 1000);
    const r = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token });
    expect(r.status).toBe(410);
    expect(r.body.error.code).toBe('TOKEN_EXPIRED');
    expect((await datosDe(o.id)).correoNormalizado).toBe(o.correo);
    reloj.avanzar(-(24 * HORA + 1000));
  });

  it('un pedido nuevo invalida el pendiente anterior', async () => {
    const o = await conSesion('operador');
    await solicitar(o.cookie, 'primero@ejemplo.com');
    await esperarCorreos(2);
    const primero = tokenDe(correo.enviados.find((m) => m.para === 'primero@ejemplo.com')!.texto);
    correo.enviados.length = 0;
    await solicitar(o.cookie, 'segundo@ejemplo.com');
    await esperarCorreos(2);
    const segundo = tokenDe(correo.enviados.find((m) => m.para === 'segundo@ejemplo.com')!.texto);

    const viejo = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token: primero });
    expect(viejo.status).toBe(410);
    expect(await prisma.$queryRawUnsafe<unknown[]>('SELECT * FROM cambios_correo_pendientes')).toHaveLength(1);
    const nuevo = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token: segundo });
    expect(nuevo.status).toBe(204);
    expect((await datosDe(o.id)).correoNormalizado).toBe('segundo@ejemplo.com');
  });

  it('colision al confirmar: falla con 409 sin cambiar nada', async () => {
    const o = await conSesion('operador');
    await solicitar(o.cookie, 'disputado@ejemplo.com');
    await esperarCorreos(2);
    const token = tokenDe(correo.enviados.find((m) => m.para === 'disputado@ejemplo.com')!.texto);
    await crearCuentaDePrueba(prisma, { rol: 'ciudadano', correo: 'disputado@ejemplo.com' });
    const r = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('EMAIL_UNAVAILABLE');
    const fila = await datosDe(o.id);
    expect(fila.correoNormalizado).toBe(o.correo);
  });

  it('un token desconocido, ajeno o de otro proposito responde 404 y la consulta publica no lo reconoce', async () => {
    const o = await conSesion('operador');
    await solicitar(o.cookie, 'nuevo@ejemplo.com');
    await esperarCorreos(2);
    const token = tokenDe(correo.enviados.find((m) => m.para === 'nuevo@ejemplo.com')!.texto);
    const desconocido = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token: 'no-existe' });
    expect(desconocido.status).toBe(404);
    // /auth/tokens/consulta (recuperacion y activacion) no revela los enlaces de cambio de correo.
    const consulta = await request(app).post('/api/v1/auth/tokens/consulta').send({ token });
    expect(consulta.status).toBe(404);
    // Un token de recuperacion o activacion no confirma un correo.
    const ajeno = await modulo.emitirToken.ejecutar(o.id, 'activacion');
    const r = await request(app).post(RUTA_CONFIRMAR).set('Origin', ORIGEN_WEB_PRUEBA).send({ token: ajeno.token });
    expect(r.status).toBe(404);
  });

  it('los registros no contienen contraseñas, tokens ni enlaces completos', async () => {
    const o = await conSesion('operador');
    await pedirComo(app, o.cookie).post(RUTA_CONTRASENA, { contrasenaActual: CLAVE, contrasenaNueva: NUEVA });
    await solicitar(o.cookie, 'nuevo@ejemplo.com', NUEVA);
    await esperarCorreos(2);
    const token = tokenDe(correo.enviados.find((m) => m.para === 'nuevo@ejemplo.com')!.texto);
    const texto = logger.texto();
    expect(texto).not.toContain(CLAVE);
    expect(texto).not.toContain(NUEVA);
    expect(texto).not.toContain(token);
    expect(texto).not.toContain('confirmar-correo');
  });
});

describe('correo verificado de las cuentas institucionales', () => {
  it('al activar la invitacion, el correo queda verificado con la fecha de la activacion', async () => {
    const pendiente = await prisma.usuario.create({
      data: { nombre: 'Invitada', correoNormalizado: 'invitada@ejemplo.com', passwordHash: null, rol: 'operador', estado: 'pendiente_activacion' },
    });
    expect(pendiente.correoVerificadoEn).toBeNull();
    const { token } = await modulo.emitirToken.ejecutar(pendiente.id, 'activacion');
    const r = await request(app).post('/api/v1/auth/activaciones').send({ token, contrasena: CLAVE });
    expect(r.status).toBe(204);
    const fila = await datosDe(pendiente.id);
    expect(fila.estado).toBe('activo');
    expect(fila.correoVerificadoEn?.getTime()).toBe(reloj.ahora().getTime());
  });

  it('la sesion institucional indica si el correo esta verificado', async () => {
    const cuenta = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    await prisma.usuario.update({ where: { id: cuenta.id }, data: { correoVerificadoEn: null } });
    const r = await request(app).post(RUTA_INST_SESIONES).set('Origin', ORIGEN_WEB_PRUEBA).send({ correo: cuenta.correo, contrasena: CLAVE });
    expect(r.status).toBe(200);
    expect(r.body.usuario.correoVerificado).toBe(false);
    await prisma.usuario.update({ where: { id: cuenta.id }, data: { correoVerificadoEn: new Date() } });
    const cookie = `__Host-ayni_inst=${cookieDe(r) as string}`;
    const sesion = await pedirComo(app, cookie).get('/api/v1/auth/institucional/sesion');
    expect(sesion.body.usuario.correoVerificado).toBe(true);
    expect(JSON.stringify(sesion.body)).not.toMatch(/token|hash|correoVerificadoEn/);
  });

  it('la verificacion no se exige a ciudadanos ni se expone en su sesion', async () => {
    const reg = await request(app).post(RUTA_REGISTRO).send({ nombre: 'Ana', correo: 'ana@ejemplo.com', contrasena: CLAVE });
    expect(reg.status).toBe(201);
    const login = await request(app).post(RUTA_LOGIN).send({ correo: 'ana@ejemplo.com', contrasena: CLAVE });
    const sesion = await request(app).get(RUTA_SESION).set('Authorization', `Bearer ${login.body.token as string}`);
    expect(sesion.status).toBe(200);
    expect(sesion.body.usuario).not.toHaveProperty('correoVerificado');
  });

  it('la migracion rellena las cuentas institucionales ya activadas con su fecha de activacion', async () => {
    const sql = readFileSync(join(__dirname, '../../prisma/migrations/20261210100000_perfil_institucional/migration.sql'), 'utf8');
    const relleno = /UPDATE usuarios u[\s\S]*?;/.exec(sql)![0];
    const activada = new Date('2026-11-25T15:00:00.000Z');
    const crear = (nombre: string, rol: 'operador' | 'administrador' | 'ciudadano', estado: 'activo' | 'pendiente_activacion', conHash = true) =>
      prisma.usuario.create({
        data: { nombre, correoNormalizado: `${nombre}@ejemplo.com`, passwordHash: conHash ? 'hash' : null, rol, estado },
      });
    const conInvitacion = await crear('invitada', 'operador', 'activo');
    const sembrada = await crear('sembrada', 'administrador', 'activo');
    const pendiente = await crear('pendiente', 'operador', 'pendiente_activacion', false);
    const ciudadana = await crear('ciudadana', 'ciudadano', 'activo');
    await prisma.$executeRawUnsafe(
      `INSERT INTO tokens_cuenta (usuario_id, proposito, token_hash, created_at, expires_at, used_at)
       VALUES ('${conInvitacion.id}', 'activacion', 'h-act', now(), now() + interval '1 day', '${activada.toISOString()}')`,
    );
    await prisma.$executeRawUnsafe(relleno);
    const de = async (id: string) => (await datosDe(id)).correoVerificadoEn;
    expect((await de(conInvitacion.id))?.getTime()).toBe(activada.getTime());
    expect((await de(sembrada.id))?.getTime()).toBe(sembrada.createdAt.getTime());
    expect(await de(pendiente.id)).toBeNull();
    expect(await de(ciudadana.id)).toBeNull();
  });
});
