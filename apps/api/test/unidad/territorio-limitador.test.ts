import { describe, it, expect } from '@jest/globals';
import type { ContadorVentana } from '../../src/compartido/limites/contador-ventana';
import { LimitadorContacto } from '../../src/modules/consultas/infraestructura/limitador-contacto';
import { LimitadorTerritorial } from '../../src/modules/consultas/infraestructura/limitador-territorial';

it('cuota territorial por IP, ventana, capacidad y expiración con claves HMAC', async () => {
  let ahora = 0;
  const l = new LimitadorTerritorial('secreto de pruebas', () => ahora, 2);
  for (let i = 0; i < 60; i++) expect(await l.consumir('192.0.2.1')).toBeNull();
  expect(await l.consumir('192.0.2.1')).toBe(60);
  expect(await l.consumir('192.0.2.2')).toBeNull();
  expect(await l.consumir('192.0.2.3')).toBe(60);
  expect(JSON.stringify(l)).not.toContain('192.0.2');
  ahora = 59001;
  expect(await l.consumir('192.0.2.1')).toBe(1);
  ahora = 60000;
  expect(await l.consumir('192.0.2.1')).toBeNull();
  expect(await l.consumir('192.0.2.3')).toBeNull();
});

/** Doble de Redis: un solo almacen de contadores para varias instancias simuladas, con reloj controlable. */
class ContadorEnMemoria implements ContadorVentana {
  readonly claves: string[] = [];
  private readonly ventanas = new Map<string, { vence: number; cantidad: number }>();
  constructor(private readonly ahora: () => number) {}
  async incrementar(clave: string, ventanaMs: number) {
    this.claves.push(clave);
    const t = this.ahora();
    let v = this.ventanas.get(clave);
    if (!v || t >= v.vence) {
      v = { vence: t + ventanaMs, cantidad: 0 };
      this.ventanas.set(clave, v);
    }
    v.cantidad++;
    return { cantidad: v.cantidad, restanteMs: v.vence - t };
  }
}

const caido: ContadorVentana = { incrementar: () => Promise.reject(new Error('ECONNREFUSED')) };
const colgado: ContadorVentana = { incrementar: () => new Promise(() => undefined) };

describe('limites compartidos entre instancias (despliegue-aws)', () => {
  it('territorio: la misma IP repartida entre dos instancias recibe 429 al pasar de 60, igual que con una', async () => {
    let ahora = 1_000_000;
    const comun = new ContadorEnMemoria(() => ahora);
    const a = new LimitadorTerritorial('s', () => ahora, 10000, comun);
    const b = new LimitadorTerritorial('s', () => ahora, 10000, comun);
    for (let i = 0; i < 60; i++) expect(await (i % 2 ? a : b).consumir('198.51.100.7')).toBeNull();
    expect(await a.consumir('198.51.100.7')).toBe(60);
    expect(await b.consumir('198.51.100.7')).toBe(60);
    // La clave compartida no lleva la IP en claro.
    expect(comun.claves.join(' ')).not.toContain('198.51.100.7');
    ahora += 60_000;
    expect(await b.consumir('198.51.100.7')).toBeNull();
  });

  it('contacto: 3 por hora y origen entre instancias, y tope global de 50 al dia', async () => {
    let ahora = 5_000_000_000;
    const comun = new ContadorEnMemoria(() => ahora);
    const a = new LimitadorContacto('s', () => ahora, comun);
    const b = new LimitadorContacto('s', () => ahora, comun);
    expect(await a.consumir('203.0.113.9')).toBeNull();
    expect(await b.consumir('203.0.113.9')).toBeNull();
    expect(await a.consumir('203.0.113.9')).toBeNull();
    expect(await b.consumir('203.0.113.9')).toBe(3600);
    for (let i = 0; i < 47; i++) expect(await (i % 2 ? a : b).consumir(`ip-${i}`)).toBeNull();
    expect(await a.consumir('otra')).toBeGreaterThan(0);
    expect(comun.claves.join(' ')).not.toContain('203.0.113.9');
  });

  it.each([
    ['caido', caido],
    ['sin respuesta', colgado],
  ])('con Redis %s aplica la cuenta local de la instancia, sin error', async (_n, contador) => {
    const t = new LimitadorTerritorial('s', () => 0, 10000, contador, 20);
    for (let i = 0; i < 60; i++) expect(await t.consumir('192.0.2.50')).toBeNull();
    expect(await t.consumir('192.0.2.50')).toBe(60);
    const c = new LimitadorContacto('s', () => 0, contador, 20);
    for (let i = 0; i < 3; i++) expect(await c.consumir('192.0.2.51')).toBeNull();
    expect(await c.consumir('192.0.2.51')).toBe(3600);
  });
});
