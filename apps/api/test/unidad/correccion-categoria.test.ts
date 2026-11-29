import { describe, expect, it } from '@jest/globals';
import {
  accionesPermitidas,
  planificarReclasificacion,
  resolverDestinatarios,
  type InstitucionDestino,
  type ParticipacionVigente,
} from '../../src/modules/operaciones';
import { validarCorreccionCategoria, ValidacionAtencionError } from '../../src/modules/operaciones/dominio/atencion';

/** Consolidacion 4 (RF11, RF40): planificacion pura de la correccion de categoria y validacion. */

const vigente = (sedeId: string, institucion: InstitucionDestino, papel: ParticipacionVigente['papel'], designada = false): ParticipacionVigente => ({
  sedeId,
  institucion,
  papel,
  designada,
});

const elegibles = (e: Partial<Record<InstitucionDestino, string[]>>) => new Map(Object.entries(e) as [InstitucionDestino, string[]][]);

describe('planificarReclasificacion', () => {
  it('cambia la principal: retira Bomberos e incorpora las sedes de PNP', () => {
    const plan = planificarReclasificacion(
      [vigente('bom-1', 'bomberos', 'principal')],
      resolverDestinatarios('robo', null, null),
      'd1',
      elegibles({ pnp: ['pnp-2', 'pnp-1'] }),
    );
    expect(plan.retirar).toEqual(['bom-1']);
    expect(plan.incorporar).toEqual([
      { sedeId: 'pnp-1', institucion: 'pnp', papel: 'principal' },
      { sedeId: 'pnp-2', institucion: 'pnp', papel: 'principal' },
    ]);
    expect(plan.cambiosPapel).toEqual([]);
    expect(plan.faltantes).toEqual([]);
  });

  it('conserva la institucion que sigue y agrega la simultanea', () => {
    const plan = planificarReclasificacion(
      [vigente('pnp-1', 'pnp', 'principal')],
      resolverDestinatarios('vandalismo', null, null),
      'd1',
      elegibles({ pnp: ['pnp-1'], serenazgo: ['ser-1'] }),
    );
    expect(plan.retirar).toEqual([]);
    expect(plan.incorporar).toEqual([{ sedeId: 'ser-1', institucion: 'serenazgo', papel: 'simultanea' }]);
    expect(plan.cambiosPapel).toEqual([]);
  });

  it('cambia el papel de la institucion que pasa de principal a simultanea', () => {
    const plan = planificarReclasificacion(
      [vigente('ser-1', 'serenazgo', 'principal')],
      resolverDestinatarios('actividad-sospechosa', null, null),
      'd1',
      elegibles({ pnp: ['pnp-1'], serenazgo: ['ser-1'] }),
    );
    expect(plan.cambiosPapel).toEqual([{ institucion: 'serenazgo', papel: 'simultanea' }]);
    expect(plan.incorporar).toEqual([{ sedeId: 'pnp-1', institucion: 'pnp', papel: 'principal' }]);
    expect(plan.retirar).toEqual([]);
  });

  it('retira una sede de la misma institucion que no es competente para la categoria nueva', () => {
    const plan = planificarReclasificacion(
      [vigente('pnp-1', 'pnp', 'principal'), vigente('pnp-2', 'pnp', 'principal')],
      resolverDestinatarios('asalto', null, null),
      'd1',
      elegibles({ pnp: ['pnp-1'] }),
    );
    expect(plan.retirar).toEqual(['pnp-2']);
    expect(plan.incorporar).toEqual([]);
  });

  it('sin sede elegible deja la institucion como faltante', () => {
    const plan = planificarReclasificacion(
      [vigente('pnp-1', 'pnp', 'principal')],
      resolverDestinatarios('incendio', null, null),
      'd1',
      elegibles({ bomberos: [] }),
    );
    expect(plan.retirar).toEqual(['pnp-1']);
    expect(plan.faltantes).toEqual([{ institucion: 'bomberos', papel: 'principal', motivo: 'sin_sede_elegible' }]);
  });

  it('sin distrito todas las instituciones quedan faltantes sin_distrito y se conservan las designadas', () => {
    const plan = planificarReclasificacion(
      [vigente('pnp-d', 'pnp', 'principal', true)],
      resolverDestinatarios('vandalismo', null, null),
      null,
      new Map(),
    );
    expect(plan.retirar).toEqual([]);
    expect(plan.faltantes).toEqual([{ institucion: 'serenazgo', papel: 'simultanea', motivo: 'sin_distrito' }]);
  });

  it('una designada de una institucion que sale del objetivo pierde la competencia', () => {
    const plan = planificarReclasificacion(
      [vigente('bom-d', 'bomberos', 'principal', true)],
      resolverDestinatarios('robo', null, null),
      null,
      new Map(),
    );
    expect(plan.retirar).toEqual(['bom-d']);
    expect(plan.faltantes).toEqual([{ institucion: 'pnp', papel: 'principal', motivo: 'sin_distrito' }]);
  });

  it('la condicion desconocida en accidentes deja a PNP como principal sin SAMU', () => {
    const objetivo = resolverDestinatarios('accidente-transito', null, null);
    expect(objetivo.revisionMedicaPendiente).toBe(true);
    const plan = planificarReclasificacion([vigente('pnp-1', 'pnp', 'principal')], objetivo, 'd1', elegibles({ pnp: ['pnp-1'] }));
    expect(plan).toEqual({ incorporar: [], cambiosPapel: [], retirar: [], faltantes: [] });
  });

  it('con heridos informados incorpora SAMU como principal y PNP pasa a simultanea', () => {
    const plan = planificarReclasificacion(
      [vigente('pnp-1', 'pnp', 'principal')],
      resolverDestinatarios('accidente-transito', 'si', null),
      'd1',
      elegibles({ samu: ['samu-1'], pnp: ['pnp-1'] }),
    );
    expect(plan.incorporar).toEqual([{ sedeId: 'samu-1', institucion: 'samu', papel: 'principal' }]);
    expect(plan.cambiosPapel).toEqual([{ institucion: 'pnp', papel: 'simultanea' }]);
  });

  it('una sede retirada antes que vuelve a ser elegible se incorpora (la persistencia la reactiva)', () => {
    const plan = planificarReclasificacion([], resolverDestinatarios('incendio', null, null), 'd1', elegibles({ bomberos: ['bom-1'] }));
    expect(plan.incorporar).toEqual([{ sedeId: 'bom-1', institucion: 'bomberos', papel: 'principal' }]);
  });
});

