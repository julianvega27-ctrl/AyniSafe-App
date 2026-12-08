import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, registrarIncidente } from './fixtures-enrutamiento';
import { mesesCerrados } from '../../src/modules/consultas/dominio/informe-sede';
import { participanteConservacionConsultas, purgaInformesConsultas } from '../../src/modules/consultas';
import { PrismaInformesAdapter } from '../../src/modules/consultas/infraestructura/prisma-informes.adapter';

/**
 * Informes de sede contra PostgreSQL (tareas 5.2 a 5.4, spec `consultas/informes-sede`). Los incidentes se
 * llevan al mes anterior moviendo sus fechas en la base: la pasada usa el reloj del sistema.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador, logger } = arnes;
const informes = arnes.informes!;
const MES_ANTERIOR = mesesCerrados(new Date(), 1)[0]!;
// Dia 10 del mes anterior, 12:00 en Lima.
const EN_MES_ANTERIOR = new Date(`${MES_ANTERIOR.slice(0, 8)}10T17:00:00.000Z`);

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

/** Lleva el incidente al mes anterior y, si se indica, lo cierra ese mes. */
async function alMesAnterior(id: string, cerrar: 'ATENDIDO' | 'DESCARTADO' | null): Promise<void> {
  await prisma.$executeRaw`UPDATE incidentes SET registrado_en = ${EN_MES_ANTERIOR} WHERE id = ${id}::uuid`;
  await prisma.$executeRaw`UPDATE enrutamientos_incidente SET registrado_en = ${EN_MES_ANTERIOR} WHERE incidente_id = ${id}::uuid`;
  if (cerrar) {
    await prisma.incidente.update({
      where: { id },
      data: { estado: 'CERRADO', resultado: cerrar, resumenCiudadano: 'La PNP acudió y atendió el caso.', cerradoEn: new Date(EN_MES_ANTERIOR.getTime() + 3_600_000) },
    });
  }
}

async function escenario() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
  const sinCasos = await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'] });
  const inc = await registrarIncidente(app, prisma);
  await enrutarTodo();
  await alMesAnterior(inc.id, 'ATENDIDO');
  return { pnp, sinCasos, inc, op: await cookieInstitucional(app, pnp.operadores[0]!.correo) };
}

describe('pasada de informes mensuales (5.2)', () => {
  it('arranque tardio: genera el informe del mes terminado con el instante real; la sede sin incidentes no tiene informe', async () => {
    const { pnp, sinCasos } = await escenario();
    const antes = Date.now();
    expect(await informes.pasada()).toMatchObject({ generados: 1, fallidos: 0 });
    const guardados = await prisma.informeSede.findMany();
    expect(guardados).toHaveLength(1);
    expect(guardados[0]).toMatchObject({ sedeId: pnp.id, incidentes: 1, origen: 'automatico' });
    expect(guardados[0]!.periodo.toISOString().slice(0, 10)).toBe(MES_ANTERIOR);
    expect(guardados[0]!.generadoEn.getTime()).toBeGreaterThanOrEqual(antes - 1000);
    expect(Buffer.from(guardados[0]!.bytes).subarray(0, 5).toString()).toBe('%PDF-');
    expect(guardados.some((g) => g.sedeId === sinCasos.id)).toBe(false);
    expect(await prisma.auditoriaInforme.findMany()).toEqual([
      expect.objectContaining({ accion: 'generar_mensual', sedeId: pnp.id, actorTipo: 'sistema', actorUsuarioId: null }),
    ]);
    // Una segunda pasada no repite.
    expect(await informes.pasada()).toMatchObject({ generados: 0 });
  });

  it('dos pasadas concurrentes dejan un solo informe', async () => {
    await escenario();
    const [a, b] = await Promise.all([informes.pasada(), informes.pasada()]);
    expect(a.generados + b.generados).toBe(1);
    expect(await prisma.informeSede.count()).toBe(1);
    expect(await prisma.auditoriaInforme.count({ where: { accion: 'generar_mensual' } })).toBe(1);
  });

  it('un fallo se registra sin datos personales y se reintenta en la pasada siguiente', async () => {
    const { inc } = await escenario();
    const original = arnes.reportes.lectura!.informantes.bind(arnes.reportes.lectura);
    arnes.reportes.lectura!.informantes = async () => {
      throw new Error(`fallo con ${inc.referencia} 987654321`);
    };
    try {
      expect(await informes.pasada()).toMatchObject({ generados: 0, fallidos: 1 });
    } finally {
      arnes.reportes.lectura!.informantes = original;
    }
    const log = logger.texto();
    expect(log).toContain('informe_sede');
    expect(log).not.toContain('987654321');
    expect(log).not.toContain(inc.referencia);
    expect(await informes.pasada()).toMatchObject({ generados: 1 });
  });

  it('con el informe generado, el cerrado sale de la bandeja de la sede', async () => {
    const { op, inc } = await escenario();
    const ids = async () => (await request(app).get('/api/v1/operador/incidentes').set('Cookie', op)).body.elementos.map((e: { id: string }) => e.id);
    expect(await ids()).toContain(inc.id);
    await informes.pasada();
    expect(await ids()).not.toContain(inc.id);
  });
});

