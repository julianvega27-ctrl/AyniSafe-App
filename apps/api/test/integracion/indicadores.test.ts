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

  it('administrador: toda el area, sin distrito resuelto al final y cifras completas (sin umbral)', async () => {
    await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const r = (await indicadores(await cookieInstitucional(app, admin.correo), '?periodo=30')).body;
    expect(r).toMatchObject({ rol: 'administrador', ambito: 'area', total: { valor: 9 } });
    expect(r.porDistrito).toEqual([
      { id: 'DIS-01', nombre: expect.any(String), valor: 6 },
      { id: 'DIS-02', nombre: expect.any(String), valor: 2 },
      { id: 'sin-distrito', nombre: 'Sin distrito resuelto', valor: 1 },
    ]);
    expect(r.cerrados).toEqual({ ATENDIDO: { valor: 5 }, DESCARTADO: { valor: 1 } });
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

  it('administrador: filtros por resultado, institucion y sede, aplicados en la base de datos', async () => {
    const { otra } = await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const c = await cookieInstitucional(app, admin.correo);
    const atendidos = (await indicadores(c, '?periodo=30&resultado=ATENDIDO')).body;
    expect(atendidos).toMatchObject({ total: { valor: 5 }, cerrados: { ATENDIDO: { valor: 5 }, DESCARTADO: { valor: 0 } }, filtros: { resultado: 'ATENDIDO' } });
    expect((await indicadores(c, `?periodo=30&sedeId=${otra.id}`)).body.total).toEqual({ valor: 2 });
    const pnp = (await indicadores(c, '?periodo=30&institucion=pnp')).body;
    expect(pnp.total).toEqual({ valor: 8 });
    expect(pnp.porInstitucion).toEqual([{ id: 'pnp', nombre: 'PNP', valor: 8 }]);
    expect(pnp.porSede.map((g: { valor: number }) => g.valor).sort()).toEqual([2, 6]);
    expect((await indicadores(c, '?periodo=30&estado=REGISTRADO&distritoId=DIS-01')).body.total).toEqual({ valor: 0 });
  });

  it('metricas nuevas: duplicados, tiempo hasta el cierre, serie y abiertos de mas de 90 dias en un rango libre', async () => {
    await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const c = await cookieInstitucional(app, admin.correo);
    const r30 = (await indicadores(c, '?periodo=30')).body;
    expect(r30.duplicados).toEqual({ valor: 1 });
    expect(r30.abiertosMas90).toEqual({ valor: 0 });
    expect(r30.minutosHastaCierre.promedio).toBeGreaterThan(0);
    expect(r30.minutosHastaCierre.mediana).toBeGreaterThan(0);
    expect(r30.serie.unidad).toBe('dia');
    // Dashboard del administrador (07/12/2026): en revision del periodo y comparacion con el periodo anterior.
    expect(r30.enRevision).toEqual({ valor: expect.any(Number) });
    expect(r30.comparacion.total).toEqual({ anterior: expect.any(Number), porcentaje: r30.comparacion.total.anterior === 0 ? null : expect.any(Number) });
    expect(Date.parse(r30.comparacion.periodoAnterior.hasta)).toBe(Date.parse(r30.periodo.desde) - 1);
    const suma = r30.serie.grupos.reduce((t: number, g: { valor: number }) => t + g.valor, 0);
    expect(suma).toBe(9);
    const fecha = (dias: number) => new Date(Date.now() - 5 * 3600_000 - dias * DIA_MS).toISOString().slice(0, 10);
    const rango = await indicadores(c, `?desde=${fecha(120)}&hasta=${fecha(0)}`);
    expect(rango.status).toBe(200);
    expect(rango.body).toMatchObject({ total: { valor: 10 }, abiertosMas90: { valor: 1 }, periodo: { dias: null }, serie: { unidad: 'semana' } });
    expect((await indicadores(c, `?desde=${fecha(400)}&hasta=${fecha(0)}`)).status).toBe(422);
  });

  it('operador: 403 al filtrar por institucion y el umbral se mantiene en sus cifras', async () => {
    const { otra } = await escenario();
    const c = await cookieInstitucional(app, otra.operadores[0]!.correo);
    const r = await indicadores(c, '?institucion=pnp');
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('FILTRO_NO_PERMITIDO');
    const propio = (await indicadores(c, '?periodo=30&resultado=ATENDIDO')).body;
    expect(propio.total).toEqual({ valor: 0 });
    expect(propio).not.toHaveProperty('porSede');
  });

  it('exportacion a PDF: solo el administrador, con los filtros de la consulta y auditada', async () => {
    const { a } = await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const c = await cookieInstitucional(app, admin.correo);
    const pdf = await request(app).get('/api/v1/panel/indicadores/pdf?periodo=30&resultado=ATENDIDO').set('Cookie', c)
      .buffer(true).parse((res, cb) => { const partes: Buffer[] = []; res.on('data', (d: Buffer) => partes.push(d)); res.on('end', () => cb(null, Buffer.concat(partes))); });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['cache-control']).toBe('no-store');
    expect(pdf.headers['content-disposition']).toMatch(/^attachment; filename="indicadores-\d{4}-\d{2}-\d{2}-a-\d{4}-\d{2}-\d{2}\.pdf"$/);
    expect((pdf.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const auditoria = await prisma.auditoriaInforme.findMany();
    expect(auditoria).toEqual([expect.objectContaining({ accion: 'exportar_indicadores', sedeId: null, actorTipo: 'administrador', actorUsuarioId: admin.id })]);
    const operador = await request(app).get('/api/v1/panel/indicadores/pdf').set('Cookie', a);
    expect(operador.status).toBe(403);
    expect((await request(app).get('/api/v1/panel/indicadores/pdf?periodo=15').set('Cookie', c)).status).toBe(422);
    expect(await prisma.auditoriaInforme.count()).toBe(1);
  });
});
