import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { crearArnes, limpiarBd, ORIGEN_WEB_PRUEBA } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, registrarIncidente } from './fixtures-enrutamiento';

/**
 * consolidacion-categoria (tarea 2.2; spec operaciones/correccion-categoria, RF11, RF40, documento 11
 * §2 y documento 09 paso 8): el responsable de la principal corrige la categoria con motivo y el
 * sistema recalcula destinatarios, permisos, prioridad, publicacion y avisos en una transaccion.
 */
const { app, prisma, procesador } = crearArnes({ enrutar: true, avisos: true });
const BASE = '/api/v1/operador/incidentes';
const MOTIVO = 'El ciudadano describe otra situación al llamar';

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function procesar(): Promise<void> {
  await procesador.esperarReposo();
  await procesador.procesarPendientes();
}

const post = (cookie: string, ruta: string, cuerpo?: unknown) => {
  const r = request(app).post(ruta).set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA);
  return cuerpo === undefined ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
};
const corregir = (cookie: string, id: string, categoriaId: string, motivo = MOTIVO) => post(cookie, `${BASE}/${id}/categoria`, { categoriaId, motivo });
const asumir = (cookie: string, id: string) => post(cookie, `${BASE}/${id}/asumir`);
const resumen = (cookie: string, id: string) => request(app).get(`${BASE}/${id}`).set('Cookie', cookie);
const bandeja = async (cookie: string) => (await request(app).get(BASE).set('Cookie', cookie)).body.elementos as { id: string; categoria: { id: string } }[];
const participaciones = (incidenteId: string) =>
  prisma.participacionIncidente.findMany({ where: { incidenteId }, orderBy: [{ institucion: 'asc' }, { sedeId: 'asc' }] });

