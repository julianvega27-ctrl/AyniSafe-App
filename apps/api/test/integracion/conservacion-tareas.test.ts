import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { PrismaTareasConservacion } from '../../src/compartido/conservacion/prisma-tareas';
import { crearPrismaClient, type PrismaClient } from '../../src/modules/identidad/infraestructura/prisma-cliente';
import { urlPruebas } from './arnes';

let prisma: PrismaClient;
let repo: PrismaTareasConservacion;
const T0 = new Date('2026-06-01T00:00:00.000Z');
const mas = (ms: number) => new Date(T0.getTime() + ms);

beforeAll(() => {
  prisma = crearPrismaClient(urlPruebas());
  repo = new PrismaTareasConservacion(prisma);
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.$executeRaw`DELETE FROM tareas_conservacion`;
});

describe('tareas_conservacion (PostgreSQL)', () => {
  it('planificar es idempotente por incidente y plazo', async () => {
    const id = randomUUID();
    expect(await repo.planificar([{ incidenteId: id, plazo: 'sanitario' }, { incidenteId: id, plazo: 'analisis' }], T0)).toBe(2);
    expect(await repo.planificar([{ incidenteId: id, plazo: 'sanitario' }], T0)).toBe(0);
  });

  it('dos tomas simultaneas nunca obtienen la misma tarea', async () => {
    await repo.planificar(Array.from({ length: 30 }, () => ({ incidenteId: randomUUID(), plazo: 'expediente' as const })), T0);
    const cliente2 = crearPrismaClient(urlPruebas());
    const otro = new PrismaTareasConservacion(cliente2);
    const [a, b] = await Promise.all([repo.tomar(T0, mas(300_000), 20), otro.tomar(T0, mas(300_001), 20)]).finally(() => cliente2.$disconnect());
    const ids = [...a, ...b].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toHaveLength(30);
  });

  it('una tarea con arriendo vigente no se toma; con el arriendo vencido si, y la toma anterior ya no la modifica', async () => {
    await repo.planificar([{ incidenteId: randomUUID(), plazo: 'fotos' }], T0);
    const [primera] = await repo.tomar(T0, mas(300_000), 10);
    expect(await repo.tomar(mas(1_000), mas(301_000), 10)).toHaveLength(0);
    const [segunda] = await repo.tomar(mas(300_001), mas(600_001), 10);
    expect(segunda!.id).toBe(primera!.id);

    await repo.registrarPaso(primera!, 'reportes'); // toma caducada: sin efecto
    await repo.registrarPaso(segunda!, 'reportes');
    await repo.registrarPaso(segunda!, 'reportes'); // repetido: sin duplicar
    await repo.completar(segunda!, mas(400_000));
    const fila = await prisma.tareaConservacion.findUniqueOrThrow({ where: { id: segunda!.id } });
    expect(fila).toMatchObject({ estado: 'completada', pasosCompletados: ['reportes'], bloqueadoHasta: null });
  });

  it('reprogramar libera la tarea hasta el siguiente intento', async () => {
    await repo.planificar([{ incidenteId: randomUUID(), plazo: 'descartado' }], T0);
    const [t] = await repo.tomar(T0, mas(300_000), 10);
    await repo.reprogramar(t!, 1, mas(60_000), 'operaciones:Caida');
    expect(await repo.tomar(mas(59_000), mas(400_000), 10)).toHaveLength(0);
    const [r] = await repo.tomar(mas(60_000), mas(400_000), 10);
    expect(r).toMatchObject({ intentos: 1 });
  });

  it('purga las tareas de un incidente 30 dias despues de completar su expediente', async () => {
    const viejo = randomUUID();
    const reciente = randomUUID();
    await repo.planificar(
      [viejo, reciente].flatMap((incidenteId) => [{ incidenteId, plazo: 'sanitario' as const }, { incidenteId, plazo: 'expediente' as const }]),
      T0,
    );
    for (const t of await repo.tomar(T0, mas(300_000), 10)) await repo.completar(t, t.incidenteId === viejo ? T0 : mas(20 * 86_400_000));
    expect(await repo.purgarCompletadas(mas(10 * 86_400_000))).toBe(2);
    expect(await prisma.tareaConservacion.count({ where: { incidenteId: reciente } })).toBe(2);
  });
});
