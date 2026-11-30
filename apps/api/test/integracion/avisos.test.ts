import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { CLAVE, crearArnes, crearCuentaDePrueba, limpiarBd, ORIGEN_WEB_PRUEBA, RUTA_LOGIN, RUTA_REGISTRO } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, PUNTO_DIS01, PUNTO_FUERA, registrarIncidente } from './fixtures-enrutamiento';
import { ProcesadorEntregas } from '../../src/compartido/eventos/procesador-entregas';
import { LoggerSilencioso } from '../../src/compartido/logger';
import type { ConsumidorEventos } from '../../src/compartido/eventos/eventos';
import { CONSUMIDOR_AVISOS } from '../../src/modules/alertas';

/**
 * P8: avisos por usuario y hecho contra PostgreSQL y por HTTP.
 * - **Grupo A:** EQ-07, EQ-10 y EQ-14; destinatarios, contenido sin datos privados, lectura y vencimiento.
 * - **Grupo B:** preventivas por distrito y categoria.
 * - **Grupo C:** cercania (EQ-18).
 */
let ahora: Date | null = null;
const reloj = () => ahora ?? new Date();
const arnes = crearArnes({ enrutar: true, avisos: true, ahoraAlertas: reloj, ahoraPublicacion: reloj });
const { app, prisma, procesador } = arnes;
/** Misma base, sin consumidores de Alertas: simula una API que se detiene antes de crear avisos. */
const sinAvisos = crearArnes({ enrutar: true, ahoraPublicacion: reloj, prisma });
const INC = '/api/v1/operador/incidentes';
const MOTIVO = 'Confirmado por llamada al lugar';
const RESUMEN = 'La PNP acudió y atendió el caso.';
const DESCRIPCION = 'Me arrebataron el celular en la esquina';

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  ahora = null;
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

/** Procesa hasta vaciar: los avisos pueden depender de hechos publicados por otros consumidores. */
async function procesarTodo(p: ProcesadorEntregas = procesador): Promise<void> {
  await procesador.esperarReposo();
  for (let i = 0; i < 10 && (await p.procesarPendientes()) > 0; i++);
}

async function ciudadano(): Promise<{ id: string; token: string }> {
  const correo = `c-${randomUUID().slice(0, 8)}@ejemplo.com`;
  const alta = await request(app).post(RUTA_REGISTRO).send({ nombre: 'Rosa', correo, contrasena: CLAVE });
  const login = await request(app).post(RUTA_LOGIN).send({ correo, contrasena: CLAVE });
  return { id: alta.body.usuario.id as string, token: login.body.token as string };
}

/** Registra con cuenta (Bearer) o como invitado. */
async function registrar(token: string | null, extra: Record<string, unknown> = {}) {
  let r = request(app).post('/api/v1/incidentes').set('Content-Type', 'application/json').set('Idempotency-Key', randomUUID());
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  const res = await r.send(JSON.stringify({
    categoriaId: 'robo',
    descripcion: DESCRIPCION,
    ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60_000).toISOString() },
    punto: PUNTO_DIS01,
    ...(token ? {} : { telefonoContacto: '987654321' }),
    ...extra,
  }));
  if (res.status !== 201) throw new Error(`Registro fallido: ${res.status} ${JSON.stringify(res.body)}`);
  return prisma.incidente.findUniqueOrThrow({ where: { referencia: res.body.referencia } });
}

const post = (cookie: string, ruta: string, cuerpo?: unknown) => {
  const r = request(app).post(ruta).set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA);
  return cuerpo === undefined ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
};
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const avisosDe = (usuarioId: string) => prisma.aviso.findMany({ where: { usuarioId }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }] });
const preferencias = (token: string, cuerpo: unknown) =>
  request(app).put('/api/v1/ciudadano/alertas/preferencias').set(bearer(token)).set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));

const TODAS = ['robo', 'agresion', 'vandalismo', 'accidente-transito'];
const prefs = (extra: Record<string, unknown> = {}) => ({
  preventivasActivas: true,
  distritos: ['DIS-01'],
  categorias: TODAS,
  cercaniaActiva: false,
  seguimientoActivo: true,
  ...extra,
});

