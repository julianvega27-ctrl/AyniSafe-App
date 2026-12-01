import { describe, expect, it } from '@jest/globals';
import type { EventoPersistido } from '../../src/compartido/eventos/eventos';
import type { ContextoTransaccional } from '../../src/compartido/transaccion';
import { GeneradorAvisos } from '../../src/modules/alertas/aplicacion/generador-avisos';
import type {
  AsignacionPorReasignar,
  AvisosRepositorio,
  DatosIncidenteAviso,
  NuevoAviso,
} from '../../src/modules/alertas/aplicacion/puertos';

/**
 * Consolidacion 12 (C5, design.md D2): avisos de reasignacion pendiente al administrador a partir de los
 * eventos de Identidad, con dobles. La integracion con PostgreSQL esta en `integracion/avisos-identidad`.
 */
const OPERADOR = '11111111-1111-4111-8111-111111111111';
const OTRO = '22222222-2222-4222-8222-222222222222';
const SEDE = '33333333-3333-4333-8333-333333333333';
const INC_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const INC_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INC_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const ADMINS = ['dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'];

const tareas: AsignacionPorReasignar[] = [
  { asignacionId: '00000000-0000-4000-8000-00000000000a', incidenteId: INC_A, operadorId: OPERADOR, sedeId: SEDE },
  { asignacionId: '00000000-0000-4000-8000-00000000000b', incidenteId: INC_B, operadorId: OPERADOR, sedeId: SEDE },
  { asignacionId: '00000000-0000-4000-8000-00000000000c', incidenteId: INC_C, operadorId: OTRO, sedeId: SEDE },
];

const datos: Record<string, DatosIncidenteAviso> = {
  [INC_A]: { referencia: 'INC-11111-AAAAA', estado: 'EN_ATENCION', categoriaId: 'robo', distritoId: 'DIS-01', autorUsuarioId: null },
  [INC_B]: { referencia: 'INC-22222-BBBBB', estado: 'EN_REVISION', categoriaId: 'robo', distritoId: 'DIS-01', autorUsuarioId: null },
  [INC_C]: { referencia: 'INC-33333-CCCCC', estado: 'CERRADO', categoriaId: 'robo', distritoId: 'DIS-01', autorUsuarioId: null },
};

function evento(tipo: string, agregadoId: string, id = 'ffffffff-ffff-4fff-8fff-ffffffffffff'): EventoPersistido {
  return { id, tipo, version: 1, agregadoId, carga: tipo === 'OperadorSuspendido' ? { sedeId: SEDE } : { institucion: 'pnp', causa: 'deshabilitada' }, ocurridoEn: new Date('2026-12-01T12:00:00Z') };
}

function generador(opciones: { porReasignar?: readonly AsignacionPorReasignar[] | null; admins?: readonly string[] } = {}) {
  const guardados = new Map<string, NuevoAviso>();
  const repositorio = {
    async insertar(_tx: ContextoTransaccional, _e: unknown, avisos: readonly NuevoAviso[]) {
      const ids: string[] = [];
      for (const a of avisos) {
        const k = `${a.usuarioId}|${a.clave}`;
        if (guardados.has(k)) continue; // ON CONFLICT DO NOTHING
        guardados.set(k, a);
        ids.push(k);
      }
      return ids;
    },
  } as unknown as AvisosRepositorio;
  const porReasignar = opciones.porReasignar === undefined ? tareas : opciones.porReasignar;
  const g = new GeneradorAvisos({
    repositorio,
    incidentes: {
      datos: async (id) => datos[id] ?? null,
      participantes: async () => [],
      publicacion: async () => null,
      ...(porReasignar === null ? {} : { asignacionesPorReasignar: async () => porReasignar }),
    },
    usuarios: {
      operadoresDeSedes: async () => [],
      administradoresActivos: async () => opciones.admins ?? ADMINS,
      ciudadanosActivos: async () => new Set(),
      sesionesVigentes: async () => new Set(),
    },
    catalogos: { distritos: async () => new Map([['DIS-01', 'Ayacucho']]), categorias: async () => new Map([['robo', 'Robo']]) },
    unidadDeTrabajo: { enTransaccion: (fn) => fn({} as ContextoTransaccional) },
    eventos: { publicar: async () => 'x' },
    logger: { registrar: () => undefined },
  });
  return { g, guardados };
}

describe('avisos de reasignacion pendiente (consolidacion 12, C5)', () => {
  it('se suscribe a los eventos de Identidad', () => {
    const { g } = generador();
    expect(g.consumidor().tipos).toEqual(expect.arrayContaining(['OperadorSuspendido', 'SedeDeshabilitada']));
  });

  it('operador suspendido: un aviso por administrador y caso abierto del operador, con clave por asignacion', async () => {
    const { g, guardados } = generador();
    await g.manejar(evento('OperadorSuspendido', OPERADOR));
    const avisos = [...guardados.values()];
    expect(avisos).toHaveLength(4);
    expect(new Set(avisos.map((a) => a.clave))).toEqual(new Set(['reasig:00000000-0000-4000-8000-00000000000a', 'reasig:00000000-0000-4000-8000-00000000000b']));
    expect(new Set(avisos.map((a) => a.usuarioId))).toEqual(new Set(ADMINS));
    for (const a of avisos) {
      expect(a.tipo).toBe('ADMIN_REASIGNACION');
      expect(a.titulo).toBe('Reasignación pendiente');
      expect(a.mensaje).toMatch(/^INC-\d{5}-[A-Z]{5} · Robo: el responsable ya no está disponible/);
      expect(a.referencia).toBeNull();
    }
  });

  it('sede deshabilitada: solo casos abiertos de la sede; repetir o recibir ambos eventos no duplica', async () => {
    const { g, guardados } = generador();
    await g.manejar(evento('SedeDeshabilitada', SEDE));
    expect(guardados.size).toBe(4); // INC_C esta cerrado
    await g.manejar(evento('SedeDeshabilitada', SEDE));
    await g.manejar(evento('OperadorSuspendido', OPERADOR, '99999999-9999-4999-8999-999999999999'));
    expect(guardados.size).toBe(4);
  });

  it('sin tareas vigentes (reactivado antes de procesar), sin administradores o sin puerto, no crea avisos', async () => {
    for (const opciones of [{ porReasignar: [] }, { admins: [] }, { porReasignar: null }]) {
      const { g, guardados } = generador(opciones);
      await g.manejar(evento('OperadorSuspendido', OPERADOR));
      expect(guardados.size).toBe(0);
    }
  });

  it('el texto no incluye nombres de operador ni de sede', async () => {
    const { g, guardados } = generador();
    await g.manejar(evento('OperadorSuspendido', OPERADOR));
    const texto = JSON.stringify([...guardados.values()]);
    expect(texto).not.toContain(OPERADOR);
    expect(texto).not.toContain(SEDE);
  });
});
