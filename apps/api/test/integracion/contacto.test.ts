import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { CLAVE, crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA, RUTA_LOGIN } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, registrarIncidente, PUNTO_DIS01 } from './fixtures-enrutamiento';

/**
 * consolidacion-telefono-contacto (tareas 1.1 y 2.1; spec consultas/contacto-informante, documento
 * 11 §1): el telefono del informante solo para el responsable de la principal, con el caso abierto y
 * sin vinculo, con cada entrega auditada y sin el numero en ninguna otra vista ni en los logs.
 */
const arnes = crearArnes({ enrutar: true });
const { app, prisma, procesador, logger, modulo } = arnes;
const BASE = '/api/v1/operador/incidentes';
const TEL_INVITADO = '987654321';
const TEL_CUENTA = '912345678';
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
  await procesador.procesarPendientes();
}
const post = (cookie: string, ruta: string, cuerpo?: unknown) => {
  const r = request(app).post(ruta).set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA);
  return cuerpo === undefined ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
};
const contacto = (cookie: string, id: string) => request(app).get(`${BASE}/${id}/contacto`).set('Cookie', cookie);

/** Ciudadano con cuenta, telefono y (opcionalmente) autorizacion de compartirlo. */
async function ciudadano(autoriza: boolean) {
  const cuenta = await crearCuentaDePrueba(prisma, { rol: 'ciudadano' });
  await prisma.usuario.update({
    where: { id: cuenta.id },
    data: { telefono: TEL_CUENTA, telefonoCompartirConsentidoAt: autoriza ? new Date() : null },
  });
  const token = (await request(app).post(RUTA_LOGIN).send({ correo: cuenta.correo, contrasena: CLAVE })).body.token as string;
  return { ...cuenta, token };
}

async function registrarConCuenta(token: string) {
  const res = await request(app)
    .post('/api/v1/incidentes')
    .set('Content-Type', 'application/json')
    .set('Idempotency-Key', randomUUID())
    .set('Authorization', `Bearer ${token}`)
    .send(JSON.stringify({
      categoriaId: 'robo',
      descripcion: 'Me arrebataron el celular en la esquina',
      ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60_000).toISOString() },
      punto: PUNTO_DIS01,
    }));
  if (res.status !== 201) throw new Error(`Registro con cuenta fallido: ${res.status}`);
  return prisma.incidente.findUniqueOrThrow({ where: { referencia: res.body.referencia } });
}

/** PNP con dos operadores (sin asignacion automatica): A asume, B no. */
async function escenario() {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
  const [a, b] = await Promise.all(pnp.operadores.map((o) => cookieInstitucional(app, o.correo)));
  return { pnp, a: a!, b: b! };
}

describe('Identidad: telefono autorizado (tarea 1.1)', () => {
  it('solo devuelve el telefono de una cuenta ciudadana activa con autorizacion vigente', async () => {
    const autorizada = await ciudadano(true);
    const sinAutorizacion = await ciudadano(false);
    const sinTelefono = await crearCuentaDePrueba(prisma, { rol: 'ciudadano' });
    const suspendida = await ciudadano(true);
    await prisma.usuario.update({ where: { id: suspendida.id }, data: { estado: 'suspendido' } });
    const operador = await crearCuentaDePrueba(prisma, { rol: 'operador' });

    expect(await modulo.telefonoAutorizado(autorizada.id)).toBe(TEL_CUENTA);
    expect(await modulo.telefonoAutorizado(sinAutorizacion.id)).toBeNull();
    expect(await modulo.telefonoAutorizado(sinTelefono.id)).toBeNull();
    expect(await modulo.telefonoAutorizado(suspendida.id)).toBeNull();
    expect(await modulo.telefonoAutorizado(operador.id)).toBeNull();
    expect(await modulo.telefonoAutorizado('00000000-0000-4000-8000-000000000000')).toBeNull();

    // Revocar despues: la siguiente lectura ya no lo devuelve.
    await prisma.usuario.update({ where: { id: autorizada.id }, data: { telefonoCompartirConsentidoAt: null } });
    expect(await modulo.telefonoAutorizado(autorizada.id)).toBeNull();
  });
});

