import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { purgaAuditoriaIdentidad } from '../../src/modules/identidad';
import { crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA, RUTA_ORG } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, registrarIncidente } from './fixtures-enrutamiento';

/**
 * Consolidacion 12 (RF34 C5 y RF17): eventos de Identidad, aviso de reasignacion pendiente al administrador y
 * auditoria de organizacion, contra PostgreSQL.
 */
const { app, prisma, procesador } = crearArnes({ enrutar: true, avisos: true });
const INC = '/api/v1/operador/incidentes';
const HISTORIAL = `${RUTA_ORG}/historial`;
/** El reloj de Identidad del arnes esta fijo: el periodo se pide alrededor del instante real. */
const periodo = () => {
  const t = Date.now();
  return `desde=${new Date(t - 60 * 60_000).toISOString()}&hasta=${new Date(t + 60 * 60_000).toISOString()}`;
};

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function procesarTodo(): Promise<void> {
  await procesador.esperarReposo();
  for (let i = 0; i < 10 && (await procesador.procesarPendientes()) > 0; i++);
}

async function admin(): Promise<{ id: string; cookie: string }> {
  const cuenta = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
  return { id: cuenta.id, cookie: await cookieInstitucional(app, cuenta.correo) };
}

const mutar = (metodo: 'patch' | 'post' | 'put' | 'delete', cookie: string, ruta: string, cuerpo?: unknown) => {
  const r = request(app)[metodo](ruta).set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA);
  return cuerpo === undefined ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
};
const suspender = (cookie: string, operadorId: string) => mutar('patch', cookie, `${RUTA_ORG}/operadores/${operadorId}`, { estado: 'suspendido' });
const reactivar = (cookie: string, operadorId: string) => mutar('patch', cookie, `${RUTA_ORG}/operadores/${operadorId}`, { estado: 'activo' });
/** Administradores activos (las fixtures de sedes crean el suyo). */
const administradoresActivos = async () =>
  (await prisma.usuario.findMany({ where: { rol: 'administrador', estado: 'activo' }, select: { id: true } })).map((u) => u.id).sort();
const avisosReasignacion = () => prisma.aviso.findMany({ where: { tipo: 'ADMIN_REASIGNACION' }, orderBy: [{ usuarioId: 'asc' }, { clave: 'asc' }] });

/** Sede PNP con dos operadores; el primero asume un caso (queda como responsable). */
async function casoAsignado() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
  const inc = await registrarIncidente(app, prisma);
  await procesarTodo();
  const responsable = pnp.operadores[0]!;
  const op = await cookieInstitucional(app, responsable.correo);
  expect((await mutar('post', op, `${INC}/${inc.id}/asumir`)).status).toBe(201);
  await procesarTodo();
  return { pnp, inc, responsable };
}

describe('eventos de Identidad (D1)', () => {
  it('suspender publica OperadorSuspendido solo si cambia; un 409 no deja evento ni auditoria', async () => {
    const a = await admin();
    const unico = await crearSedeDePrueba(prisma, { institucion: 'pnp', operadores: ['activo'] });
    expect((await suspender(a.cookie, unico.operadores[0]!.id)).status).toBe(409);
    expect(await prisma.evento.count({ where: { tipo: 'OperadorSuspendido' } })).toBe(0);
    expect(await prisma.historialOrganizacion.count()).toBe(0);

    const dos = await crearSedeDePrueba(prisma, { institucion: 'pnp', operadores: ['activo', 'activo'] });
    const id = dos.operadores[0]!.id;
    expect((await suspender(a.cookie, id)).status).toBe(200);
    expect((await suspender(a.cookie, id)).status).toBe(200);
    const eventos = await prisma.evento.findMany({ where: { tipo: 'OperadorSuspendido' } });
    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({ agregadoId: id, version: 1, carga: { sedeId: dos.id } });
  });

  it('deshabilitar o suspender una sede habilitada publica SedeDeshabilitada con su causa; repetir no', async () => {
    const a = await admin();
    const s1 = await crearSedeDePrueba(prisma, { institucion: 'pnp' });
    const s2 = await crearSedeDePrueba(prisma, { institucion: 'serenazgo' });
    expect((await mutar('delete', a.cookie, `${RUTA_ORG}/sedes/${s1.id}/habilitacion`)).status).toBe(200);
    expect((await mutar('delete', a.cookie, `${RUTA_ORG}/sedes/${s1.id}/habilitacion`)).status).toBe(200);
    expect((await mutar('patch', a.cookie, `${RUTA_ORG}/sedes/${s2.id}`, { activa: false })).status).toBe(200);
    const eventos = await prisma.evento.findMany({ where: { tipo: 'SedeDeshabilitada' }, orderBy: { ocurridoEn: 'asc' } });
    expect(eventos.map((e) => [e.agregadoId, e.carga])).toEqual([
      [s1.id, { institucion: 'pnp', causa: 'deshabilitada' }],
      [s2.id, { institucion: 'serenazgo', causa: 'suspendida' }],
    ]);
  });
});