describe('correccion por el responsable de la principal', () => {
  it('Robo a Asalto: misma principal, historial, auditoria, prioridad propuesta y original intacto', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'asalto'], operadores: ['activo', 'activo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesar();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await asumir(op, inc.id)).status).toBe(201);

    const r = await corregir(op, inc.id, 'asalto');
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toEqual({ categoria: 'asalto', prioridad: 'ALTA', prioridadOrigen: 'propuesta', conservaAcceso: true });

    expect((await prisma.enrutamientoIncidente.findUniqueOrThrow({ where: { incidenteId: inc.id } })).categoriaId).toBe('asalto');
    expect((await prisma.envioIncidente.findUniqueOrThrow({ where: { incidenteId: inc.id } })).categoriaId).toBe('robo');
    expect(await prisma.historialIncidente.findFirstOrThrow({ where: { incidenteId: inc.id, accion: 'categoria' } })).toMatchObject({
      valorAnterior: 'robo', valorNuevo: 'asalto', motivo: MOTIVO, actorTipo: 'operador', actorUsuarioId: pnp.operadores[0]!.id, institucion: 'pnp',
    });
    const cambio = await prisma.cambioEnrutamiento.findFirstOrThrow({ where: { incidenteId: inc.id } });
    expect(cambio).toMatchObject({ origen: 'reclasificacion', versionEvaluacion: null, actorTipo: 'operador', actorUsuarioId: pnp.operadores[0]!.id });
    expect((await bandeja(op))[0]!.categoria.id).toBe('asalto');
    // La asignacion se conserva: la sede sigue siendo competente.
    expect(await prisma.asignacionIncidente.count({ where: { incidenteId: inc.id, activa: true } })).toBe(1);
    const vista = await resumen(op, inc.id);
    expect(vista.body.atencion.historial.some((h: { accion: string; valorAnterior: string; valorNuevo: string }) =>
      h.accion === 'categoria' && h.valorAnterior === 'robo' && h.valorNuevo === 'asalto')).toBe(true);
  });

  it('Incendio a Robo: Bomberos pierde la competencia y el acceso; PNP entra con asignacion automatica y aviso', async () => {
    const bom = await crearSedeDePrueba(prisma, { institucion: 'bomberos', categorias: ['incendio'], operadores: ['activo', 'activo'] });
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    const inc = await registrarIncidente(app, prisma, { categoriaId: 'incendio', descripcion: 'Sale humo de una casa' });
    await procesar();
    const b = await cookieInstitucional(app, bom.operadores[0]!.correo);
    expect((await asumir(b, inc.id)).status).toBe(201);
    const avisosPnpAntes = await prisma.aviso.count({ where: { usuarioId: pnp.operadores[0]!.id } });
    expect(avisosPnpAntes).toBe(0);

    const r = await corregir(b, inc.id, 'robo');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ categoria: 'robo', prioridad: 'ALTA', prioridadOrigen: 'propuesta', conservaAcceso: false });
    await procesar();

    const filas = await participaciones(inc.id);
    expect(filas.map((f) => [f.institucion, f.papel, f.origen, f.causaRetiro])).toEqual([
      ['bomberos', 'principal', 'regla', 'reclasificacion'],
      ['pnp', 'principal', 'reclasificacion', null],
    ]);
    // Bomberos: sin bandeja ni resumen; su asignacion quedo liberada y registrada.
    expect(await bandeja(b)).toEqual([]);
    expect((await resumen(b, inc.id)).status).toBe(404);
    expect((await corregir(b, inc.id, 'incendio')).status).toBe(404);
    const liberada = await prisma.asignacionIncidente.findFirstOrThrow({ where: { incidenteId: inc.id, institucion: 'bomberos' } });
    expect(liberada.activa).toBe(false);
    expect(await prisma.historialIncidente.findFirstOrThrow({ where: { incidenteId: inc.id, accion: 'liberar' } })).toMatchObject({
      actorTipo: 'operador', valorAnterior: bom.operadores[0]!.id, institucion: 'bomberos',
    });
    // PNP: operador unico asignado por el sistema, con avisos de incorporacion y asignacion.
    const pnpActiva = await prisma.asignacionIncidente.findFirstOrThrow({ where: { incidenteId: inc.id, institucion: 'pnp', activa: true } });
    expect(pnpActiva).toMatchObject({ operadorId: pnp.operadores[0]!.id, origen: 'automatica' });
    const tiposPnp = (await prisma.aviso.findMany({ where: { usuarioId: pnp.operadores[0]!.id } })).map((a) => a.clave.split(':')[0]);
    expect(tiposPnp).toEqual(expect.arrayContaining(['ruta', 'asig']));
    // El operador liberado recibe el aviso de liberacion; el otro de Bomberos no recibe avisos nuevos.
    expect(await prisma.aviso.count({ where: { usuarioId: bom.operadores[1]!.id, creadoEn: { gt: liberada.liberadaEn! } } })).toBe(0);
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await bandeja(op)).map((f) => f.id)).toEqual([inc.id]);
    // Historial restringido: Bomberos conserva en su panel solo sus entradas hasta el retiro.
    const hist = await request(app).get('/api/v1/panel/historial').set('Cookie', b);
    expect(hist.status).toBe(200);
    const acciones = (hist.body.datos as { institucion: string; accion: string }[]).map((h) => `${h.institucion}:${h.accion}`);
    expect(acciones.length).toBeGreaterThan(0);
    expect(acciones.every((a) => a.startsWith('bomberos:'))).toBe(true);
  });

  it('Robo a Vandalismo: PNP conserva responsable y prioridad revisada; Serenazgo se incorpora y recibe aviso', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'vandalismo'], operadores: ['activo', 'activo'] });
    const ser = await crearSedeDePrueba(prisma, { institucion: 'serenazgo', categorias: ['vandalismo'], operadores: ['activo', 'activo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesar();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    await asumir(op, inc.id);
    expect((await post(op, `${BASE}/${inc.id}/prioridad`, { valor: 'URGENTE', motivo: MOTIVO })).status).toBe(200);
    const avisosPnp = await prisma.aviso.count({ where: { usuarioId: { in: pnp.operadores.map((o) => o.id) } } });

    const r = await corregir(op, inc.id, 'vandalismo');
    expect(r.body).toEqual({ categoria: 'vandalismo', prioridad: 'URGENTE', prioridadOrigen: 'revisada', conservaAcceso: true });
    await procesar();

    expect((await participaciones(inc.id)).map((f) => [f.institucion, f.papel, f.origen, f.retiradaEn])).toEqual([
      ['pnp', 'principal', 'regla', null],
      ['serenazgo', 'simultanea', 'reclasificacion', null],
    ]);
    expect(await prisma.asignacionIncidente.count({ where: { incidenteId: inc.id, institucion: 'pnp', activa: true } })).toBe(1);
    for (const o of ser.operadores) {
      expect((await prisma.aviso.findMany({ where: { usuarioId: o.id, incidenteId: inc.id } })).map((a) => a.clave.split(':')[0])).toEqual(['ruta']);
    }
    expect(await prisma.aviso.count({ where: { usuarioId: { in: pnp.operadores.map((o) => o.id) } } })).toBe(avisosPnp);
  });

  it('una sede que recupera la competencia se reactiva sin duplicarse', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'vandalismo'] });
    await crearSedeDePrueba(prisma, { institucion: 'serenazgo', categorias: ['vandalismo'], operadores: ['activo', 'activo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesar();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await corregir(op, inc.id, 'vandalismo')).status).toBe(200);
    expect((await corregir(op, inc.id, 'robo')).status).toBe(200);
    expect((await participaciones(inc.id)).find((f) => f.institucion === 'serenazgo')?.causaRetiro).toBe('reclasificacion');
    expect((await corregir(op, inc.id, 'vandalismo')).status).toBe(200);
    const ser = (await participaciones(inc.id)).filter((f) => f.institucion === 'serenazgo');
    expect(ser).toHaveLength(1);
    expect(ser[0]).toMatchObject({ retiradaEn: null, causaRetiro: null, papel: 'simultanea' });
  });

  it('sin sede elegible deja la nueva principal como faltante y el enrutamiento pendiente', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesar();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await corregir(op, inc.id, 'incendio')).body.conservaAcceso).toBe(false);
    expect(await prisma.enrutamientoIncidente.findUniqueOrThrow({ where: { incidenteId: inc.id } })).toMatchObject({
      categoriaId: 'incendio',
      resultado: 'ENRUTAMIENTO_PENDIENTE',
      faltantes: [{ institucion: 'bomberos', papel: 'principal', motivo: 'sin_sede_elegible' }],
    });
    // La prioridad propuesta se recalcula con la tabla vigente.
    expect((await prisma.incidente.findUniqueOrThrow({ where: { id: inc.id } })).prioridad).toBe('URGENTE');
  });
});

