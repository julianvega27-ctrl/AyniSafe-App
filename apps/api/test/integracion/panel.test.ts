import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, PUNTO_DIS02, PUNTO_FUERA, registrarIncidente } from './fixtures-enrutamiento';

/**
 * P8 grupo C2 y C3: Inicio e Historial del panel por rol y ambito contra PostgreSQL. Cifras calculadas,
 * aislamiento entre sedes, valores internos ocultos y visibilidad de motivos.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador } = arnes;
const INC = '/api/v1/operador/incidentes';
const MOTIVO = 'Confirmado por llamada al lugar';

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
const post = (cookie: string, ruta: string, cuerpo?: unknown) => {
  const r = request(app).post(ruta).set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA);
  return cuerpo === undefined ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
};
const resumen = (cookie: string) => request(app).get('/api/v1/panel/resumen').set('Cookie', cookie);
const historial = (cookie: string, q = '') => request(app).get(`/api/v1/panel/historial${q}`).set('Cookie', cookie);

/** PNP en DIS-01 con dos operadores y Serenazgo en DIS-02; tres robos, uno en DIS-02 y uno sin distrito. */
async function escenario() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
  const otra = await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'], operadores: ['activo'] });
  const uno = await registrarIncidente(app, prisma);
  const dos = await registrarIncidente(app, prisma);
  const ajeno = await registrarIncidente(app, prisma, { punto: PUNTO_DIS02 });
  const pendiente = await registrarIncidente(app, prisma, { punto: PUNTO_FUERA });
  await enrutarTodo();
  const [a, b] = await Promise.all(pnp.operadores.map((o) => cookieInstitucional(app, o.correo)));
  expect((await post(a!, `${INC}/${uno.id}/asumir`)).status).toBe(201);
  expect((await post(a!, `${INC}/${uno.id}/transiciones`, { accion: 'iniciar_atencion', estadoEsperado: 'EN_REVISION' })).status).toBe(200);
  const cierre = { accion: 'cerrar', estadoEsperado: 'EN_ATENCION', resultado: 'ATENDIDO', motivo: MOTIVO, resumenCiudadano: 'La PNP acudió y atendió el caso.' };
  expect((await post(a!, `${INC}/${uno.id}/transiciones`, cierre)).status).toBe(200);
  expect((await post(b!, `${INC}/${dos.id}/asumir`)).status).toBe(201);
  return { pnp, otra, uno, dos, ajeno, pendiente, a: a!, b: b! };
}

describe('Inicio (C2)', () => {
  it('operador: cifras de su sede, recientes con categoria y sin incidentes ajenos', async () => {
    const { a, b, ajeno } = await escenario();
    const r = await resumen(a);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      rol: 'operador',
      sinTomar: 0,
      mios: 0,
      porEstado: { REGISTRADO: 0, EN_REVISION: 1, EN_ATENCION: 0 },
      cerrados7d: { ATENDIDO: 1, DESCARTADO: 0 },
    });
    expect(r.body.recientes).toHaveLength(2);
    expect(r.body.recientes[0]).toMatchObject({ categoria: 'Robo', prioridad: 'ALTA' });
    expect(Object.keys(r.body.recientes[0]).sort()).toEqual(['categoria', 'estado', 'id', 'prioridad', 'referencia', 'registradoEn']);
    expect(JSON.stringify(r.body)).not.toContain(ajeno.referencia);
    expect(JSON.stringify(r.body)).not.toContain('arrebataron');
    expect((await resumen(b)).body).toMatchObject({ mios: 1 });
  });

  it('administrador: designaciones, reasignaciones, sedes, operadores, conteos y promedio hasta la asignacion', async () => {
    const { pnp } = await escenario();
    // Suspender a un operador con un caso activo deja una reasignacion pendiente.
    await prisma.usuario.update({ where: { id: pnp.operadores[1]!.id }, data: { estado: 'suspendido' } });
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const r = await resumen(await cookieInstitucional(app, admin.correo));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      rol: 'administrador',
      designacionesPendientes: 1,
      reasignacionesPendientes: 1,
      sedesOperativas: 2,
      operadoresActivos: 2,
      // El de DIS-02 se asigno solo (operador unico) y paso a revision; el sin distrito sigue registrado.
      porEstado: { REGISTRADO: 1, EN_REVISION: 2, EN_ATENCION: 0 },
      cerrados7d: { ATENDIDO: 1, DESCARTADO: 0 },
    });
    expect(typeof r.body.minutosHastaAsignacion).toBe('number');
  });

  it('sin asignaciones el promedio es null; ciudadano y anonimo no acceden', async () => {
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    expect((await resumen(await cookieInstitucional(app, admin.correo))).body.minutosHastaAsignacion).toBeNull();
    expect((await request(app).get('/api/v1/panel/resumen')).status).toBe(401);
    expect((await request(app).get('/api/v1/panel/resumen').set('Authorization', 'Bearer x')).status).toBe(401);
  });
});