describe('lista y descarga (5.3)', () => {
  it('operador: solo los de su sede, otra sede es 404; descarga no-store y auditada', async () => {
    const { pnp, op } = await escenario();
    const otra = await crearSedeDePrueba(prisma, { institucion: 'serenazgo', categorias: ['robo'] });
    await informes.pasada();
    const ajeno = await prisma.informeSede.create({
      data: { sedeId: otra.id, periodo: new Date(`${MES_ANTERIOR}T00:00:00.000Z`), incidentes: 0, bytes: Buffer.from('%PDF-x'), sha256: 'b'.repeat(64), tamano: 6 },
    });
    const lista = await request(app).get('/api/v1/panel/informes').set('Cookie', op);
    expect(lista.status).toBe(200);
    expect(lista.headers['cache-control']).toBe('no-store');
    expect(lista.body.elementos).toEqual([
      { id: expect.any(String), sede: { id: pnp.id, nombre: expect.any(String), institucion: 'pnp' }, periodo: MES_ANTERIOR, generadoEn: expect.any(String), incidentes: 1, tamano: expect.any(Number), parte: 1, partes: 1 },
    ]);
    const propio = await request(app).get(`/api/v1/panel/informes/${lista.body.elementos[0].id}`).set('Cookie', op);
    expect(propio.status).toBe(200);
    expect(propio.headers['content-type']).toBe('application/pdf');
    expect(propio.headers['cache-control']).toBe('no-store');
    const delOtro = await request(app).get(`/api/v1/panel/informes/${ajeno.id}`).set('Cookie', op);
    const inexistente = await request(app).get('/api/v1/panel/informes/00000000-0000-4000-8000-000000000000').set('Cookie', op);
    expect([delOtro.status, inexistente.status]).toEqual([404, 404]);
    expect(delOtro.body.error).toEqual(inexistente.body.error && { ...inexistente.body.error, requestId: delOtro.body.error.requestId });
    expect(await prisma.auditoriaInforme.count({ where: { accion: 'descargar_mensual', actorTipo: 'operador', sedeId: pnp.id } })).toBe(1);
  });

  it('administrador: todas las sedes y su descarga queda registrada; sin sesion 401; mes invalido 422', async () => {
    const { pnp } = await escenario();
    await informes.pasada();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const adm = await cookieInstitucional(app, admin.correo);
    const lista = await request(app).get(`/api/v1/panel/informes?desde=${MES_ANTERIOR.slice(0, 7)}&hasta=${MES_ANTERIOR.slice(0, 7)}`).set('Cookie', adm);
    expect(lista.body.elementos.map((e: { sede: { id: string } }) => e.sede.id)).toEqual([pnp.id]);
    expect((await request(app).get(`/api/v1/panel/informes/${lista.body.elementos[0].id}`).set('Cookie', adm)).status).toBe(200);
    expect(await prisma.auditoriaInforme.findMany({ where: { accion: 'descargar_mensual' } })).toEqual([
      expect.objectContaining({ actorTipo: 'administrador', actorUsuarioId: admin.id, sedeId: pnp.id }),
    ]);
    expect((await request(app).get('/api/v1/panel/informes')).status).toBe(401);
    expect((await request(app).get('/api/v1/panel/informes?desde=2026-13').set('Cookie', adm)).status).toBe(422);
  });
});

