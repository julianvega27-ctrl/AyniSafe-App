import { describe, expect, it } from '@jest/globals';
import {
  documentoIndicadores,
  ExportacionNoPermitidaError,
  ExportarIndicadores,
} from '../../src/modules/consultas/aplicacion/exportar-indicadores.use-case';
import { ConsultarIndicadores, type ConteosIndicadores, type DependenciasIndicadores } from '../../src/modules/consultas/aplicacion/indicadores.use-case';
import type { DocumentoPdf } from '../../src/modules/consultas/dominio/documento-pdf';
import type { EntradaAuditoriaInforme } from '../../src/modules/consultas/aplicacion/auditoria-informes.port';

const SEDE = '11111111-1111-4111-8111-111111111111';
const CONTEOS: ConteosIndicadores = {
  total: 14, porDistrito: [{ distritoId: 'DIS-01', conteo: 14 }], porCategoria: [{ categoriaId: 'robo', conteo: 14 }], porDiaSemana: [{ dia: 1, conteo: 14 }],
  porFranja: [{ franja: 2, conteo: 14 }], atendidos: 3, descartados: 2, asignados: 14, promedioMinutosAsignacion: 75,
  porPrioridad: [{ prioridad: 'ALTA', conteo: 14 }], serie: [], cerradosConTiempo: 5, promedioMinutosCierre: 3000, medianaMinutosCierre: 42.5,
  abiertosMas90: 1, duplicados: 2, prioridadCorregida: 4, enRevision: 3, porInstitucion: [{ institucion: 'pnp', conteo: 14 }], porSede: [{ sedeId: SEDE, conteo: 14 }],
};
const nombres: DependenciasIndicadores['nombres'] = {
  categorias: async () => new Map([['robo', 'Robo']]),
  distritos: () => new Map([['DIS-01', 'Ayacucho']]),
  sedes: async () => new Map([[SEDE, 'Comisaría Centro']]),
};
const indicadores = new ConsultarIndicadores({
  ambito: { de: async () => null },
  lectura: { indicadores: async () => CONTEOS },
  nombres,
  ahora: () => new Date('2026-12-07T15:00:00Z'),
});

function crear() {
  const auditoria: EntradaAuditoriaInforme[] = [];
  const documentos: DocumentoPdf[] = [];
  const caso = new ExportarIndicadores(indicadores, nombres, { generar: async (d) => (documentos.push(d), Buffer.from('%PDF-1.7')) }, {
    registrar: async (e) => void auditoria.push(e),
    listar: async () => [],
  });
  return { caso, auditoria, documentos };
}

const texto = (d: DocumentoPdf) => JSON.stringify(d.bloques);

describe('Exportacion de indicadores a PDF', () => {
  it('el documento lleva las mismas cifras que la consulta, con los filtros nombrados y sin filas de incidentes', async () => {
    const consulta = indicadores.consulta({ desde: '2026-01-01', hasta: '2026-06-30', resultado: 'ATENDIDO', sedeId: SEDE, institucion: 'pnp' }, 'administrador');
    const r = await indicadores.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, consulta);
    const d = documentoIndicadores(r, { categorias: new Map([['robo', 'Robo']]), distritos: new Map([['DIS-01', 'Ayacucho']]), sedes: new Map([[SEDE, 'Comisaría Centro']]) });
    const t = texto(d);
    expect(d.leyenda).toBe('Documento interno. Cifras agregadas, sin datos personales.');
    expect(t).toContain('Del 01/01/2026 al 30/06/2026');
    expect(t).toContain('Resultado: Atendido');
    expect(t).toContain('Sede: Comisaría Centro');
    expect(t).toContain('Institución principal: PNP');
    expect(t).toContain('["Incidentes","14"]');
    expect(t).toContain('["Cerrados como atendidos","3"]');
    expect(t).toContain('["Cerrados como descartados","2"]');
    expect(t).toContain('["Tiempo hasta la asignación","1 h 15 min"]');
    expect(t).toContain('["Tiempo hasta el cierre (promedio)","2,1 días"]');
    expect(t).toContain('["Tiempo hasta el cierre (mediana)","42,5 min"]');
    expect(t).toContain('["Comisaría Centro","14"]');
    expect(t).not.toMatch(/AYN-|referencia|latitud|telefono|987/i);
  });

  it('el operador no exporta; el administrador recibe el archivo y queda auditado', async () => {
    const { caso, auditoria } = crear();
    const consulta = indicadores.consulta({ periodo: '30' }, 'administrador');
    await expect(caso.ejecutar({ rol: 'operador', usuarioId: 'u1' }, consulta)).rejects.toThrow(ExportacionNoPermitidaError);
    expect(auditoria).toHaveLength(0);
    const r = await caso.ejecutar({ rol: 'administrador', usuarioId: 'a1' }, consulta);
    expect(r.nombre).toBe('indicadores-2026-11-07-a-2026-12-07.pdf');
    expect(r.bytes.subarray(0, 5).toString()).toBe('%PDF-');
    expect(auditoria).toEqual([
      { accion: 'exportar_indicadores', sedeId: null, periodoDesde: '2026-11-07', periodoHasta: '2026-12-07', actorTipo: 'administrador', actorUsuarioId: 'a1' },
    ]);
  });
});
