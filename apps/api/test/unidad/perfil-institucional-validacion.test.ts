import { describe, expect, it } from '@jest/globals';
import {
  validarCambioContrasena,
  validarCambioNombre,
  validarSolicitudCambioCorreo,
} from '../../src/modules/identidad/dominio/validacion';

const CLAVE_NUEVA = 'una-clave-nueva-bien-larga';

describe('validarCambioNombre', () => {
  it('acepta solo el nombre y lo recorta', () => {
    expect(validarCambioNombre({ nombre: '  Ana Quispe ' })).toEqual({ ok: true, valor: { nombre: 'Ana Quispe' } });
  });
  it.each([
    [{ nombre: 'Ana', rol: 'administrador' }],
    [{ nombre: 'Ana', correo: 'otro@ejemplo.com' }],
    [{ nombre: 'Ana', estado: 'suspendido' }],
  ])('rechaza campos no permitidos: %j', (cuerpo) => {
    const r = validarCambioNombre(cuerpo);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.campos.cuerpo).toBeDefined();
  });
  it('rechaza nombre vacio o ausente', () => {
    expect(validarCambioNombre({ nombre: '   ' }).ok).toBe(false);
    expect(validarCambioNombre({}).ok).toBe(false);
    expect(validarCambioNombre(null).ok).toBe(false);
  });
});

describe('validarCambioContrasena', () => {
  it('acepta la actual y una nueva valida y distinta', () => {
    const r = validarCambioContrasena({ contrasenaActual: 'la-clave-actual-123', contrasenaNueva: CLAVE_NUEVA });
    expect(r).toEqual({ ok: true, valor: { contrasenaActual: 'la-clave-actual-123', contrasenaNueva: CLAVE_NUEVA } });
  });
  it('exige la politica de longitud y que sea distinta de la actual', () => {
    const corta = validarCambioContrasena({ contrasenaActual: 'x', contrasenaNueva: 'corta' });
    expect(corta.ok).toBe(false);
    if (!corta.ok) expect(corta.campos.contrasenaNueva).toBeDefined();
    const igual = validarCambioContrasena({ contrasenaActual: CLAVE_NUEVA, contrasenaNueva: CLAVE_NUEVA });
    expect(igual.ok).toBe(false);
    if (!igual.ok) expect(igual.campos.contrasenaNueva).toMatch(/distinta/);
  });
  it('exige la actual y rechaza campos extra', () => {
    expect(validarCambioContrasena({ contrasenaNueva: CLAVE_NUEVA }).ok).toBe(false);
    expect(validarCambioContrasena({ contrasenaActual: 'x', contrasenaNueva: CLAVE_NUEVA, rol: 'administrador' }).ok).toBe(false);
  });
});

describe('validarSolicitudCambioCorreo', () => {
  it('normaliza el correo nuevo y exige la contraseña actual', () => {
    const r = validarSolicitudCambioCorreo({ contrasenaActual: 'x', correoNuevo: '  Nuevo@Ejemplo.COM ' });
    expect(r).toEqual({ ok: true, valor: { contrasenaActual: 'x', correoNuevoNormalizado: 'nuevo@ejemplo.com' } });
    expect(validarSolicitudCambioCorreo({ correoNuevo: 'a@ejemplo.com' }).ok).toBe(false);
    expect(validarSolicitudCambioCorreo({ contrasenaActual: 'x', correoNuevo: 'no-es-correo' }).ok).toBe(false);
    expect(validarSolicitudCambioCorreo({ contrasenaActual: 'x', correoNuevo: 'a@ejemplo.com', nombre: 'B' }).ok).toBe(false);
  });
});
