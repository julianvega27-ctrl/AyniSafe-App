import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import request from 'supertest';
import { resolverDestinatarios } from '../../src/modules/operaciones/dominio/matriz';
import { TABLA_PRIORIDAD } from '../../src/modules/operaciones/dominio/prioridad';
import { PrismaAnalisisAdapter } from '../../src/modules/analisis/infraestructura/prisma-analisis.adapter';
import { crearArnes, ingresarInstitucional, limpiarBd, pedirComo } from './arnes';

/**
 * Consolidacion 11 (RF24): reglas del panel del administrador contra PostgreSQL aislado. Parametros
 * de alertas (Alertas), de posibles duplicados (Analisis) y matriz y prioridad de solo lectura (Operaciones).
 */
const { app, prisma } = crearArnes();
const ALERTAS = '/api/v1/administrador/reglas/alertas';
const DUPLICADOS = '/api/v1/administrador/reglas/duplicados';
const ENRUTAMIENTO = '/api/v1/administrador/reglas/enrutamiento';
const MOTIVO = 'Ajuste acordado con las instituciones';

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await limpiarBd(prisma);
});

async function admin(nombre = 'Admin Reglas') {
  return pedirComo(app, (await ingresarInstitucional(app, prisma, 'administrador', nombre)).cookie);
}

describe('parametros de alertas', () => {
  it('consulta la vigente inicial, los limites y el historial', async () => {
    const r = await (await admin()).get(ALERTAS);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.vigente).toMatchObject({ version: 'alertas-v1', radioM: 1000, antiguedadH: 24, actorNombre: null });
    expect(r.body.limites).toEqual({ radioM: { min: 100, max: 10000 }, antiguedadH: { min: 1, max: 24 } });
    expect(r.body.historial).toHaveLength(1);
  });

  it('un cambio valido queda vigente con motivo y actor; dos cambios dejan tres versiones en orden', async () => {
    const a = await admin();
    const r = await a.put(ALERTAS, { radioM: 1500, antiguedadH: 12, motivo: MOTIVO });
    expect(r.status).toBe(200);
    expect(r.body.vigente).toMatchObject({ radioM: 1500, antiguedadH: 12, motivo: MOTIVO, actorNombre: 'Admin Reglas' });
    await a.put(ALERTAS, { radioM: 2000, antiguedadH: 12, motivo: MOTIVO });
    const h = await a.get(ALERTAS);
    expect(h.body.historial.map((v: { radioM: number }) => v.radioM)).toEqual([2000, 1500, 1000]);
  });

  it('422 fuera de limites, sin motivo, con campos extra o sin cambios; la vigente no cambia', async () => {
    const a = await admin();
    for (const cuerpo of [
      { radioM: 1000, antiguedadH: 48, motivo: MOTIVO },
      { radioM: 50, antiguedadH: 24, motivo: MOTIVO },
      { radioM: 1000.5, antiguedadH: 24, motivo: MOTIVO },
      { radioM: 1500, antiguedadH: 12 },
      { radioM: 1500, antiguedadH: 12, motivo: 'corto' },
      { radioM: 1500, antiguedadH: 12, motivo: MOTIVO, version: 'x' },
      { radioM: 1000, antiguedadH: 24, motivo: MOTIVO },
    ]) {
      const r = await a.put(ALERTAS, cuerpo);
      expect(r.status).toBe(422);
    }
    expect(await prisma.parametrosAlertas.count()).toBe(1);
  });

  it('401 sin sesion, 403 operador, 403 de origen y 405', async () => {
    expect((await request(app).get(ALERTAS)).status).toBe(401);
    const op = pedirComo(app, (await ingresarInstitucional(app, prisma, 'operador')).cookie);
    expect((await op.get(ALERTAS)).status).toBe(403);
    expect((await op.put(ALERTAS, { radioM: 1500, antiguedadH: 12, motivo: MOTIVO })).status).toBe(403);
    const ad = await ingresarInstitucional(app, prisma, 'administrador');
    expect((await request(app).put(ALERTAS).set('Cookie', ad.cookie).send({ radioM: 1500, antiguedadH: 12, motivo: MOTIVO })).status).toBe(403);
    expect((await pedirComo(app, ad.cookie).delete(ALERTAS)).status).toBe(405);
    expect(await prisma.parametrosAlertas.count()).toBe(1);
  });
});

