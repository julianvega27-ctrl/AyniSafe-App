import { describe, expect, it, jest } from '@jest/globals';
import { AdministrarContactos, contactosPublicos, type ContactosRepositorio } from '../../src/modules/consultas/aplicacion/contactos.use-case';
import { aContactoPublico, fechaLima, ordenarContactos, validarCamposContacto, type Contacto } from '../../src/modules/consultas/dominio/contactos';
import { DatosInvalidosError, NoEncontradoError } from '../../src/compartido/errores-administracion';

const DISTRITOS = ['DIS-01', 'DIS-02', 'DIS-03'];
const NOMBRES: Record<string, string> = { 'DIS-01': 'Ayacucho', 'DIS-02': 'San Juan Bautista', 'DIS-03': 'Carmen Alto' };
const catalogo = { ids: DISTRITOS, nombre: (id: string) => NOMBRES[id] };
const ACTOR = '22222222-2222-4222-8222-222222222222';
const c = (extra: Partial<Contacto>): Contacto => ({
  id: '11111111-1111-4111-8111-111111111111', institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null,
  fuente: 'Directorio', verificadoEn: '2026-11-28', activo: true, actualizadoEn: new Date(), ...extra,
});

describe('dominio de contactos', () => {
  it('valida cada campo sin copiar el valor y normaliza espacios y guiones del numero', () => {
    const campos: Record<string, string> = {};
    const r = validarCamposContacto({ institucion: 'serenazgo', nombre: '  Serenazgo   central ', numero: '066 31-2345', distritoId: 'DIS-03', fuente: 'Muni', verificadoEn: '2026-11-29' }, true, new Set(DISTRITOS), '2026-11-29', campos);
    expect(campos).toEqual({});
    expect(r).toEqual({ institucion: 'serenazgo', nombre: 'Serenazgo central', numero: '066312345', distritoId: 'DIS-03', fuente: 'Muni', verificadoEn: '2026-11-29' });
    const malos: Record<string, string> = {};
    validarCamposContacto({ institucion: 'x', nombre: 'ab', numero: '12', distritoId: 'DIS-09', fuente: '', verificadoEn: '2026-11-30' }, true, new Set(DISTRITOS), '2026-11-29', malos);
    expect(Object.keys(malos).sort()).toEqual(['distritoId', 'fuente', 'institucion', 'nombre', 'numero', 'verificadoEn']);
    expect(JSON.stringify(malos)).not.toContain('DIS-09');
  });

  it('en una edicion parcial solo valida los campos presentes', () => {
    const campos: Record<string, string> = {};
    expect(validarCamposContacto({ numero: '116' }, false, new Set(DISTRITOS), '2026-11-29', campos)).toEqual({ numero: '116' });
    expect(campos).toEqual({});
  });

  it('ordena: todo el piloto primero, luego distritos del catalogo; dentro, institucion y nombre', () => {
    const lista = [
      c({ nombre: 'Serenazgo Carmen Alto', institucion: 'serenazgo', distritoId: 'DIS-03' }),
      c({ nombre: 'Bomberos', institucion: 'bomberos', distritoId: null }),
      c({ nombre: 'Comisaría Ayacucho', distritoId: 'DIS-01' }),
      c({ nombre: 'Central PNP', distritoId: null }),
    ];
    expect(ordenarContactos(lista, DISTRITOS).map((x) => x.nombre)).toEqual(['Central PNP', 'Bomberos', 'Comisaría Ayacucho', 'Serenazgo Carmen Alto']);
  });

  it('forma publica compatible con la app instalada, con nombre y distrito', () => {
    expect(aContactoPublico(c({ distritoId: 'DIS-03' }), catalogo.nombre)).toEqual({
      institucion: 'PNP', nombre: 'Central PNP', numero: '105', cobertura: 'Carmen Alto', distritoId: 'DIS-03', fuente: 'Directorio', verificadoAt: '2026-11-28',
    });
    expect(fechaLima(new Date('2026-11-30T03:00:00Z'))).toBe('2026-11-29');
  });
});

describe('AdministrarContactos', () => {
  const repo = (sobre: Partial<ContactosRepositorio> = {}): ContactosRepositorio => ({
    listar: jest.fn(async () => [c({})]),
    crear: jest.fn(async () => c({})),
    actualizar: jest.fn(async () => ({ tipo: 'no_encontrado' as const })),
    historial: jest.fn(async () => []),
    ...sobre,
  });
  const uc = (r: ContactosRepositorio) => new AdministrarContactos(r, catalogo, async () => new Map(), () => new Date('2026-11-29T15:00:00Z'));

  it('no escribe con datos invalidos, con campos extra ni al mezclar datos y estado', async () => {
    const r = repo();
    await expect(uc(r).crear({ institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null, fuente: 'Directorio', verificadoEn: '2026-11-28', motivo: 'x' }, ACTOR)).rejects.toBeInstanceOf(DatosInvalidosError);
    await expect(uc(r).cambiar('11111111-1111-4111-8111-111111111111', { activo: false, numero: '116' }, ACTOR)).rejects.toBeInstanceOf(DatosInvalidosError);
    await expect(uc(r).cambiar('no-uuid', { activo: false }, ACTOR)).rejects.toBeInstanceOf(NoEncontradoError);
    expect(r.crear).not.toHaveBeenCalled();
    expect(r.actualizar).not.toHaveBeenCalled();
  });

  it('traduce limite y sin cambios a conflictos', async () => {
    await expect(uc(repo({ crear: jest.fn(async () => null) })).crear({ institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null, fuente: 'Directorio', verificadoEn: '2026-11-28' }, ACTOR)).rejects.toMatchObject({ codigo: 'LIMITE_CONTACTOS' });
    await expect(uc(repo({ actualizar: jest.fn(async () => ({ tipo: 'sin_cambios' as const })) })).cambiar('11111111-1111-4111-8111-111111111111', { activo: true }, ACTOR)).rejects.toMatchObject({ codigo: 'SIN_CAMBIOS' });
  });

  it('contactosPublicos solo pide los activos', async () => {
    const r = repo();
    expect(await contactosPublicos(r, catalogo)).toHaveLength(1);
    expect(r.listar).toHaveBeenCalledWith(true);
  });
});
