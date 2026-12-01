import { CoordinadorConservacion } from '../../src/compartido/conservacion/coordinador';
import type { ParticipanteConservacion, Vencimiento, VencimientosPort } from '../../src/compartido/conservacion/participante';
import type { Plazo } from '../../src/compartido/conservacion/plazos';
import type { TareaTomada, TareasConservacionRepositorio } from '../../src/compartido/conservacion/tareas';
import type { EventoLog, Logger } from '../../src/compartido/logger';

const DIA = 24 * 60 * 60 * 1000;

interface Fila {
  id: string;
  incidenteId: string;
  plazo: Plazo;
  estado: 'pendiente' | 'en_proceso' | 'completada';
  pasos: string[];
  intentos: number;
  proximo: Date;
  arriendo: Date | null;
  error: string | null;
  completadaEn: Date | null;
}

/** Doble en memoria con las mismas reglas de toma y arriendo que el adaptador. */
class TareasMemoria implements TareasConservacionRepositorio {
  filas: Fila[] = [];
  async planificar(t: readonly { incidenteId: string; plazo: Plazo }[], ahora: Date) {
    let n = 0;
    for (const x of t) {
      if (this.filas.some((f) => f.incidenteId === x.incidenteId && f.plazo === x.plazo)) continue;
      this.filas.push({ id: `t${this.filas.length}`, ...x, estado: 'pendiente', pasos: [], intentos: 0, proximo: ahora, arriendo: null, error: null, completadaEn: null });
      n++;
    }
    return n;
  }
  async tomar(ahora: Date, hasta: Date, limite: number): Promise<TareaTomada[]> {
    const libres = this.filas
      .filter((f) => (f.estado === 'pendiente' && f.proximo <= ahora) || (f.estado === 'en_proceso' && f.arriendo! < ahora))
      .slice(0, limite);
    for (const f of libres) Object.assign(f, { estado: 'en_proceso', arriendo: hasta });
    return libres.map((f) => ({ id: f.id, incidenteId: f.incidenteId, plazo: f.plazo, pasosCompletados: [...f.pasos], intentos: f.intentos, bloqueadoHasta: hasta }));
  }
  private de(t: TareaTomada) {
    const f = this.filas.find((x) => x.id === t.id)!;
    return f.estado === 'en_proceso' && f.arriendo === t.bloqueadoHasta ? f : null;
  }
  async registrarPaso(t: TareaTomada, paso: string) {
    const f = this.de(t);
    if (f && !f.pasos.includes(paso)) f.pasos.push(paso);
  }
  async completar(t: TareaTomada, ahora: Date) {
    const f = this.de(t);
    if (f) Object.assign(f, { estado: 'completada', completadaEn: ahora, arriendo: null });
  }
  async reprogramar(t: TareaTomada, intentos: number, proximo: Date, error: string) {
    const f = this.de(t);
    if (f) Object.assign(f, { estado: 'pendiente', intentos, proximo, error, arriendo: null });
  }
  async purgarCompletadas() {
    return 0;
  }
}

class LoggerMemoria implements Logger {
  eventos: EventoLog[] = [];
  registrar(e: EventoLog) {
    this.eventos.push(e);
  }
}

function vencimientosDe(lista: Vencimiento[]): VencimientosPort {
  return {
    async vencimientos(antes, cursor, lote) {
      return lista
        .filter((v) => v.base < antes)
        .filter((v) => !cursor || v.base > cursor.base || (v.base.getTime() === cursor.base.getTime() && v.incidenteId > cursor.id))
        .slice(0, lote);
    },
    async abiertosAntesDe() {
      return 3;
    },
  };
}

const cierre = new Date('2026-01-01T00:00:00Z');