describe('parametros de posibles duplicados', () => {
  it('consulta la vigente inicial con misma categoria y los limites', async () => {
    const r = await (await admin()).get(DUPLICADOS);
    expect(r.status).toBe(200);
    expect(r.body.vigente).toMatchObject({ version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120 });
    expect(r.body.limites).toEqual({ distanciaM: { min: 100, max: 1000 }, ventanaMin: { min: 30, max: 360 } });
  });

  it('un cambio valido queda vigente y la evaluacion posterior lo usa', async () => {
    const a = await admin();
    const r = await a.put(DUPLICADOS, { distanciaM: 500, ventanaMin: 90, motivo: MOTIVO });
    expect(r.status).toBe(200);
    expect(r.body.vigente).toMatchObject({ distanciaM: 500, ventanaMin: 90, mismaCategoria: true, actorNombre: 'Admin Reglas' });
    expect(r.body.historial).toHaveLength(2);
    // La misma lectura que usa la deteccion de candidatos en cada evaluacion.
    expect(await new PrismaAnalisisAdapter(prisma).parametrosVigentes()).toMatchObject({ distanciaM: 500, ventanaMin: 90 });
  });

  it('422 fuera de limites, con misma categoria o sin cambios', async () => {
    const a = await admin();
    for (const cuerpo of [
      { distanciaM: 2000, ventanaMin: 120, motivo: MOTIVO },
      { distanciaM: 300, ventanaMin: 10, motivo: MOTIVO },
      { distanciaM: 300, ventanaMin: 90, motivo: MOTIVO, mismaCategoria: false },
      { distanciaM: 300, ventanaMin: 120, motivo: MOTIVO },
    ]) {
      expect((await a.put(DUPLICADOS, cuerpo)).status).toBe(422);
    }
    expect(await prisma.parametrosDuplicados.count()).toBe(1);
  });

  it('403 para el operador', async () => {
    const op = pedirComo(app, (await ingresarInstitucional(app, prisma, 'operador')).cookie);
    expect((await op.put(DUPLICADOS, { distanciaM: 500, ventanaMin: 90, motivo: MOTIVO })).status).toBe(403);
  });
});

describe('matriz de enrutamiento y tabla de prioridad', () => {
  it('16 reglas coherentes con la resolucion de destinatarios y la prioridad de cada categoria', async () => {
    const r = await (await admin()).get(ENRUTAMIENTO);
    expect(r.status).toBe(200);
    expect(r.body.matriz.version).toBe('matriz-09-v1');
    expect(r.body.prioridad.version).toBe('prioridad-categoria-v1');
    expect(r.body.matriz.reglas).toHaveLength(16);
    for (const regla of r.body.matriz.reglas as { categoriaId: string; principal: { id: string }; simultaneas: { id: string }[]; samuSiHeridos: boolean }[]) {
      const sinHeridos = resolverDestinatarios(regla.categoriaId, 'no', 'no');
      expect(sinHeridos.destinatarios.find((d) => d.papel === 'principal')?.institucion).toBe(regla.principal.id);
      expect(sinHeridos.destinatarios.filter((d) => d.papel === 'simultanea').map((d) => d.institucion)).toEqual(regla.simultaneas.map((s) => s.id));
      const conHeridos = resolverDestinatarios(regla.categoriaId, 'si', null);
      expect(conHeridos.destinatarios.some((d) => d.institucion === 'samu' && d.papel === 'condicionada')).toBe(regla.samuSiHeridos);
    }
    const incendio = r.body.matriz.reglas.find((x: { categoriaId: string }) => x.categoriaId === 'incendio');
    expect(incendio).toMatchObject({ categoria: 'Incendio', principal: { id: 'bomberos' } });
    expect(r.body.prioridad.tabla).toHaveLength(16);
    for (const fila of r.body.prioridad.tabla as { categoriaId: string; prioridad: string }[]) {
      expect(fila.prioridad).toBe(TABLA_PRIORIDAD[fila.categoriaId]);
    }
    expect(JSON.stringify(r.body)).not.toMatch(/referencia|descripcion|telefono/i);
  });

  it('solo lectura: 405 a otros metodos; 401 sin sesion y 403 operador', async () => {
    const a = await admin();
    for (const metodo of ['put', 'patch', 'post', 'delete'] as const) {
      const r = metodo === 'delete' ? await a.delete(ENRUTAMIENTO) : await a[metodo](ENRUTAMIENTO, {});
      expect(r.status).toBe(405);
      expect(r.headers.allow).toBe('GET, HEAD');
    }
    expect((await request(app).get(ENRUTAMIENTO)).status).toBe(401);
    const op = pedirComo(app, (await ingresarInstitucional(app, prisma, 'operador')).cookie);
    expect((await op.get(ENRUTAMIENTO)).status).toBe(403);
  });
});