describe('avisos de operadores y administradores (grupo A)', () => {
  it('EQ-10: SAMU principal y PNP apoyo; un aviso por operador, sin duplicar al repetir ni al reiniciar', async () => {
    const samu = await crearSedeDePrueba(prisma, { institucion: 'samu', categorias: ['accidente-transito'], operadores: ['activo', 'activo'] });
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['accidente-transito'], operadores: ['activo', 'activo', 'suspendido'] });
    const inc = await registrarIncidente(app, prisma, { categoriaId: 'accidente-transito', descripcion: 'Choque con heridos en la avenida', heridos: 'si' });
    await procesarTodo();

    for (const op of samu.operadores) {
      const [a] = await avisosDe(op.id);
      expect(a).toMatchObject({ tipo: 'OPERADOR_CASO_NUEVO', incidenteId: inc.id });
      expect(a!.mensaje).toContain('SAMU participa como principal');
    }
    for (const op of pnp.operadores.slice(0, 2)) {
      const lista = await avisosDe(op.id);
      expect(lista).toHaveLength(1);
      expect(lista[0]!.mensaje).toContain('PNP participa como de apoyo');
    }
    expect(await avisosDe(pnp.operadores[2]!.id)).toHaveLength(0);

    // Entrega repetida (EQ-07) y reinicio con un procesador nuevo (EQ-14): sin duplicados.
    await prisma.$executeRaw`UPDATE entregas_evento SET estado = 'pendiente', procesada_en = NULL, intentos = 0 WHERE consumidor = ${CONSUMIDOR_AVISOS}`;
    const reiniciado = new ProcesadorEntregas(prisma, arnes.alertas.consumidores(), new LoggerSilencioso());
    await procesarTodo(reiniciado);
    expect(await prisma.aviso.count()).toBe(4);
  });

  it('EQ-14: el barrido tras un reinicio crea los avisos pendientes de hechos confirmados', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
    // Solo enruta; los avisos quedan pendientes como si la API se detuviera antes de crearlos.
    await registrarIncidente(sinAvisos.app, prisma);
    await sinAvisos.procesador.esperarReposo();
    for (let i = 0; i < 5 && (await sinAvisos.procesador.procesarPendientes()) > 0; i++);
    expect(await prisma.aviso.count()).toBe(0);
    const reiniciado = new ProcesadorEntregas(prisma, [arnes.enrutamiento.consumidor(), ...arnes.alertas.consumidores()], new LoggerSilencioso());
    for (let i = 0; i < 5 && (await reiniciado.procesarPendientes()) > 0; i++);
    expect((await prisma.aviso.findMany()).map((a) => a.usuarioId).sort()).toEqual(pnp.operadores.map((o) => o.id).sort());
  });

  it('EQ-07: un fallo transitorio queda registrado con su intento y se completa al reintentar', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
    const [real] = arnes.alertas.consumidores();
    let fallar = true;
    const inestable: ConsumidorEventos = {
      ...real!,
      async manejar(e) {
        if (fallar) {
          fallar = false;
          throw new Error('BaseNoDisponible');
        }
        return real!.manejar(e);
      },
    };
    const p = new ProcesadorEntregas(prisma, [arnes.enrutamiento.consumidor(), inestable], new LoggerSilencioso(), { esperaBaseMs: 0 });
    await registrarIncidente(sinAvisos.app, prisma);
    await sinAvisos.procesador.esperarReposo();
    for (let i = 0; i < 5 && (await p.procesarPendientes()) > 0; i++);
    const fallida = await prisma.entregaEvento.findFirstOrThrow({ where: { consumidor: CONSUMIDOR_AVISOS, ultimoError: null, intentos: 2 } });
    expect(fallida.estado).toBe('procesada');
    expect(await prisma.aviso.count({ where: { usuarioId: { in: pnp.operadores.map((o) => o.id) } } })).toBe(2);
  });

  it('asignacion automatica, reasignacion y liberacion avisan al operador sin el motivo del administrador', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesarTodo();
    const [unico] = pnp.operadores;
    // Enrutar y asignar ocurren en la misma transaccion: mismo instante, orden indistinto.
    expect((await avisosDe(unico!.id)).map((a) => a.tipo).sort()).toEqual(['OPERADOR_ASIGNACION', 'OPERADOR_CASO_NUEVO']);

    const otro = await crearCuentaDePrueba(prisma, { rol: 'operador' });
    await prisma.pertenenciaOperador.create({ data: { usuarioId: otro.id, sedeId: pnp.id } });
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const cookieAdmin = await cookieInstitucional(app, admin.correo);
    const asignacion = await prisma.asignacionIncidente.findFirstOrThrow({ where: { incidenteId: inc.id, activa: true } });
    const motivoAdmin = 'Cambio de turno solicitado por la sede';
    expect((await post(cookieAdmin, `/api/v1/admin/asignaciones/${asignacion.id}/reasignar`, { operadorId: otro.id, motivo: motivoAdmin })).status).toBe(200);
    await procesarTodo();
    expect((await avisosDe(otro.id)).map((a) => a.tipo)).toEqual(['OPERADOR_ASIGNACION']);
    const deUnico = await avisosDe(unico!.id);
    expect(deUnico.map((a) => a.tipo).sort()).toEqual(['OPERADOR_ASIGNACION', 'OPERADOR_CASO_NUEVO', 'OPERADOR_REASIGNACION']);
    expect(JSON.stringify(deUnico)).not.toContain(motivoAdmin);

    const nueva = await prisma.asignacionIncidente.findFirstOrThrow({ where: { incidenteId: inc.id, activa: true } });
    expect((await post(cookieAdmin, `/api/v1/admin/asignaciones/${nueva.id}/liberar`, { motivo: motivoAdmin })).status).toBe(200);
    await procesarTodo();
    expect((await avisosDe(otro.id)).map((a) => a.tipo)).toEqual(['OPERADOR_ASIGNACION', 'OPERADOR_LIBERACION']);
  });

  it('designacion pendiente: cada administrador activo recibe un aviso, uno por incidente', async () => {
    const admin = await crearCuentaDePrueba(prisma, { rol: 'administrador' });
    const suspendido = await crearCuentaDePrueba(prisma, { rol: 'administrador', estado: 'suspendido' });
    const inc = await registrarIncidente(app, prisma, { punto: PUNTO_FUERA });
    await procesarTodo();
    const [a] = await avisosDe(admin.id);
    expect(a).toMatchObject({ tipo: 'ADMIN_DESIGNACION', incidenteId: inc.id });
    expect(a!.mensaje).toContain('el distrito está pendiente');
    expect(await avisosDe(suspendido.id)).toHaveLength(0);
  });
});

