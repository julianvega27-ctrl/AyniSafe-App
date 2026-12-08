// Captura de «Informes» en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/informes-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-informes-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
let n = 0;
const inf = (nombre, institucion, incidentes, kb) => ({
  id: `aaaaaaaa-0000-4000-8000-0000000000${String(++n).padStart(2, '0')}`,
  sede: { id: `11111111-1111-4111-8111-1111111111${String(n).padStart(2, '0')}`, nombre, institucion },
  periodo: '2026-11-01', generadoEn: '2026-12-01T22:51:00.000Z', incidentes, tamano: kb * 1024, parte: 1, partes: 1,
});
const INFORMES = [
  inf('SAMU Ayacucho', 'samu', 1, 20), inf('Comisaría PNP Carmen Alto «B»', 'pnp', 0, 15), inf('Comisaría PNP Ayacucho «A»', 'pnp', 1, 21),
  inf('Comisaría PNP San Juan Bautista «A»', 'pnp', 0, 15), inf('Compañía de Bomberos Salvador San Juan — n.º 222', 'bomberos', 1, 20),
  inf('Compañía de Bomberos Ayacucho n.º 63', 'bomberos', 1, 20),
];

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: [{ id: 'informes', titulo: 'Informes', disponible: true }] } });
      if (r === '/panel/informes') return route.fulfill({ json: { elementos: INFORMES } });
      if (r === '/administrador/organizacion/sedes') return route.fulfill({ json: { sedes: [] } });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador/informes`);
    await page.locator('.tabla-informes').waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(300);
    const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ancha > 1) desbordes.push(`${nombre}: ${ancha}px`);
    await page.screenshot({ path: resolve(SALIDA, `informes-${nombre}.png`), fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
