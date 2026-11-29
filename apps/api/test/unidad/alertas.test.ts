import { describe, expect, it } from '@jest/globals';
import {
  antiguedad,
  claveAviso,
  distanciaMetros,
  etiquetaEstado,
  plantillaAviso,
  preventivaVigente,
  vistaAviso,
  TIPOS_AVISO,
  type DatosPlantilla,
} from '../../src/modules/alertas/dominio/avisos';
import {
  preferenciasIniciales,
  validarDispositivo,
  validarPreferencias,
  validarUbicacion,
  ValidacionAlertasError,
} from '../../src/modules/alertas/dominio/preferencias';
import { conDespertar, conEventosDeHecho, EVENTO_HECHO_INCIDENTE } from '../../src/modules/operaciones/aplicacion/hechos';
import type { AtencionRepositorio, EntradaHistorial } from '../../src/modules/operaciones/aplicacion/atencion';
import type { NuevoEvento } from '../../src/compartido/eventos/eventos';
import { validarNuevoEvento } from '../../src/compartido/eventos/eventos';
import type { ContextoTransaccional } from '../../src/compartido/transaccion';

/** P8, tareas A1.2, A2.1 y B1: reglas puras de Alertas y decorador de hechos. */
const CTX = { referencia: 'INC-12345-ABCDE', categoria: 'Robo', distrito: 'Ayacucho' };
const AHORA = new Date('2026-11-28T12:00:00Z');

const campos = (fn: () => unknown): readonly string[] => {
  try {
    fn();
  } catch (e) {
    if (e instanceof ValidacionAlertasError) return [...e.campos].sort();
    throw e;
  }
  return [];
};

describe('plantillas sin datos privados', () => {
  const casos: DatosPlantilla[] = [
    { tipo: 'AUTOR_ESTADO', estado: 'CERRADO:DESCARTADO' },
    { tipo: 'AUTOR_VINCULO' },
    { tipo: 'PREVENTIVA', ocurridoEn: new Date(AHORA.getTime() - 2 * 3600_000), ahora: AHORA },
    { tipo: 'OPERADOR_CASO_NUEVO', institucion: 'samu', papel: 'principal' },
    { tipo: 'OPERADOR_INCORPORACION', institucion: 'pnp', papel: 'apoyo' },
    { tipo: 'OPERADOR_ASIGNACION' },
    { tipo: 'OPERADOR_REASIGNACION' },
    { tipo: 'OPERADOR_LIBERACION' },
    { tipo: 'ADMIN_DESIGNACION', sinDistrito: true },
    { tipo: 'ADMIN_REASIGNACION' },
  ];

  it('cada tipo tiene plantilla con titulo y mensaje dentro de los limites de la BD', () => {
    expect(casos.map((c) => c.tipo).sort()).toEqual([...TIPOS_AVISO].sort());
    for (const c of casos) {
      const r = plantillaAviso(CTX, c);
      expect(r.titulo.length).toBeGreaterThan(0);
      expect(r.titulo.length).toBeLessThanOrEqual(80);
      expect(r.mensaje.length).toBeLessThanOrEqual(200);
    }
  });

  it('textos esperados: estado, papel, antiguedad y designacion', () => {
    expect(plantillaAviso(CTX, casos[0]!).mensaje).toBe('INC-12345-ABCDE · Robo: Cerrado · Descartado.');
    expect(plantillaAviso(CTX, casos[2]!)).toEqual({
      titulo: 'Robo en Ayacucho',
      mensaje: 'Incidente verificado, ocurrido hace 2 h. Toca para verlo en el mapa.',
    });
    expect(plantillaAviso(CTX, casos[3]!).mensaje).toContain('SAMU participa como principal');
    expect(plantillaAviso(CTX, casos[4]!).mensaje).toContain('PNP participa como de apoyo');
    expect(plantillaAviso({ ...CTX, distrito: null }, casos[3]!).mensaje).toContain('Distrito pendiente');
    expect(plantillaAviso(CTX, { tipo: 'ADMIN_DESIGNACION', sinDistrito: false }).mensaje).toContain('falta una sede habilitada');
    expect(plantillaAviso(CTX, { tipo: 'AUTOR_ESTADO', estado: 'DESCONOCIDO' }).mensaje).toContain('Estado actualizado');
  });

  it('recorta textos largos y calcula la antiguedad', () => {
    const largo = plantillaAviso({ ...CTX, categoria: 'x'.repeat(300) }, { tipo: 'OPERADOR_ASIGNACION' });
    expect(largo.mensaje).toHaveLength(200);
    expect(largo.mensaje.endsWith('…')).toBe(true);
    expect(antiguedad(AHORA, AHORA)).toBe('hace un momento');
    expect(antiguedad(new Date(AHORA.getTime() - 35 * 60_000), AHORA)).toBe('hace 35 min');
    expect(antiguedad(new Date(AHORA.getTime() + 60_000), AHORA)).toBe('hace un momento');
    expect(etiquetaEstado(null)).toBeNull();
    expect(etiquetaEstado('EN_ATENCION')).toBe('En atención');
  });
});

