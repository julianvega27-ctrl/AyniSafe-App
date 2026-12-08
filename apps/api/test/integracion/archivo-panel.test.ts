import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, registrarIncidente } from './fixtures-enrutamiento';
import { mesLima } from '../../src/modules/consultas/aplicacion/archivo-panel.port';

/**
 * Archivo del panel tras el informe mensual (cambio panel-admin-reportes-periodo, tarea 6.1, spec
 * `consultas/archivo-panel`): regla derivada sobre PostgreSQL. Los informes y restituciones se insertan
 * directamente; su generacion y su alta por HTTP se prueban en sus propias tareas.
 */
const { app, prisma, procesador } = crearArnes({ enrutar: true });
const INC = '/api/v1/operador/incidentes';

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
const get = (cookie: string, ruta: string) => request(app).get(ruta).set('Cookie', cookie);
const ids = (r: { body: { elementos: { id: string }[] } }) => r.body.elementos.map((e) => e.id);

/** Cierra en la base, una hora antes de ahora: el mes de cierre es el mes en curso de Lima. */
async function cerrar(id: string, cerradoEn = new Date(Date.now() - 3_600_000)): Promise<void> {
  await prisma.incidente.update({ where: { id }, data: { estado: 'CERRADO', resultado: 'ATENDIDO', resumenCiudadano: 'La PNP acudió y atendió el caso.', cerradoEn } });
}
async function informe(sedeId: string, periodo = mesLima(new Date())): Promise<void> {
  await prisma.informeSede.create({
    data: { sedeId, periodo: new Date(`${periodo}T00:00:00.000Z`), incidentes: 1, bytes: Buffer.from('%PDF-'), sha256: 'a'.repeat(64), tamano: 5 },
  });
}
async function restituir(incidenteId: string, sedeId: string, vigenteHasta: Date): Promise<void> {
  const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
  await prisma.restitucionPanel.create({ data: { incidenteId, sedeId, motivo: 'Revisión pedida por la sede', actorUsuarioId: admin.id, vigenteHasta } });
}

async function escenario() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
  const cerrado = await registrarIncidente(app, prisma);
  const abierto = await registrarIncidente(app, prisma);
  await enrutarTodo();
  await cerrar(cerrado.id);
  return { pnp, cerrado, abierto, op: await cookieInstitucional(app, pnp.operadores[0]!.correo) };
}

