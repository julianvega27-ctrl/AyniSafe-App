// Captura de «Contactos» en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/contactos-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-contactos-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
const c = (id, institucion, nombre, numero, fuente, extra = {}) => ({
  id: `55555555-5555-4555-8555-5555555555${id}`, institucion, nombre, numero, distritoId: null, cobertura: 'Todo el piloto', fuente,
  verificadoEn: '2026-11-29', activo: true, actualizadoEn: '2026-11-29T21:21:00.000Z', ...extra,
});
const CONTACTOS = [
  c('01', 'pnp', 'Central de la PNP', '105', 'Infobae Perú y El Peruano (números nacionales de emergencia)'),
  c('02', 'bomberos', 'Central de Bomberos', '116', 'gob.pe, «Teléfonos de emergencia» (www.gob.pe/547)'),
  c('03', 'samu', 'SAMU (urgencias médicas)', '106', 'Infobae Perú y El Peruano (números nacionales de emergencia)'),
  c('04', 'otra', 'Defensa Civil (INDECI)', '115', 'gob.pe, «Teléfonos de emergencia» (www.gob.pe/547)'),
  c('05', 'serenazgo', 'Serenazgo de Carmen Alto', '066312345', 'Municipalidad distrital', { distritoId: 'DIS-03', cobertura: 'Carmen Alto', activo: false, actualizadoEn: '2026-11-30T15:00:00.000Z' }),
];
const HISTORIAL = [
  { contactoId: CONTACTOS[4].id, contacto: CONTACTOS[4].nombre, accion: 'desactivar', actorNombre: 'Ana Torres', creadoEn: '2026-11-30T15:00:00.000Z' },
  ...CONTACTOS.slice(0, 4).reverse().map((x) => ({ contactoId: x.id, contacto: x.nombre, accion: 'crear', actorNombre: 'Ana Torres', creadoEn: '2026-11-29T21:21:00.000Z' })),
];
const DISTRITOS = [['DIS-01', 'Ayacucho'], ['DIS-03', 'Carmen Alto']].map(([id, nombre]) => ({ id, nombre, ubigeo: null }));

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: [{ id: 'contactos', titulo: 'Contactos', disponible: true }] } });
      if (r === '/administrador/contactos') return route.fulfill({ json: { contactos: CONTACTOS, historial: HISTORIAL } });
      if (r === '/publico/territorio/distritos') return route.fulfill({ json: { estado: 'pendiente', version: null, distritos: DISTRITOS } });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador/contactos`);
    await page.locator('.contacto-tarjeta').first().waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(300);
    const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ancha > 1) desbordes.push(`${nombre}: ${ancha}px`);
    await page.screenshot({ path: resolve(SALIDA, `contactos-${nombre}.png`), fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