describe('vista publica del aviso', () => {
  const base = { id: 'a', titulo: 't', mensaje: 'm', creadoEn: AHORA, leidoEn: null, incidenteId: 'i', distritoId: 'DIS-01' };
  it('el preventivo lleva el distrito y nunca el incidente; el de operador lleva el incidente', () => {
    expect(vistaAviso({ ...base, tipo: 'PREVENTIVA' })).toEqual({ id: 'a', tipo: 'PREVENTIVA', titulo: 't', mensaje: 'm', creadoEn: AHORA.toISOString(), leido: false, distritoId: 'DIS-01' });
    expect(vistaAviso({ ...base, tipo: 'OPERADOR_CASO_NUEVO', leidoEn: AHORA })).toMatchObject({ incidenteId: 'i', leido: true });
    expect(vistaAviso({ ...base, tipo: 'OPERADOR_REASIGNACION' })).not.toHaveProperty('incidenteId');
    expect(vistaAviso({ ...base, tipo: 'ADMIN_DESIGNACION' })).not.toHaveProperty('distritoId');
  });
  it('claves por familia', () => {
    expect(claveAviso('prev', 'x')).toBe('prev:x');
  });
});

describe('caducidad del preventivo y distancia', () => {
  const pub = { vigente: true, reservada: false, ocurridoEn: new Date(AHORA.getTime() - 3600_000) };
  it('exige publicacion vigente, no reservada, caso abierto y menos de 24 h', () => {
    expect(preventivaVigente(pub, 'EN_REVISION', AHORA)).toBe(true);
    expect(preventivaVigente(null, 'EN_REVISION', AHORA)).toBe(false);
    expect(preventivaVigente({ ...pub, vigente: false }, 'EN_REVISION', AHORA)).toBe(false);
    expect(preventivaVigente({ ...pub, reservada: true }, 'EN_REVISION', AHORA)).toBe(false);
    expect(preventivaVigente(pub, 'CERRADO', AHORA)).toBe(false);
    expect(preventivaVigente(pub, null, AHORA)).toBe(false);
    expect(preventivaVigente({ ...pub, ocurridoEn: new Date(AHORA.getTime() - 24 * 3600_000) }, 'EN_REVISION', AHORA)).toBe(false);
  });
  it('haversine: 0,0045 grados de latitud son unos 500 m', () => {
    const d = distanciaMetros({ lat: 1, lon: 1 }, { lat: 1.0045, lon: 1 });
    expect(d).toBeGreaterThan(495);
    expect(d).toBeLessThan(505);
    expect(distanciaMetros({ lat: -13.16, lon: -74.22 }, { lat: -13.16, lon: -74.22 })).toBe(0);
  });
});

describe('preferencias, ubicacion y dispositivo', () => {
  const catalogo = { distritos: new Set(['DIS-01', 'DIS-02', 'DIS-03', 'DIS-04', 'DIS-05', 'DIS-06']), categorias: new Set(['robo', 'incendio']) };
  const valido = { preventivasActivas: true, distritos: ['DIS-01'], categorias: ['robo'], cercaniaActiva: false, seguimientoActivo: true };

  it('valores iniciales: preventivas desactivadas, todas las categorias, seguimiento activo', () => {
    expect(preferenciasIniciales(['robo', 'incendio'])).toEqual({
      preventivasActivas: false, distritos: [], categorias: ['robo', 'incendio'], cercaniaActiva: false, seguimientoActivo: true,
    });
  });

  it('acepta un reemplazo completo y rechaza campos invalidos, repetidos, de mas o ajenos al catalogo', () => {
    expect(validarPreferencias(valido, catalogo)).toEqual(valido);
    expect(campos(() => validarPreferencias(null, catalogo))).toEqual(['cuerpo']);
    expect(campos(() => validarPreferencias([], catalogo))).toEqual(['cuerpo']);
    expect(campos(() => validarPreferencias({ ...valido, distritos: ['DIS-01', 'DIS-02', 'DIS-03', 'DIS-04', 'DIS-05', 'DIS-06'] }, catalogo))).toEqual(['distritos']);
    expect(campos(() => validarPreferencias({ ...valido, categorias: ['robo', 'robo'] }, catalogo))).toEqual(['categorias']);
    expect(campos(() => validarPreferencias({ ...valido, categorias: [1] }, catalogo))).toEqual(['categorias']);
    expect(campos(() => validarPreferencias({ ...valido, distritos: 'DIS-01' }, catalogo))).toEqual(['distritos']);
    expect(campos(() => validarPreferencias({ ...valido, cercaniaActiva: 'si', extra: 1 }, catalogo))).toEqual(['cercaniaActiva', 'extra']);
  });

  it('ubicacion: rango, tipo y sin campos extra', () => {
    expect(validarUbicacion({ latitud: -13.16, longitud: -74.22 })).toEqual({ latitud: -13.16, longitud: -74.22 });
    expect(campos(() => validarUbicacion({ latitud: 91, longitud: 181 }))).toEqual(['latitud', 'longitud']);
    expect(campos(() => validarUbicacion({ latitud: Number.NaN, longitud: 0 }))).toEqual(['latitud']);
    expect(campos(() => validarUbicacion({ latitud: 0, longitud: 0, precision: 3 }))).toEqual(['precision']);
    expect(campos(() => validarUbicacion('x'))).toEqual(['cuerpo']);
  });

  it('dispositivo: token y plataforma', () => {
    const token = 'a'.repeat(30);
    expect(validarDispositivo({ token, plataforma: 'ios' })).toEqual({ token, plataforma: 'ios' });
    expect(campos(() => validarDispositivo({ token: 'corto', plataforma: 'web', x: 1 }))).toEqual(['plataforma', 'token', 'x']);
    expect(campos(() => validarDispositivo(undefined))).toEqual(['cuerpo']);
  });
});

