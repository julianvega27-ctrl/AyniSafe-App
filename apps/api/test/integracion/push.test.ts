import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { CLAVE, crearArnes, limpiarBd, ORIGEN_WEB_PRUEBA, RUTA_LOGIN, RUTA_REGISTRO, RUTA_SESION } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba } from './fixtures-enrutamiento';
import type { MensajePush, ProveedorPush, ResultadoPush } from '../../src/modules/alertas';
import { CONSUMIDOR_PUSH } from '../../src/modules/alertas';

/**
 * P8 grupo C4: entrega push recuperable con un proveedor doble (no valida FCM real). Dispositivos
 * ligados a la sesion, reintento ante fallo transitorio, tokens invalidos y caducidad al entregar.
 */
class ProveedorDoble implements ProveedorPush {
  readonly enviados: { tokens: readonly string[]; m: MensajePush }[] = [];
  respuestas: ResultadoPush[] = [];
  async enviar(tokens: readonly string[], m: MensajePush): Promise<ResultadoPush> {
    this.enviados.push({ tokens, m });
    return this.respuestas.shift() ?? { exito: true, invalidos: [], transitorio: false };
  }
}

let ahora: Date | null = null;
const reloj = () => ahora ?? new Date();
const proveedor = new ProveedorDoble();
const arnes = crearArnes({ enrutar: true, avisos: true, push: proveedor, ahoraAlertas: reloj });
const { app, prisma, procesador } = arnes;
const TOKEN_A = `token-dispositivo-a-${'x'.repeat(30)}`;
const TOKEN_B = `token-dispositivo-b-${'y'.repeat(30)}`;

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  ahora = null;
  proveedor.enviados.length = 0;
  proveedor.respuestas = [];
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function procesarTodo(): Promise<void> {
  await procesador.esperarReposo();
  for (let i = 0; i < 10 && (await procesador.procesarPendientes()) > 0; i++);
}

async function ciudadano() {
  const correo = `c-${randomUUID().slice(0, 8)}@ejemplo.com`;
  const alta = await request(app).post(RUTA_REGISTRO).send({ nombre: 'Rosa', correo, contrasena: CLAVE });
  const login = await request(app).post(RUTA_LOGIN).send({ correo, contrasena: CLAVE });
  return { id: alta.body.usuario.id as string, token: login.body.token as string, correo };
}
const dispositivo = (token: string, cuerpo: unknown, metodo: 'post' | 'delete' = 'post') =>
  request(app)[metodo]('/api/v1/dispositivos').set('Authorization', `Bearer ${token}`).set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));

/** Incidente con cuenta del autor enrutado a PNP con un operador: genera avisos al autor. */
async function incidenteDe(token: string) {
  await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo'] });
  const res = await request(app).post('/api/v1/incidentes').set('Content-Type', 'application/json').set('Idempotency-Key', randomUUID())
    .set('Authorization', `Bearer ${token}`)
    .send(JSON.stringify({
      categoriaId: 'robo',
      descripcion: 'Me arrebataron el celular en la esquina',
      ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60_000).toISOString() },
      punto: { latitud: 1, longitud: 1, origen: 'manual' },
    }));
  expect(res.status).toBe(201);
}

describe('dispositivos (C4)', () => {
  it('registra ligado a la sesion, no duplica, valida y solo admite ciudadanos', async () => {
    const c = await ciudadano();
    expect((await dispositivo(c.token, { token: TOKEN_A, plataforma: 'android' })).status).toBe(204);
    expect((await dispositivo(c.token, { token: TOKEN_A, plataforma: 'android' })).status).toBe(204);
    expect(await prisma.dispositivoPush.count()).toBe(1);
    expect((await dispositivo(c.token, { token: 'corto', plataforma: 'android' })).status).toBe(422);
    expect((await dispositivo(c.token, { token: TOKEN_B, plataforma: 'web' })).status).toBe(422);
    expect((await request(app).post('/api/v1/dispositivos').send({})).status).toBe(401);
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', operadores: ['activo'] });
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await request(app).post('/api/v1/dispositivos').set('Cookie', op).set('Origin', ORIGEN_WEB_PRUEBA).send({})).status).toBe(403);
    expect((await dispositivo(c.token, { token: TOKEN_A }, 'delete')).status).toBe(204);
    expect(await prisma.dispositivoPush.count()).toBe(0);
  });
});

