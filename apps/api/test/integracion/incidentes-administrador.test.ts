import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { CLAVE, crearArnes, crearCuentaDePrueba, limpiarBd, RUTA_LOGIN, RUTA_REGISTRO } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, PUNTO_DIS02, registrarIncidente } from './fixtures-enrutamiento';
import { mesLima } from '../../src/modules/consultas/aplicacion/archivo-panel.port';

/**
 * Lista de incidentes del administrador (cambio panel-admin-reportes-periodo, tarea 4.1, spec
 * `consultas/incidentes-administrador`) contra PostgreSQL.
 */
const { app, prisma, procesador } = crearArnes({ enrutar: true });
const RUTA = '/api/v1/panel/admin/incidentes';
const CAMPOS_FILA = [
  'archivado', 'categoria', 'cerradoEn', 'distrito', 'estado', 'id', 'institucionPrincipal', 'primeraAsignacionEn', 'prioridad', 'prioridadOrigen',
  'referencia', 'registradoEn', 'resultado', 'sedes', 'vinculado',
];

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
const listar = (cookie: string, q = '') => request(app).get(`${RUTA}${q}`).set('Cookie', cookie);
const adminCookie = async () => cookieInstitucional(app, (await crearCuentaDePrueba(prisma, { rol: 'administrador' })).correo);

describe('lista de incidentes del administrador', () => {
  it('solo metadatos permitidos; sin descripcion, ubicacion, contacto, codigo, motivos ni operadores', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    const r = await listar(await adminCookie());
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    const fila = r.body.elementos[0];
    expect(Object.keys(fila).sort()).toEqual(CAMPOS_FILA);
    expect(fila).toMatchObject({
      id: inc.id, referencia: inc.referencia, categoria: { id: 'robo', nombre: 'Robo' }, distrito: { id: 'DIS-01' },
      institucionPrincipal: 'pnp', estado: expect.any(String), resultado: null, cerradoEn: null, vinculado: false, archivado: false,
    });
    expect(fila.sedes).toEqual([{ id: pnp.id, nombre: expect.any(String), institucion: 'pnp', papel: 'principal', archivado: false, restituidoHasta: null, restitucionId: null }]);
    const texto = JSON.stringify(r.body);
    for (const prohibido of ['arrebataron', '987654321', inc.codigo, 'latitud', 'longitud', pnp.operadores[0]!.correo]) {
      expect(texto).not.toContain(prohibido);
    }
  });

  it('sin asignacion, la primera asignacion es null; cerrado y archivado para su sede siguen en la lista', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'], operadores: ['activo', 'activo'] });
    const inc = await registrarIncidente(app, prisma);
    await enrutarTodo();
    const c = await adminCookie();
    expect((await listar(c)).body.elementos[0].primeraAsignacionEn).toBeNull();

    const cerradoEn = new Date(Date.now() - 3_600_000);
    await prisma.incidente.update({ where: { id: inc.id }, data: { estado: 'CERRADO', resultado: 'ATENDIDO', resumenCiudadano: 'La PNP acudió y atendió el caso.', cerradoEn } });
    await prisma.informeSede.create({
      data: { sedeId: pnp.id, periodo: new Date(`${mesLima(new Date())}T00:00:00.000Z`), incidentes: 1, bytes: Buffer.from('%PDF-'), sha256: 'a'.repeat(64), tamano: 5 },
    });
    const fila = (await listar(c)).body.elementos[0];
    expect(fila).toMatchObject({ id: inc.id, estado: 'CERRADO', resultado: 'ATENDIDO', cerradoEn: cerradoEn.toISOString(), archivado: true });
    expect(fila.sedes[0]).toMatchObject({ id: pnp.id, archivado: true });
  });

  it('filtros combinados en el backend, rango de mas de 366 dias y valores no admitidos: 422', async () => {
    await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'] });
    const uno = await registrarIncidente(app, prisma);
    const dos = await registrarIncidente(app, prisma, { punto: PUNTO_DIS02 });
    await enrutarTodo();
    await prisma.incidente.update({ where: { id: uno.id }, data: { estado: 'CERRADO', resultado: 'ATENDIDO', resumenCiudadano: 'La PNP acudió y atendió el caso.', cerradoEn: new Date() } });
    const c = await adminCookie();
    const ids = async (q: string) => (await listar(c, q)).body.elementos.map((e: { id: string }) => e.id);
    expect(await ids('?resultado=ATENDIDO&distritoId=DIS-01')).toEqual([uno.id]);
    expect(await ids('?distritoId=DIS-02')).toEqual([dos.id]);
    expect(await ids('?resultado=ATENDIDO&distritoId=DIS-02')).toEqual([]);
    const hoy = new Date().toISOString().slice(0, 10);
    expect(await ids(`?desde=2026-01-01&hasta=${hoy}`)).toEqual(expect.arrayContaining([uno.id, dos.id]));

    const excesivo = await listar(c, '?desde=2025-01-01&hasta=2026-02-05');
    expect(excesivo.status).toBe(422);
    expect(excesivo.body.error.campos).toEqual(['rango']);
    for (const q of ['?estado=ABIERTO', '?desde=2026-05-10&hasta=2026-05-01', '?cursor=xyz', '?otro=1']) {
      expect((await listar(c, q)).status).toBe(422);
    }
  });

  it('pagina de 50 del mas reciente al mas antiguo, sin repetidos ni omitidos', async () => {
    await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    for (let i = 0; i < 53; i++) await registrarIncidente(app, prisma);
    await enrutarTodo();
    // Dos con el mismo instante: desempata el identificador.
    const [a, b] = await prisma.incidente.findMany({ take: 2 });
    await prisma.incidente.updateMany({ where: { id: { in: [a!.id, b!.id] } }, data: { registradoEn: new Date(Date.now() - 1000) } });
    const c = await adminCookie();
    const vistos: string[] = [];
    let cursor: string | null = null;
    let paginas = 0;
    do {
      const r = await listar(c, cursor ? `?cursor=${cursor}` : '');
      expect(r.body.elementos.length).toBeLessThanOrEqual(50);
      vistos.push(...r.body.elementos.map((e: { id: string }) => e.id));
      cursor = r.body.siguiente;
      paginas += 1;
    } while (cursor);
    expect(paginas).toBe(2);
    const esperado = (await prisma.incidente.findMany()).sort((x, y) =>
      y.registradoEn.getTime() - x.registradoEn.getTime() || (y.id > x.id ? 1 : y.id < x.id ? -1 : 0)).map((x) => x.id);
    expect(vistos).toEqual(esperado);
  });

  it('operador y ciudadano: 403; sin sesion: 401', async () => {
    const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo'] });
    await registrarIncidente(app, prisma);
    await enrutarTodo();
    const op = await listar(await cookieInstitucional(app, pnp.operadores[0]!.correo));
    expect(op.status).toBe(403);
    expect(op.body.elementos).toBeUndefined();
    const correo = 'ciudadana-lista@correo.test';
    await request(app).post(RUTA_REGISTRO).send({ nombre: 'Rosa', correo, contrasena: CLAVE });
    const token = (await request(app).post(RUTA_LOGIN).send({ correo, contrasena: CLAVE })).body.token as string;
    expect((await request(app).get(RUTA).set('Authorization', `Bearer ${token}`)).status).toBe(403);
    expect((await request(app).get(RUTA)).status).toBe(401);
  });
});
