import type { Logger } from '../../../compartido/logger';
import { LIMITE_AVISOS, VIGENCIA_UBICACION_MS, vistaAviso, type AvisoVista } from '../dominio/avisos';
import {
  preferenciasIniciales,
  validarDispositivo,
  validarPreferencias,
  validarUbicacion,
  ValidacionAlertasError,
  type Preferencias,
} from '../dominio/preferencias';
import type { AvisosRepositorio, CatalogosAvisoPort, UsuariosAvisoPort } from './puertos';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export class AvisoNoEncontradoError extends Error {
  constructor() {
    super('Aviso no disponible');
    this.name = 'AvisoNoEncontradoError';
  }
}

/** Lectura por usuario (spec `alertas/avisos`): siempre del titular de la sesion, solo vigentes. */
export class ServicioAvisos {
  constructor(
    private readonly repositorio: AvisosRepositorio,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async listar(usuarioId: string, filtro: { readonly noLeidos: boolean; readonly limite?: number }): Promise<readonly AvisoVista[]> {
    const limite = Math.min(Math.max(filtro.limite ?? LIMITE_AVISOS, 1), LIMITE_AVISOS);
    return (await this.repositorio.listar(usuarioId, { noLeidos: filtro.noLeidos, limite }, this.ahora())).map(vistaAviso);
  }

  contador(usuarioId: string): Promise<number> {
    return this.repositorio.contarNoLeidos(usuarioId, this.ahora());
  }

  /** Lo ajeno, inexistente o vencido es el mismo error (404). Repetir no es error. */
  async marcarLeido(usuarioId: string, avisoId: string): Promise<void> {
    if (!UUID.test(avisoId) || !(await this.repositorio.marcarLeido(usuarioId, avisoId, this.ahora()))) {
      throw new AvisoNoEncontradoError();
    }
  }

  marcarTodos(usuarioId: string): Promise<number> {
    return this.repositorio.marcarTodos(usuarioId, this.ahora());
  }
}

export interface VistaPreferencias extends Preferencias {
  /** Solo instantes: las coordenadas no se devuelven. */
  readonly ubicacion: { readonly actualizadaEn: string; readonly venceEn: string; readonly vigente: boolean } | null;
}

/** Preferencias y ubicacion compartida del ciudadano (spec `alertas/alertas-preventivas`). */
export class ServicioPreferencias {
  constructor(
    private readonly repositorio: AvisosRepositorio,
    private readonly catalogos: CatalogosAvisoPort,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async consultar(usuarioId: string): Promise<VistaPreferencias> {
    const [guardadas, categorias, ubicacion] = await Promise.all([
      this.repositorio.preferencias(usuarioId),
      this.catalogos.categorias(),
      this.repositorio.ubicacion(usuarioId),
    ]);
    const p = guardadas ?? preferenciasIniciales([...categorias.keys()]);
    const ahora = this.ahora();
    return {
      ...p,
      ubicacion: ubicacion
        ? {
            actualizadaEn: ubicacion.compartidaEn.toISOString(),
            venceEn: ubicacion.venceEn.toISOString(),
            vigente: ubicacion.venceEn.getTime() > ahora.getTime(),
          }
        : null,
    };
  }

  async guardar(usuarioId: string, entrada: unknown): Promise<VistaPreferencias> {
    const [distritos, categorias] = await Promise.all([this.catalogos.distritos(), this.catalogos.categorias()]);
    const p = validarPreferencias(entrada, { distritos: new Set(distritos.keys()), categorias: new Set(categorias.keys()) });
    await this.repositorio.guardarPreferencias(usuarioId, p);
    return this.consultar(usuarioId);
  }

  /** Una lectura expresa, valida 24 h; sustituye la anterior. */
  async compartirUbicacion(usuarioId: string, entrada: unknown): Promise<VistaPreferencias> {
    const u = validarUbicacion(entrada);
    const ahora = this.ahora();
    await this.repositorio.guardarUbicacion(usuarioId, { ...u, compartidaEn: ahora, venceEn: new Date(ahora.getTime() + VIGENCIA_UBICACION_MS) });
    return this.consultar(usuarioId);
  }

  /** Borrado inmediato; idempotente. */
  async borrarUbicacion(usuarioId: string): Promise<void> {
    await this.repositorio.borrarUbicacion(usuarioId);
  }
}

/** Tokens push ligados a la sesion del dispositivo (spec `alertas/push`). */
export class ServicioDispositivos {
  constructor(private readonly repositorio: AvisosRepositorio) {}

  async registrar(usuarioId: string, sesionId: string, entrada: unknown): Promise<void> {
    const d = validarDispositivo(entrada);
    await this.repositorio.registrarDispositivo({ usuarioId, sesionId, token: d.token, plataforma: d.plataforma });
  }

  async retirar(usuarioId: string, entrada: unknown): Promise<void> {
    const token = (entrada as { token?: unknown } | null)?.token;
    if (typeof token !== 'string' || token.length === 0 || token.length > 4096) {
      throw new ValidacionAlertasError(['token']);
    }
    await this.repositorio.retirarDispositivo(usuarioId, token);
  }
}

export const INTERVALO_LIMPIEZA_ALERTAS_MS = 6 * 60 * 60 * 1000;
const LOTE_LIMPIEZA = 500;

/** Borrado de avisos, ubicaciones y dispositivos vencidos (documento 11 §7). */
export class LimpiezaAlertas {
  constructor(
    private readonly repositorio: AvisosRepositorio,
    private readonly usuarios: UsuariosAvisoPort,
    private readonly logger: Logger,
    private readonly ahora: () => Date = () => new Date(),
  ) {}

  async ejecutar(): Promise<{ readonly avisos: number; readonly ubicaciones: number; readonly dispositivos: number }> {
    const total = { avisos: 0, ubicaciones: 0, dispositivos: 0 };
    for (let vuelta = 0; vuelta < 100; vuelta++) {
      const r = await this.repositorio.limpiar(this.ahora(), LOTE_LIMPIEZA);
      total.avisos += r.avisos;
      total.ubicaciones += r.ubicaciones;
      if (r.avisos < LOTE_LIMPIEZA && r.ubicaciones < LOTE_LIMPIEZA) break;
    }
    // Tokens de sesiones revocadas o vencidas (al cerrar sesion se revoca; la FK borra las purgadas).
    const sesiones = await this.repositorio.sesionesConDispositivo(5000);
    if (sesiones.length) {
      const vigentes = await this.usuarios.sesionesVigentes(sesiones);
      total.dispositivos = await this.repositorio.borrarDispositivosDeSesiones(sesiones.filter((s) => !vigentes.has(s)));
    }
    this.logger.registrar({ evento: 'limpieza_alertas', resultado: 'ok', detalle: total });
    return total;
  }

  /** Al arrancar y cada `intervaloMs` con temporizador `unref`; devuelve la funcion para detenerla. */
  programar(intervaloMs: number = INTERVALO_LIMPIEZA_ALERTAS_MS): () => void {
    const correr = () => {
      this.ejecutar().catch((e: unknown) =>
        this.logger.registrar({ evento: 'limpieza_alertas', resultado: 'fallo', error: e instanceof Error ? e.name : 'desconocido' }),
      );
    };
    correr();
    const t = setInterval(correr, intervaloMs);
    t.unref();
    return () => clearInterval(t);
  }
}
