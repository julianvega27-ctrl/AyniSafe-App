import type { Logger } from '../logger';
import type { ParticipanteConservacion, PurgaConservacion, VencimientosPort } from './participante';
import {
  DIAS_ABIERTO_REVISION,
  DIAS_PLAZO_MINIMO,
  DIAS_TAREAS_COMPLETADAS,
  esperaReintentoConservacion,
  plazosVencidos,
  restarDias,
  type Plazo,
} from './plazos';
import type { TareaTomada, TareasConservacionRepositorio } from './tareas';

/** Una pasada cada hora mientras la API esta activa (design.md D11). */
export const INTERVALO_CONSERVACION_MS = 60 * 60 * 1000;
const ARRIENDO_MS = 5 * 60 * 1000;
const PAGINA_VENCIMIENTOS = 500;
const MAX_PAGINAS = 100;

export interface ResultadoPasada {
  readonly planificadas: number;
  readonly completadas: Readonly<Record<Plazo, number>>;
  readonly reintentos: number;
  readonly purgadas: Readonly<Record<string, number>>;
  readonly abiertos90: number;
}

export interface DependenciasConservacion {
  readonly tareas: TareasConservacionRepositorio;
  readonly vencimientos: VencimientosPort;
  /** En orden: los datos dependientes antes que el incidente (design.md D4). */
  readonly participantes: readonly ParticipanteConservacion[];
  readonly purgas: readonly PurgaConservacion[];
  readonly logger: Logger;
  readonly ahora?: () => Date;
  readonly lote?: number;
  readonly maxLotes?: number;
}

/**
 * Conservacion por plazos (consolidacion 10, RF53, EQ-17). Planifica desde los datos vigentes, ejecuta
 * las tareas con arriendo y reintento, y aplica las purgas por antiguedad. Solo informa cantidades.
 */
export class CoordinadorConservacion {
  private enCurso: Promise<ResultadoPasada> | null = null;
  private readonly ahora: () => Date;

  constructor(private readonly d: DependenciasConservacion) {
    this.ahora = d.ahora ?? (() => new Date());
  }

  /** Una pasada completa. Si ya hay una en curso en esta instancia, devuelve esa misma. */
  pasada(): Promise<ResultadoPasada> {
    this.enCurso ??= this.ejecutarPasada().finally(() => {
      this.enCurso = null;
    });
    return this.enCurso;
  }

  /** Al arrancar y cada `intervaloMs` con temporizador `unref`. Devuelve la funcion de parada. */
  programar(intervaloMs: number = INTERVALO_CONSERVACION_MS): () => void {
    const correr = () => {
      this.pasada().catch((e: unknown) =>
        this.d.logger.registrar({ evento: 'conservacion', resultado: 'fallo', error: nombreError(e) }),
      );
    };
    correr();
    const t = setInterval(correr, intervaloMs);
    t.unref();
    return () => clearInterval(t);
  }

  /** Crea las tareas de los plazos vencidos que aun no la tengan. */
  async planificar(): Promise<number> {
    const ahora = this.ahora();
    const corte = restarDias(ahora, DIAS_PLAZO_MINIMO);
    let cursor: { base: Date; id: string } | null = null;
    let creadas = 0;
    for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
      const filas = await this.d.vencimientos.vencimientos(corte, cursor, PAGINA_VENCIMIENTOS);
      const tareas = filas.flatMap((v) =>
        plazosVencidos({ base: v.base, resultado: v.resultado }, ahora).map((plazo) => ({ incidenteId: v.incidenteId, plazo })),
      );
      creadas += await this.d.tareas.planificar(tareas, ahora);
      const ultima = filas[filas.length - 1];
      if (filas.length < PAGINA_VENCIMIENTOS || !ultima) break;
      cursor = { base: ultima.base, id: ultima.incidenteId };
    }
    return creadas;
  }

  /** Ejecuta lotes de tareas hasta agotarlas o llegar al maximo por pasada. */
  async procesar(): Promise<{ completadas: Record<Plazo, number>; reintentos: number }> {
    const completadas: Record<Plazo, number> = { analisis: 0, sanitario: 0, fotos: 0, descartado: 0, expediente: 0 };
    let reintentos = 0;
    const lote = this.d.lote ?? 20;
    for (let vuelta = 0; vuelta < (this.d.maxLotes ?? 20); vuelta++) {
      const ahora = this.ahora();
      const tomadas = await this.d.tareas.tomar(ahora, new Date(ahora.getTime() + ARRIENDO_MS), lote);
      for (const t of tomadas) {
        if (await this.ejecutar(t)) completadas[t.plazo] += 1;
        else reintentos += 1;
      }
      if (tomadas.length < lote) break;
    }
    return { completadas, reintentos };
  }

  private async ejecutar(t: TareaTomada): Promise<boolean> {
    const hechos = new Set(t.pasosCompletados);
    for (const p of this.d.participantes) {
      const paso = p.pasos[t.plazo];
      if (!paso || hechos.has(p.nombre)) continue;
      try {
        await paso(t.incidenteId);
      } catch (e) {
        const intentos = t.intentos + 1;
        const error = `${p.nombre}:${nombreError(e)}`;
        await this.d.tareas.reprogramar(t, intentos, new Date(this.ahora().getTime() + esperaReintentoConservacion(intentos)), error);
        this.d.logger.registrar({ evento: 'conservacion', resultado: 'reintento', error, detalle: { plazo: t.plazo, intentos } });
        return false;
      }
      await this.d.tareas.registrarPaso(t, p.nombre);
      hechos.add(p.nombre);
    }
    await this.d.tareas.completar(t, this.ahora());
    return true;
  }

  private async ejecutarPasada(): Promise<ResultadoPasada> {
    const planificadas = await this.planificar();
    const { completadas, reintentos } = await this.procesar();
    const ahora = this.ahora();
    const purgadas: Record<string, number> = {};
    for (const p of this.d.purgas) {
      try {
        purgadas[p.nombre] = await p.purgar(ahora);
      } catch (e) {
        // Una purga fallida no detiene las demas; la siguiente pasada la reintenta.
        this.d.logger.registrar({ evento: 'conservacion', resultado: 'fallo_purga', error: `${p.nombre}:${nombreError(e)}` });
      }
    }
    purgadas.tareas = await this.d.tareas.purgarCompletadas(restarDias(ahora, DIAS_TAREAS_COMPLETADAS));
    const abiertos90 = await this.d.vencimientos.abiertosAntesDe(restarDias(ahora, DIAS_ABIERTO_REVISION));
    const r: ResultadoPasada = { planificadas, completadas, reintentos, purgadas, abiertos90 };
    this.d.logger.registrar({ evento: 'conservacion', resultado: 'ok', detalle: aplanar(r) });
    return r;
  }
}

function nombreError(e: unknown): string {
  return e instanceof Error ? e.name : 'desconocido';
}

/** Solo cantidades: ningun identificador, referencia ni contenido llega al log. */
function aplanar(r: ResultadoPasada): Record<string, number> {
  const d: Record<string, number> = { planificadas: r.planificadas, reintentos: r.reintentos, abiertos90: r.abiertos90 };
  for (const [k, v] of Object.entries(r.completadas)) d[`completadas_${k}`] = v;
  for (const [k, v] of Object.entries(r.purgadas)) d[`purgadas_${k}`] = v;
  return d;
}