describe('quincenal a demanda (5.4)', () => {
  const quincenal = (cookie: string, cuerpo: unknown, origen = true) => {
    const r = request(app).post('/api/v1/panel/informes/quincenal').set('Cookie', cookie).set('Content-Type', 'application/json');
    return (origen ? r.set('Origin', ORIGEN_WEB_PRUEBA) : r).send(JSON.stringify(cuerpo));
  };
  const hoy = new Date(Date.now() - 5 * 3_600_000).toISOString();
  const mesActual = hoy.slice(0, 7);
  const quincenaActual = Number(hoy.slice(8, 10)) <= 15 ? 1 : 2;

  it('quincena en curso: PDF en la respuesta, sin archivar y con registro de la generacion', async () => {
    const { op, pnp } = await escenario();
    const r = await quincenal(op, { mes: mesActual, quincena: quincenaActual });
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['content-disposition']).toMatch(/^attachment; filename="informe-quincenal-[^"]*\d\.pdf"$/);
    expect([r.headers['x-informe-parte'], r.headers['x-informe-partes']]).toEqual(['1', '1']);
    expect(await prisma.informeSede.count()).toBe(0);
    expect(await prisma.auditoriaInforme.findMany()).toEqual([
      expect.objectContaining({ accion: 'generar_quincenal', actorTipo: 'operador', sedeId: pnp.id }),
    ]);
  });

  it('futura o invalida: 422 sin documento; administrador 403; sin origen web 403', async () => {
    const { op } = await escenario();
    const futura = await quincenal(op, { mes: `${Number(mesActual.slice(0, 4)) + 1}${mesActual.slice(4)}`, quincena: 1 });
    expect([futura.status, futura.body.error.campos]).toEqual([422, ['quincena']]);
    expect((await quincenal(op, { mes: mesActual, quincena: 3 })).status).toBe(422);
    expect((await quincenal(op, { mes: '2026-1', quincena: 1 })).status).toBe(422);
    // Tarea 5.6: una parte que el informe no tiene.
    const sinParte = await quincenal(op, { mes: mesActual, quincena: quincenaActual, parte: 2 });
    expect([sinParte.status, sinParte.body.error.campos]).toEqual([422, ['parte']]);
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    expect((await quincenal(await cookieInstitucional(app, admin.correo), { mes: mesActual, quincena: 1 })).status).toBe(403);
    const sinOrigen = await quincenal(op, { mes: mesActual, quincena: quincenaActual }, false);
    expect([sinOrigen.status, sinOrigen.body.error.code]).toEqual([403, 'FORBIDDEN_ORIGIN']);
    expect(await prisma.auditoriaInforme.count()).toBe(0);
  });
});