describe('archivo tras el informe mensual', () => {
  it('sin informe del mes, el cerrado sigue visible en la bandeja y su resumen', async () => {
    const { op, cerrado } = await escenario();
    expect(ids(await get(op, INC))).toContain(cerrado.id);
    expect((await get(op, `${INC}/${cerrado.id}`)).status).toBe(200);
  });

  it('con el informe, sale de la bandeja, los recientes y el mapa; los conteos de 7 dias lo siguen contando', async () => {
    const { op, pnp, cerrado, abierto } = await escenario();
    await informe(pnp.id);
    const b = await get(op, INC);
    expect(ids(b)).toEqual([abierto.id]);
    const inicio = await get(op, '/api/v1/panel/resumen');
    expect(inicio.body.recientes.map((r: { id: string }) => r.id)).toEqual([abierto.id]);
    expect(inicio.body.cerrados7d).toMatchObject({ ATENDIDO: 1 });
    const mapa = await get(op, '/api/v1/operador/mapa');
    expect(mapa.status).toBe(200);
    expect(ids(mapa)).not.toContain(cerrado.id);
  });

  it('resumen, contacto, fotos y evaluacion de un archivado: 404 INCIDENTE_ARCHIVADO', async () => {
    const { op, pnp, cerrado } = await escenario();
    await informe(pnp.id);
    for (const ruta of [`${INC}/${cerrado.id}`, `${INC}/${cerrado.id}/contacto`, `${INC}/${cerrado.id}/evaluacion`,
      `${INC}/${cerrado.id}/evidencias/00000000-0000-4000-8000-000000000000/contenido`]) {
      const r = await get(op, ruta);
      expect([ruta, r.status, r.body.error?.code]).toEqual([ruta, 404, 'INCIDENTE_ARCHIVADO']);
    }
  });

  it('un informe de otro mes no archiva el cierre de este mes', async () => {
    const { op, pnp, cerrado } = await escenario();
    await informe(pnp.id, '2025-01-01');
    expect(ids(await get(op, INC))).toContain(cerrado.id);
  });

  it('con dos sedes, se archiva solo para la que ya tiene su informe', async () => {
    const samu = await crearSedeDePrueba(prisma, { institucion: 'samu', categorias: ['accidente-transito'] });
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['accidente-transito'] });
    const inc = await registrarIncidente(app, prisma, { categoriaId: 'accidente-transito', descripcion: 'Choque de dos autos en la avenida', heridos: 'si' });
    await enrutarTodo();
    await cerrar(inc.id);
    await informe(pnp.id);
    const opPnp = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    const opSamu = await cookieInstitucional(app, samu.operadores[0]!.correo);
    expect(ids(await get(opPnp, INC))).not.toContain(inc.id);
    expect(ids(await get(opSamu, INC))).toContain(inc.id);
    expect((await get(opSamu, `${INC}/${inc.id}`)).status).toBe(200);
  });

  it('restitucion vigente: vuelve a la bandeja con «Restituido hasta»; vencida o retirada: archivado', async () => {
    const { op, pnp, cerrado } = await escenario();
    await informe(pnp.id);
    const hasta = new Date(Date.now() + 30 * 86_400_000);
    await restituir(cerrado.id, pnp.id, hasta);
    const fila = (await get(op, INC)).body.elementos.find((e: { id: string }) => e.id === cerrado.id);
    expect(fila).toMatchObject({ restituidoHasta: hasta.toISOString() });
    expect((await get(op, `${INC}/${cerrado.id}`)).status).toBe(200);

    // Vencida: se creo hace 31 dias.
    await prisma.restitucionPanel.updateMany({ data: { creadaEn: new Date(Date.now() - 31 * 86_400_000), vigenteHasta: new Date(Date.now() - 86_400_000) } });
    expect(ids(await get(op, INC))).not.toContain(cerrado.id);
    await prisma.restitucionPanel.updateMany({
      data: { vigenteHasta: hasta, retiradaEn: new Date(), motivoRetiro: 'Ya se revisó el caso', retiradaPor: (await prisma.restitucionPanel.findFirstOrThrow()).actorUsuarioId },
    });
    expect(ids(await get(op, INC))).not.toContain(cerrado.id);
  });

  it('el cursor recorre la bandeja sin repetir ni omitir lo visible cuando hay archivados', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    const todos: string[] = [];
    for (let i = 0; i < 53; i++) todos.push((await registrarIncidente(app, prisma)).id);
    await enrutarTodo();
    const archivados = [todos[0]!, todos[25]!, todos[51]!];
    for (const id of archivados) await cerrar(id);
    await informe(pnp.id);
    const vistos: string[] = [];
    let cursor: string | null = null;
    do {
      const r = await get(op, cursor ? `${INC}?cursor=${cursor}` : INC);
      vistos.push(...ids(r));
      cursor = r.body.siguiente;
    } while (cursor);
    const esperado = (await prisma.enrutamientoIncidente.findMany({ orderBy: [{ registradoEn: 'asc' }, { incidenteId: 'asc' }] }))
      .map((e) => e.incidenteId)
      .filter((id) => !archivados.includes(id));
    expect(vistos).toEqual(esperado);
  });

  it('el seguimiento ciudadano no cambia con el archivo', async () => {
    const { pnp, cerrado } = await escenario();
    const consultar = () => request(app).post('/api/v1/publico/seguimiento').set('Content-Type', 'application/json')
      .send(JSON.stringify({ referencia: cerrado.referencia, codigo: cerrado.codigo }));
    const antes = await consultar();
    await informe(pnp.id);
    const despues = await consultar();
    expect(despues.status).toBe(antes.status);
    expect(despues.body).toEqual(antes.body);
  });
});

