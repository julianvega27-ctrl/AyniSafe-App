import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { crearArnes, ingresarInstitucional, limpiarBd, pedirComo } from './arnes';
import { activarTerritorio, registrarIncidente } from './fixtures-enrutamiento';

/**
 * Consolidacion 11 (RF23): activacion y desactivacion auditadas de categorias contra PostgreSQL
 * aislado, y su efecto en el catalogo publico y en reportes nuevos.
 */
const { app, prisma } = crearArnes();
const BASE = '/api/v1/administrador/categorias';
const MOTIVO = 'Categoría duplicada en el piloto';

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

async function admin(nombre = 'Admin Categorías') {
  return pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador', nombre)).cookie);
}

describe('PATCH /administrador/categorias/{id}', () => {
  it('desactivar: el catalogo publico la marca inactiva y queda en el historial', async () => {
    const a = await admin();
    const r = await a.patch(`${BASE}/vandalismo`, { activa: false, motivo: MOTIVO });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.categoria).toEqual({ id: 'vandalismo', nombre: 'Vandalismo', orden: 15, activa: false });
    const publico = await request(app).get('/api/v1/publico/categorias');
    expect(publico.body.categorias.find((c: { id: string }) => c.id === 'vandalismo').activa).toBe(false);
    const h = await a.get(BASE);
    expect(h.body.historial).toEqual([
      expect.objectContaining({ categoriaId: 'vandalismo', categoria: 'Vandalismo', activa: false, motivo: MOTIVO, actorNombre: 'Admin Categorías' }),
    ]);
  });

  it('desactivar y reactivar: el historial queda en orden descendente', async () => {
    const a = await admin();
    await a.patch(`${BASE}/vandalismo`, { activa: false, motivo: MOTIVO });
    await a.patch(`${BASE}/vandalismo`, { activa: true, motivo: 'Se restablece tras la revisión' });
    const h = await a.get(BASE);
    expect(h.body.historial.map((x: { activa: boolean }) => x.activa)).toEqual([true, false]);
    expect(h.body.categorias).toHaveLength(16);
  });

  it('409 SIN_CAMBIOS sin registrar historial', async () => {
    const a = await admin();
    const r = await a.patch(`${BASE}/robo`, { activa: true, motivo: MOTIVO });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('SIN_CAMBIOS');
    expect(await prisma.historialCategoria.count()).toBe(0);
  });

  it('409 ULTIMA_CATEGORIA_ACTIVA: la unica activa no se desactiva', async () => {
    await prisma.$executeRawUnsafe("UPDATE categorias SET activa = FALSE WHERE id <> 'robo'");
    const a = await admin();
    const r = await a.patch(`${BASE}/robo`, { activa: false, motivo: MOTIVO });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ULTIMA_CATEGORIA_ACTIVA');
    expect((await prisma.categoria.findUniqueOrThrow({ where: { id: 'robo' } })).activa).toBe(true);
  });

  it('dos desactivaciones simultaneas de las dos ultimas activas dejan una activa', async () => {
    await prisma.$executeRawUnsafe("UPDATE categorias SET activa = FALSE WHERE id NOT IN ('robo', 'asalto')");
    const a = await admin();
    const [r1, r2] = await Promise.all([
      a.patch(`${BASE}/robo`, { activa: false, motivo: MOTIVO }),
      a.patch(`${BASE}/asalto`, { activa: false, motivo: MOTIVO }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    expect(await prisma.categoria.count({ where: { activa: true } })).toBe(1);
  });

  it('404 para una categoria inexistente y 422 sin motivo o con campos extra', async () => {
    const a = await admin();
    expect((await a.patch(`${BASE}/no-existe`, { activa: false, motivo: MOTIVO })).status).toBe(404);
    expect((await a.patch(`${BASE}/Robo%20X`, { activa: false, motivo: MOTIVO })).status).toBe(404);
    for (const cuerpo of [{ activa: false }, { activa: 'no', motivo: MOTIVO }, { activa: false, motivo: MOTIVO, nombre: 'Otro' }]) {
      expect((await a.patch(`${BASE}/robo`, cuerpo)).status).toBe(422);
    }
    expect(await prisma.categoria.count({ where: { activa: true } })).toBe(16);
  });

  it('401 sin sesion, 403 para el operador, 403 de origen y 405 para otros metodos', async () => {
    expect((await request(app).get(BASE)).status).toBe(401);
    const op = pedirComo(app, (await ingresarInstitucional(app, prisma, 'operador')).cookie);
    expect((await op.patch(`${BASE}/robo`, { activa: false, motivo: MOTIVO })).status).toBe(403);
    const ad = await ingresarInstitucional(app, prisma, 'administrador');
    const sinOrigen = await request(app).patch(`${BASE}/robo`).set('Cookie', ad.cookie).send({ activa: false, motivo: MOTIVO });
    expect(sinOrigen.status).toBe(403);
    const a = pedirComo(app, ad.cookie);
    expect((await a.post(BASE, {})).status).toBe(405);
    expect((await a.delete(`${BASE}/robo`)).status).toBe(405);
    expect((await a.post('/api/v1/publico/categorias', {})).status).toBe(405);
  });
});

describe('efecto de una categoria inactiva', () => {
  it('un reporte nuevo con la categoria inactiva se rechaza y un incidente previo la conserva', async () => {
    const previo = await registrarIncidente(app, prisma, { categoriaId: 'vandalismo', descripcion: 'Pintaron la fachada del local' });
    const a = await admin();
    await a.patch(`${BASE}/vandalismo`, { activa: false, motivo: MOTIVO });
    await expect(registrarIncidente(app, prisma, { categoriaId: 'vandalismo', descripcion: 'Rompieron la luna del carro' })).rejects.toThrow(/Registro fallido: 400 .*categoriaId/);
    expect(await prisma.incidente.count()).toBe(1);
    const envio = await prisma.envioIncidente.findFirstOrThrow({ where: { incidenteId: previo.id } });
    expect(envio.categoriaId).toBe('vandalismo');
    await a.patch(`${BASE}/vandalismo`, { activa: true, motivo: 'Se restablece tras la revisión' });
    await registrarIncidente(app, prisma, { categoriaId: 'vandalismo', descripcion: 'Rompieron la luna del carro' });
  });
});