function escenario(fallos: Record<string, number> = {}) {
  let reloj = new Date(cierre.getTime() + 31 * DIA);
  const llamadas: string[] = [];
  const participante = (nombre: string): ParticipanteConservacion => ({
    nombre,
    pasos: {
      sanitario: async (id) => {
        llamadas.push(`${nombre}:${id}`);
        if ((fallos[nombre] ?? 0) > 0) {
          fallos[nombre]! -= 1;
          const e = new Error('x');
          e.name = 'FalloSimulado';
          throw e;
        }
      },
    },
  });
  const tareas = new TareasMemoria();
  const logger = new LoggerMemoria();
  const c = new CoordinadorConservacion({
    tareas,
    vencimientos: vencimientosDe([{ incidenteId: 'inc-1', base: cierre, resultado: 'ATENDIDO' }]),
    participantes: [participante('reportes'), participante('operaciones')],
    purgas: [],
    logger,
    ahora: () => reloj,
  });
  return { c, tareas, logger, llamadas, avanzar: (ms: number) => (reloj = new Date(reloj.getTime() + ms)) };
}

describe('coordinador de conservacion', () => {
  it('planifica los plazos vencidos una sola vez aunque se repita la pasada', async () => {
    const { c, tareas } = escenario();
    expect(await c.planificar()).toBe(2); // analisis y sanitario a los 31 dias
    expect(await c.planificar()).toBe(0);
    expect(tareas.filas.map((f) => f.plazo).sort()).toEqual(['analisis', 'sanitario']);
  });

  it('un fallo a mitad conserva el paso completado y el reintento solo ejecuta los pendientes', async () => {
    const { c, tareas, llamadas, avanzar } = escenario({ operaciones: 1 });
    await c.planificar();
    const r1 = await c.procesar();
    expect(r1.reintentos).toBe(1);
    const t = tareas.filas.find((f) => f.plazo === 'sanitario')!;
    expect(t).toMatchObject({ estado: 'pendiente', pasos: ['reportes'], intentos: 1, error: 'operaciones:FalloSimulado' });
    expect(t.proximo.getTime() - (cierre.getTime() + 31 * DIA)).toBe(60_000);

    // Antes de la espera no se vuelve a tomar.
    expect((await c.procesar()).reintentos).toBe(0);
    avanzar(60_000);
    const r2 = await c.procesar();
    expect(r2.completadas.sanitario).toBe(1);
    expect(llamadas.filter((l) => l.startsWith('reportes'))).toHaveLength(1);
    expect(llamadas.filter((l) => l.startsWith('operaciones'))).toHaveLength(2);
  });

  it('la espera crece con cada intento fallido', async () => {
    const { c, tareas, avanzar } = escenario({ reportes: 3 });
    await c.planificar();
    const t = () => tareas.filas.find((f) => f.plazo === 'sanitario')!;
    await c.procesar();
    const p1 = t().proximo.getTime();
    avanzar(60_000);
    await c.procesar();
    // Primer reintento a +1 min; el segundo, lanzado en ese instante, espera 2 min.
    expect(t().proximo.getTime() - p1).toBe(120_000);
    expect(t().intentos).toBe(2);
  });

  it('la pasada registra solo cantidades, sin identificadores', async () => {
    const { c, logger } = escenario();
    const r = await c.pasada();
    expect(r.completadas.sanitario).toBe(1);
    expect(r.abiertos90).toBe(3);
    const texto = JSON.stringify(logger.eventos);
    expect(texto).not.toContain('inc-1');
    const ok = logger.eventos.find((e) => e.resultado === 'ok')!;
    expect(ok.evento).toBe('conservacion');
    for (const v of Object.values(ok.detalle ?? {})) expect(typeof v).toBe('number');
  });

  it('una purga fallida no detiene las demas', async () => {
    const tareas = new TareasMemoria();
    const logger = new LoggerMemoria();
    const c = new CoordinadorConservacion({
      tareas,
      vencimientos: vencimientosDe([]),
      participantes: [],
      purgas: [
        { nombre: 'rota', purgar: async () => Promise.reject(Object.assign(new Error('x'), { name: 'Caida' })) },
        { nombre: 'sana', purgar: async () => 4 },
      ],
      logger,
    });
    const r = await c.pasada();
    expect(r.purgadas.sana).toBe(4);
    expect(logger.eventos.some((e) => e.resultado === 'fallo_purga' && e.error === 'rota:Caida')).toBe(true);
  });
});