describe('categoria vigente fuera del panel', () => {
  it('el mapa publico y el seguimiento del invitado muestran la categoria corregida', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'asalto'], operadores: ['activo', 'activo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesar();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    await asumir(op, inc.id);
    expect((await post(op, `${BASE}/${inc.id}/verificacion`, { valor: 'VERIFICADO', motivo: MOTIVO, estadoEsperado: 'EN_REVISION' })).status).toBe(200);
    expect((await prisma.publicacionIncidente.findUniqueOrThrow({ where: { incidenteId: inc.id } })).categoriaId).toBe('robo');

    expect((await corregir(op, inc.id, 'asalto')).status).toBe(200);
    expect((await prisma.publicacionIncidente.findUniqueOrThrow({ where: { incidenteId: inc.id } })).categoriaId).toBe('asalto');
    const mapa = await request(app).get('/api/v1/publico/mapa');
    expect(mapa.body.elementos.map((e: { categoria: { id: string } }) => e.categoria.id)).toEqual(['asalto']);

    const seg = await request(app)
      .post('/api/v1/publico/seguimiento')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ referencia: inc.referencia, codigo: inc.codigo }));
    expect(seg.status).toBe(200);
    expect(seg.body.categoria.id).toBe('asalto');
    expect(JSON.stringify(seg.body)).not.toContain(MOTIVO);
  });
});