describe('aviso de reasignacion pendiente al administrador (C5)', () => {
  it('suspender al responsable avisa a cada administrador activo una vez; la sede deshabilitada y la reentrega no duplican', async () => {
    const a1 = await admin();
    const a2 = await admin();
    const inactivo = await crearCuentaDePrueba(prisma, { rol: 'administrador', estado: 'suspendido' });
    const { pnp, inc, responsable } = await casoAsignado();

    expect((await suspender(a1.cookie, responsable.id)).status).toBe(200);
    await procesarTodo();
    const avisos = await avisosReasignacion();
    const activos = await administradoresActivos();
    expect(activos).toEqual(expect.arrayContaining([a1.id, a2.id]));
    expect(avisos.map((x) => x.usuarioId).sort()).toEqual(activos);
    expect(avisos.every((x) => x.incidenteId === inc.id && x.clave.startsWith('reasig:'))).toBe(true);
    expect(avisos[0]).toMatchObject({ titulo: 'Reasignación pendiente', mensaje: `${inc.referencia} · Robo: el responsable ya no está disponible. Reasigna el caso.` });
    expect(await prisma.aviso.count({ where: { usuarioId: inactivo.id } })).toBe(0);
    expect(JSON.stringify(avisos)).not.toContain(responsable.correo);

    // La sede se deshabilita despues: misma asignacion, misma clave, ningun aviso nuevo.
    expect((await mutar('delete', a1.cookie, `${RUTA_ORG}/sedes/${pnp.id}/habilitacion`)).status).toBe(200);
    await procesarTodo();
    // Reentrega forzada del evento al consumidor de avisos (EQ-07).
    await prisma.$executeRaw`UPDATE entregas_evento SET estado = 'pendiente', procesada_en = NULL, intentos = 0, proximo_intento_en = now() WHERE consumidor = 'alertas.avisos'`;
    await procesarTodo();
    expect(await avisosReasignacion()).toHaveLength(activos.length);

    // El administrador lo ve en su campana (lista cerrada de campos, sin incidenteId).
    const http = await request(app).get('/api/v1/avisos').set('Cookie', a1.cookie);
    expect(http.status).toBe(200);
    const aviso = http.body.datos.find((x: { tipo: string }) => x.tipo === 'ADMIN_REASIGNACION');
    expect(Object.keys(aviso).sort()).toEqual(['creadoEn', 'id', 'leido', 'mensaje', 'tipo', 'titulo']);
  });

  it('si el operador se reactiva antes de procesar el evento, no hay aviso', async () => {
    const a = await admin();
    const { responsable } = await casoAsignado();
    expect((await suspender(a.cookie, responsable.id)).status).toBe(200);
    expect((await reactivar(a.cookie, responsable.id)).status).toBe(200);
    await procesarTodo();
    expect(await avisosReasignacion()).toHaveLength(0);
  });

  it('suspender a un operador sin casos no crea avisos', async () => {
    const a = await admin();
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', operadores: ['activo', 'activo'] });
    expect((await suspender(a.cookie, pnp.operadores[1]!.id)).status).toBe(200);
    await procesarTodo();
    expect(await avisosReasignacion()).toHaveLength(0);
  });
});

