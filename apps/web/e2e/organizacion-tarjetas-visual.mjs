// Captura de «Instituciones y sedes» en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/organizacion-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-organizacion-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
const INSTITUCIONES = ['bomberos', 'pnp', 'samu', 'serenazgo'].map((id) => ({
  id, tipo: id, nombre: { pnp: 'PNP', samu: 'SAMU', bomberos: 'Bomberos', serenazgo: 'Serenazgo' }[id], contacto: id === 'samu' ? '106' : null, activa: true,
}));
const DISTRITOS = [['DIS-01', 'Ayacucho'], ['DIS-02', 'San Juan Bautista'], ['DIS-04', 'Jesús Nazareno'], ['DIS-05', 'Andrés Avelino Cáceres Dorregaray']].map(([id, nombre]) => ({ id, nombre, ubigeo: null }));
let n = 0;
const sede = (institucionId, nombre, distrito, extra = {}) => ({
  id: `11111111-1111-4111-8111-1111111111${String(++n).padStart(2, '0')}`, institucionId, nombre, distritoUbicacionId: distrito, direccion: null, contacto: null,
  verificacion: { estado: 'verificada', fuente: 'Dato de demostración', fecha: '2026-11-25' }, habilitadaAtencion: true, activa: true, esDemostracion: true,
  distritos: ['DIS-01'], categorias: ['robo'], ...extra,
});
const SEDES = [
  sede('bomberos', 'Compañía de Bomberos Ayacucho n.º 63', 'DIS-01'),
  sede('bomberos', 'Compañía de Bomberos Salvador San Juan — n.º 222 por confirmar', 'DIS-02'),
  sede('pnp', 'Comisaría Jesús Nazareno — denominación propuesta', null),
  sede('pnp', 'Comisaría PNP Andrés Avelino Cáceres', 'DIS-05'),
  sede('pnp', 'Comisaría PNP Ayacucho «A»', 'DIS-01', { habilitadaAtencion: false, verificacion: { estado: 'sin_verificar', fuente: null, fecha: null } }),
  sede('serenazgo', 'Serenazgo Huamanga', 'DIS-01', { activa: false, habilitadaAtencion: false }),
];

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: [{ id: 'instituciones-sedes', titulo: 'Instituciones y sedes', disponible: true }] } });
      if (r === '/administrador/organizacion/instituciones') return route.fulfill({ json: { instituciones: INSTITUCIONES } });
      if (r === '/administrador/organizacion/sedes') return route.fulfill({ json: { sedes: SEDES } });
      if (r === '/publico/territorio/distritos') return route.fulfill({ json: { estado: 'pendiente', version: null, distritos: DISTRITOS } });
      if (r === '/publico/categorias') return route.fulfill({ json: { categorias: [{ id: 'robo', nombre: 'Robo', orden: 1, activa: true }] } });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador/instituciones-sedes`);
    await page.locator('.sede-tarjeta').first().waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(300);
    const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ancha > 1) desbordes.push(`${nombre}: ${ancha}px`);
    await page.screenshot({ path: resolve(SALIDA, `instituciones-sedes-${nombre}.png`), fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