describe('Historial (C3)', () => {
  it('operador: solo casos de su sede, valores internos ocultos y motivos de su institucion', async () => {
    const { a, ajeno, otra, uno } = await escenario();
    const r = await historial(a);
    expect(r.status).toBe(200);
    expect(r.body.alcance).toBe('INCIDENTES');
    const refs = new Set(r.body.datos.map((h: { referencia: string }) => h.referencia));
    expect(refs.has(uno.referencia)).toBe(true);
    expect(refs.has(ajeno.referencia)).toBe(false);
    const asumir = r.body.datos.find((h: { accion: string }) => h.accion === 'asumir');
    expect(asumir).toMatchObject({ valorAnterior: null, valorNuevo: null, actorTipo: 'operador' });
    expect(asumir.actorNombre).toBe('Cuenta de prueba');
    const cierre = r.body.datos.find((h: { valorNuevo: string | null }) => h.valorNuevo === 'CERRADO:ATENDIDO');
    expect(cierre.motivo).toBe(MOTIVO);
    // El operador de la otra sede no ve ninguna entrada de estos casos.
    const deOtra = await historial(await cookieInstitucional(app, otra.operadores[0]!.correo));
    expect(deOtra.body.datos.every((h: { referencia: string }) => h.referencia === ajeno.referencia)).toBe(true);
  });

  it('administrador: toda el area, sin motivos de operadores; filtros, cursor y 422', async () => {
    const { ajeno } = await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const c = await cookieInstitucional(app, admin.correo);
    const todo = await historial(c);
    expect(todo.status).toBe(200);
    expect(todo.body.datos.length).toBeGreaterThan(0);
    expect(todo.body.datos.every((h: { motivo: string | null; incidenteId: string | null }) => h.motivo === null && h.incidenteId === null)).toBe(true);
    const asumir = await historial(c, '?accion=asumir');
    expect(asumir.body.datos.every((h: { accion: string }) => h.accion === 'asumir')).toBe(true);
    const dis02 = (await historial(c, '?distritoId=DIS-02')).body.datos;
    expect(dis02.length).toBeGreaterThan(0);
    expect(dis02.every((h: { referencia: string }) => h.referencia === ajeno.referencia)).toBe(true);

    const desde = new Date(Date.now() - 40 * 24 * 3600_000).toISOString();
    expect((await historial(c, `?desde=${desde}`)).status).toBe(422);
    expect((await historial(c, '?accion=borrar')).body.error.campos).toEqual(['accion']);
    expect((await historial(c, '?cursor=malo')).status).toBe(422);
    expect((await historial(c, '?otro=1')).status).toBe(422);
  });

  it('pagina por cursor sin repetir entradas', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
    const incs = [];
    for (let i = 0; i < 14; i++) incs.push(await registrarIncidente(app, prisma));
    await enrutarTodo();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    for (const inc of incs) await post(op, `${INC}/${inc.id}/asumir`);
    const primera = await historial(op);
    expect(primera.body.datos).toHaveLength(25);
    expect(primera.body.siguiente).toEqual(expect.any(String));
    const segunda = await historial(op, `?cursor=${encodeURIComponent(primera.body.siguiente)}`);
    expect(segunda.body.datos).toHaveLength(3);
    expect(segunda.body.siguiente).toBeNull();
    const ids = [...primera.body.datos, ...segunda.body.datos].map((h: { id: string }) => h.id);
    expect(new Set(ids).size).toBe(28);
  });
});