describe('auditoria de organizacion (D3, D4)', () => {
  it('registra cada mutacion con el actor y solo los nombres de campos; la consulta los lista sin correos', async () => {
    const a = await admin();
    const alta = await mutar('post', a.cookie, `${RUTA_ORG}/sedes`, {
      institucionId: 'pnp', nombre: 'Comisaria Auditada', contacto: '066-111111',
      operador: { nombre: 'Rosa Quispe', correo: 'rosa.auditada@ejemplo.com' },
    });
    expect(alta.status).toBe(201);
    const sedeId = alta.body.sede.id as string;
    const operadorId = alta.body.operador.id as string;
    expect((await mutar('patch', a.cookie, `${RUTA_ORG}/sedes/${sedeId}`, { nombre: 'Comisaria Norte', contacto: '066-222222' })).status).toBe(200);
    expect((await mutar('put', a.cookie, `${RUTA_ORG}/sedes/${sedeId}/cobertura`, { distritos: ['DIS-01'] })).status).toBe(200);
    expect((await mutar('put', a.cookie, `${RUTA_ORG}/sedes/${sedeId}/competencias`, { categorias: ['robo'] })).status).toBe(200);
    expect((await mutar('post', a.cookie, `${RUTA_ORG}/operadores/${operadorId}/invitacion`)).status).toBe(202);
    expect((await mutar('post', a.cookie, `${RUTA_ORG}/sedes/${sedeId}/operadores`, { nombre: 'Ana', correo: 'ana.auditada@ejemplo.com' })).status).toBe(201);
    expect((await mutar('patch', a.cookie, `${RUTA_ORG}/instituciones/pnp`, { contacto: '105' })).status).toBe(200);
    expect((await suspender(a.cookie, operadorId)).status).toBe(200);
    expect((await reactivar(a.cookie, operadorId)).status).toBe(200);
    // Alta rechazada (correo repetido): no deja entrada.
    const repetida = await mutar('post', a.cookie, `${RUTA_ORG}/sedes`, {
      institucionId: 'pnp', nombre: 'Otra sede', operador: { nombre: 'X', correo: 'rosa.auditada@ejemplo.com' },
    });
    expect(repetida.status).toBe(409);

    const filas = await prisma.historialOrganizacion.findMany({ orderBy: { creadoEn: 'asc' } });
    expect(filas.map((f) => f.accion)).toEqual([
      'sede_creada', 'sede_actualizada', 'cobertura_reemplazada', 'competencias_reemplazadas', 'invitacion_reenviada',
      'operador_agregado', 'institucion_actualizada', 'operador_suspendido', 'operador_reactivado',
    ]);
    expect(filas.every((f) => f.actorUsuarioId === a.id)).toBe(true);
    expect(filas[1]!.campos).toEqual(['contacto', 'nombre']);

    const r = await request(app).get(`${HISTORIAL}?${periodo()}`).set('Cookie', a.cookie);
    expect(r.status).toBe(200);
    expect(r.body.datos).toHaveLength(9);
    expect(r.body.datos[0]).toMatchObject({ accion: 'operador_reactivado', institucion: 'pnp', sede: { id: sedeId, nombre: 'Comisaria Norte' }, operador: { nombre: 'Rosa Quispe' } });
    expect(Object.keys(r.body.datos[0]).sort()).toEqual(['accion', 'actorNombre', 'campos', 'id', 'instante', 'institucion', 'motivo', 'operador', 'sede']);
    const texto = JSON.stringify(r.body);
    for (const privado of ['066-111111', '066-222222', 'rosa.auditada@ejemplo.com', 'ana.auditada@ejemplo.com', a.id]) expect(texto).not.toContain(privado);
  });

  it('pagina con cursor sin repetir ni omitir', async () => {
    const a = await admin();
    const sede = await crearSedeDePrueba(prisma, { institucion: 'pnp' });
    for (let i = 0; i < 52; i++) {
      expect((await mutar('patch', a.cookie, `${RUTA_ORG}/sedes/${sede.id}`, { contacto: `066-${String(i).padStart(6, '0')}` })).status).toBe(200);
    }
    const q = periodo();
    const p1 = await request(app).get(`${HISTORIAL}?${q}`).set('Cookie', a.cookie);
    expect(p1.body.datos).toHaveLength(50);
    expect(p1.body.siguiente).toEqual(expect.any(String));
    const p2 = await request(app).get(`${HISTORIAL}?${q}&cursor=${encodeURIComponent(p1.body.siguiente)}`).set('Cookie', a.cookie);
    expect(p2.body.datos).toHaveLength(2);
    expect(p2.body.siguiente).toBeNull();
    const ids = [...p1.body.datos, ...p2.body.datos].map((x: { id: string }) => x.id);
    expect(new Set(ids).size).toBe(52);
  });

  it('solo el administrador; periodo invalido es 422', async () => {
    const a = await admin();
    const sede = await crearSedeDePrueba(prisma, { institucion: 'pnp' });
    const op = await cookieInstitucional(app, sede.operadores[0]!.correo);
    expect((await request(app).get(HISTORIAL).set('Cookie', op)).status).toBe(403);
    expect((await request(app).get(HISTORIAL)).status).toBe(401);
    const largo = `?desde=2026-10-01T00:00:00.000Z&hasta=2026-11-10T00:00:00.000Z`;
    expect((await request(app).get(`${HISTORIAL}${largo}`).set('Cookie', a.cookie)).status).toBe(422);
    expect((await request(app).get(`${HISTORIAL}?accion=x`).set('Cookie', a.cookie)).status).toBe(422);
    expect((await mutar('post', a.cookie, HISTORIAL)).status).toBe(405);
  });

  it('la conservacion borra las entradas de mas de 12 meses (D6)', async () => {
    const a = await admin();
    const ahora = new Date('2026-12-01T12:00:00.000Z');
    await prisma.historialOrganizacion.createMany({
      data: [
        { accion: 'sede_creada', actorUsuarioId: a.id, creadoEn: new Date('2025-11-01T00:00:00.000Z') },
        { accion: 'sede_creada', actorUsuarioId: a.id, creadoEn: new Date('2026-01-05T00:00:00.000Z') },
      ],
    });
    await purgaAuditoriaIdentidad(prisma).purgar(ahora);
    const restantes = await prisma.historialOrganizacion.findMany();
    expect(restantes.map((f) => f.creadoEn.toISOString())).toEqual(['2026-01-05T00:00:00.000Z']);
  });
});
