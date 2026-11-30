import { describe, expect, it, jest } from '@jest/globals';
import {
  AdministrarCategorias,
  type AdministracionCategoriasRepositorio,
} from '../../src/modules/reportes/aplicacion/administrar-categorias.use-case';
import { ConflictoError, DatosInvalidosError, NoEncontradoError } from '../../src/compartido/errores-administracion';

const ACTOR = '22222222-2222-4222-8222-222222222222';
const MOTIVO = 'Motivo suficiente para el cambio';

function repo(sobre: Partial<AdministracionCategoriasRepositorio> = {}): AdministracionCategoriasRepositorio {
  return {
    listar: jest.fn(async () => [
      { id: 'robo', nombre: 'Robo', orden: 14, activa: true },
      { id: 'acoso', nombre: 'Acoso', orden: 2, activa: false },
    ]),
    cambiarActiva: jest.fn(async () => ({ tipo: 'no_encontrada' as const })),
    historial: jest.fn(async () => [{ categoriaId: 'acoso', activa: false, motivo: MOTIVO, actorUsuarioId: ACTOR, creadoEn: new Date('2026-11-29T10:00:00Z') }]),
    ...sobre,
  };
}

describe('AdministrarCategorias', () => {
  it('consulta: catalogo ordenado y historial con nombre de categoria y actor', async () => {
    const r = await new AdministrarCategorias(repo(), async () => new Map([[ACTOR, 'Admin Uno']])).consultar();
    expect(r.categorias.map((c) => c.id)).toEqual(['acoso', 'robo']);
    expect(r.historial[0]).toEqual({ categoriaId: 'acoso', categoria: 'Acoso', activa: false, motivo: MOTIVO, actorNombre: 'Admin Uno', creadoEn: '2026-11-29T10:00:00.000Z' });
  });

  it('valida antes de escribir: id con formato ajeno, motivo y campos extra', async () => {
    const r = repo();
    const uc = new AdministrarCategorias(r, async () => new Map());
    await expect(uc.cambiar('Robo X', { activa: false, motivo: MOTIVO }, ACTOR)).rejects.toBeInstanceOf(NoEncontradoError);
    await expect(uc.cambiar('robo', { activa: false, motivo: 'corto' }, ACTOR)).rejects.toBeInstanceOf(DatosInvalidosError);
    await expect(uc.cambiar('robo', { activa: false, motivo: MOTIVO, orden: 1 }, ACTOR)).rejects.toBeInstanceOf(DatosInvalidosError);
    expect(r.cambiarActiva).not.toHaveBeenCalled();
  });

  it('traduce los resultados del repositorio', async () => {
    const con = (tipo: 'sin_cambios' | 'ultima_activa') =>
      new AdministrarCategorias(repo({ cambiarActiva: jest.fn(async () => ({ tipo })) }), async () => new Map()).cambiar('robo', { activa: false, motivo: MOTIVO }, ACTOR);
    await expect(con('sin_cambios')).rejects.toMatchObject({ codigo: 'SIN_CAMBIOS' });
    await expect(con('ultima_activa')).rejects.toBeInstanceOf(ConflictoError);
    await expect(con('ultima_activa')).rejects.toMatchObject({ codigo: 'ULTIMA_CATEGORIA_ACTIVA' });
  });
});
