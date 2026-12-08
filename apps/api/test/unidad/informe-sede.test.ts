import { describe, expect, it } from '@jest/globals';
import {
  casosDelInforme,
  documentoInformeSede,
  INCIDENTES_POR_PARTE,
  mesesCerrados,
  partesInformeSede,
  periodoMensual,
  periodoQuincenal,
  type DatosInformeSede,
  type IncidenteInforme,
} from '../../src/modules/consultas/dominio/informe-sede';
import type { BloquePdf } from '../../src/modules/consultas/dominio/documento-pdf';

/** Estructura del informe de sede (tarea 5.1, spec `consultas/informes-sede`): cada exclusion, sin abrir el PDF. */
const SEDE = { id: 'sede-serenazgo', nombre: 'Serenazgo Huamanga', institucion: 'serenazgo' };
const OTRA = 'sede-pnp';
const INSTITUCIONES = new Map([['pnp', 'PNP'], ['serenazgo', 'Serenazgo'], ['samu', 'SAMU'], ['bomberos', 'Bomberos']]);
// 2 de noviembre de 2026, 10:00 en Lima.
const NOV2 = new Date('2026-11-02T15:00:00.000Z');

function incidente(p: Partial<IncidenteInforme> = {}): IncidenteInforme {
  return {
    id: 'inc-1',
    referencia: 'AYS-2026-000001',
    principalId: null,
    sedes: [SEDE.id],
    categoria: 'Robo',
    categoriaOriginal: null,
    distrito: 'Ayacucho',
    punto: { latitud: -13.16, longitud: -74.22 },
    registradoEn: new Date('2026-11-01T15:00:00.000Z'),
    primeraAsignacion: new Date('2026-11-01T15:10:00.000Z'),
    cierre: NOV2,
    estado: 'CERRADO',
    resultado: 'ATENDIDO',
    prioridad: 'ALTA',
    informante: { modalidad: 'cuenta', telefono: '987654321', nombre: 'Rosa Quispe' },
    descripcion: 'Me arrebataron el celular en la esquina',
    resumenCiudadano: 'El serenazgo acudió y atendió el caso.',
    historial: [],
    samu: { participo: false, cantidadHeridos: null },
    fotografias: 0,
    ...p,
  };
}

function datos(incidentes: IncidenteInforme[], p: Partial<DatosInformeSede> = {}): DatosInformeSede {
  return {
    sede: SEDE,
    periodo: periodoMensual('2026-11'),
    generadoEn: new Date('2026-12-01T06:00:00.000Z'),
    origen: 'automatico',
    incidentes,
    instituciones: INSTITUCIONES,
    ...p,
  };
}

const texto = (d: DatosInformeSede) => JSON.stringify(documentoInformeSede(d));
const seccion = (d: DatosInformeSede, titulo: string): BloquePdf[] => {
  const b = documentoInformeSede(d).bloques;
  const i = b.findIndex((x) => x.tipo === 'titulo' && x.texto === titulo);
  const j = b.findIndex((x, k) => k > i && x.tipo === 'titulo');
  return b.slice(i + 1, j === -1 ? undefined : j);
};

describe('periodos en hora de Lima', () => {
  it('mes y quincenas con sus limites exactos', () => {
    const nov = periodoMensual('2026-11');
    expect([nov.desde, nov.hasta]).toEqual(['2026-11-01', '2026-11-30']);
    expect(nov.inicio.toISOString()).toBe('2026-11-01T05:00:00.000Z');
    expect(nov.fin.toISOString()).toBe('2026-12-01T05:00:00.000Z');
    expect(periodoQuincenal('2026-02', 2).hasta).toBe('2026-02-28');
    expect(periodoQuincenal('2026-12', 1).hasta).toBe('2026-12-15');
  });

  it('meses ya terminados desde la fecha de Lima, cruzando el año', () => {
    // 1 de enero 03:00 UTC = 31 de diciembre en Lima: diciembre aun no termino.
    expect(mesesCerrados(new Date('2027-01-01T03:00:00.000Z'), 2)).toEqual(['2026-11-01', '2026-10-01']);
    expect(mesesCerrados(new Date('2027-01-01T06:00:00.000Z'), 2)).toEqual(['2026-12-01', '2026-11-01']);
  });
});

