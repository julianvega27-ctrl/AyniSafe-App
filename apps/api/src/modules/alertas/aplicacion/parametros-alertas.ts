import {
  DatosInvalidosError,
  enteroEnRango,
  esObjetoPlano,
  motivoValido,
  sinCamposExtra,
} from '../../../compartido/errores-administracion';

/** Consolidacion 11 (RF24, documento 11 §6): limites aprobados el 29/11/2026. */
export const LIMITES_ALERTAS = {
  radioM: { min: 100, max: 10_000 },
  antiguedadH: { min: 1, max: 24 },
} as const;

export interface ParametrosAlertas {
  readonly version: string;
  readonly radioM: number;
  readonly antiguedadH: number;
  readonly vigenteDesde: Date;
  readonly motivo: string;
  readonly actorUsuarioId: string | null;
}

/** Lectura de la version vigente, sin cache: un cambio se aplica en la siguiente evaluacion. */
export interface ParametrosAlertasPort {
  vigentes(): Promise<ParametrosAlertas>;
}

export interface ParametrosAlertasRepositorio extends ParametrosAlertasPort {
  /** Inserta una version nueva con la marca de vigencia de la BD. */
  registrar(nueva: { readonly version: string; readonly radioM: number; readonly antiguedadH: number; readonly motivo: string; readonly actorUsuarioId: string }): Promise<ParametrosAlertas>;
  historial(limite: number): Promise<ParametrosAlertas[]>;
}

export type NombresActores = (ids: readonly string[]) => Promise<ReadonlyMap<string, string>>;

/** Version con fecha y hora; unica por la marca de milisegundos (y el UNIQUE de `vigente_desde`). */
export const versionAlertas = (ahora: Date): string => `alertas-${ahora.getTime()}`;

/**
 * Edicion del radio de cercania y de la antiguedad maxima para alertar por el administrador, con
 * motivo, dentro de los limites y con historial. Las versiones no se editan ni se borran.
 */
export class AdministrarParametrosAlertas {
  constructor(
    private readonly repositorio: ParametrosAlertasRepositorio,
    private readonly nombres: NombresActores,
    private readonly ahora: () => Date,
  ) {}

  async consultar() {
    const lista = await this.repositorio.historial(50);
    const nombres = await this.nombres(lista.flatMap((p) => (p.actorUsuarioId ? [p.actorUsuarioId] : [])));
    const vista = (p: ParametrosAlertas) => ({
      version: p.version,
      radioM: p.radioM,
      antiguedadH: p.antiguedadH,
      vigenteDesde: p.vigenteDesde.toISOString(),
      motivo: p.motivo,
      actorNombre: p.actorUsuarioId ? (nombres.get(p.actorUsuarioId) ?? null) : null,
    });
    const vigente = lista[0] ?? (await this.repositorio.vigentes());
    return { vigente: vista(vigente), limites: LIMITES_ALERTAS, historial: lista.map(vista) };
  }

  async cambiar(cuerpo: unknown, actorUsuarioId: string) {
    if (!esObjetoPlano(cuerpo)) throw new DatosInvalidosError({ cuerpo: 'El cuerpo debe ser un objeto JSON.' });
    const campos: Record<string, string> = {};
    sinCamposExtra(cuerpo, ['radioM', 'antiguedadH', 'motivo'], campos);
    const radioM = enteroEnRango(cuerpo.radioM, 'radioM', LIMITES_ALERTAS.radioM.min, LIMITES_ALERTAS.radioM.max, campos);
    const antiguedadH = enteroEnRango(cuerpo.antiguedadH, 'antiguedadH', LIMITES_ALERTAS.antiguedadH.min, LIMITES_ALERTAS.antiguedadH.max, campos);
    const motivo = motivoValido(cuerpo.motivo, campos);
    if (Object.keys(campos).length || radioM === undefined || antiguedadH === undefined || motivo === undefined) throw new DatosInvalidosError(campos);
    const actual = await this.repositorio.vigentes();
    if (actual.radioM === radioM && actual.antiguedadH === antiguedadH) {
      throw new DatosInvalidosError({ cuerpo: 'Los valores son iguales a los vigentes.' });
    }
    await this.repositorio.registrar({ version: versionAlertas(this.ahora()), radioM, antiguedadH, motivo, actorUsuarioId });
    return this.consultar();
  }
}
