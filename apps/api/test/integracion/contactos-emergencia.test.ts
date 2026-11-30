import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { crearArnes, ingresarInstitucional, limpiarBd, pedirComo } from './arnes';

/**
 * Consolidacion 11 (RF25, RF36): contactos de emergencia del administrador contra PostgreSQL aislado.
 * Se publican al guardar, sin motivo, y el contenido publico los compone en el orden de la app.
 */
const { app, prisma } = crearArnes();
const BASE = '/api/v1/administrador/contactos';
const PUBLICO = '/api/v1/publico/contenido';

const general = { institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null, fuente: 'Directorio oficial de la PNP', verificadoEn: '2026-11-28' };
const serenazgo = { institucion: 'serenazgo', nombre: 'Serenazgo de Carmen Alto', numero: '066 31-2345', distritoId: 'DIS-03', fuente: 'Municipalidad de Carmen Alto', verificadoEn: '2026-11-27' };

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limpiarBd(prisma);
});

async function admin(nombre = 'Admin Contactos') {
  return pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador', nombre)).cookie);
}

describe('contactos en el contenido publico', () => {
  it('sin contactos activos: estado pendiente y lista vacia', async () => {
    const r = await request(app).get(PUBLICO);
    expect(r.body.contactos).toEqual({ estado: 'pendiente', items: [] });
  });

  it('se publican al guardar, ordenados: todo el piloto primero y luego cada distrito', async () => {
    const a = await admin();
    expect((await a.post(BASE, serenazgo)).status).toBe(201);
    expect((await a.post(BASE, general)).status).toBe(201);
    const r = await request(app).get(PUBLICO);
    expect(r.headers['cache-control']).toBe('public, max-age=300');
    expect(r.body.contactos.estado).toBe('aprobado');
    expect(r.body.contactos.items).toEqual([
      { institucion: 'PNP', nombre: 'Central PNP', numero: '105', cobertura: 'Todo el piloto', distritoId: null, fuente: 'Directorio oficial de la PNP', verificadoAt: '2026-11-28' },
      { institucion: 'Serenazgo', nombre: 'Serenazgo de Carmen Alto', numero: '066312345', cobertura: 'Carmen Alto', distritoId: 'DIS-03', fuente: 'Municipalidad de Carmen Alto', verificadoAt: '2026-11-27' },
    ]);
    // Los textos siguen siendo los del repositorio.
    expect(r.body.version).toBeGreaterThanOrEqual(4);
  });

  it('un contacto desactivado deja de publicarse', async () => {
    const a = await admin();
    const c = await a.post(BASE, general);
    await a.patch(`${BASE}/${c.body.contacto.id}`, { activo: false });
    expect((await request(app).get(PUBLICO)).body.contactos).toEqual({ estado: 'pendiente', items: [] });
  });
});