describe('avisos al autor (grupo A)', () => {
  it('cambios de estado y cierre al autor con cuenta, sin motivo ni resumen; el invitado no recibe', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
    const c = await ciudadano();
    const inc = await registrar(c.token);
    const invitado = await registrar(null);
    await procesarTodo();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    for (const id of [inc.id, invitado.id]) expect((await post(op, `${INC}/${id}/asumir`)).status).toBe(201);
    expect((await post(op, `${INC}/${inc.id}/transiciones`, { accion: 'iniciar_atencion', estadoEsperado: 'EN_REVISION' })).status).toBe(200);
    const cierre = { accion: 'cerrar', estadoEsperado: 'EN_ATENCION', resultado: 'ATENDIDO', motivo: MOTIVO, resumenCiudadano: RESUMEN };
    expect((await post(op, `${INC}/${inc.id}/transiciones`, cierre)).status).toBe(200);
    await procesarTodo();

    const lista = await avisosDe(c.id);
    expect(lista.map((a) => a.mensaje)).toEqual([
      `${inc.referencia} · Robo: En revisión.`,
      `${inc.referencia} · Robo: En atención.`,
      `${inc.referencia} · Robo: Cerrado · Atendido.`,
    ]);
    expect(lista.every((a) => a.referencia === inc.referencia)).toBe(true);
    const http = await request(app).get('/api/v1/avisos').set(bearer(c.token));
    expect(Object.keys(http.body.datos[0]).sort()).toEqual(['creadoEn', 'id', 'incidenteId', 'leido', 'mensaje', 'referencia', 'tipo', 'titulo']);
    const texto = JSON.stringify(lista);
    for (const privado of [MOTIVO, RESUMEN, DESCRIPCION, '987654321']) expect(texto).not.toContain(privado);
    // El invitado no tiene cuenta: solo los operadores reciben avisos de su caso.
    const delInvitado = await prisma.aviso.findMany({ where: { incidenteId: invitado.id } });
    expect(delInvitado.every((a) => a.tipo.startsWith('OPERADOR_'))).toBe(true);
  });

  it('con el seguimiento desactivado no recibe avisos de autor', async () => {
    await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo'] });
    const c = await ciudadano();
    expect((await preferencias(c.token, prefs({ preventivasActivas: false, seguimientoActivo: false }))).status).toBe(200);
    await registrar(c.token);
    await procesarTodo();
    expect(await avisosDe(c.id)).toHaveLength(0);
  });
});