describe('entrega push (C4)', () => {
  it('envia titulo, mensaje y solo avisoId y tipo; un registro por aviso', async () => {
    const c = await ciudadano();
    await dispositivo(c.token, { token: TOKEN_A, plataforma: 'android' });
    await incidenteDe(c.token);
    await procesarTodo();
    const avisos = await prisma.aviso.findMany({ where: { usuarioId: c.id } });
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.pushEstado).toBe('enviado');
    const envio = proveedor.enviados.find((e) => e.tokens.includes(TOKEN_A))!;
    expect(Object.keys(envio.m.datos).sort()).toEqual(['avisoId', 'tipo']);
    expect(envio.m.datos.avisoId).toBe(avisos[0]!.id);
    expect(JSON.stringify(envio)).not.toContain('celular');
  });

  it('fallo transitorio se reintenta; token invalido se borra; sin dispositivo queda registrado', async () => {
    const c = await ciudadano();
    await dispositivo(c.token, { token: TOKEN_A, plataforma: 'android' });
    proveedor.respuestas = [{ exito: false, invalidos: [], transitorio: true }];
    await incidenteDe(c.token);
    await procesarTodo();
    const aviso = await prisma.aviso.findFirstOrThrow({ where: { usuarioId: c.id } });
    const [entrega] = await prisma.$queryRaw<{ estado: string; intentos: number; ultimo_error: string | null }[]>`
      SELECT d.estado, d.intentos, d.ultimo_error FROM entregas_evento d JOIN eventos e ON e.id = d.evento_id
       WHERE d.consumidor = ${CONSUMIDOR_PUSH} AND e.agregado_id = ${aviso.id}::uuid`;
    expect([entrega!.estado, entrega!.intentos, entrega!.ultimo_error]).toEqual(['pendiente', 1, 'PushTransitorioError']);
    await prisma.entregaEvento.updateMany({ where: { consumidor: CONSUMIDOR_PUSH }, data: { proximoIntentoEn: new Date(0) } });
    await procesarTodo();
    expect((await prisma.aviso.findFirstOrThrow({ where: { usuarioId: c.id } })).pushEstado).toBe('enviado');

    // Otro usuario con un token que el proveedor declara invalido.
    const d = await ciudadano();
    await dispositivo(d.token, { token: TOKEN_B, plataforma: 'android' });
    proveedor.respuestas = [{ exito: false, invalidos: [0], transitorio: false }];
    const op = await prisma.usuario.findFirstOrThrow({ where: { rol: 'operador' } });
    await prisma.$executeRaw`DELETE FROM pertenencias_operador WHERE usuario_id = ${op.id}::uuid`;
    await incidenteDe(d.token);
    await procesarTodo();
    expect(await prisma.dispositivoPush.findUnique({ where: { token: TOKEN_B } })).toBeNull();
    expect((await prisma.aviso.findFirstOrThrow({ where: { usuarioId: d.id } })).pushEstado).toBe('sin_dispositivo');
  });

  it('rechazo de credenciales: el aviso queda fallido sin reintento y el token se conserva', async () => {
    const c = await ciudadano();
    await dispositivo(c.token, { token: TOKEN_A, plataforma: 'android' });
    proveedor.respuestas = [{ exito: false, invalidos: [], transitorio: false }];
    await incidenteDe(c.token);
    await procesarTodo();
    expect((await prisma.aviso.findFirstOrThrow({ where: { usuarioId: c.id } })).pushEstado).toBe('fallido');
    expect(await prisma.dispositivoPush.count({ where: { token: TOKEN_A } })).toBe(1);
    expect(proveedor.enviados).toHaveLength(1);
    expect((await request(app).get('/api/v1/avisos').set('Authorization', `Bearer ${c.token}`)).status).toBe(200);
  });

  it('cerrar sesion retira el token; un aviso de mas de 24 h no se envia', async () => {
    const c = await ciudadano();
    await dispositivo(c.token, { token: TOKEN_A, plataforma: 'android' });
    expect((await request(app).delete(RUTA_SESION).set('Authorization', `Bearer ${c.token}`)).status).toBe(204);
    await incidenteDe((await (async () => {
      const r = await request(app).post(RUTA_LOGIN).send({ correo: c.correo, contrasena: CLAVE });
      return r.body.token as string;
    })()));
    await procesarTodo();
    expect(proveedor.enviados.filter((e) => e.tokens.includes(TOKEN_A))).toHaveLength(0);
    expect((await prisma.aviso.findFirstOrThrow({ where: { usuarioId: c.id } })).pushEstado).toBe('sin_dispositivo');
    expect((await arnes.alertas.limpieza.ejecutar()).dispositivos).toBe(1);

    // Suspension prolongada: la entrega se reanuda despues de 24 h y no envia.
    const e = await ciudadano();
    await dispositivo(e.token, { token: TOKEN_B, plataforma: 'android' });
    const op = await prisma.usuario.findFirstOrThrow({ where: { rol: 'operador' } });
    await prisma.$executeRaw`DELETE FROM pertenencias_operador WHERE usuario_id = ${op.id}::uuid`;
    ahora = null;
    await incidenteDe(e.token);
    await procesador.esperarReposo();
    await prisma.$executeRaw`UPDATE avisos SET creado_en = creado_en - interval '25 hours' WHERE usuario_id = ${e.id}::uuid`;
    await prisma.$executeRaw`UPDATE entregas_evento SET estado = 'pendiente', procesada_en = NULL WHERE consumidor = ${CONSUMIDOR_PUSH}`;
    await prisma.$executeRaw`UPDATE avisos SET push_estado = 'pendiente' WHERE usuario_id = ${e.id}::uuid`;
    proveedor.enviados.length = 0;
    await procesarTodo();
    expect(proveedor.enviados).toHaveLength(0);
    expect((await prisma.aviso.findFirstOrThrow({ where: { usuarioId: e.id } })).pushEstado).toBe('omitido');
  });
});
