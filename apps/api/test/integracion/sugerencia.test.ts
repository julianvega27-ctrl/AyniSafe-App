import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { AsistenteFalsoAdapter, type RespuestaFalsa } from '../../src/modules/reportes/infraestructura/asistente-falso.adapter';
import {
  CLAVE,
  crearArnes,
  ingresarInstitucional,
  limpiarBd,
  ORIGEN_WEB_PRUEBA,
  RUTA_LOGIN,
  RUTA_REGISTRO,
} from './arnes';

const base = crearArnes();
const { prisma } = base;
const RUTA = '/api/v1/incidentes/sugerencia';
const VALIDA = { categoriaId: 'robo', descripcion: 'Me robaron el celular en la plaza.', peligroInmediato: false };
const CENTINELA = 'CENTINELA-SUG-91c2 María Quispe 912345678';

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
});

function armar(respuestas: RespuestaFalsa[] = [{ tipo: 'salida', valor: VALIDA }], extra: { limite?: { maximo: number; ventanaMs: number }; sinAdaptador?: boolean; timeoutMs?: number } = {}) {
  const adaptador = new AsistenteFalsoAdapter(...respuestas);
  const arnes = crearArnes({
    prisma,
    asistente: {
      adaptador: extra.sinAdaptador ? null : adaptador,
      ...(extra.limite ? { limite: extra.limite } : {}),
      ...(extra.timeoutMs ? { timeoutMs: extra.timeoutMs } : {}),
    },
  });
  return { ...arnes, adaptador };
}

async function token(app: Parameters<typeof request>[0]): Promise<string> {
  const correo = `c-${randomUUID().slice(0, 8)}@ejemplo.com`;
  await request(app).post(RUTA_REGISTRO).send({ nombre: 'Rosa', correo, contrasena: CLAVE });
  return (await request(app).post(RUTA_LOGIN).send({ correo, contrasena: CLAVE })).body.token as string;
}

const pedir = (app: Parameters<typeof request>[0], cuerpo: unknown, t?: string) => {
  let r = request(app).post(RUTA).set('Content-Type', 'application/json');
  if (t) r = r.set('Authorization', `Bearer ${t}`);
  return r.send(JSON.stringify(cuerpo));
};

async function filasConCentinela(): Promise<number> {
  const tablas = ['envios_incidente', 'eventos', 'ventanas_intentos', 'solicitudes_envio'];
  let total = 0;
  for (const t of tablas) {
    const filas = await prisma.$queryRawUnsafe<unknown[]>(`SELECT * FROM ${t}`);
    total += JSON.stringify(filas).includes('CENTINELA') ? 1 : 0;
  }
  return total;
}

