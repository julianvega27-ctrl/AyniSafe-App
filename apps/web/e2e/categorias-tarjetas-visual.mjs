// Captura de «Categorías» en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/categorias-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-categorias-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
const NOMBRES = [
  ['accidente-transito', 'Accidente de tránsito'], ['acoso', 'Acoso'], ['actividad-sospechosa', 'Actividad sospechosa'], ['agresion', 'Agresión'],
  ['asalto', 'Asalto'], ['danos-sismo', 'Daños por sismo'], ['deslizamiento', 'Deslizamiento'], ['emergencia-medica', 'Emergencia médica'],
  ['incendio', 'Incendio'], ['inundacion', 'Inundación'], ['otra-emergencia', 'Otra emergencia'], ['otro-incidente-seguridad', 'Otro incidente de seguridad'],
  ['pelea', 'Pelea'], ['robo', 'Robo'], ['vandalismo', 'Vandalismo'], ['violencia', 'Violencia'],
];
const INACTIVAS = new Set(['deslizamiento', 'otra-emergencia', 'violencia']);
const CATEGORIAS = NOMBRES.map(([id, nombre], i) => ({ id, nombre, orden: i + 1, activa: !INACTIVAS.has(id) }));
const HISTORIAL = [{ categoriaId: 'violencia', categoria: 'Violencia', activa: false, motivo: 'Se agrupa en Agresión durante el piloto.', actorNombre: 'Ana Torres', creadoEn: '2026-12-01T15:00:00.000Z' }];

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: [{ id: 'categorias', titulo: 'Categorías', disponible: true }] } });
      if (r.endsWith('/categorias') && r.startsWith('/admin')) return route.fulfill({ json: { categorias: CATEGORIAS, historial: HISTORIAL } });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador/categorias`);
    await page.locator('.categoria-tarjeta').first().waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(300);
    const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ancha > 1) desbordes.push(`${nombre}: ${ancha}px`);
    await page.screenshot({ path: resolve(SALIDA, `categorias-${nombre}.png`), fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
