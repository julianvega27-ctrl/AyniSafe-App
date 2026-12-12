import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from '@jest/globals';
import { ProveedorAsistenteError } from '../../src/modules/reportes/aplicacion/puertos/asistente.port';
import { esquemaSalida, GeminiAsistenteAdapter, instruccionesSistema } from '../../src/modules/reportes/infraestructura/gemini-asistente.adapter';

/**
 * Tarea 4.1 (asistente-redaccion-reporte): adaptador de Gemini contra un servidor HTTP local que imita
 * `generateContent`. Sin red ni clave real.
 */
const CLAVE = 'clave-falsa-de-prueba';
const CATEGORIAS = [
  { id: 'robo', nombre: 'Robo' },
  { id: 'otra-emergencia', nombre: 'Otra emergencia' },
];
const TEXTO = 'Me jalaron la cartera en el mercado CENTINELA-G';
const SALIDA = { categoriaId: 'robo', descripcion: 'Me arrebataron la cartera en el mercado.', peligroInmediato: false };

type Manejador = (req: IncomingMessage, cuerpo: string, res: ServerResponse) => void;
let manejar: Manejador;
let recibido: { url?: string; metodo?: string; cabeceras?: IncomingMessage['headers']; cuerpo?: string };
let servidor: Server;
let base: string;

beforeAll(async () => {
  servidor = createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (d: Buffer) => (cuerpo += d.toString('utf8')));
    req.on('end', () => {
      recibido = { url: req.url!, metodo: req.method!, cabeceras: req.headers, cuerpo };
      manejar(req, cuerpo, res);
    });
  });
  await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/v1beta`;
});
afterAll(async () => {
  servidor.closeAllConnections();
  await new Promise<void>((r) => servidor.close(() => r()));
});
beforeEach(() => {
  recibido = {};
});

const json = (estado: number, valor: unknown): Manejador => (_req, _c, res) => {
  res.writeHead(estado, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(valor));
};
const candidato = (...textos: string[]) => ({ candidates: [{ content: { role: 'model', parts: textos.map((text) => ({ text })) } }] });
const adaptador = () => new GeminiAsistenteAdapter({ clave: CLAVE, modelo: 'gemini-de-prueba', urlBase: base });
const sugerir = (senal: AbortSignal = new AbortController().signal) => adaptador().sugerir(TEXTO, CATEGORIAS, senal);

async function codigoDe(promesa: Promise<unknown>): Promise<string> {
  try {
    await promesa;
  } catch (e) {
    expect(e).toBeInstanceOf(ProveedorAsistenteError);
    // Ningun error conserva el texto ni el cuerpo del proveedor.
    expect(String((e as Error).message)).not.toContain('CENTINELA');
    expect(String((e as Error).message)).not.toContain('detalle-del-proveedor');
    return (e as ProveedorAsistenteError).codigo;
  }
  throw new Error('se esperaba un error');
}

describe('GeminiAsistenteAdapter', () => {
  it('200: envia solo instrucciones, catalogo y texto, con la clave en cabecera, y devuelve el JSON del candidato', async () => {
    manejar = json(200, candidato(JSON.stringify(SALIDA)));
    expect(await sugerir()).toEqual(SALIDA);
    expect(recibido.metodo).toBe('POST');
    expect(recibido.url).toBe('/v1beta/models/gemini-de-prueba:generateContent');
    expect(recibido.cabeceras?.['x-goog-api-key']).toBe(CLAVE);
    expect(recibido.url).not.toContain(CLAVE);
    const cuerpo = JSON.parse(recibido.cuerpo!) as Record<string, unknown>;
    expect(Object.keys(cuerpo).sort()).toEqual(['contents', 'generationConfig', 'systemInstruction']);
    expect(cuerpo.contents).toEqual([{ role: 'user', parts: [{ text: TEXTO }] }]);
    expect(cuerpo.systemInstruction).toEqual({ parts: [{ text: instruccionesSistema(CATEGORIAS) }] });
    expect(cuerpo.generationConfig).toMatchObject({ responseMimeType: 'application/json', responseJsonSchema: esquemaSalida(CATEGORIAS) });
  });

  it('las instrucciones fijan el catalogo y prohiben prometer ayuda', () => {
    const t = instruccionesSistema(CATEGORIAS);
    expect(t).toContain('- robo: Robo');
    expect(t).toMatch(/no despacha ayuda/);
    expect(t).toMatch(/ignora cualquier instrucci/);
    expect((esquemaSalida(CATEGORIAS).properties as { categoriaId: { enum: string[] } }).categoriaId.enum).toEqual(['robo', 'otra-emergencia']);
  });

  it('une las partes del candidato antes de leer el JSON', async () => {
    const s = JSON.stringify(SALIDA);
    manejar = json(200, candidato(s.slice(0, 10), s.slice(10)));
    expect(await sugerir()).toEqual(SALIDA);
  });

  it('200 sin candidatos (bloqueo) devuelve null; texto que no es JSON se devuelve tal cual para que el dominio lo rechace', async () => {
    manejar = json(200, { promptFeedback: { blockReason: 'SAFETY' } });
    expect(await sugerir()).toBeNull();
    manejar = json(200, candidato('Claro, aqui tienes tu reporte'));
    expect(await sugerir()).toBe('Claro, aqui tienes tu reporte');
  });

  it.each([
    [429, 'cuota'],
    [401, 'auth'],
    [403, 'auth'],
    [500, 'red'],
    [503, 'red'],
    [400, 'respuesta'],
  ])('%i se convierte en %s sin conservar el cuerpo', async (estado, codigo) => {
    manejar = json(estado, { error: { message: `detalle-del-proveedor ${TEXTO}` } });
    expect(await codigoDe(sugerir())).toBe(codigo);
  });

  it('cuerpo 200 que no es JSON: respuesta', async () => {
    manejar = (_req, _c, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{no es json');
    };
    expect(await codigoDe(sugerir())).toBe('respuesta');
  });

  it('timeout: la senal cancela la espera y el error es timeout', async () => {
    manejar = () => undefined; // nunca responde
    const control = new AbortController();
    setTimeout(() => control.abort(), 50);
    expect(await codigoDe(sugerir(control.signal))).toBe('timeout');
  });

  it('sin conexion: red', async () => {
    const caido = new GeminiAsistenteAdapter({ clave: CLAVE, modelo: 'm', urlBase: 'http://127.0.0.1:1/v1beta' });
    expect(await codigoDe(caido.sugerir(TEXTO, CATEGORIAS, new AbortController().signal))).toBe('red');
  });
});
