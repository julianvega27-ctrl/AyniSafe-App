import { describe, expect, it } from '@jest/globals';
import {
  ConsultaInformesInvalidaError,
  InformesSede,
  type FuenteInformes,
  type IncidenteOperaciones,
  type InformesRepositorio,
} from '../../src/modules/consultas/aplicacion/informes-sede.use-case';
import type { EntradaAuditoriaInforme } from '../../src/modules/consultas/aplicacion/auditoria-informes.port';
import { periodoMensual } from '../../src/modules/consultas/dominio/informe-sede';

/**
 * Division del informe en partes en el caso de uso (tarea 5.6), con dobles de los puertos y un limite de 2
 * incidentes por parte. La insercion real (transaccion y restriccion unica) se prueba en integracion.
 */
const SEDE = '11111111-1111-4111-8111-111111111111';
const OPERADOR = '22222222-2222-4222-8222-222222222222';
// 10 de noviembre de 2026, 12:00 en Lima; «ahora» es el 8 de diciembre.
const NOV10 = new Date('2026-11-10T17:00:00.000Z');
const AHORA = new Date('2026-12-08T17:00:00.000Z');

function incidente(n: number, p: Partial<IncidenteOperaciones> = {}): IncidenteOperaciones {
  return {
    id: `inc-${n}`,
    referencia: `AYS-2026-${String(n).padStart(6, '0')}`,
    principalId: null,
    categoriaId: 'robo',
    distritoId: null,
    registradoEn: new Date(NOV10.getTime() + n * 60_000),
    primeraAsignacion: null,
    cierre: new Date(NOV10.getTime() + n * 120_000),
    estado: 'CERRADO',
    resultado: 'ATENDIDO',
    prioridad: 'NORMAL',
    resumenCiudadano: null,
    sedes: [{ sedeId: SEDE, institucion: 'pnp' }],
    historial: [],
    ...p,
  };
}

function montar(incidentes: readonly IncidenteOperaciones[], incidentesPorParte = 2) {
  const insertados: Parameters<InformesRepositorio['insertar']>[0][] = [];
  const auditoria: EntradaAuditoriaInforme[] = [];
  const documentos: string[] = [];
  const vacio = new Map();
  const fuente: FuenteInformes = {
    pares: async () => [{ sedeId: SEDE, mes: '2026-11-01' }],
    incidentes: async () => incidentes,
    originales: async () => vacio,
    fotografias: async () => vacio,
    heridos: async () => vacio,
    informanteCuenta: async () => null,
    sedes: async () => new Map([[SEDE, { nombre: 'Comisaría Centro', institucion: 'pnp' }]]),
    categorias: async () => new Map([['robo', 'Robo']]),
    distritos: () => vacio,
  };
  const repositorio: InformesRepositorio = {
    existentes: async () => new Set(),
    insertar: async (i) => {
      insertados.push(i);
      return true;
    },
    listar: async () => [],
    obtener: async (id) =>
      id === '33333333-3333-4333-8333-333333333333'
        ? { id, sedeId: SEDE, periodo: '2026-11-01', generadoEn: AHORA, incidentes: 2, tamano: 5, parte: 2, partes: 3, bytes: Buffer.from('%PDF-') }
        : null,
  };
  const informes = new InformesSede({
    fuente,
    repositorio,
    pdf: {
      generar: async (d) => {
        documentos.push(d.titulo);
        return Buffer.from(d.titulo);
      },
    },
    auditoria: { registrar: async (e) => void auditoria.push(e), listar: async () => [] },
    sedeDe: async () => SEDE,
    logger: { registrar: () => undefined },
    ahora: () => AHORA,
    incidentesPorParte,
  });
  return { informes, insertados, auditoria, documentos };
}

const operador = { rol: 'operador' as const, usuarioId: OPERADOR };
const cinco = [1, 2, 3, 4, 5].map((n) => incidente(n));

