import {
  ConflictoError,
  DatosInvalidosError,
  esObjetoPlano,
  motivoValido,
  NoEncontradoError,
  sinCamposExtra,
} from '../../../compartido/errores-administracion';
import { aCatalogoPublico, type Categoria } from '../dominio/categorias';

export interface CambioCategoria {
  readonly categoriaId: string;
  readonly activa: boolean;
  readonly motivo: string;
  readonly actorUsuarioId: string;
  readonly creadoEn: Date;
}

export type ResultadoCambioCategoria =
  | { readonly tipo: 'cambiada'; readonly categoria: Categoria }
  | { readonly tipo: 'no_encontrada' }
  | { readonly tipo: 'sin_cambios' }
  | { readonly tipo: 'ultima_activa' };

/** Consolidacion 11 (RF23): escritura auditada del estado de una categoria. Nunca crea, renombra ni borra. */
export interface AdministracionCategoriasRepositorio {
  listar(): Promise<readonly Categoria[]>;
  /** En una transaccion: bloquea la fila, aplica la regla de la ultima activa, actualiza y registra el historial. */
  cambiarActiva(id: string, activa: boolean, motivo: string, actorUsuarioId: string): Promise<ResultadoCambioCategoria>;
  historial(limite: number): Promise<CambioCategoria[]>;
}

export type NombresActores = (ids: readonly string[]) => Promise<ReadonlyMap<string, string>>;

/**
 * Activar y desactivar categorias con motivo (RF23, decision del 29/11/2026). Una inactiva deja de
 * aceptarse en reportes nuevos y en la correccion porque ambos consultan las activas en cada uso.
 */
export class AdministrarCategorias {
  constructor(
    private readonly repositorio: AdministracionCategoriasRepositorio,
    private readonly nombres: NombresActores,
  ) {}

  async consultar() {
    const [categorias, historial] = await Promise.all([this.repositorio.listar(), this.repositorio.historial(100)]);
    const nombres = await this.nombres(historial.map((h) => h.actorUsuarioId));
    const porId = new Map(categorias.map((c) => [c.id, c.nombre]));
    return {
      categorias: aCatalogoPublico(categorias),
      historial: historial.map((h) => ({
        categoriaId: h.categoriaId,
        categoria: porId.get(h.categoriaId) ?? h.categoriaId,
        activa: h.activa,
        motivo: h.motivo,
        actorNombre: nombres.get(h.actorUsuarioId) ?? null,
        creadoEn: h.creadoEn.toISOString(),
      })),
    };
  }

  async cambiar(id: string, cuerpo: unknown, actorUsuarioId: string): Promise<Categoria> {
    if (!/^[a-z0-9-]{1,60}$/.test(id)) throw new NoEncontradoError();
    if (!esObjetoPlano(cuerpo)) throw new DatosInvalidosError({ cuerpo: 'El cuerpo debe ser un objeto JSON.' });
    const campos: Record<string, string> = {};
    sinCamposExtra(cuerpo, ['activa', 'motivo'], campos);
    if (typeof cuerpo.activa !== 'boolean') campos.activa = 'Indica true para activar o false para desactivar.';
    const motivo = motivoValido(cuerpo.motivo, campos);
    if (Object.keys(campos).length || motivo === undefined) throw new DatosInvalidosError(campos);
    const r = await this.repositorio.cambiarActiva(id, cuerpo.activa as boolean, motivo, actorUsuarioId);
    if (r.tipo === 'no_encontrada') throw new NoEncontradoError();
    if (r.tipo === 'sin_cambios') throw new ConflictoError('SIN_CAMBIOS', 'La categoría ya tiene ese estado.');
    if (r.tipo === 'ultima_activa') {
      throw new ConflictoError('ULTIMA_CATEGORIA_ACTIVA', 'No se puede desactivar la única categoría activa: los reportes nuevos se quedarían sin categorías.');
    }
    return r.categoria;
  }
}
