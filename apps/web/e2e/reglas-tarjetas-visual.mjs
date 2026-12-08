// Captura de «Reglas» en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/reglas-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-reglas-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
const ALERTAS = {
  vigente: { version: 'alertas-v1', radioM: 1000, antiguedadH: 24, vigenteDesde: '2026-11-28T00:00:00.000Z', motivo: 'Valor inicial del documento 11 §6', actorNombre: null },
  limites: { radioM: { min: 100, max: 10000 }, antiguedadH: { min: 1, max: 24 } },
  historial: [{ version: 'alertas-v1', radioM: 1000, antiguedadH: 24, vigenteDesde: '2026-11-28T00:00:00.000Z', motivo: 'Valor inicial del documento 11 §6', actorNombre: null }],
};
const DUPLICADOS = {
  vigente: { version: 'dup-2', mismaCategoria: true, distanciaM: 300, ventanaMin: 120, vigenteDesde: '2026-11-29T00:00:00.000Z', motivo: 'Ajuste tras la revisión del piloto', actorNombre: 'Ana Torres' },
  limites: { distanciaM: { min: 100, max: 1000 }, ventanaMin: { min: 30, max: 360 } },
  historial: [
    { version: 'dup-2', distanciaM: 300, ventanaMin: 120, vigenteDesde: '2026-11-29T00:00:00.000Z', motivo: 'Ajuste tras la revisión del piloto', actorNombre: 'Ana Torres' },
    { version: 'dup-1', distanciaM: 500, ventanaMin: 180, vigenteDesde: '2026-11-15T15:24:00.000Z', motivo: 'Valor inicial', actorNombre: null },
  ],
};
const MATRIZ = {
  matriz: { version: 'matriz-09-v1', reglas: [
    { categoriaId: 'incendio', categoria: 'Incendio', principal: { id: 'bomberos', nombre: 'Bomberos' }, simultaneas: [], samuSiHeridos: true, accidente: false },
    { categoriaId: 'robo', categoria: 'Robo', principal: { id: 'pnp', nombre: 'PNP' }, simultaneas: [{ id: 'serenazgo', nombre: 'Serenazgo' }], samuSiHeridos: false, accidente: false },
  ] },
  prioridad: { version: 'prioridad-categoria-v1', tabla: [{ categoriaId: 'incendio', categoria: 'Incendio', prioridad: 'URGENTE' }, { categoriaId: 'robo', categoria: 'Robo', prioridad: 'ALTA' }] },
};

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: [{ id: 'reglas', titulo: 'Reglas', disponible: true }] } });
      if (r === '/administrador/reglas/alertas') return route.fulfill({ json: ALERTAS });
      if (r === '/administrador/reglas/duplicados') return route.fulfill({ json: DUPLICADOS });
      if (r === '/administrador/reglas/enrutamiento') return route.fulfill({ json: MATRIZ });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador/reglas`);
    await page.locator('.historial-linea').first().waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(300);
    const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ancha > 1) desbordes.push(`${nombre}: ${ancha}px`);
    await page.screenshot({ path: resolve(SALIDA, `reglas-${nombre}.png`), fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