describe('lectura por usuario y API (grupo A)', () => {
  it('lista cerrada de campos, contador, lectura propia, 404 ajeno, CSRF del panel y 401', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
    const inc = await registrarIncidente(app, prisma);
    await procesarTodo();
    const [a, b] = await Promise.all(pnp.operadores.map((o) => cookieInstitucional(app, o.correo)));

    const lista = await request(app).get('/api/v1/avisos?noLeidos=true').set('Cookie', a!);
    expect(lista.status).toBe(200);
    expect(lista.headers['cache-control']).toBe('no-store');
    const [aviso] = lista.body.datos;
    expect(Object.keys(aviso).sort()).toEqual(['creadoEn', 'id', 'incidenteId', 'leido', 'mensaje', 'tipo', 'titulo']);
    expect(aviso).toMatchObject({ tipo: 'OPERADOR_CASO_NUEVO', incidenteId: inc.id, leido: false });
    expect((await request(app).get('/api/v1/avisos/contador').set('Cookie', b!)).body).toEqual({ noLeidos: 1 });

    // Sin Origin (CSRF) no se marca; con Origin si, y la lectura de a no cambia la de b.
    expect((await request(app).post(`/api/v1/avisos/${aviso.id}/lectura`).set('Cookie', a!)).status).toBe(403);
    expect((await post(a!, `/api/v1/avisos/${aviso.id}/lectura`)).status).toBe(204);
    expect((await post(a!, `/api/v1/avisos/${aviso.id}/lectura`)).status).toBe(204);
    expect((await request(app).get('/api/v1/avisos/contador').set('Cookie', a!)).body).toEqual({ noLeidos: 0 });
    expect((await request(app).get('/api/v1/avisos/contador').set('Cookie', b!)).body).toEqual({ noLeidos: 1 });
    expect((await post(b!, `/api/v1/avisos/${aviso.id}/lectura`)).status).toBe(404);
    expect((await post(b!, '/api/v1/avisos/no-es-uuid/lectura')).status).toBe(404);
    expect((await post(b!, '/api/v1/avisos/lectura')).body).toEqual({ marcados: 1 });
    expect((await request(app).get('/api/v1/avisos?noLeidos=true').set('Cookie', b!)).body.datos).toEqual([]);

    expect((await request(app).get('/api/v1/avisos')).status).toBe(401);
    expect((await request(app).get('/api/v1/avisos').set('Authorization', 'Bearer invalido')).status).toBe(401);
    expect((await request(app).get('/api/v1/avisos?limite=0').set('Cookie', a!)).status).toBe(400);
    expect((await post(a!, `/api/v1/avisos/${aviso.id}/lectura`, { x: 1 })).status).toBe(400);
  });

  it('vencen a los 90 dias: no se sirven y la limpieza los borra', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo'] });
    await registrarIncidente(app, prisma);
    await procesarTodo();
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await request(app).get('/api/v1/avisos/contador').set('Cookie', op)).body.noLeidos).toBe(2);
    ahora = new Date(Date.now() + 91 * 24 * 60 * 60 * 1000);
    expect((await request(app).get('/api/v1/avisos').set('Cookie', op)).body.datos).toEqual([]);
    expect((await request(app).get('/api/v1/avisos/contador').set('Cookie', op)).body.noLeidos).toBe(0);
    expect((await arnes.alertas.limpieza.ejecutar()).avisos).toBe(2);
    expect(await prisma.aviso.count()).toBe(0);
  });
});

