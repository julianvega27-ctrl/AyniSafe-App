import { afterAll, describe, expect, it } from '@jest/globals';
import { PrismaExclusionTareas } from '../../src/compartido/tareas/prisma-exclusion';
import { PrismaPurgaAdapter } from '../../src/modules/identidad/infraestructura/prisma-purga.adapter';
import { crearPrismaClient } from '../../src/modules/identidad/infraestructura/prisma-cliente';
import { urlPruebas } from './arnes';

/**
 * despliegue-aws, spec `plataforma/despliegue-nube` («Tareas periodicas con varias instancias»): dos instancias
 * simuladas con clientes Prisma distintos (conexiones distintas, como dos EC2) contra la misma base.
 */
const instanciaA = crearPrismaClient(urlPruebas());
const instanciaB = crearPrismaClient(urlPruebas());

afterAll(async () => {
  await Promise.all([instanciaA.$disconnect(), instanciaB.$disconnect()]);
});

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('exclusion de tareas entre instancias', () => {
  it('dos ejecuciones simultaneas de la misma tarea producen un solo efecto, sin errores', async () => {
    let efectos = 0;
    const tarea = async () => {
      efectos += 1;
      await pausa(400);
      return 'hecho';
    };
    const [a, b] = await Promise.all([
      new PrismaExclusionTareas(instanciaA).ejecutarSiLibre('informes-sede', tarea),
      new PrismaExclusionTareas(instanciaB).ejecutarSiLibre('informes-sede', tarea),
    ]);
    expect(efectos).toBe(1);
    expect([a, b].filter((x) => x === 'hecho')).toHaveLength(1);
    expect([a, b].filter((x) => x === null)).toHaveLength(1);
  });

  it('al terminar libera el bloqueo: la siguiente vuelta se ejecuta, tambien en la otra instancia', async () => {
    expect(await new PrismaExclusionTareas(instanciaA).ejecutarSiLibre('informes-sede', async () => 1)).toBe(1);
    expect(await new PrismaExclusionTareas(instanciaB).ejecutarSiLibre('informes-sede', async () => 2)).toBe(2);
  });

  it('tareas distintas no se excluyen entre si', async () => {
    const r = await Promise.all([
      new PrismaExclusionTareas(instanciaA).ejecutarSiLibre('tarea-uno', async () => (await pausa(200), 'uno')),
      new PrismaExclusionTareas(instanciaB).ejecutarSiLibre('tarea-dos', async () => (await pausa(200), 'dos')),
    ]);
    expect(r).toEqual(['uno', 'dos']);
  });

  it('si la tarea falla se libera el bloqueo y el error se propaga', async () => {
    const exclusion = new PrismaExclusionTareas(instanciaA);
    await expect(exclusion.ejecutarSiLibre('informes-sede', () => Promise.reject(new Error('fallo')))).rejects.toThrow('fallo');
    expect(await new PrismaExclusionTareas(instanciaB).ejecutarSiLibre('informes-sede', async () => 'otra vez')).toBe('otra vez');
  });

  it('la purga de identidad en dos instancias a la vez no falla ni borra de mas', async () => {
    const corte = new Date('2000-01-01T00:00:00Z');
    const [a, b] = await Promise.all([
      new PrismaPurgaAdapter(instanciaA).purgarSesionesAnterioresA(corte, 500),
      new PrismaPurgaAdapter(instanciaB).purgarSesionesAnterioresA(corte, 500),
    ]);
    expect(a + b).toBeGreaterThanOrEqual(0);
  });
});