describe('incidentes incluidos', () => {
  it('registrado en octubre y cerrado el 2 de noviembre: en noviembre y no en octubre', () => {
    const inc = incidente({ registradoEn: new Date('2026-10-28T15:00:00.000Z') });
    expect(texto(datos([inc]))).toContain(inc.referencia);
    expect(casosDelInforme(datos([inc]))).toBe(1);
    const oct = datos([inc], { periodo: periodoMensual('2026-10') });
    expect(casosDelInforme(oct)).toBe(0);
    // En octubre figura como abierto al terminar el mes, sin su detalle.
    expect(seccion(oct, 'Siguen abiertos')).toEqual([
      { tipo: 'tabla', encabezados: ['Referencia', 'Categoría', 'Estado', 'Antigüedad'], filas: [[inc.referencia, 'Robo', 'Cerrado después del periodo', expect.any(String)]] },
    ]);
    expect(texto(oct)).not.toContain('arrebataron');
  });

  it('aislamiento: sin incidentes en que la sede no participa', () => {
    const ajeno = incidente({ id: 'inc-2', referencia: 'AYS-2026-000002', sedes: [OTRA], descripcion: 'Caso de otra sede' });
    const t = texto(datos([incidente(), ajeno]));
    expect(t).not.toContain('AYS-2026-000002');
    expect(t).not.toContain('Caso de otra sede');
  });

  it('abierto al final del mes: referencia, categoria, estado y antigüedad, sin detalle', () => {
    const abierto = incidente({ estado: 'EN_ATENCION', resultado: null, cierre: null, registradoEn: new Date('2026-11-29T05:00:00.000Z') });
    const d = datos([abierto]);
    expect(seccion(d, 'Siguen abiertos')).toEqual([
      { tipo: 'tabla', encabezados: ['Referencia', 'Categoría', 'Estado', 'Antigüedad'], filas: [[abierto.referencia, 'Robo', 'En atención', '2,0 días']] },
    ]);
    expect(texto(d)).not.toContain('987654321');
    expect(texto(d)).not.toContain('arrebataron');
  });

  it('el duplicado vinculado figura debajo de su principal, no como caso propio', () => {
    const dup = incidente({ id: 'inc-2', referencia: 'AYS-2026-000002', principalId: 'inc-1', descripcion: 'Texto del duplicado' });
    const d = datos([incidente(), dup]);
    expect(casosDelInforme(d)).toBe(1);
    const atendidos = seccion(d, 'Atendidos');
    expect(atendidos.filter((b) => b.tipo === 'subtitulo')).toEqual([{ tipo: 'subtitulo', texto: 'AYS-2026-000001' }]);
    expect(JSON.stringify(atendidos)).toContain('Duplicados vinculados: AYS-2026-000002');
    expect(texto(d)).not.toContain('Texto del duplicado');
  });
});

describe('contenido y exclusiones', () => {
  it('atendido: detalle completo, contacto y punto; categoria original si se corrigio', () => {
    const t = texto(datos([incidente({ categoriaOriginal: 'Hurto' })]));
    for (const v of ['Robo (original: Hurto)', '-13.160000, -74.220000', '987654321 · Rosa Quispe', 'arrebataron', 'El serenazgo acudió', 'Alta']) {
      expect(t).toContain(v);
    }
  });

  it('SAMU: solo participacion y cantidad de heridos', () => {
    const t = texto(datos([incidente({ samu: { participo: true, cantidadHeridos: 2 } })]));
    expect(t).toContain('Participó · heridos: 2');
    expect(t).not.toMatch(/evaluaci[oó]n r[aá]pida.*respuesta|consciente|respira/i);
  });

  it('fotografias: solo «N fotografías no incluidas», sin enlaces', () => {
    const t = texto(datos([incidente({ fotografias: 3 })]));
    expect(t).toContain('3 fotografías no incluidas');
    expect(t).not.toMatch(/https?:|cloudinary/);
  });

  it('descartado: datos minimos, sin descripcion, punto, contacto ni motivo', () => {
    const desc = incidente({
      resultado: 'DESCARTADO',
      historial: [{ accion: 'transicion', institucion: 'serenazgo', actorTipo: 'operador', valorNuevo: 'CERRADO', motivo: 'Llamada falsa confirmada', creadoEn: NOV2 }],
    });
    const d = datos([desc]);
    expect(seccion(d, 'Descartados')).toEqual([
      {
        tipo: 'tabla',
        encabezados: ['Referencia', 'Categoría', 'Distrito', 'Registro', 'Cierre', 'Resultado'],
        filas: [[desc.referencia, 'Robo', 'Ayacucho', '01/11/2026', '02/11/2026', 'Descartado']],
      },
    ]);
    const t = texto(d);
    for (const v of ['arrebataron', '987654321', 'Rosa Quispe', '-13.16', 'Llamada falsa']) expect(t).not.toContain(v);
  });

  it('motivos de otra institucion: se omiten; los de la sede se muestran', () => {
    const t = texto(datos([incidente({
      historial: [
        { accion: 'transicion', institucion: 'pnp', actorTipo: 'operador', valorNuevo: 'EN_ATENCION', motivo: 'Motivo reservado de PNP', creadoEn: NOV2 },
        { accion: 'transicion', institucion: 'serenazgo', actorTipo: 'operador', valorNuevo: 'CERRADO', motivo: 'Patrullaje llegó al lugar', creadoEn: NOV2 },
      ],
    })]));
    expect(t).not.toContain('Motivo reservado de PNP');
    expect(t).toContain('Actuación de otra institución');
    expect(t).toContain('Patrullaje llegó al lugar');
  });

  it('identificacion: sede, institucion, periodo, origen y leyenda de uso interno', () => {
    const doc = documentoInformeSede(datos([incidente()]));
    expect(doc.encabezado).toBe('AyniSafe · Serenazgo Huamanga (Serenazgo) · noviembre de 2026');
    expect(doc.leyenda).toBe('Documento interno con datos personales. No difundir.');
    expect(JSON.stringify(doc.bloques[0])).toContain('Automático');
  });

  it('quincena en curso: marcada como parcial y con los cierres hasta la generacion', () => {
    const d = datos([incidente({ cierre: new Date('2026-12-05T15:00:00.000Z'), registradoEn: new Date('2026-12-04T15:00:00.000Z') })], {
      periodo: periodoQuincenal('2026-12', 1),
      generadoEn: new Date('2026-12-10T15:00:00.000Z'),
      origen: 'operador',
    });
    const doc = documentoInformeSede(d);
    expect(doc.titulo).toContain('(parcial)');
    expect(doc.encabezado).toContain('parcial');
    expect(casosDelInforme(d)).toBe(1);
    expect(JSON.stringify(doc.bloques[0])).toContain('Generado por un operador');
  });
});