describe('POST /incidentes/sugerencia', () => {
  it('200 con sugerencia para un ciudadano con cuenta, sin guardar el texto', async () => {
    const { app, adaptador, logger } = armar([{ tipo: 'salida', valor: { ...VALIDA, descripcion: `${CENTINELA} ordenado` } }]);
    const t = await token(app);
    const r = await pedir(app, { texto: CENTINELA }, t);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toEqual({ sugerencia: { categoriaId: 'robo', descripcion: `${CENTINELA} ordenado`, peligroInmediato: false } });
    expect(adaptador.llamadas).toHaveLength(1);
    // Al proveedor solo llegan el texto, el catalogo y la senal: nada de la cuenta.
    const [texto, catalogo] = adaptador.llamadas[0]!.argumentos as [string, { id: string; nombre: string }[]];
    expect(texto).toBe(CENTINELA);
    expect(catalogo).toHaveLength(16);
    expect(logger.texto()).not.toContain('CENTINELA');
    expect(logger.texto()).not.toContain('912345678');
    expect(await filasConCentinela()).toBe(0);
  });

  it('200 sin sugerencia si el modelo responde algo invalido', async () => {
    const { app } = armar([{ tipo: 'salida', valor: { ...VALIDA, categoriaId: 'hurto' } }]);
    const r = await pedir(app, { texto: 'Me robaron el celular' }, await token(app));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ sugerencia: null });
  });

  it('indica peligro inmediato sin crear ni cambiar incidentes', async () => {
    const { app } = armar([{ tipo: 'salida', valor: { categoriaId: 'emergencia-medica', descripcion: 'Hay una persona inconsciente que sangra en la vía.', peligroInmediato: true } }]);
    const r = await pedir(app, { texto: 'una persona inconsciente sangrando en la pista' }, await token(app));
    expect(r.body.sugerencia.peligroInmediato).toBe(true);
    expect(await prisma.incidente.count()).toBe(0);
    expect(await prisma.evento.count()).toBe(0);
  });

  it('400 ante campos adicionales o texto corto, sin llamar al proveedor', async () => {
    const { app, adaptador } = armar();
    const t = await token(app);
    for (const cuerpo of [{ texto: 'Me robaron', ubicacion: { latitud: 1 } }, { texto: 'hola' }, { texto: 'Me robaron', telefono: '987654321' }]) {
      const r = await pedir(app, cuerpo, t);
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('VALIDATION_ERROR');
      expect(JSON.stringify(r.body)).not.toContain('987654321');
    }
    expect((await pedir(app, '{roto', t)).status).toBe(400);
    expect(adaptador.llamadas).toHaveLength(0);
  });

  it('401 sin sesion y con sesion invalida; 403 para una cuenta institucional', async () => {
    const { app, adaptador } = armar();
    expect((await pedir(app, { texto: 'Me robaron el celular' })).status).toBe(401);
    expect((await pedir(app, { texto: 'Me robaron el celular' }, 'token-invalido')).status).toBe(401);
    const { cookie } = await ingresarInstitucional(app, prisma, 'operador');
    const inst = await request(app).post(RUTA).set('Content-Type', 'application/json').set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA).send(JSON.stringify({ texto: 'Me robaron el celular' }));
    expect(inst.status).toBe(403);
    expect(adaptador.llamadas).toHaveLength(0);
  });

  it('415 si no es JSON', async () => {
    const { app } = armar();
    const r = await request(app).post(RUTA).set('Authorization', `Bearer ${await token(app)}`).set('Content-Type', 'text/plain').send('Me robaron');
    expect(r.status).toBe(415);
  });

  it('429 con Retry-After al superar el limite por cuenta, con el limitador persistente', async () => {
    const { app, adaptador } = armar(undefined, { limite: { maximo: 2, ventanaMs: 60 * 60 * 1000 } });
    const t = await token(app);
    expect((await pedir(app, { texto: 'Me robaron el celular' }, t)).status).toBe(200);
    expect((await pedir(app, { texto: 'Me robaron el celular' }, t)).status).toBe(200);
    const r = await pedir(app, { texto: 'Me robaron el celular' }, t);
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe('RATE_LIMITED');
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    expect(adaptador.llamadas).toHaveLength(2);
    // Otra cuenta tiene su propio limite.
    expect((await pedir(app, { texto: 'Me robaron el celular' }, await token(app))).status).toBe(200);
    const filas = await prisma.$queryRawUnsafe<{ tipo: string }[]>("SELECT tipo FROM ventanas_intentos WHERE tipo = 'sugerencia_cuenta'");
    expect(filas).toHaveLength(2);
  });

  it('503 ASISTENTE_DESACTIVADO sin adaptador, sin consumir limite', async () => {
    const { app } = armar(undefined, { sinAdaptador: true });
    const r = await pedir(app, { texto: 'Me robaron el celular' }, await token(app));
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('ASISTENTE_DESACTIVADO');
    expect(await prisma.$queryRawUnsafe<unknown[]>("SELECT 1 FROM ventanas_intentos WHERE tipo = 'sugerencia_cuenta'")).toHaveLength(0);
  });

  it('503 ASISTENTE_NO_DISPONIBLE por cuota o espera, sin el mensaje del proveedor ni el texto en los logs', async () => {
    for (const [respuestas, timeoutMs] of [
      [[{ tipo: 'fallo', codigo: 'cuota' }], undefined],
      [[{ tipo: 'colgado' }], 1000],
    ] as [RespuestaFalsa[], number | undefined][]) {
      const { app, logger } = armar(respuestas, timeoutMs ? { timeoutMs } : {});
      const r = await pedir(app, { texto: CENTINELA }, await token(app));
      expect(r.status).toBe(503);
      expect(r.body.error.code).toBe('ASISTENTE_NO_DISPONIBLE');
      expect(JSON.stringify(r.body)).not.toContain('CENTINELA');
      expect(logger.texto()).not.toContain('CENTINELA');
    }
    expect(await filasConCentinela()).toBe(0);
  });

  it('el registro de incidentes sigue funcionando con el proveedor sin cuota', async () => {
    const { app } = armar([{ tipo: 'fallo', codigo: 'cuota' }]);
    const t = await token(app);
    expect((await pedir(app, { texto: 'Me robaron el celular' }, t)).status).toBe(503);
    const r = await request(app)
      .post('/api/v1/incidentes')
      .set('Content-Type', 'application/json')
      .set('Idempotency-Key', randomUUID())
      .set('Authorization', `Bearer ${t}`)
      .send(JSON.stringify({
        categoriaId: 'robo',
        descripcion: 'Me arrebataron el celular en la esquina',
        ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60_000).toISOString() },
        punto: { latitud: 1, longitud: 1, origen: 'gps' },
      }));
    expect(r.status).toBe(201);
  });
});
