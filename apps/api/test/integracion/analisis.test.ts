import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from '@jest/globals';
import { crearArnes, limpiarBd, ORIGEN_WEB_PRUEBA } from './arnes';
import { activarTerritorio, cookieInstitucional, crearSedeDePrueba, registrarIncidente } from './fixtures-enrutamiento';

/**
 * Consolidacion 5 (RF13, HU09, ADR-001): posibles duplicados con PostgreSQL real. El consumidor
 * `analisis.duplicados` se registra en el procesador del arnes junto al enrutamiento.
 */
const { app, prisma, procesador, analisis } = crearArnes({ enrutar: true, analizar: true });
const BASE = '/api/v1/operador/incidentes';
const MOTIVO = 'Son dos hechos distintos en la misma cuadra';
/** ~111 m por milesima de grado de latitud cerca del ecuador del paquete sintetico. */
const punto = (dLat = 0) => ({ latitud: 1 + dLat, longitud: 1, origen: 'manual' });
const hace = (min: number) => ({ modo: 'ahora', instante: new Date(Date.now() - min * 60_000).toISOString() });

afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await limpiarBd(prisma);
  await activarTerritorio(prisma);
});

const post = (cookie: string, ruta: string, cuerpo?: unknown) => {
  const r = request(app).post(ruta).set('Cookie', cookie).set('Origin', ORIGEN_WEB_PRUEBA);
  return cuerpo === undefined ? r : r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
};
const consultar = (cookie: string, id: string) => request(app).get(`${BASE}/${id}/posibles-duplicados`).set('Cookie', cookie);
const descartar = (cookie: string, id: string, sugerenciaId: string, cuerpo: unknown = { motivo: MOTIVO }) =>
  post(cookie, `${BASE}/${id}/posibles-duplicados/${sugerenciaId}/descartar`, cuerpo);

async function procesar() {
  await procesador.esperarReposo();
  await procesador.procesarPendientes();
  await procesador.esperarReposo();
  await procesador.procesarPendientes();
}

async function escenario(datos: readonly Record<string, unknown>[], operadores: readonly 'activo'[] = ['activo', 'activo']) {
  const pnp = await crearSedeDePrueba(prisma, { institucion: 'pnp', categorias: ['robo', 'asalto'], operadores });
  const incs = [];
  for (const d of datos) incs.push(await registrarIncidente(app, prisma, d));
  await procesar();
  const op = await cookieInstitucional(app, pnp.operadores[0]!.correo);
  const otro = pnp.operadores[1] ? await cookieInstitucional(app, pnp.operadores[1].correo) : null;
  return { pnp, incs, op, otro };
}