/** PNP con dos operadores; incidente con cuenta del autor, asumido y verificado (publica al verificar). */
async function publicarIncidente(datos: Record<string, unknown> = {}, autor: string | null = null) {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'agresion'], operadores: ['activo', 'activo'] });
  const inc = await registrar(autor, datos);
  await procesarTodo();
  const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
  expect((await post(op, `${INC}/${inc.id}/asumir`)).status).toBe(201);
  return {
    inc,
    op,
    verificar: async () => {
      expect((await post(op, `${INC}/${inc.id}/verificacion`, { valor: 'VERIFICADO', motivo: MOTIVO, estadoEsperado: 'EN_REVISION' })).status).toBe(200);
    },
  };
}

describe('preferencias y preventivas por distrito (grupo B)', () => {
  it('valores iniciales, 422, 403 a cuentas institucionales y sin coordenadas en la respuesta', async () => {
    const c = await ciudadano();
    const ini = await request(app).get('/api/v1/ciudadano/alertas/preferencias').set(bearer(c.token));
    expect(ini.status).toBe(200);
    expect(ini.body).toMatchObject({ preventivasActivas: false, distritos: [], cercaniaActiva: false, seguimientoActivo: true, ubicacion: null });
    expect(ini.body.categorias).toHaveLength(16);
    expect((await preferencias(c.token, prefs({ distritos: ['DIS-99'] }))).status).toBe(422);
    expect((await preferencias(c.token, prefs({ distritos: ['DIS-01', 'DIS-01'] }))).status).toBe(422);
    expect((await preferencias(c.token, prefs({ categorias: ['no-existe'] }))).status).toBe(422);
    expect((await preferencias(c.token, { ...prefs(), extra: true })).status).toBe(422);
    expect((await request(app).put('/api/v1/ciudadano/alertas/preferencias').set(bearer(c.token)).send('x')).status).toBe(415);
    const ok = await preferencias(c.token, prefs());
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ preventivasActivas: true, distritos: ['DIS-01'] });
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', operadores: ['activo'] });
    const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
    expect((await request(app).get('/api/v1/ciudadano/alertas/preferencias').set('Cookie', op)).status).toBe(403);
    expect((await request(app).get('/api/v1/ciudadano/alertas/preferencias')).status).toBe(401);
  });

  it('suscripcion por distrito y categoria: un aviso sin identificador interno; el autor no recibe el suyo', async () => {
    const [vecino, sinCategoria, apagado, autor] = await Promise.all([ciudadano(), ciudadano(), ciudadano(), ciudadano()]);
    await preferencias(vecino.token, prefs());
    await preferencias(sinCategoria.token, prefs({ categorias: ['vandalismo'] }));
    await preferencias(apagado.token, prefs({ preventivasActivas: false }));
    await preferencias(autor.token, prefs());
    const { inc, verificar } = await publicarIncidente({}, autor.token);
    await verificar();
    await procesarTodo();

    const [aviso] = await avisosDe(vecino.id);
    expect(aviso).toMatchObject({ tipo: 'PREVENTIVA', distritoId: 'DIS-01', clave: `prev:${inc.id}` });
    expect(aviso!.titulo).toMatch(/^Robo en /);
    const http = await request(app).get('/api/v1/avisos').set(bearer(vecino.token));
    expect(http.body.datos[0]).not.toHaveProperty('incidenteId');
    expect(http.body.datos[0].distritoId).toBe('DIS-01');
    expect(JSON.stringify(http.body)).not.toContain(inc.referencia);
    expect(await avisosDe(sinCategoria.id)).toHaveLength(0);
    expect(await avisosDe(apagado.id)).toHaveLength(0);
    expect((await avisosDe(autor.id)).some((a) => a.tipo === 'PREVENTIVA')).toBe(false);
  });

  it('caducidad: ocurrido hace 30 h o retirado antes de procesar no avisa; republicar no duplica', async () => {
    const vecino = await ciudadano();
    await preferencias(vecino.token, prefs());
    const antiguo = await publicarIncidente({ ocurrencia: { modo: 'antes', instante: new Date(Date.now() - 30 * 3600_000).toISOString() } });
    await antiguo.verificar();
    await procesarTodo();
    expect(await avisosDe(vecino.id)).toHaveLength(0);

    await limpiarBd(prisma);
    await activarTerritorio(prisma);
    const v2 = await ciudadano();
    await preferencias(v2.token, prefs());
    const caso = await publicarIncidente();
    // Verificar y retirar con la API «detenida» para Alertas (p. ej., una suspension): no hay aviso obsoleto.
    const verificacion = { valor: 'VERIFICADO', motivo: MOTIVO, estadoEsperado: 'EN_REVISION' };
    const enPausa = (ruta: string, cuerpo: unknown) =>
      request(sinAvisos.app).post(ruta).set('Cookie', caso.op).set('Origin', ORIGEN_WEB_PRUEBA).set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
    expect((await enPausa(`${INC}/${caso.inc.id}/verificacion`, verificacion)).status).toBe(200);
    expect((await enPausa(`${INC}/${caso.inc.id}/publicacion/retiro`, { motivo: MOTIVO })).status).toBe(200);
    await sinAvisos.procesador.esperarReposo();
    const reanudado = new ProcesadorEntregas(prisma, arnes.alertas.consumidores(), new LoggerSilencioso());
    await procesarTodo(reanudado);
    expect(await avisosDe(v2.id)).toHaveLength(0);
    // Republicar ahora si avisa, y otra republicacion no duplica.
    expect((await post(caso.op, `${INC}/${caso.inc.id}/publicacion`, { estadoEsperado: 'EN_REVISION' })).status).toBe(201);
    await procesarTodo(reanudado);
    expect(await avisosDe(v2.id)).toHaveLength(1);
    await post(caso.op, `${INC}/${caso.inc.id}/publicacion/retiro`, { motivo: MOTIVO });
    await post(caso.op, `${INC}/${caso.inc.id}/publicacion`, { estadoEsperado: 'EN_REVISION' });
    await procesarTodo(reanudado);
    expect(await avisosDe(v2.id)).toHaveLength(1);
  });
});

