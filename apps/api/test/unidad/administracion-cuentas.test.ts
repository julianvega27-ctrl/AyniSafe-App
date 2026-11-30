import { describe, expect, it, jest } from '@jest/globals';
import { AdministrarCuentasUseCase } from '../../src/modules/identidad/aplicacion/administracion-cuentas.use-case';
import type { AdministracionCuentasPort } from '../../src/modules/identidad/aplicacion/puertos/administracion-cuentas.port';
import type { InvitarCuentaUseCase } from '../../src/modules/identidad/aplicacion/invitar-cuenta.use-case';
import {
  CorreoNoDisponibleError,
  DatosAdministracionInvalidosError,
  SinCambioEstadoError,
  validarCambioEstadoCuenta,
  validarCorreoBusqueda,
} from '../../src/modules/identidad/dominio/administracion-cuentas';
import { RecursoNoEncontradoError } from '../../src/modules/identidad/dominio/organizacion';

const ID = '11111111-1111-4111-8111-111111111111';
const ACTOR = '22222222-2222-4222-8222-222222222222';
const MOTIVO = 'Motivo suficiente para el cambio';
const AHORA = new Date('2026-11-29T15:00:00Z');

function puerto(sobre: Partial<AdministracionCuentasPort> = {}): AdministracionCuentasPort {
  return {
    nombresInstitucionales: jest.fn(async () => new Map([[ACTOR, 'Admin Uno']])),
    buscarCiudadano: jest.fn(async () => null),
    historialEstado: jest.fn(async () => []),
    cambiarEstadoCiudadano: jest.fn(async () => ({ tipo: 'no_encontrada' as const })),
    crearAdministradorPendiente: jest.fn(async () => 'nuevo-id'),
    ...sobre,
  };
}

const invitar = { ejecutar: jest.fn(async () => true) } as unknown as InvitarCuentaUseCase;
const reloj = { ahora: () => AHORA };

describe('validacion de cuentas', () => {
  it('normaliza el correo completo y rechaza partes o valores no textuales', () => {
    expect(validarCorreoBusqueda('  Ana@Correo.PE ')).toEqual({ ok: true, valor: 'ana@correo.pe' });
    for (const v of ['ana', '@correo.pe', 'ana@correo', '', undefined, ['a@b.pe']]) expect(validarCorreoBusqueda(v).ok).toBe(false);
  });

  it('exige estado conocido y motivo de 10 a 500 caracteres, sin campos extra', () => {
    expect(validarCambioEstadoCuenta({ estado: 'suspendido', motivo: `  ${MOTIVO}  ` })).toEqual({ ok: true, valor: { estado: 'suspendido', motivo: MOTIVO } });
    expect(validarCambioEstadoCuenta({ estado: 'suspendido', motivo: 'x'.repeat(501) }).ok).toBe(false);
    expect(validarCambioEstadoCuenta({ estado: 'pendiente_activacion', motivo: MOTIVO }).ok).toBe(false);
    expect(validarCambioEstadoCuenta({ estado: 'activo', motivo: MOTIVO, rol: 'administrador' }).ok).toBe(false);
    expect(validarCambioEstadoCuenta(null).ok).toBe(false);
  });
});

describe('AdministrarCuentasUseCase', () => {
  it('no consulta el almacenamiento con un correo invalido', async () => {
    const p = puerto();
    await expect(new AdministrarCuentasUseCase(p, invitar, () => {}, reloj).buscar('ana')).rejects.toBeInstanceOf(DatosAdministracionInvalidosError);
    expect(p.buscarCiudadano).not.toHaveBeenCalled();
  });

  it('traduce no_encontrada a 404, sin_cambios a 409 y un id no UUID a 404 sin tocar el puerto', async () => {
    const p = puerto();
    const uc = new AdministrarCuentasUseCase(p, invitar, () => {}, reloj);
    await expect(uc.cambiarEstado('x', { estado: 'activo', motivo: MOTIVO }, ACTOR)).rejects.toBeInstanceOf(RecursoNoEncontradoError);
    expect(p.cambiarEstadoCiudadano).not.toHaveBeenCalled();
    await expect(uc.cambiarEstado(ID, { estado: 'activo', motivo: MOTIVO }, ACTOR)).rejects.toBeInstanceOf(RecursoNoEncontradoError);
    const sin = new AdministrarCuentasUseCase(puerto({ cambiarEstadoCiudadano: jest.fn(async () => ({ tipo: 'sin_cambios' as const })) }), invitar, () => {}, reloj);
    await expect(sin.cambiarEstado(ID, { estado: 'activo', motivo: MOTIVO }, ACTOR)).rejects.toBeInstanceOf(SinCambioEstadoError);
  });

  it('devuelve la ficha con el nombre del actor del historial y sin otros datos', async () => {
    const cuenta = { id: ID, nombre: 'Ana', correo: 'ana@correo.pe', estado: 'suspendido' as const, creadaEn: AHORA };
    const p = puerto({
      cambiarEstadoCiudadano: jest.fn(async () => ({ tipo: 'cambiada' as const, cuenta })),
      historialEstado: jest.fn(async () => [{ estadoAnterior: 'activo' as const, estadoNuevo: 'suspendido' as const, motivo: MOTIVO, actorUsuarioId: ACTOR, creadoEn: AHORA }]),
    });
    const ficha = await new AdministrarCuentasUseCase(p, invitar, () => {}, reloj).cambiarEstado(ID.toUpperCase(), { estado: 'suspendido', motivo: MOTIVO }, ACTOR);
    expect(p.cambiarEstadoCiudadano).toHaveBeenCalledWith(ID, 'suspendido', MOTIVO, ACTOR, AHORA);
    expect(ficha.historial[0]).toEqual({ estadoAnterior: 'activo', estadoNuevo: 'suspendido', motivo: MOTIVO, actorNombre: 'Admin Uno', creadoEn: AHORA.toISOString() });
  });

  it('invitacion: despierta los envios solo si se creo la cuenta', async () => {
    const despertar = jest.fn();
    await new AdministrarCuentasUseCase(puerto(), invitar, despertar, reloj).invitarAdministrador({ nombre: 'Nueva', correo: 'n@muni.gob.pe' });
    expect(despertar).toHaveBeenCalledTimes(1);
    const ocupado = new AdministrarCuentasUseCase(puerto({ crearAdministradorPendiente: jest.fn(async () => null) }), invitar, despertar, reloj);
    await expect(ocupado.invitarAdministrador({ nombre: 'Nueva', correo: 'n@muni.gob.pe' })).rejects.toBeInstanceOf(CorreoNoDisponibleError);
    expect(despertar).toHaveBeenCalledTimes(1);
  });

  it('nombres: descarta ids no UUID y no consulta si no queda ninguno', async () => {
    const p = puerto();
    const uc = new AdministrarCuentasUseCase(p, invitar, () => {}, reloj);
    expect((await uc.nombres(['x', ''])).size).toBe(0);
    expect(p.nombresInstitucionales).not.toHaveBeenCalled();
    await uc.nombres([ACTOR, ACTOR]);
    expect(p.nombresInstitucionales).toHaveBeenCalledWith([ACTOR]);
  });
});