describe('division en partes (tarea 5.6)', () => {
  const titulos = (bloques: readonly BloquePdf[]) => bloques.filter((b) => b.tipo === 'titulo').map((b) => (b as { texto: string }).texto);
  const filas = (bloques: readonly BloquePdf[]) =>
    bloques.flatMap((b) => (b.tipo === 'tabla' ? b.filas.map((f) => f[0]) : b.tipo === 'subtitulo' ? [b.texto] : []));
  const ref = (n: number) => `AYS-2026-${String(n).padStart(6, '0')}`;
  // 3 atendidos, 2 descartados y 2 abiertos: 7 incidentes.
  const varios = () => [
    ...[1, 2, 3].map((n) => incidente({ id: `a${n}`, referencia: ref(n), cierre: new Date(NOV2.getTime() + n * 60_000) })),
    ...[4, 5].map((n) => incidente({ id: `d${n}`, referencia: ref(n), resultado: 'DESCARTADO', cierre: new Date(NOV2.getTime() + n * 60_000) })),
    ...[6, 7].map((n) => incidente({ id: `o${n}`, referencia: ref(n), estado: 'EN_REVISION', resultado: null, cierre: null, registradoEn: new Date(NOV2.getTime() + n * 60_000) })),
  ];

  it('el limite elegido es de 2 000 incidentes por parte', () => {
    expect(INCIDENTES_POR_PARTE).toBe(2000);
  });

  it('dentro del limite: una sola parte identica al documento de siempre', () => {
    const d = datos(varios());
    const partes = partesInformeSede(d);
    expect(partes).toHaveLength(1);
    expect(partes[0]!.documento).toEqual(documentoInformeSede(d));
    expect(partes[0]!.casos).toBe(casosDelInforme(d));
    expect(partesInformeSede(d, 7)).toHaveLength(1);
  });

  it('sobre el limite: partes en orden, cada incidente una sola vez, rotulos de parte y continuacion', () => {
    const partes = partesInformeSede(datos(varios()), 3);
    expect(partes).toHaveLength(3);
    expect(partes.map((p) => filas(p.documento.bloques))).toEqual([
      [ref(1), ref(2), ref(3)],
      [ref(4), ref(5), ref(6)],
      [ref(7)],
    ]);
    expect(partes.map((p) => titulos(p.documento.bloques))).toEqual([
      ['Atendidos'],
      ['Descartados', 'Siguen abiertos'],
      ['Siguen abiertos (continuación)'],
    ]);
    expect(partes.map((p) => p.casos)).toEqual([3, 2, 0]);
    expect(partes[1]!.documento.titulo).toBe('Informe mensual · noviembre de 2026 · parte 2 de 3');
    expect(partes[1]!.documento.encabezado).toContain('parte 2 de 3');
    for (const p of partes) {
      // Cada parte repite los datos del periodo y los totales, y la leyenda de datos personales.
      expect(JSON.stringify(p.documento.bloques[0])).toContain('3 atendidos · 2 descartados');
      expect(p.documento.leyenda).toBe('Documento interno con datos personales. No difundir.');
    }
  });

  it('una seccion vacia se anuncia solo en la primera parte; los duplicados no suman', () => {
    const atendidos = [1, 2, 3].map((n) => incidente({ id: `a${n}`, referencia: ref(n), cierre: new Date(NOV2.getTime() + n * 60_000) }));
    const duplicado = incidente({ id: 'dup', referencia: ref(9), principalId: 'a1', cierre: NOV2 });
    const partes = partesInformeSede(datos([...atendidos, duplicado]), 2);
    expect(partes).toHaveLength(2);
    expect(titulos(partes[0]!.documento.bloques)).toEqual(['Atendidos', 'Descartados', 'Siguen abiertos']);
    expect(titulos(partes[1]!.documento.bloques)).toEqual(['Atendidos (continuación)']);
    expect(JSON.stringify(partes[0]!.documento)).toContain(`Duplicados vinculados: ${ref(9)}`);
  });
});
