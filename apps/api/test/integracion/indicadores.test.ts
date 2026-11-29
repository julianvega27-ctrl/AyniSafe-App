import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, PUNTO_DIS02, PUNTO_FUERA, registrarIncidente } from './fixtures-enrutamiento';

/**
 * Cambio 9 (`consolidacion-indicadores`): indicadores por rol y ambito contra PostgreSQL. Aislamiento de
 * sedes, duplicado vinculado no contado, dia y franja en hora de Lima, sin distrito resuelto, cerrados
 * separados, tiempo hasta la asignacion y umbral de cinco.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador } = arnes;
const INC = '/api/v1/operador/incidentes';
const DIA_MS = 24 * 3600_000;

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function enrutarTodo(): Promise<void> {
  await procesador.esperarReposo();
  for (let i = 0; i < 5 && (await procesador.procesarPendientes()) > 0; i++);
}
const indicadores = (cookie: string, q = '') => request(app).get(`/api/v1/panel/indicadores${q}`).set('Cookie', cookie);

/** Un instante a las 03:30 UTC de hace `dias` dias: en Lima es el dia anterior, a las 22:30. */
function a0330Utc(dias: number): Date {
  const d = new Date(Date.now() - dias * DIA_MS);
  d.setUTCHours(3, 30, 0, 0);
  return d;
}

/**
 * PNP en DIS-01 con dos operadores (toma manual) y PNP en DIS-02 con uno (asignacion automatica).
 * DIS-01: 0–4 recientes a las 03:30 UTC y asumidos; 5 hace 20 dias; 6 hace 100 dias; 7 duplicado de 0.
 * Ademas, dos en DIS-02 y uno sin distrito.
 */
async function escenario() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
  const otra = await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'], operadores: ['activo'] });
  const dis01 = [];
  for (let i = 0; i < 8; i++) dis01.push(await registrarIncidente(app, prisma));
  for (let i = 0; i < 2; i++) await registrarIncidente(app, prisma, { punto: PUNTO_DIS02 });
  await registrarIncidente(app, prisma, { punto: PUNTO_FUERA });
  await enrutarTodo();

  const reciente = a0330Utc(2);
  for (const inc of dis01.slice(0, 5)) await prisma.incidente.update({ where: { id: inc.id }, data: { registradoEn: reciente } });
  await prisma.incidente.update({ where: { id: dis01[5]!.id }, data: { registradoEn: new Date(Date.now() - 20 * DIA_MS) } });
  await prisma.incidente.update({ where: { id: dis01[6]!.id }, data: { registradoEn: new Date(Date.now() - 100 * DIA_MS) } });
  await prisma.incidente.update({ where: { id: dis01[7]!.id }, data: { principalId: dis01[0]!.id } });

  const a = await cookieInstitucional(app, pnp.operadores[0]!.correo);
  for (const inc of dis01.slice(0, 5)) {
    const r = await request(app).post(`${INC}/${inc.id}/asumir`).set('Cookie', a).set('Origin', ORIGEN_WEB_PRUEBA);
    expect(r.status).toBe(201);
  }
  // Cierres directos en BD: lo que se prueba es la lectura agregada, no el flujo de cierre.
  for (const inc of dis01.slice(0, 5)) {
    await prisma.incidente.update({ where: { id: inc.id }, data: { estado: 'CERRADO', resultado: 'ATENDIDO', resumenCiudadano: 'Caso atendido.', cerradoEn: new Date() } });
  }
  await prisma.incidente.update({ where: { id: dis01[5]!.id }, data: { estado: 'CERRADO', resultado: 'DESCARTADO', resumenCiudadano: 'Caso descartado.', cerradoEn: new Date() } });
  return { a, otra, reciente };
}

describe('Indicadores', () => {
  it('operador, 7 dias: solo su sede, sin duplicado, dia y franja en hora de Lima', async () => {
    const { a, reciente } = await escenario();
    const r = await indicadores(a, '?periodo=7');
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const diaLima = String(((new Date(reciente.getTime() - 5 * 3600_000).getUTCDay() + 6) % 7) + 1);
    expect(r.body).toMatchObject({
      rol: 'operador',
      ambito: 'sede',
      periodo: { dias: 7 },
      total: { valor: 5 },
      cerrados: { ATENDIDO: { valor: 5 }, DESCARTADO: { valor: 0 } },
      porDistrito: [{ id: 'DIS-01', valor: 5 }],
      porCategoria: [{ id: 'robo', nombre: 'Robo', valor: 5 }],
      porDiaSemana: [{ id: diaLima, valor: 5 }],
      porFranja: [{ id: '3', nombre: '18:00–24:00', valor: 5 }],
    });
    // Registrados hace dos dias y asumidos ahora: unos 2 dias en minutos.
    expect(r.body.minutosHastaAsignacion).toBeGreaterThan(1.5 * 24 * 60);
    expect(JSON.stringify(r.body)).not.toMatch(/referencia|arrebataron|987654321|latitud/);
  });

  it('operador, 30 y 90 dias: suma el de hace 20 dias, nunca el de hace 100; descartado separado y oculto', async () => {
    const { a } = await escenario();
    const r30 = (await indicadores(a, '?periodo=30')).body;
    expect(r30).toMatchObject({ periodo: { dias: 30 }, total: { valor: 6 }, cerrados: { ATENDIDO: { valor: 5 }, DESCARTADO: { oculto: true } } });
    const r90 = (await indicadores(a)).body;
    expect(r90.periodo.dias).toBe(30);
    expect((await indicadores(a, '?periodo=90')).body.total).toEqual({ valor: 6 });
  });

  it('la otra sede no ve los incidentes ajenos y sus grupos pequenos se ocultan', async () => {
    const { otra } = await escenario();
    const r = (await indicadores(await cookieInstitucional(app, otra.operadores[0]!.correo), '?periodo=90')).body;
    expect(r.total).toEqual({ oculto: true });
    expect(r.porDistrito).toEqual([{ id: 'DIS-02', nombre: expect.any(String), oculto: true }]);
    expect(r.minutosHastaAsignacion).toBeNull();
  });

  it('administrador: toda el area, sin distrito resuelto al final y grupos pequenos ocultos', async () => {
    await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const r = (await indicadores(await cookieInstitucional(app, admin.correo), '?periodo=30')).body;
    expect(r).toMatchObject({ rol: 'administrador', ambito: 'area', total: { valor: 9 } });
    expect(r.porDistrito).toEqual([
      { id: 'DIS-01', nombre: expect.any(String), valor: 6 },
      { id: 'DIS-02', nombre: expect.any(String), oculto: true },
      { id: 'sin-distrito', nombre: 'Sin distrito resuelto', oculto: true },
    ]);
    // 5 asumidos en DIS-01 y 2 asignados automaticamente en DIS-02.
    expect(typeof r.minutosHastaAsignacion).toBe('number');
  });

  it('sin incidentes: ceros calculados; 422, 401 y 403 SIN_AMBITO', async () => {
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const c = await cookieInstitucional(app, admin.correo);
    expect((await indicadores(c)).body).toMatchObject({ total: { valor: 0 }, porDistrito: [], minutosHastaAsignacion: null });
    const invalido = await indicadores(c, '?periodo=15');
    expect(invalido.status).toBe(422);
    expect(invalido.body.error).toMatchObject({ code: 'VALIDATION_ERROR', campos: ['periodo'] });
    expect((await request(app).get('/api/v1/panel/indicadores')).status).toBe(401);
    const sinSede = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    const r = await indicadores(await cookieInstitucional(app, sinSede.correo));
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('SIN_AMBITO');
  });
});