describe('cercania con ubicacion voluntaria (grupo C, EQ-18)', () => {
  const ubicacion = (token: string, cuerpo: unknown) =>
    request(app).put('/api/v1/ciudadano/alertas/ubicacion').set(bearer(token)).set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));

  it('distrito y cercania coinciden: un solo aviso; lejos o vencida no avisa; borrar elimina la fila', async () => {
    const [ambos, cerca, lejos, vencida] = await Promise.all([ciudadano(), ciudadano(), ciudadano(), ciudadano()]);
    await preferencias(ambos.token, prefs({ cercaniaActiva: true }));
    for (const c of [cerca, lejos, vencida]) await preferencias(c.token, prefs({ distritos: [], cercaniaActiva: true }));
    // 0,0045 grados de latitud son unos 500 m; 0,02 son unos 2,2 km.
    const r = await ubicacion(ambos.token, { latitud: 1.0045, longitud: 1 });
    expect(r.status).toBe(200);
    expect(r.body.ubicacion).toMatchObject({ vigente: true });
    expect(Object.keys(r.body.ubicacion).sort()).toEqual(['actualizadaEn', 'venceEn', 'vigente']);
    await ubicacion(cerca.token, { latitud: 1.0045, longitud: 1 });
    await ubicacion(lejos.token, { latitud: 1.02, longitud: 1 });
    await ubicacion(vencida.token, { latitud: 1.0001, longitud: 1 });
    await prisma.ubicacionAlerta.update({
      where: { usuarioId: vencida.id },
      data: { compartidaEn: new Date(Date.now() - 25 * 3600_000), venceEn: new Date(Date.now() - 3600_000) },
    });
    const { verificar } = await publicarIncidente();
    await verificar();
    await procesarTodo();
    expect(await avisosDe(ambos.id)).toHaveLength(1);
    expect(await avisosDe(cerca.id)).toHaveLength(1);
    expect(await avisosDe(lejos.id)).toHaveLength(0);
    expect(await avisosDe(vencida.id)).toHaveLength(0);

    expect((await request(app).delete('/api/v1/ciudadano/alertas/ubicacion').set(bearer(cerca.token))).status).toBe(204);
    expect(await prisma.ubicacionAlerta.findUnique({ where: { usuarioId: cerca.id } })).toBeNull();
    expect((await arnes.alertas.limpieza.ejecutar()).ubicaciones).toBe(1);
  });

  it('rechaza coordenadas fuera de rango o con campos extra', async () => {
    const c = await ciudadano();
    expect((await ubicacion(c.token, { latitud: 91, longitud: 1 })).status).toBe(422);
    expect((await ubicacion(c.token, { latitud: 1, longitud: 1, precision: 5 })).status).toBe(422);
    expect((await ubicacion(c.token, { latitud: '1', longitud: 1 })).status).toBe(422);
    expect(await prisma.ubicacionAlerta.count()).toBe(0);
  });
});

