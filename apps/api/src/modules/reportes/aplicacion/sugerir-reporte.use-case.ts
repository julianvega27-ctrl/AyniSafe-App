import type { Logger } from '../../../compartido/logger';
import { validarSalidaModelo, validarSolicitudSugerencia, type Sugerencia } from '../dominio/sugerencia';
import type { ConsultarCategorias } from './categorias.use-case';
import {
  ProveedorAsistenteError,
  type AsistenteReportePort,
  type CategoriaParaAsistente,
  type LimitadorSugerenciasPort,
} from './puertos/asistente.port';

export type ResultadoSugerencia =
  | { readonly tipo: 'con-sugerencia'; readonly sugerencia: Sugerencia }
  | { readonly tipo: 'sin-sugerencia' }
  | { readonly tipo: 'no-disponible' }
  | { readonly tipo: 'desactivado' }
  | { readonly tipo: 'limite'; readonly reintentarEnSegundos: number };

export const TIMEOUT_POR_DEFECTO_MS = 8000;
export const LIMITE_POR_DEFECTO = { maximo: 20, ventanaMs: 60 * 60 * 1000 };

export interface DependenciasSugerencia {
  readonly categorias: ConsultarCategorias;
  /** null = asistente desactivado (sin clave o ignorada en produccion, ADR-012 opcion D). */
  readonly asistente: AsistenteReportePort | null;
  readonly limitador: LimitadorSugerenciasPort;
  readonly logger: Logger;
  readonly ahora: () => Date;
  readonly timeoutMs?: number;
  readonly limite?: { readonly maximo: number; readonly ventanaMs: number };
}

class TiempoAgotadoError extends Error {
  constructor() {
    super('Tiempo agotado');
    this.name = 'TiempoAgotadoError';
  }
}

/**
 * Sugerencia de categoria y descripcion a partir del texto libre (RF62, spec `reportes/asistente-redaccion`).
 * Orden: desactivado, entrada, limite por cuenta, catalogo activo, proveedor con espera maxima, validacion.
 * Nunca guarda ni registra el texto ni la salida del modelo: el log lleva resultado, duracion y nombre de error.
 */
export class SugerirReporte {
  private readonly timeoutMs: number;
  private readonly limite: { readonly maximo: number; readonly ventanaMs: number };

  constructor(private readonly d: DependenciasSugerencia) {
    this.timeoutMs = d.timeoutMs ?? TIMEOUT_POR_DEFECTO_MS;
    this.limite = d.limite ?? LIMITE_POR_DEFECTO;
  }

  get activo(): boolean {
    return this.d.asistente !== null;
  }

  /** Lanza ValidacionSugerenciaError si el cuerpo no es valido (solo con el asistente activo). */
  async ejecutar(usuarioId: string, cuerpo: unknown): Promise<ResultadoSugerencia> {
    const asistente = this.d.asistente;
    if (!asistente) return this.registrar({ tipo: 'desactivado' }, 0);
    const texto = validarSolicitudSugerencia(cuerpo);
    const inicio = Date.now();

    let catalogo: readonly CategoriaParaAsistente[];
    let activas: ReadonlySet<string>;
    try {
      const r = await this.d.limitador.consumir([{ tipo: 'sugerencia_cuenta', identificador: usuarioId, ...this.limite }], this.d.ahora());
      if (!r.permitido) return this.registrar({ tipo: 'limite', reintentarEnSegundos: r.reintentarEnSegundos }, Date.now() - inicio);
      const lista = (await this.d.categorias.listar()).filter((c) => c.activa);
      catalogo = lista.map((c) => ({ id: c.id, nombre: c.nombre }));
      activas = new Set(lista.map((c) => c.id));
    } catch (e) {
      return this.registrar({ tipo: 'no-disponible' }, Date.now() - inicio, nombreError(e));
    }

    let salida: unknown;
    try {
      salida = await this.conEspera(asistente, texto, catalogo);
    } catch (e) {
      return this.registrar({ tipo: 'no-disponible' }, Date.now() - inicio, nombreError(e));
    }
    const sugerencia = validarSalidaModelo(salida, activas);
    return this.registrar(sugerencia ? { tipo: 'con-sugerencia', sugerencia } : { tipo: 'sin-sugerencia' }, Date.now() - inicio);
  }

  /** Aborta la llamada y deja de esperar al vencer el plazo, aunque el adaptador ignore la senal. */
  private async conEspera(asistente: AsistenteReportePort, texto: string, catalogo: readonly CategoriaParaAsistente[]): Promise<unknown> {
    const control = new AbortController();
    let temporizador: NodeJS.Timeout | undefined;
    const plazo = new Promise<never>((_, rechazar) => {
      temporizador = setTimeout(() => {
        control.abort();
        rechazar(new TiempoAgotadoError());
      }, this.timeoutMs);
    });
    try {
      return await Promise.race([asistente.sugerir(texto, catalogo, control.signal), plazo]);
    } finally {
      clearTimeout(temporizador);
    }
  }

  private registrar(r: ResultadoSugerencia, duracionMs: number, error?: string): ResultadoSugerencia {
    this.d.logger.registrar({
      evento: 'asistente',
      resultado: r.tipo,
      duracionMs,
      ...(error ? { error } : {}),
    });
    return r;
  }
}

/** Solo el nombre o el codigo cerrado del error; nunca su mensaje. */
function nombreError(e: unknown): string {
  if (e instanceof ProveedorAsistenteError) return `proveedor_${e.codigo}`;
  if (e instanceof TiempoAgotadoError) return 'proveedor_timeout';
  return e instanceof Error ? e.name : 'desconocido';
}
