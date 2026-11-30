import type { PrismaClient } from '../../../generated/prisma/client';
import type {
  AdministracionCategoriasRepositorio,
  CambioCategoria,
  ResultadoCambioCategoria,
} from '../aplicacion/administrar-categorias.use-case';
import type { CategoriasRepositorio } from '../aplicacion/categorias.use-case';
import type { Categoria } from '../dominio/categorias';

export class PrismaCategoriasAdapter implements CategoriasRepositorio, AdministracionCategoriasRepositorio {
  constructor(private readonly prisma: PrismaClient) {}

  async listar(): Promise<readonly Categoria[]> {
    return this.prisma.categoria.findMany({
      select: { id: true, nombre: true, orden: true, activa: true },
      orderBy: { orden: 'asc' },
    });
  }

  /** Consolidacion 11 (design.md D6): bloqueo de la fila y regla de la ultima activa en una transaccion. */
  async cambiarActiva(id: string, activa: boolean, motivo: string, actorUsuarioId: string): Promise<ResultadoCambioCategoria> {
    return this.prisma.$transaction(async (tx) => {
      // Se bloquean todas las activas y la pedida: dos desactivaciones simultaneas no vacian el catalogo.
      const filas = await tx.$queryRaw<Categoria[]>`
        SELECT id, nombre, orden, activa FROM categorias WHERE activa OR id = ${id} ORDER BY id FOR UPDATE`;
      const actual = filas.find((f) => f.id === id);
      if (!actual) return { tipo: 'no_encontrada' } as const;
      if (actual.activa === activa) return { tipo: 'sin_cambios' } as const;
      if (!activa && !filas.some((f) => f.activa && f.id !== id)) return { tipo: 'ultima_activa' } as const;
      await tx.$executeRaw`UPDATE categorias SET activa = ${activa} WHERE id = ${id}`;
      await tx.$executeRaw`
        INSERT INTO historial_categorias (categoria_id, activa, motivo, actor_usuario_id)
        VALUES (${id}, ${activa}, ${motivo}, ${actorUsuarioId}::uuid)`;
      return { tipo: 'cambiada', categoria: { ...actual, activa } } as const;
    });
  }

  async historial(limite: number): Promise<CambioCategoria[]> {
    const filas = await this.prisma.historialCategoria.findMany({
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      take: limite,
    });
    return filas.map((f) => ({
      categoriaId: f.categoriaId,
      activa: f.activa,
      motivo: f.motivo,
      actorUsuarioId: f.actorUsuarioId,
      creadoEn: f.creadoEn,
    }));
  }
}