describe('rechazos', () => {
  it('valida el cuerpo, la categoria, el responsable, el papel, el estado y el ambito', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'vandalismo', 'asalto'], operadores: ['activo', 'activo'] });
    const ser = await crearSedeDePrueba(prisma, { institucion: 'serenazgo', categorias: ['vandalismo'] });
    const otra = await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'] });
    const inc = await registrarIncidente(app, prisma, { categoriaId: 'vandalismo', descripcion: 'Rompieron las lunas de un auto' });
    await procesar();
    const [a, b] = await Promise.all(pnp.operadores.map((o) => cookieInstitucional(app, o.correo)));
    const s = await cookieInstitucional(app, ser.operadores[0]!.correo);
    const ajeno = await cookieInstitucional(app, otra.operadores[0]!.correo);

    // Sin asumir y apoyo: 403.
    expect((await corregir(a!, inc.id, 'robo')).body.error.code).toBe('ASIGNACION_REQUERIDA');
    await asumir(a!, inc.id);
    expect((await corregir(b!, inc.id, 'robo')).body.error.code).toBe('ASIGNACION_REQUERIDA');
    expect((await corregir(s, inc.id, 'robo')).body.error.code).toBe('NO_PRINCIPAL');
    // No participante: el mismo 404 de la bandeja.
    expect((await corregir(ajeno, inc.id, 'robo')).status).toBe(404);
    // Cuerpo y categoria.
    for (const cuerpo of [{ categoriaId: 'robo' }, { categoriaId: 'robo', motivo: 'corto' }, { categoriaId: 'robo', motivo: MOTIVO, extra: 1 }, { categoriaId: 'inexistente', motivo: MOTIVO }]) {
      expect((await post(a!, `${BASE}/${inc.id}/categoria`, cuerpo)).status).toBe(400);
    }
    await prisma.categoria.update({ where: { id: 'asalto' }, data: { activa: false } });
    try {
      expect((await corregir(a!, inc.id, 'asalto')).body.error.fields).toHaveProperty('categoriaId');
    } finally {
      await prisma.categoria.update({ where: { id: 'asalto' }, data: { activa: true } });
    }
    expect((await corregir(a!, inc.id, 'vandalismo')).body.error.code).toBe('CATEGORIA_SIN_CAMBIO');
    // Administrador y sin sesion.
    expect((await request(app).post(`${BASE}/${inc.id}/categoria`).set('Origin', ORIGEN_WEB_PRUEBA).send({ categoriaId: 'robo', motivo: MOTIVO })).status).toBe(401);

    // Cerrado: 409 y nada cambia.
    expect((await post(a!, `${BASE}/${inc.id}/transiciones`, {
      accion: 'cerrar', estadoEsperado: 'EN_REVISION', resultado: 'DESCARTADO', motivo: MOTIVO, resumenCiudadano: 'Se revisó y no corresponde atender.',
    })).status).toBe(200);
    expect((await corregir(a!, inc.id, 'robo')).body.error.code).toBe('INCIDENTE_CERRADO');
    expect((await prisma.enrutamientoIncidente.findUniqueOrThrow({ where: { incidenteId: inc.id } })).categoriaId).toBe('vandalismo');
    expect(await prisma.historialIncidente.count({ where: { incidenteId: inc.id, accion: 'categoria' } })).toBe(0);
  });

  it('un duplicado vinculado no se corrige', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'asalto'], operadores: ['activo', 'activo'] });
    const principal = await registrarIncidente(app, prisma);
    const dup = await registrarIncidente(app, prisma, { descripcion: 'Otro reporte del mismo robo en la esquina' });
    await procesar();
    const a = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    await asumir(a, principal.id);
    await asumir(a, dup.id);
    expect((await post(a, `${BASE}/${dup.id}/vinculo`, { referenciaPrincipal: principal.referencia, motivo: MOTIVO })).status).toBe(200);
    expect((await corregir(a, dup.id, 'asalto')).body.error.code).toBe('INCIDENTE_VINCULADO');
  });
});