describe('validarCorreccionCategoria', () => {
  it('acepta categoria y motivo', () => {
    expect(validarCorreccionCategoria({ categoriaId: 'asalto', motivo: '  El ciudadano describe un asalto.  ' })).toEqual({
      categoriaId: 'asalto',
      motivo: 'El ciudadano describe un asalto.',
    });
  });

  it.each([
    [null, 'cuerpo'],
    [{ categoriaId: 'asalto' }, 'motivo'],
    [{ categoriaId: 'asalto', motivo: 'corto' }, 'motivo'],
    [{ categoriaId: 'asalto', motivo: 'x'.repeat(501) }, 'motivo'],
    [{ categoriaId: 'ASALTO!', motivo: 'Motivo suficiente.' }, 'categoriaId'],
    [{ categoriaId: 7, motivo: 'Motivo suficiente.' }, 'categoriaId'],
    [{ categoriaId: 'asalto', motivo: 'Motivo suficiente.', extra: 1 }, 'extra'],
  ])('rechaza %p en %s', (entrada, campo) => {
    try {
      validarCorreccionCategoria(entrada);
      throw new Error('debio fallar');
    } catch (e) {
      expect(e).toBeInstanceOf(ValidacionAtencionError);
      expect(Object.keys((e as ValidacionAtencionError).campos)).toContain(campo);
    }
  });
});

describe('accion corregir_categoria', () => {
  const base = { estado: 'EN_REVISION' as const, papel: 'principal' as const, institucionConResponsable: true, esResponsable: true };
  it('solo para el responsable de la principal de un incidente abierto y no vinculado', () => {
    expect(accionesPermitidas(base)).toContain('corregir_categoria');
    expect(accionesPermitidas({ ...base, papel: 'simultanea' })).not.toContain('corregir_categoria');
    expect(accionesPermitidas({ ...base, esResponsable: false })).not.toContain('corregir_categoria');
    expect(accionesPermitidas({ ...base, vinculado: true })).not.toContain('corregir_categoria');
    expect(accionesPermitidas({ ...base, estado: 'CERRADO' })).not.toContain('corregir_categoria');
  });
});
