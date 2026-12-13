import { describe, expect, it } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { cargarConfigAsistente, eventoArranqueAsistente, HABILITACION_OPCION_E, URL_BASE_GEMINI } from '../../src/config/entorno';
import { LoggerSilencioso } from '../../src/compartido/logger';
import { ConsultarCategorias } from '../../src/modules/reportes/aplicacion/categorias.use-case';
import { SugerirReporte } from '../../src/modules/reportes/aplicacion/sugerir-reporte.use-case';
import { CATEGORIAS_PILOTO } from '../../src/modules/reportes/dominio/categorias';
import { crearAsistente } from '../../src/modules/reportes';
import { crearRouterSugerencia } from '../../src/modules/reportes/presentacion/sugerencia.routes';

const CLAVE = 'clave-secreta-de-ai-studio-123';

describe('configuracion del asistente (ADR-012, opciones D y E)', () => {
  it('sin clave queda desactivado y la API puede arrancar', () => {
    const c = cargarConfigAsistente({}, 'development');
    expect(c).toMatchObject({ clave: null, modelo: null, urlBase: URL_BASE_GEMINI, timeoutMs: 8000, ignoradaEnProduccion: false });
    expect(c.limite).toEqual({ maximo: 20, ventanaMs: 3_600_000 });
    expect(crearAsistente(c)).toBeNull();
    expect(eventoArranqueAsistente(c)).toEqual({ evento: 'arranque', resultado: 'asistente_desactivado', detalle: { motivo: 'sin_clave' } });
  });

  it('en local con clave y modelo compone el adaptador de Gemini', () => {
    const c = cargarConfigAsistente({ ASISTENTE_API_KEY: CLAVE, ASISTENTE_MODELO: 'modelo-flash' }, 'development');
    expect(c.clave).toBe(CLAVE);
    expect(crearAsistente(c)).not.toBeNull();
    expect(eventoArranqueAsistente(c).resultado).toBe('asistente_activo');
  });

  it('salvaguarda: en produccion ignora la clave, desactiva el asistente y lo registra sin la clave', () => {
    const c = cargarConfigAsistente({ ASISTENTE_API_KEY: CLAVE, ASISTENTE_MODELO: 'modelo-flash' }, 'production');
    expect(c.clave).toBeNull();
    expect(c.ignoradaEnProduccion).toBe(true);
    expect(crearAsistente(c)).toBeNull();
    const evento = eventoArranqueAsistente(c);
    expect(evento).toEqual({
      evento: 'arranque',
      resultado: 'asistente_desactivado',
      detalle: { motivo: 'asistente desactivado en produccion (ADR-012, opcion D)' },
    });
    expect(JSON.stringify(evento)).not.toContain(CLAVE);
    expect(JSON.stringify(evento)).not.toContain('modelo-flash');
  });

  it('opcion E: en produccion con la habilitacion exacta admite la clave y lo registra sin ella', () => {
    const c = cargarConfigAsistente(
      { ASISTENTE_API_KEY: CLAVE, ASISTENTE_MODELO: 'modelo-flash', ASISTENTE_HABILITACION_PRODUCCION: HABILITACION_OPCION_E },
      'production',
    );
    expect(c).toMatchObject({ clave: CLAVE, ignoradaEnProduccion: false, habilitadaOpcionE: true });
    expect(crearAsistente(c)).not.toBeNull();
    const evento = eventoArranqueAsistente(c);
    expect(evento).toEqual({
      evento: 'arranque',
      resultado: 'asistente_activo',
      detalle: { motivo: 'habilitado en produccion (ADR-012, opcion E)' },
    });
    expect(JSON.stringify(evento)).not.toContain(CLAVE);
  });

  it('opcion E: cualquier otro valor de habilitacion equivale a no tenerla', () => {
    for (const valor of ['1', 'true', 'adr-012-opcion-e', ' ADR-012-opcion-E', 'ADR-012-opcion-D', '']) {
      const c = cargarConfigAsistente(
        { ASISTENTE_API_KEY: CLAVE, ASISTENTE_MODELO: 'modelo-flash', ASISTENTE_HABILITACION_PRODUCCION: valor },
        'production',
      );
      expect(c).toMatchObject({ clave: null, ignoradaEnProduccion: true, habilitadaOpcionE: false });
    }
  });

  it('opcion E: la habilitacion no cambia nada fuera de produccion', () => {
    const c = cargarConfigAsistente(
      { ASISTENTE_API_KEY: CLAVE, ASISTENTE_MODELO: 'modelo-flash', ASISTENTE_HABILITACION_PRODUCCION: HABILITACION_OPCION_E },
      'development',
    );
    expect(c).toMatchObject({ clave: CLAVE, habilitadaOpcionE: false });
    expect(eventoArranqueAsistente(c).detalle).toEqual({ motivo: 'clave_local' });
  });

  it('opcion E con habilitacion pero sin modelo exige el modelo', () => {
    expect(() =>
      cargarConfigAsistente({ ASISTENTE_API_KEY: CLAVE, ASISTENTE_HABILITACION_PRODUCCION: HABILITACION_OPCION_E }, 'production'),
    ).toThrow(/falta ASISTENTE_MODELO/);
  });

  it('en produccion sin modelo no falla: la clave se ignora antes de exigirlo', () => {
    expect(cargarConfigAsistente({ ASISTENTE_API_KEY: CLAVE }, 'production').clave).toBeNull();
  });

  it('con clave en local exige el modelo, sin mostrar la clave', () => {
    let mensaje = '';
    try {
      cargarConfigAsistente({ ASISTENTE_API_KEY: CLAVE }, 'development');
    } catch (e) {
      mensaje = (e as Error).message;
    }
    expect(mensaje).toMatch(/falta ASISTENTE_MODELO/);
    expect(mensaje).not.toContain(CLAVE);
  });

  it('valida modelo, URL, espera y limites', () => {
    expect(() => cargarConfigAsistente({ ASISTENTE_MODELO: 'modelo con espacios' }, 'development')).toThrow(/ASISTENTE_MODELO/);
    expect(() => cargarConfigAsistente({ ASISTENTE_URL_BASE: 'no es url' }, 'development')).toThrow(/ASISTENTE_URL_BASE/);
    expect(() => cargarConfigAsistente({ ASISTENTE_URL_BASE: 'http://x.test' }, 'production')).toThrow(/https/);
    expect(() => cargarConfigAsistente({ ASISTENTE_TIMEOUT_MS: '100' }, 'development')).toThrow(/ASISTENTE_TIMEOUT_MS/);
    const c = cargarConfigAsistente(
      { ASISTENTE_URL_BASE: 'http://127.0.0.1:9/v1beta/', ASISTENTE_TIMEOUT_MS: '5000', ASISTENTE_LIMITE_MAX: '3', ASISTENTE_LIMITE_VENTANA_MS: '60000' },
      'test',
    );
    expect(c).toMatchObject({ urlBase: 'http://127.0.0.1:9/v1beta', timeoutMs: 5000, limite: { maximo: 3, ventanaMs: 60000 } });
  });

  it('en produccion con clave la ruta responde 503 ASISTENTE_DESACTIVADO', async () => {
    const c = cargarConfigAsistente({ ASISTENTE_API_KEY: CLAVE, ASISTENTE_MODELO: 'modelo-flash' }, 'production');
    const sugerir = new SugerirReporte({
      categorias: new ConsultarCategorias({ listar: async () => CATEGORIAS_PILOTO.map((x) => ({ ...x, activa: true })) }),
      asistente: crearAsistente(c),
      limitador: { consumir: async () => ({ permitido: true, reintentarEnSegundos: 0 }) },
      logger: new LoggerSilencioso(),
      ahora: () => new Date(),
    });
    const app = express();
    app.use(crearRouterSugerencia(sugerir, async () => ({ tipo: 'ciudadano', usuarioId: 'u-1' }), new LoggerSilencioso()));
    const r = await request(app).post('/incidentes/sugerencia').send({ texto: 'Me robaron el celular' });
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('ASISTENTE_DESACTIVADO');
  });
});