describe('gestion por el administrador', () => {
  it('crear, editar y desactivar sin motivo; el historial registra accion, actor y fecha y nada se borra', async () => {
    const a = await admin('Ana Torres');
    const c = await a.post(BASE, general);
    expect(c.status).toBe(201);
    expect(c.headers['cache-control']).toBe('no-store');
    expect(c.body.contacto).toMatchObject({ institucion: 'pnp', nombre: 'Central PNP', numero: '105', cobertura: 'Todo el piloto', activo: true });
    const id = c.body.contacto.id as string;
    const e = await a.patch(`${BASE}/${id}`, { numero: '116' });
    expect(e.status).toBe(200);
    expect(e.body.contacto.numero).toBe('116');
    expect((await a.patch(`${BASE}/${id}`, { activo: false })).body.contacto.activo).toBe(false);
    expect((await a.patch(`${BASE}/${id}`, { activo: true })).body.contacto.activo).toBe(true);
    const l = await a.get(BASE);
    expect(l.status).toBe(200);
    expect(l.body.historial.map((h: { accion: string }) => h.accion)).toEqual(['reactivar', 'desactivar', 'editar', 'crear']);
    expect(l.body.historial[0]).toMatchObject({ contactoId: id, contacto: 'Central PNP', actorNombre: 'Ana Torres' });
    expect(await prisma.contactoEmergencia.count()).toBe(1);
  });

  it('la lista del administrador incluye los inactivos', async () => {
    const a = await admin();
    const c = await a.post(BASE, general);
    await a.post(BASE, serenazgo);
    await a.patch(`${BASE}/${c.body.contacto.id}`, { activo: false });
    const l = await a.get(BASE);
    expect(l.body.contactos.map((x: { nombre: string; activo: boolean }) => [x.nombre, x.activo])).toEqual([
      ['Central PNP', false],
      ['Serenazgo de Carmen Alto', true],
    ]);
  });

  it('422 por campo: sin fuente, numero con letras, fecha futura, distrito ajeno o campos extra', async () => {
    const a = await admin();
    const casos: [object, string][] = [
      [{ ...general, fuente: '' }, 'fuente'],
      [{ ...general, numero: '10a5' }, 'numero'],
      [{ ...general, verificadoEn: '2099-01-01' }, 'verificadoEn'],
      [{ ...general, verificadoEn: '2026-02-30' }, 'verificadoEn'],
      [{ ...general, distritoId: 'DIS-99' }, 'distritoId'],
      [{ ...general, institucion: 'ejercito' }, 'institucion'],
      [{ ...general, motivo: 'no se pide' }, 'cuerpo'],
    ];
    for (const [cuerpo, campo] of casos) {
      const r = await a.post(BASE, cuerpo);
      expect(r.status).toBe(422);
      expect(r.body.error.fields[campo]).toBeDefined();
    }
    expect(await prisma.contactoEmergencia.count()).toBe(0);
  });

  it('PATCH: 409 sin cambios, 404 inexistente y 422 al mezclar datos y estado', async () => {
    const a = await admin();
    const id = (await a.post(BASE, general)).body.contacto.id as string;
    const sin = await a.patch(`${BASE}/${id}`, { numero: '105' });
    expect(sin.status).toBe(409);
    expect(sin.body.error.code).toBe('SIN_CAMBIOS');
    expect((await a.patch(`${BASE}/00000000-0000-4000-8000-000000000000`, { activo: false })).status).toBe(404);
    expect((await a.patch(`${BASE}/x`, { activo: false })).status).toBe(404);
    expect((await a.patch(`${BASE}/${id}`, { activo: false, numero: '116' })).status).toBe(422);
    expect((await a.patch(`${BASE}/${id}`, {})).status).toBe(422);
    expect(await prisma.historialContacto.count()).toBe(1);
  });

  it('409 LIMITE_CONTACTOS al superar 50 activos', async () => {
    const a = await admin();
    const actor = (await prisma.usuario.findFirstOrThrow({ where: { rol: 'administrador' } })).id;
    await prisma.contactoEmergencia.createMany({
      data: Array.from({ length: 50 }, (_, i) => ({ institucion: 'pnp', nombre: `Contacto ${i}`, numero: '105', fuente: 'Fuente', verificadoEn: new Date('2026-11-28'), actorUsuarioId: actor })),
    });
    const r = await a.post(BASE, general);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('LIMITE_CONTACTOS');
  });

  it('401 sin sesion, 403 para el operador, 403 de origen y 405', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
    const op = pedirComo(app, (await ingresarInstitucional(app, prisma, 'operador')).cookie);
    expect((await op.get(BASE)).status).toBe(403);
    expect((await op.post(BASE, general)).status).toBe(403);
    const ad = await ingresarInstitucional(app, prisma, 'administrador');
    const sinOrigen = await request(app).post(BASE).set('Cookie', ad.cookie).send(general);
    expect(sinOrigen.status).toBe(403);
    expect(sinOrigen.body.error.code).toBe('FORBIDDEN_ORIGIN');
    expect((await pedirComo(app, ad.cookie).delete(BASE)).status).toBe(405);
    expect(await prisma.contactoEmergencia.count()).toBe(0);
  });
});