describe('informe mensual dividido en partes', () => {
  it('la pasada guarda todas las partes del mes de una vez, con sus casos y huellas, y una sola entrada de auditoria', async () => {
    const { informes, insertados, auditoria } = montar(cinco);
    expect(await informes.pasada()).toMatchObject({ generados: 1, fallidos: 0 });
    expect(insertados).toHaveLength(1);
    expect(insertados[0]!.periodo).toBe('2026-11-01');
    expect(insertados[0]!.partes.map((p) => p.incidentes)).toEqual([2, 2, 1]);
    expect(insertados[0]!.partes.map((p) => p.bytes.toString())).toEqual([
      'Informe mensual · noviembre de 2026 · parte 1 de 3',
      'Informe mensual · noviembre de 2026 · parte 2 de 3',
      'Informe mensual · noviembre de 2026 · parte 3 de 3',
    ]);
    expect(insertados[0]!.partes.every((p) => /^[0-9a-f]{64}$/.test(p.sha256))).toBe(true);
    expect(auditoria.map((a) => a.accion)).toEqual(['generar_mensual']);
  });

  it('dentro del limite: una sola parte sin rotulo de parte', async () => {
    const { informes, insertados } = montar(cinco.slice(0, 2));
    await informes.pasada();
    expect(insertados[0]!.partes.map((p) => p.bytes.toString())).toEqual(['Informe mensual · noviembre de 2026']);
  });

  it('generar una sola parte produce solo ese PDF; una parte inexistente es una consulta no valida', async () => {
    const { informes, documentos } = montar(cinco);
    const g = await informes.generar(SEDE, periodoMensual('2026-11'), 'automatico', 3);
    expect([g.total, g.casos, g.partes.map((p) => p.parte)]).toEqual([3, 5, [3]]);
    expect(documentos).toEqual(['Informe mensual · noviembre de 2026 · parte 3 de 3']);
    await expect(informes.generar(SEDE, periodoMensual('2026-11'), 'automatico', 4)).rejects.toBeInstanceOf(ConsultaInformesInvalidaError);
  });

  it('la descarga de una parte lleva la parte en el nombre del archivo', async () => {
    const { informes } = montar(cinco);
    expect((await informes.descargar(operador, '33333333-3333-4333-8333-333333333333')).nombre).toBe('informe-2026-11-11111111-parte-2-de-3.pdf');
  });
});

describe('informe quincenal dividido en partes', () => {
  it('entrega la parte pedida con la cantidad de partes; por omision la primera', async () => {
    const { informes, auditoria } = montar(cinco);
    const primera = await informes.quincenal(operador, { mes: '2026-11', quincena: 1 });
    expect([primera.parte, primera.partes, primera.nombre]).toEqual([1, 3, 'informe-quincenal-2026-11-01-a-2026-11-15-parte-1-de-3.pdf']);
    const tercera = await informes.quincenal(operador, { mes: '2026-11', quincena: 1, parte: 3 });
    expect(tercera.bytes.toString()).toBe('Informe quincenal · del 01/11/2026 al 15/11/2026 · parte 3 de 3');
    expect(auditoria.map((a) => a.accion)).toEqual(['generar_quincenal', 'generar_quincenal']);
  });

  it('una parte no valida o inexistente: 422 en el campo parte, sin auditoria', async () => {
    const { informes, auditoria } = montar(cinco);
    for (const parte of [0, 1.5, '2', 4]) {
      await expect(informes.quincenal(operador, { mes: '2026-11', quincena: 1, parte })).rejects.toMatchObject({ campos: ['parte'] });
    }
    expect(auditoria).toEqual([]);
  });

  it('con una sola parte el nombre no cambia', async () => {
    const { informes } = montar(cinco.slice(0, 1));
    const r = await informes.quincenal(operador, { mes: '2026-11', quincena: 1 });
    expect([r.parte, r.partes, r.nombre]).toEqual([1, 1, 'informe-quincenal-2026-11-01-a-2026-11-15.pdf']);
  });
});
