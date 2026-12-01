import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { LoggerSilencioso } from '../../src/compartido/logger';
import { conservacionDe } from '../../src/composicion';
import { CLAVE, crearArnes, limpiarBd, RUTA_LOGIN, RUTA_REGISTRO } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, PUNTO_DIS01, registrarIncidente } from './fixtures-enrutamiento';

/**
 * Consolidacion 10: lecturas tras la conservacion (deltas de `consultas/bandeja-institucional` y
 * `consultas/seguimiento-ciudadano`). Un descarte con 31 dias vaciado y el mismo caso tras su expediente.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador } = arnes;
const DIA = 24 * 3600_000;

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function ciudadano(): Promise<string> {
  const correo = `c-${randomUUID().slice(0, 8)}@ejemplo.com`;
  await request(app).post(RUTA_REGISTRO).send({ nombre: 'Rosa', correo, contrasena: CLAVE });
  return (await request(app).post(RUTA_LOGIN).send({ correo, contrasena: CLAVE })).body.token as string;
}

async function registrarConCuenta(token: string): Promise<{ id: string; referencia: string }> {
  const r = await request(app)
    .post('/api/v1/incidentes')
    .set('Content-Type', 'application/json')
    .set('Idempotency-Key', randomUUID())
    .set('Authorization', `Bearer ${token}`)
    .send(JSON.stringify({
      categoriaId: 'robo',
      descripcion: 'Me quitaron la billetera en el mercado',
      ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60_000).toISOString() },
      punto: PUNTO_DIS01,
    }));
  expect(r.status).toBe(201);
  const inc = await prisma.incidente.findUniqueOrThrow({ where: { referencia: r.body.referencia } });
  return { id: inc.id, referencia: inc.referencia };
}

async function escenario() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
  const token = await ciudadano();
  const propio = await registrarConCuenta(token);
  const invitado = await registrarIncidente(app, prisma);
  await procesador.esperarReposo();
  for (let i = 0; i < 5 && (await procesador.procesarPendientes()) > 0; i++);
  const cierre = new Date();
  for (const id of [propio.id, invitado.id]) {
    await prisma.incidente.update({ where: { id }, data: { estado: 'CERRADO', resultado: 'DESCARTADO', resumenCiudadano: 'No se ubicó el hecho reportado.', cerradoEn: cierre } });
  }
  const operador = await cookieInstitucional(app, pnp.operadores[0]!.correo);
  return { token, propio, invitado, operador, cierre };
}

const resumen = (cookie: string, id: string) => request(app).get(`/api/v1/operador/incidentes/${id}`).set('Cookie', cookie);
const detalle = (token: string, ref: string) => request(app).get(`/api/v1/ciudadano/incidentes/${ref}`).set('Authorization', `Bearer ${token}`);
const mios = (token: string) => request(app).get('/api/v1/ciudadano/incidentes').set('Authorization', `Bearer ${token}`);
const seguimiento = (referencia: string, codigo: string) =>
  request(app).post('/api/v1/publico/seguimiento').set('Content-Type', 'application/json').send(JSON.stringify({ referencia, codigo }));

describe('Lecturas tras la conservacion', () => {
  it('antes del plazo, el resumen y el detalle tienen su contenido y contenidoEliminado false', async () => {
    const { token, propio, operador } = await escenario();
    const r = await resumen(operador, propio.id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ descripcion: 'Me quitaron la billetera en el mercado', contenidoEliminado: false });
    expect((await detalle(token, propio.referencia)).body).toMatchObject({ contenidoEliminado: false });
  });

  it('descarte vencido: resumen y detalle sin descripcion, con la indicacion; el historial lo lista; el invitado recibe 404', async () => {
    const { token, propio, invitado, operador, cierre } = await escenario();
    await conservacionDe(prisma, new LoggerSilencioso(), () => new Date(cierre.getTime() + 40 * DIA)).pasada();

    const r = await resumen(operador, invitado.id);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ referencia: invitado.referencia, estado: 'CERRADO', resultado: 'DESCARTADO', descripcion: null, contenidoEliminado: true, evidencias: [] });
    expect(r.body.respuestasCiudadano).toEqual({ heridos: null, atencionMedica: null });

    const d = await detalle(token, propio.referencia);
    expect(d.status).toBe(200);
    expect(d.body).toMatchObject({ referencia: propio.referencia, estado: 'CERRADO', descripcion: null, contenidoEliminado: true, categoria: { id: 'robo' } });
    expect((await mios(token)).body.elementos.map((e: { referencia: string }) => e.referencia)).toEqual([propio.referencia]);

    // El codigo correcto ya no sirve: la huella se elimino y la respuesta es la de un codigo incorrecto.
    const s = await seguimiento(invitado.referencia, invitado.codigo);
    const incorrecto = await seguimiento(invitado.referencia, 'AAAA-BBBB-CCCC-DDDD');
    expect(s.status).toBe(404);
    const sinId = (b: { error: Record<string, unknown> }) => ({ ...b.error, requestId: undefined });
    expect(sinId(s.body)).toEqual(sinId(incorrecto.body));
  });

  it('expediente eliminado: 404 uniforme para el operador y el autor, y fuera del historial y de la bandeja', async () => {
    const { token, propio, invitado, operador, cierre } = await escenario();
    const conservacion = conservacionDe(prisma, new LoggerSilencioso(), () => new Date(cierre.getTime() + 370 * DIA));
    await conservacion.pasada();
    expect(await prisma.incidente.count({ where: { id: { in: [propio.id, invitado.id] } } })).toBe(0);

    const inexistente = await resumen(operador, randomUUID());
    const r = await resumen(operador, propio.id);
    expect(r.status).toBe(404);
    expect({ ...r.body.error, requestId: undefined }).toEqual({ ...inexistente.body.error, requestId: undefined });
    expect((await request(app).get('/api/v1/operador/incidentes').set('Cookie', operador)).body.elementos).toEqual([]);

    expect((await detalle(token, propio.referencia)).status).toBe(404);
    expect((await mios(token)).body.elementos).toEqual([]);
    expect((await seguimiento(invitado.referencia, invitado.codigo)).status).toBe(404);
  });
});