describe('decorador de hechos (operaciones/atencion-institucional)', () => {
  const tx = {} as ContextoTransaccional;
  const entrada: EntradaHistorial = {
    incidenteId: '00000000-0000-4000-8000-000000000001',
    accion: 'transicion',
    actorTipo: 'operador',
    actorUsuarioId: '00000000-0000-4000-8000-000000000002',
    institucion: 'pnp',
    valorAnterior: 'EN_ATENCION',
    valorNuevo: 'CERRADO:ATENDIDO',
    motivo: 'Motivo con texto libre que no debe salir',
  };

  function repo() {
    const registradas: EntradaHistorial[] = [];
    const r = {
      registrar: async (_tx: ContextoTransaccional, e: EntradaHistorial) => {
        registradas.push(e);
      },
      historial: async () => [],
    } as unknown as AtencionRepositorio;
    return { r, registradas };
  }

  it('registra la fila y publica HechoIncidente valido sin el motivo; los demas metodos pasan', async () => {
    const { r, registradas } = repo();
    const eventos: NuevoEvento[] = [];
    const decorado = conEventosDeHecho(r, { publicar: async (_t, e) => (eventos.push(e), 'id') });
    await decorado.registrar(tx, entrada);
    expect(registradas).toEqual([entrada]);
    expect(eventos).toHaveLength(1);
    const [e] = eventos;
    expect(e!.tipo).toBe(EVENTO_HECHO_INCIDENTE);
    expect(() => validarNuevoEvento(e!)).not.toThrow();
    expect(JSON.stringify(e)).not.toContain('Motivo');
    expect(e!.carga).toEqual({
      incidenteId: entrada.incidenteId, accion: 'transicion', institucion: 'pnp', actorTipo: 'operador',
      valorAnterior: 'EN_ATENCION', valorNuevo: 'CERRADO:ATENDIDO',
    });
    expect(await decorado.historial('x')).toEqual([]);
  });

  it('valores con texto libre se omiten; un fallo al publicar se propaga (la transaccion se revierte)', async () => {
    const { r } = repo();
    const eventos: NuevoEvento[] = [];
    const decorado = conEventosDeHecho(r, { publicar: async (_t, e) => (eventos.push(e), 'id') });
    await decorado.registrar(tx, { ...entrada, valorNuevo: 'texto con espacios', valorAnterior: null });
    expect(eventos[0]!.carga).toMatchObject({ valorAnterior: null, valorNuevo: null });
    const fallido = conEventosDeHecho(r, { publicar: async () => { throw new Error('Fallo'); } });
    await expect(fallido.registrar(tx, entrada)).rejects.toThrow('Fallo');
  });

  it('conDespertar despierta solo tras confirmar', async () => {
    let despertado = 0;
    const unidad = conDespertar({ enTransaccion: async (fn) => fn(tx) }, () => despertado++);
    expect(await unidad.enTransaccion(async () => 7)).toBe(7);
    const falla = conDespertar({ enTransaccion: async () => { throw new Error('rollback'); } }, () => despertado++);
    await expect(falla.enTransaccion(async () => 1)).rejects.toThrow('rollback');
    expect(despertado).toBe(1);
  });
});