describe('informe guardado en partes (5.6)', () => {
  const repo = new PrismaInformesAdapter(prisma);
  const parte = (texto: string) => ({ incidentes: 1, bytes: Buffer.from(`%PDF-${texto}`), sha256: 'c'.repeat(64) });

  it('todas las partes del mes juntas; otra insercion del mismo mes no agrega ninguna', async () => {
    const { pnp } = await escenario();
    expect(await repo.insertar({ sedeId: pnp.id, periodo: MES_ANTERIOR, partes: [parte('1'), parte('2')] })).toBe(true);
    expect(await repo.insertar({ sedeId: pnp.id, periodo: MES_ANTERIOR, partes: [parte('x'), parte('y'), parte('z')] })).toBe(false);
    const filas = await prisma.informeSede.findMany({ orderBy: { parte: 'asc' } });
    expect(filas.map((f) => [f.parte, f.partes, Buffer.from(f.bytes).toString()])).toEqual([[1, 2, '%PDF-1'], [2, 2, '%PDF-2']]);
    // La pasada lo da por generado.
    expect(await informes.pasada()).toMatchObject({ generados: 0 });
  });

  it('dos inserciones concurrentes del mismo mes dejan una sola serie de partes', async () => {
    const { pnp } = await escenario();
    const [a, b] = await Promise.all([
      repo.insertar({ sedeId: pnp.id, periodo: MES_ANTERIOR, partes: [parte('a1'), parte('a2')] }),
      repo.insertar({ sedeId: pnp.id, periodo: MES_ANTERIOR, partes: [parte('b1'), parte('b2'), parte('b3')] }),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    const filas = await prisma.informeSede.findMany();
    expect(new Set(filas.map((f) => f.partes))).toEqual(new Set([filas.length]));
  });

  it('lista cada parte en orden, la descarga lleva la parte en el nombre y el mes queda archivado una vez', async () => {
    const { pnp, op, inc } = await escenario();
    await repo.insertar({ sedeId: pnp.id, periodo: MES_ANTERIOR, partes: [parte('1'), parte('2')] });
    const lista = await request(app).get('/api/v1/panel/informes').set('Cookie', op);
    expect(lista.body.elementos.map((e: { parte: number; partes: number }) => [e.parte, e.partes])).toEqual([[1, 2], [2, 2]]);
    const segunda = await request(app).get(`/api/v1/panel/informes/${lista.body.elementos[1].id}`).set('Cookie', op);
    expect(segunda.headers['content-disposition']).toMatch(/-parte-2-de-2\.pdf"$/);
    const bandeja = await request(app).get('/api/v1/operador/incidentes').set('Cookie', op);
    expect(bandeja.body.elementos.map((e: { id: string }) => e.id)).not.toContain(inc.id);
  });
});

describe('auditoria de informes en el historial (5.5)', () => {
  const historial = (cookie: string, q = '?alcance=INFORMES') => request(app).get(`/api/v1/panel/historial${q}`).set('Cookie', cookie);

  it('operador: solo su sede; administrador: todas, con exportaciones; sin contenido de los documentos', async () => {
    const { pnp, op } = await escenario();
    const otra = await crearSedeDePrueba(prisma, { institucion: 'serenazgo', categorias: ['robo'] });
    await informes.pasada();
    const id = (await prisma.informeSede.findFirstOrThrow()).id;
    await request(app).get(`/api/v1/panel/informes/${id}`).set('Cookie', op);
    await prisma.auditoriaInforme.create({ data: { accion: 'generar_mensual', sedeId: otra.id, periodoDesde: new Date(`${MES_ANTERIOR}T00:00:00.000Z`), periodoHasta: new Date(`${MES_ANTERIOR}T00:00:00.000Z`), actorTipo: 'sistema' } });
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const adm = await cookieInstitucional(app, admin.correo);
    expect((await request(app).get('/api/v1/panel/indicadores/pdf?periodo=7').set('Cookie', adm)).status).toBe(200);

    const r = await historial(op);
    expect(r.status).toBe(200);
    expect(r.body.alcance).toBe('INFORMES');
    expect(r.body.datos.map((d: { accion: string }) => d.accion).sort()).toEqual(['descargar_mensual', 'generar_mensual']);
    expect(r.body.datos.every((d: { sede: { id: string } }) => d.sede.id === pnp.id)).toBe(true);
    const descarga = r.body.datos.find((d: { accion: string }) => d.accion === 'descargar_mensual');
    expect(descarga).toMatchObject({ actorTipo: 'operador', actorNombre: expect.any(String), periodoDesde: MES_ANTERIOR });
    expect(Object.keys(descarga).sort()).toEqual(['accion', 'actorNombre', 'actorTipo', 'id', 'instante', 'periodoDesde', 'periodoHasta', 'sede']);

    const t = await historial(adm);
    expect(t.body.datos.map((d: { accion: string }) => d.accion).sort()).toEqual(['descargar_mensual', 'exportar_indicadores', 'generar_mensual', 'generar_mensual']);
    expect(t.body.datos.find((d: { accion: string }) => d.accion === 'exportar_indicadores')).toMatchObject({ sede: null, actorTipo: 'administrador', actorNombre: null });
    expect((await historial(adm, '?alcance=INFORMES&accion=exportar_indicadores')).body.datos).toHaveLength(1);
    expect((await historial(adm, '?alcance=INFORMES&institucion=pnp')).status).toBe(422);
    expect((await historial(adm, '?alcance=OTRO')).status).toBe(422);
    // Sin alcance, el historial de incidentes sigue igual.
    expect((await historial(op, '')).body.alcance).toBe('INCIDENTES');
  });
});

describe('conservacion de informes (6.3)', () => {
  it('informe a los 12 meses del inicio de su periodo; auditoria a los 12 meses; descarga vencida 404', async () => {
    const { pnp, op } = await escenario();
    const crear = (periodo: string) =>
      prisma.informeSede.create({ data: { sedeId: pnp.id, periodo: new Date(`${periodo}T00:00:00.000Z`), incidentes: 0, bytes: Buffer.from('%PDF-'), sha256: 'c'.repeat(64), tamano: 5 } });
    const nov = await crear('2026-11-01');
    const dic = await crear('2026-12-01');
    await prisma.auditoriaInforme.create({ data: { accion: 'generar_mensual', sedeId: pnp.id, actorTipo: 'sistema', creadoEn: new Date('2026-11-30T12:00:00.000Z') } });
    const purga = purgaInformesConsultas(prisma);
    // 31 de octubre de 2027, 23:59 en Lima: aun no vence.
    await purga.purgar(new Date('2027-11-01T04:59:00.000Z'));
    expect(await prisma.informeSede.count()).toBe(2);
    // 1 de noviembre de 2027, 00:00 en Lima: vence el de noviembre de 2026, no el de diciembre.
    await purga.purgar(new Date('2027-11-01T05:00:00.000Z'));
    expect((await prisma.informeSede.findMany()).map((i) => i.id)).toEqual([dic.id]);
    expect((await request(app).get(`/api/v1/panel/informes/${nov.id}`).set('Cookie', op)).status).toBe(404);
    // La auditoria del 30/11/2026 vence el 30/11/2027.
    expect(await prisma.auditoriaInforme.count()).toBe(1);
    await purga.purgar(new Date('2027-12-01T00:00:00.000Z'));
    expect(await prisma.auditoriaInforme.count()).toBe(0);
  });

  it('la restitucion no prolonga el expediente: se borra con el y las vencidas hace 12 meses se purgan', async () => {
    const { pnp, inc } = await escenario();
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    await prisma.restitucionPanel.create({ data: { incidenteId: inc.id, sedeId: pnp.id, motivo: 'Revisión pedida por la sede', actorUsuarioId: admin.id, vigenteHasta: new Date(Date.now() + 86_400_000) } });
    await participanteConservacionConsultas(prisma).pasos.expediente!(inc.id);
    expect(await prisma.restitucionPanel.count()).toBe(0);

    await prisma.restitucionPanel.create({
      data: { incidenteId: inc.id, sedeId: pnp.id, motivo: 'Revisión pedida por la sede', actorUsuarioId: admin.id, creadaEn: new Date('2026-01-01T00:00:00.000Z'), vigenteHasta: new Date('2026-01-31T00:00:00.000Z') },
    });
    await purgaInformesConsultas(prisma).purgar(new Date('2027-02-01T00:00:00.000Z'));
    expect(await prisma.restitucionPanel.count()).toBe(0);
  });
});
