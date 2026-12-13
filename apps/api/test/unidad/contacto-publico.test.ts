import { describe, expect, it, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { crearModuloConsultas } from '../../src/modules/consultas';
import { validarContacto } from '../../src/modules/consultas/dominio/contacto-publico';
import { LimitadorContacto } from '../../src/modules/consultas/infraestructura/limitador-contacto';
import type { EventoLog } from '../../src/compartido/logger';
import { cargarDestinoContacto } from '../../src/config/entorno';

const VALIDO = { nombre: 'Rosa Quispe', correo: 'rosa@ejemplo.com', mensaje: 'Quisiera saber más del proyecto.' };

function montar(opciones: { fallo?: boolean; sinDestino?: boolean } = {}) {
  const enviados: { asunto: string; texto: string }[] = [];
  const eventos: EventoLog[] = [];
  let ahora = 1_000_000;
  const enviar = jest.fn(async (asunto: string, texto: string) => {
    if (opciones.fallo) throw new Error(`rechazado para ${VALIDO.correo}`);
    enviados.push({ asunto, texto });
  });
  const consultas = crearModuloConsultas(undefined, {
    repositorio: { leer: async () => null },
    secretoLimitador: 'solo-pruebas',
    ahora: () => ahora,
    contactoPublico: { aviso: opciones.sinDestino ? null : { enviar }, logger: { registrar: (e) => void eventos.push(e) } },
  });
  const app = express();
  app.use('/api/v1', consultas.router);
  const post = (cuerpo: object) => request(app).post('/api/v1/publico/contacto').send(cuerpo);
  return { app, post, enviados, eventos, enviar, avanzar: (ms: number) => (ahora += ms) };
}

describe('POST /publico/contacto', () => {
  it('un mensaje valido envia el correo con asunto fijo y responde 202', async () => {
    const m = montar();
    const r = await m.post(VALIDO);
    expect(r.status).toBe(202);
    expect(r.body).toEqual({ recibido: true });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(m.enviados).toHaveLength(1);
    expect(m.enviados[0]!.asunto).toBe('AyniSafe: mensaje desde la portada');
    for (const v of Object.values(VALIDO)) expect(m.enviados[0]!.texto).toContain(v);
  });

  it.each([
    ['nombre', { ...VALIDO, nombre: 'R' }],
    ['nombre', { ...VALIDO, nombre: 'Rosa\r\nBcc: x@y.com' }],
    ['correo', { ...VALIDO, correo: 'sin-arroba' }],
    ['correo', { ...VALIDO, correo: 'a@b.com\nCc: c@d.com' }],
    ['mensaje', { ...VALIDO, mensaje: 'corto' }],
    ['mensaje', { ...VALIDO, mensaje: 'a'.repeat(2001) }],
    ['para', { ...VALIDO, para: 'otro@ejemplo.com' }],
  ])('rechaza con 422 el campo %s sin enviar', async (campo, cuerpo) => {
    const m = montar();
    const r = await m.post(cuerpo);
    expect(r.status).toBe(422);
    expect(r.body.error.fields).toHaveProperty(campo);
    expect(m.enviar).not.toHaveBeenCalled();
  });

  it('admite saltos de linea en el mensaje y rechaza cuerpos que no son objetos', () => {
    expect(validarContacto({ ...VALIDO, mensaje: 'Primera línea\r\nSegunda línea' })).toMatchObject({ ok: true });
    expect(validarContacto([])).toMatchObject({ ok: false });
    expect(validarContacto({ ...VALIDO, sitio: 3 })).toMatchObject({ ok: false });
  });

  it('el campo trampa responde 202 sin enviar', async () => {
    const m = montar();
    expect((await m.post({ ...VALIDO, sitio: 'http://spam' })).status).toBe(202);
    expect(m.enviar).not.toHaveBeenCalled();
  });

  it('el cuarto mensaje de un origen en una hora recibe 429 con Retry-After; despues vuelve a admitirse', async () => {
    const m = montar();
    for (let i = 0; i < 3; i++) expect((await m.post(VALIDO)).status).toBe(202);
    const r = await m.post(VALIDO);
    expect(r.status).toBe(429);
    expect(Number(r.headers['retry-after'])).toBeGreaterThan(0);
    expect(m.enviar).toHaveBeenCalledTimes(3);
    m.avanzar(60 * 60 * 1000);
    expect((await m.post(VALIDO)).status).toBe(202);
  });

  it('tope global de 50 al dia entre origenes', async () => {
    let ahora = 5_000_000_000;
    const l = new LimitadorContacto('s', () => ahora);
    for (let i = 0; i < 50; i++) expect(await l.consumir(`ip-${i}`)).toBeNull();
    expect(await l.consumir('otra')).toBeGreaterThan(0);
    ahora += 24 * 60 * 60 * 1000;
    expect(await l.consumir('otra')).toBeNull();
  });

  it.each([{ fallo: true }, { sinDestino: true }])('responde 503 si no se puede enviar (%o) y no registra datos', async (o) => {
    const m = montar(o);
    const r = await m.post(VALIDO);
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe('SERVICE_UNAVAILABLE');
    const registros = JSON.stringify(m.eventos);
    for (const v of Object.values(VALIDO)) expect(registros).not.toContain(v);
  });

  it('solo JSON y solo POST', async () => {
    const m = montar();
    expect((await request(m.app).post('/api/v1/publico/contacto').type('form').send('a=1')).status).toBe(415);
    expect((await request(m.app).post('/api/v1/publico/contacto').type('json').send('{mal')).status).toBe(400);
    expect((await request(m.app).post('/api/v1/publico/contacto').send({ x: 'a'.repeat(20000) })).status).toBe(413);
    const g = await request(m.app).get('/api/v1/publico/contacto');
    expect(g.status).toBe(405);
    expect(g.headers.allow).toBe('POST');
  });

  it('CONTACTO_DESTINO es opcional y se valida', () => {
    expect(cargarDestinoContacto({})).toBeNull();
    expect(cargarDestinoContacto({ CONTACTO_DESTINO: ' a@ejemplo.com ' })).toBe('a@ejemplo.com');
    expect(() => cargarDestinoContacto({ CONTACTO_DESTINO: 'no-es-correo' })).toThrow(/CONTACTO_DESTINO/);
  });
});