describe('contacto del informante (tarea 2.1)', () => {
  it('invitado: el responsable de la principal recibe el telefono y cada entrega queda auditada sin el numero', async () => {
    const { a } = await escenario();
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    await post(a, `${BASE}/${inc.id}/asumir`);

    const r = await contacto(a, inc.id);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body).toEqual({ modalidad: 'invitado', telefono: TEL_INVITADO, motivo: null });
    await contacto(a, inc.id);

    const accesos = await prisma.accesoContacto.findMany({ where: { incidenteId: inc.id } });
    expect(accesos).toHaveLength(2);
    expect(accesos.every((x) => x.modalidad === 'invitado')).toBe(true);
    expect(JSON.stringify(accesos)).not.toContain(TEL_INVITADO);
  });

  it('cuenta: con autorizacion vigente entrega el telefono del perfil; tras revocar, no_compartido sin registrar entrega', async () => {
    const { a } = await escenario();
    const c = await ciudadano(true);
    const inc = await registrarConCuenta(c.token);
    await enrutarTodo();
    await post(a, `${BASE}/${inc.id}/asumir`);

    expect((await contacto(a, inc.id)).body).toEqual({ modalidad: 'cuenta', telefono: TEL_CUENTA, motivo: null });
    await prisma.usuario.update({ where: { id: c.id }, data: { telefonoCompartirConsentidoAt: null } });
    expect((await contacto(a, inc.id)).body).toEqual({ modalidad: 'cuenta', telefono: null, motivo: 'no_compartido' });
    expect(await prisma.accesoContacto.count({ where: { incidenteId: inc.id } })).toBe(1);
  });

  it('otro operador de la principal y la institucion de apoyo: 403 no_responsable', async () => {
    const { a, b } = await escenario();
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    await post(a, `${BASE}/${inc.id}/asumir`);
    const r = await contacto(b, inc.id);
    expect(r.status).toBe(403);
    expect(r.body.error).toMatchObject({ code: 'CONTACTO_RESTRINGIDO', motivo: 'no_responsable' });
    expect(JSON.stringify(r.body)).not.toContain(TEL_INVITADO);

    // Accidente con heridos: SAMU principal y PNP simultanea con responsable propio.
    await crearSedeDePrueba(prisma, { institucion: 'samu', categorias: ['accidente-transito'], operadores: ['activo', 'activo'] });
    const pnpAcc = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['accidente-transito'] });
    const acc = await registrarIncidente(app, prisma, { categoriaId: 'accidente-transito', descripcion: 'Choque con heridos en la avenida', heridos: 'si' });
    await enrutarTodo();
    const opPnp = await cookieInstitucional(app, pnpAcc.operadores[0]!.correo);
    await post(opPnp, `${BASE}/${acc.id}/asumir`);
    const apoyo = await contacto(opPnp, acc.id);
    expect(apoyo.status).toBe(403);
    expect(apoyo.body.error.motivo).toBe('no_responsable');
    expect(await prisma.accesoContacto.count()).toBe(0);
  });

  it('caso cerrado: 403 cerrado', async () => {
    const { a } = await escenario();
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    await post(a, `${BASE}/${inc.id}/asumir`);
    const cierre = await post(a, `${BASE}/${inc.id}/transiciones`, {
      accion: 'cerrar', estadoEsperado: 'EN_REVISION', resultado: 'DESCARTADO', motivo: MOTIVO, resumenCiudadano: 'El hecho no pudo confirmarse.',
    });
    expect(cierre.status).toBe(200);
    const r = await contacto(a, inc.id);
    expect(r.status).toBe(403);
    expect(r.body.error.motivo).toBe('cerrado');
  });

  it('duplicado vinculado: 403 vinculado; el principal sigue dando su propio telefono', async () => {
    const { a } = await escenario();
    const principal = await registrarIncidente(app, prisma);
    const dup = await registrarIncidente(app, prisma, { telefonoContacto: '955555555' });
    await enrutarTodo();
    await post(a, `${BASE}/${principal.id}/asumir`);
    await post(a, `${BASE}/${dup.id}/asumir`);
    expect((await post(a, `${BASE}/${dup.id}/vinculo`, { referenciaPrincipal: principal.referencia, motivo: MOTIVO })).status).toBe(200);

    const r = await contacto(a, dup.id);
    expect(r.status).toBe(403);
    expect(r.body.error.motivo).toBe('vinculado');
    expect(JSON.stringify(r.body)).not.toContain('955555555');
    expect((await contacto(a, principal.id)).body.telefono).toBe(TEL_INVITADO);
  });

  it('no participante e inexistente: el mismo 404; administrador y ciudadano: 403; sin sesion: 401', async () => {
    const { a } = await escenario();
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    await post(a, `${BASE}/${inc.id}/asumir`);
    const ajena = await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'] });
    const op = await cookieInstitucional(app, ajena.operadores[0]!.correo);
    const sinParticipar = await contacto(op, inc.id);
    const inexistente = await contacto(op, '00000000-0000-4000-8000-000000000000');
    const malformado = await contacto(op, 'no-es-un-id');
    for (const x of [sinParticipar, inexistente, malformado]) {
      expect(x.status).toBe(404);
      expect({ ...x.body.error, requestId: undefined }).toEqual({ code: 'NOT_FOUND', message: 'Incidente no disponible.', requestId: undefined });
    }

    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    expect((await contacto(await cookieInstitucional(app, admin.correo), inc.id)).status).toBe(403);
    const c = await ciudadano(true);
    expect((await request(app).get(`${BASE}/${inc.id}/contacto`).set('Authorization', `Bearer ${c.token}`)).status).toBe(403);
    expect((await request(app).get(`${BASE}/${inc.id}/contacto`)).status).toBe(401);
    expect((await request(app).post(`${BASE}/${inc.id}/contacto`).set('Cookie', a).set('Origin', ORIGEN_WEB_PRUEBA)).status).toBe(405);
    expect(await prisma.accesoContacto.count()).toBe(0);
  });

  it('el numero no aparece en la bandeja, el resumen ni los logs', async () => {
    const { a } = await escenario();
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    await post(a, `${BASE}/${inc.id}/asumir`);
    expect((await contacto(a, inc.id)).body.telefono).toBe(TEL_INVITADO);
    const bandeja = await request(app).get(BASE).set('Cookie', a);
    const resumen = await request(app).get(`${BASE}/${inc.id}`).set('Cookie', a);
    expect(bandeja.status).toBe(200);
    expect(resumen.status).toBe(200);
    expect(JSON.stringify(bandeja.body)).not.toContain(TEL_INVITADO);
    expect(JSON.stringify(resumen.body)).not.toContain(TEL_INVITADO);
    expect(logger.texto()).not.toContain(TEL_INVITADO);
  });
});