describe('parametros vigentes de alertas (consolidacion 11, RF24)', () => {
  const ubicacion = (token: string, cuerpo: unknown) =>
    request(app).put('/api/v1/ciudadano/alertas/ubicacion').set(bearer(token)).set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
  const nuevaVersion = (radioM: number, antiguedadH: number) =>
    prisma.parametrosAlertas.create({
      data: { version: `alertas-prueba-${radioM}-${antiguedadH}`, radioM, antiguedadH, vigenteDesde: new Date(), motivo: 'Cambio de prueba del administrador' },
    });

  it('valor inicial: un incidente ocurrido hace 23 h avisa', async () => {
    const vecino = await ciudadano();
    await preferencias(vecino.token, prefs());
    const caso = await publicarIncidente({ ocurrencia: { modo: 'antes', instante: new Date(Date.now() - 23 * 3600_000).toISOString() } });
    await caso.verificar();
    await procesarTodo();
    expect(await avisosDe(vecino.id)).toHaveLength(1);
  });

  it('antiguedad configurada de 6 h: un incidente ocurrido hace 8 h no avisa, sin reiniciar la API', async () => {
    await nuevaVersion(1000, 6);
    const vecino = await ciudadano();
    await preferencias(vecino.token, prefs());
    const caso = await publicarIncidente({ ocurrencia: { modo: 'antes', instante: new Date(Date.now() - 8 * 3600_000).toISOString() } });
    await caso.verificar();
    await procesarTodo();
    expect(await avisosDe(vecino.id)).toHaveLength(0);
  });

  it('radio cambiado a 2.000 m: una ubicacion a unos 1,5 km recibe el aviso por cercania', async () => {
    const cerca = await ciudadano();
    await preferencias(cerca.token, prefs({ distritos: [], cercaniaActiva: true }));
    // 0,0135 grados de latitud son unos 1,5 km.
    await ubicacion(cerca.token, { latitud: 1.0135, longitud: 1 });
    await nuevaVersion(2000, 24);
    const { verificar } = await publicarIncidente();
    await verificar();
    await procesarTodo();
    expect(await avisosDe(cerca.id)).toHaveLength(1);
  });

  it('con el radio inicial la misma ubicacion a 1,5 km no recibe aviso', async () => {
    const cerca = await ciudadano();
    await preferencias(cerca.token, prefs({ distritos: [], cercaniaActiva: true }));
    await ubicacion(cerca.token, { latitud: 1.0135, longitud: 1 });
    const { verificar } = await publicarIncidente();
    await verificar();
    await procesarTodo();
    expect(await avisosDe(cerca.id)).toHaveLength(0);
  });
});