describe('posibles duplicados', () => {
  it('sugiere dos robos cercanos, los muestra sin datos privados y la vinculacion confirma la sugerencia', async () => {
    const { incs, op } = await escenario([
      { punto: punto(), ocurrencia: hace(50), descripcion: 'Descripcion privada del primero' },
      { punto: punto(0.001), ocurrencia: hace(10) },
      { punto: punto(0.004), ocurrencia: hace(10) }, // ~445 m: fuera
      { punto: punto(), ocurrencia: hace(10), categoriaId: 'asalto' }, // otra categoria
    ]);
    const [a, b] = incs as [typeof incs[0], typeof incs[0]];
    expect(await prisma.sugerenciaDuplicado.count()).toBe(1);
    expect(await prisma.hechoAnalisis.count()).toBe(4);

    const r = await consultar(op, a.id);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.body.sugerencias).toEqual([
      {
        id: expect.any(String),
        incidente: {
          id: b.id,
          referencia: b.referencia,
          categoria: { id: 'robo', nombre: expect.any(String) },
          distrito: { id: 'DIS-01', nombre: expect.any(String) },
          estado: expect.any(String),
          registradoEn: expect.any(String),
        },
        distanciaM: 110,
        diferenciaMin: 40,
      },
    ]);
    expect(JSON.stringify(r.body)).not.toMatch(/latitud|longitud|Descripcion privada|987654321|codigo/);
    expect((await consultar(op, b.id)).body.sugerencias[0].incidente.id).toBe(a.id);

    // El operador confirma con la vinculacion existente.
    await post(op, `${BASE}/${b.id}/asumir`);
    expect((await post(op, `${BASE}/${b.id}/vinculo`, { referenciaPrincipal: a.referencia, motivo: 'Mismo hecho reportado dos veces' })).status).toBe(200);
    await procesar();
    expect((await prisma.sugerenciaDuplicado.findFirstOrThrow()).estado).toBe('confirmada');
    expect((await consultar(op, a.id)).body.sugerencias).toEqual([]);
    expect((await prisma.hechoAnalisis.findUniqueOrThrow({ where: { incidenteId: b.id } })).vinculado).toBe(true);
  });

  it('la sugerencia no cambia el estado, el historial ni el enrutamiento', async () => {
    const { incs } = await escenario([{ punto: punto() }, { punto: punto(0.0005) }]);
    for (const inc of incs) {
      const i = await prisma.incidente.findUniqueOrThrow({ where: { id: inc.id } });
      expect(i).toMatchObject({ principalId: null, estado: 'REGISTRADO' });
      expect(await prisma.historialIncidente.count({ where: { incidenteId: inc.id, accion: 'vincular' } })).toBe(0);
    }
  });

  it('descarte: valida, autoriza al responsable, audita y no reaparece', async () => {
    const { incs, op, otro, pnp } = await escenario([{ punto: punto() }, { punto: punto(0.0005) }]);
    const [a, b] = incs as [typeof incs[0], typeof incs[0]];
    const sugerenciaId = (await consultar(op, a.id)).body.sugerencias[0].id as string;
    await post(op, `${BASE}/${a.id}/asumir`);

    expect((await descartar(op, a.id, sugerenciaId, { motivo: 'corto' })).status).toBe(400);
    expect((await descartar(otro!, a.id, sugerenciaId)).body.error.code).toBe('NO_RESPONSABLE');
    expect((await request(app).post(`${BASE}/${a.id}/posibles-duplicados/${sugerenciaId}/descartar`).set('Cookie', op)
      .set('Content-Type', 'application/json').send(JSON.stringify({ motivo: MOTIVO }))).body.error.code).toBe('FORBIDDEN_ORIGIN');
    expect((await request(app).get(`${BASE}/${a.id}/posibles-duplicados`)).status).toBe(401);
    expect((await descartar(op, a.id, '00000000-0000-4000-8000-000000000000')).status).toBe(404);

    const r = await descartar(op, a.id, sugerenciaId);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ descartada: true });
    const fila = await prisma.sugerenciaDuplicado.findUniqueOrThrow({ where: { id: sugerenciaId } });
    expect(fila).toMatchObject({ estado: 'descartada', descartadaPor: pnp.operadores[0]!.id, motivo: MOTIVO });
    expect(fila.resueltaEn).not.toBeNull();
    expect((await descartar(op, a.id, sugerenciaId)).body.error.code).toBe('SUGERENCIA_NO_PENDIENTE');
    expect((await consultar(op, b.id)).body.sugerencias).toEqual([]);

    // Una reevaluacion no la reactiva.
    await analisis.sugerencias.evaluar(a.id);
    await analisis.sugerencias.evaluar(b.id);
    expect((await prisma.sugerenciaDuplicado.findUniqueOrThrow({ where: { id: sugerenciaId } })).estado).toBe('descartada');
    expect(await prisma.incidente.count({ where: { principalId: { not: null } } })).toBe(0);
  });

  it('otra sede no ve el incidente: el mismo 404', async () => {
    const { incs } = await escenario([{ punto: punto() }, { punto: punto(0.0005) }]);
    const ajena = await crearSedeDePrueba(prisma, { institucion: 'pnp', distritos: ['DIS-02'], categorias: ['robo'] });
    const cookie = await cookieInstitucional(app, ajena.operadores[0]!.correo);
    expect((await consultar(cookie, incs[0]!.id)).status).toBe(404);
    expect((await consultar(cookie, 'no-es-uuid')).status).toBe(404);
  });

  it('el cierre deja obsoletas las pendientes', async () => {
    const { incs, op } = await escenario([{ punto: punto() }, { punto: punto(0.0005) }]);
    const [a] = incs as [typeof incs[0]];
    await post(op, `${BASE}/${a.id}/asumir`);
    const cierre = await post(op, `${BASE}/${a.id}/transiciones`, {
      accion: 'cerrar', estadoEsperado: 'EN_REVISION', resultado: 'DESCARTADO', motivo: 'No se pudo confirmar el hecho', resumenCiudadano: 'El hecho no pudo confirmarse.',
    });
    expect(cierre.status).toBe(200);
    await procesar();
    expect((await prisma.sugerenciaDuplicado.findFirstOrThrow()).estado).toBe('obsoleta');
  });

  it('dos evaluaciones simultaneas del mismo par dejan una sola sugerencia', async () => {
    const { incs } = await escenario([{ punto: punto() }, { punto: punto(0.0005) }]);
    const [a, b] = incs as [typeof incs[0], typeof incs[0]];
    await prisma.$executeRawUnsafe('TRUNCATE sugerencias_duplicado');
    for (let i = 0; i < 5; i++) {
      await Promise.all([analisis.sugerencias.evaluar(a.id), analisis.sugerencias.evaluar(b.id)]);
    }
    expect(await prisma.sugerenciaDuplicado.count()).toBe(1);
  });

  it('los parametros vigentes iniciales son 300 m y 120 min', async () => {
    const p = await prisma.parametrosDuplicados.findMany();
    expect(p).toEqual([expect.objectContaining({ version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120 })]);
    await expect(prisma.$executeRawUnsafe(
      "INSERT INTO parametros_duplicados (version, misma_categoria, distancia_m, ventana_min, vigente_desde, motivo) VALUES ('x', TRUE, 10, 120, now(), 'Fuera de limites')",
    )).rejects.toThrow();
  });
});
