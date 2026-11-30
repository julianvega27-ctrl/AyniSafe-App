import {
  DatosInvalidosError,
  enteroEnRango,
  esObjetoPlano,
  motivoValido,
  sinCamposExtra,
} from '../../../compartido/errores-administracion';

/** Consolidacion 11 (RF24, RF13): limites aprobados el 29/11/2026. «Misma categoria» queda fija. */
export const LIMITES_DUPLICADOS = {
  distanciaM: { min: 100, max: 1000 },
  ventanaMin: { min: 30, max: 360 },
} as const;

export interface VersionParametrosDuplicados {
  readonly version: string;
  readonly mismaCategoria: boolean;
  readonly distanciaM: number;
  readonly ventanaMin: number;
  readonly vigenteDesde: Date;
  readonly motivo: string;
  readonly actorUsuarioId: string | null;
}

export interface ParametrosDuplicadosRepositorio {
  historialParametros(limite: number): Promise<VersionParametrosDuplicados[]>;
  /** Inserta una version nueva (siempre con misma categoria) estrictamente posterior a la vigente. */
  registrarParametros(nueva: { readonly version: string; readonly distanciaM: number; readonly ventanaMin: number; readonly motivo: string; readonly actorUsuarioId: string }): Promise<void>;
}

export type NombresActores = (ids: readonly string[]) => Promise<ReadonlyMap<string, string>>;

/**
 * El administrador registra versiones nuevas de la distancia y la ventana de posibles duplicados con
 * motivo y dentro de los limites. Las sugerencias ya creadas conservan su version.
 */
export class AdministrarParametrosDuplicados {
  constructor(
    private readonly repositorio: ParametrosDuplicadosRepositorio,
    private readonly nombres: NombresActores,
    private readonly ahora: () => Date,
  ) {}

  async consultar() {
    const lista = await this.repositorio.historialParametros(50);
    const nombres = await this.nombres(lista.flatMap((p) => (p.actorUsuarioId ? [p.actorUsuarioId] : [])));
    const vista = (p: VersionParametrosDuplicados) => ({
      version: p.version,
      mismaCategoria: p.mismaCategoria,
      distanciaM: p.distanciaM,
      ventanaMin: p.ventanaMin,
      vigenteDesde: p.vigenteDesde.toISOString(),
      motivo: p.motivo,
      actorNombre: p.actorUsuarioId ? (nombres.get(p.actorUsuarioId) ?? null) : null,
    });
    if (!lista[0]) throw new Error('Sin parametros de duplicados vigentes');
    return { vigente: vista(lista[0]), limites: LIMITES_DUPLICADOS, historial: lista.map(vista) };
  }

  async cambiar(cuerpo: unknown, actorUsuarioId: string) {
    if (!esObjetoPlano(cuerpo)) throw new DatosInvalidosError({ cuerpo: 'El cuerpo debe ser un objeto JSON.' });
    const campos: Record<string, string> = {};
    sinCamposExtra(cuerpo, ['distanciaM', 'ventanaMin', 'motivo'], campos);
    const distanciaM = enteroEnRango(cuerpo.distanciaM, 'distanciaM', LIMITES_DUPLICADOS.distanciaM.min, LIMITES_DUPLICADOS.distanciaM.max, campos);
    const ventanaMin = enteroEnRango(cuerpo.ventanaMin, 'ventanaMin', LIMITES_DUPLICADOS.ventanaMin.min, LIMITES_DUPLICADOS.ventanaMin.max, campos);
    const motivo = motivoValido(cuerpo.motivo, campos);
    if (Object.keys(campos).length || distanciaM === undefined || ventanaMin === undefined || motivo === undefined) throw new DatosInvalidosError(campos);
    const [actual] = await this.repositorio.historialParametros(1);
    if (actual && actual.distanciaM === distanciaM && actual.ventanaMin === ventanaMin) {
      throw new DatosInvalidosError({ cuerpo: 'Los valores son iguales a los vigentes.' });
    }
    await this.repositorio.registrarParametros({ version: `dup-${this.ahora().getTime()}`, distanciaM, ventanaMin, motivo, actorUsuarioId });
    return this.consultar();
  }
}