describe('restitucion por el administrador (tarea 6.2)', () => {
  const RES = (id: string) => `/api/v1/panel/admin/incidentes/${id}/restituciones`;
  const post = (cookie: string, ruta: string, cuerpo: unknown, origen = true) => {
    const r = request(app).post(ruta).set('Cookie', cookie).set('Content-Type', 'application/json');
    return (origen ? r.set('Origin', ORIGEN_WEB_PRUEBA) : r).send(JSON.stringify(cuerpo));
  };
  const MOTIVO = 'La sede pidió revisar el cierre del caso';

  async function archivado() {
    const e = await escenario();
    await informe(e.pnp.id);
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    return { ...e, adm: await cookieInstitucional(app, admin.correo) };
  }

  it('alta: 201 por 30 dias, vuelve a la bandeja, queda en el historial y no cambia el incidente', async () => {
    const { op, pnp, cerrado, adm } = await archivado();
    const antes = Date.now();
    const r = await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ id: expect.any(String), incidenteId: cerrado.id, sedeId: pnp.id });
    const fin = new Date(r.body.vigenteHasta).getTime();
    expect(fin - antes).toBeGreaterThanOrEqual(30 * 86_400_000);
    expect(fin - antes).toBeLessThan(30 * 86_400_000 + 60_000);
    const fila = (await get(op, INC)).body.elementos.find((x: { id: string }) => x.id === cerrado.id);
    expect(fila).toMatchObject({ restituidoHasta: r.body.vigenteHasta, estado: 'CERRADO' });
    // La lista del administrador expone la restitucion vigente para poder retirarla.
    const lista = (await get(adm, '/api/v1/panel/admin/incidentes')).body.elementos.find((x: { id: string }) => x.id === cerrado.id);
    expect(lista.sedes.find((s: { id: string }) => s.id === pnp.id)).toMatchObject({ archivado: false, restituidoHasta: r.body.vigenteHasta, restitucionId: r.body.id });
    const h =await prisma.historialIncidente.findMany({ where: { incidenteId: cerrado.id, accion: 'restituir' } });
    expect(h).toEqual([expect.objectContaining({ actorTipo: 'administrador', institucion: 'pnp', motivo: MOTIVO, valorNuevo: r.body.vigenteHasta })]);
    expect((await prisma.incidente.findUniqueOrThrow({ where: { id: cerrado.id } })).estado).toBe('CERRADO');
  });

  it('el administrador no obtiene permisos de atencion sobre el restituido', async () => {
    const { pnp, cerrado, adm } = await archivado();
    expect((await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO })).status).toBe(201);
    const asumir = await request(app).post(`${INC}/${cerrado.id}/asumir`).set('Cookie', adm).set('Origin', ORIGEN_WEB_PRUEBA);
    expect(asumir.status).toBe(403);
    expect((await get(adm, `${INC}/${cerrado.id}`)).status).toBe(403);
  });

  it('errores: 422 sede no participante o motivo invalido, 409 no archivado o ya vigente, 404 inexistente', async () => {
    const { pnp, cerrado, abierto, adm } = await archivado();
    const otra = await crearSedeDePrueba(prisma, { institucion: 'bomberos', categorias: ['incendio'] });
    const noPart = await post(adm, RES(cerrado.id), { sedeId: otra.id, motivo: MOTIVO });
    expect([noPart.status, noPart.body.error.code]).toEqual([422, 'SEDE_NO_PARTICIPANTE']);
    const corto = await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: 'corto' });
    expect([corto.status, corto.body.error.campos]).toEqual([422, ['motivo']]);
    const noArch = await post(adm, RES(abierto.id), { sedeId: pnp.id, motivo: MOTIVO });
    expect([noArch.status, noArch.body.error.code]).toEqual([409, 'INCIDENTE_NO_ARCHIVADO']);
    expect((await post(adm, RES('00000000-0000-4000-8000-000000000000'), { sedeId: pnp.id, motivo: MOTIVO })).status).toBe(404);
    expect((await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO })).status).toBe(201);
    const doble = await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO });
    expect([doble.status, doble.body.error.code]).toEqual([409, 'RESTITUCION_VIGENTE']);
    expect(await prisma.restitucionPanel.count()).toBe(1);
  });

  it('acceso: operador 403, sin sesion 401 y sin origen web 403', async () => {
    const { op, pnp, cerrado, adm } = await archivado();
    expect((await post(op, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO })).status).toBe(403);
    expect((await request(app).post(RES(cerrado.id)).set('Origin', ORIGEN_WEB_PRUEBA).send({})).status).toBe(401);
    const sinOrigen = await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO }, false);
    expect([sinOrigen.status, sinOrigen.body.error.code]).toEqual([403, 'FORBIDDEN_ORIGIN']);
    expect(await prisma.restitucionPanel.count()).toBe(0);
  });

  it('vencimiento (fechas movidas 31 dias atras) y retiro anticipado con motivo e historial', async () => {
    const { op, pnp, cerrado, adm } = await archivado();
    const alta = await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO });
    const retiro = `${RES(cerrado.id)}/${alta.body.id}/retiro`;
    const r = await post(adm, retiro, { motivo: 'Ya se revisó el cierre' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: alta.body.id, sedeId: pnp.id, retiradaEn: expect.any(String) });
    expect(ids(await get(op, INC))).not.toContain(cerrado.id);
    expect(await prisma.historialIncidente.count({ where: { incidenteId: cerrado.id, accion: 'retirar_restitucion' } })).toBe(1);
    const otraVez = await post(adm, retiro, { motivo: 'Ya se revisó el cierre' });
    expect([otraVez.status, otraVez.body.error.code]).toEqual([404, 'RESTITUCION_INEXISTENTE']);

    // Una nueva restitucion vence a los 30 dias: se simula moviendo sus fechas al pasado.
    const nueva = await post(adm, RES(cerrado.id), { sedeId: pnp.id, motivo: MOTIVO });
    expect(nueva.status).toBe(201);
    expect(ids(await get(op, INC))).toContain(cerrado.id);
    await prisma.restitucionPanel.update({
      where: { id: nueva.body.id },
      data: { creadaEn: new Date(Date.now() - 31 * 86_400_000), vigenteHasta: new Date(Date.now() - 86_400_000) },
    });
    expect(ids(await get(op, INC))).not.toContain(cerrado.id);
    expect((await post(adm, `${RES(cerrado.id)}/${nueva.body.id}/retiro`, { motivo: 'Ya se revisó el cierre' })).status).toBe(404);
  });
});
