// Captura del Mapa del operador en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/mapa-operador-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-mapa-operador');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const OPERADOR = { id: '6482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Operador de pruebas SED-06 (PNP)', correo: 'op@ejemplo.test', rol: 'operador', correoVerificado: true };
const SECCIONES = ['inicio', 'incidentes', 'mapa', 'indicadores', 'informes', 'historial'].map((id) => ({ id, titulo: id[0].toUpperCase() + id.slice(1), disponible: true }));
const CASOS = [
  ['i1', 'INC-E56YQ-YRY4K', 'pelea', 'Pelea', 'Ayacucho', '2026-12-07T20:29:00.000Z', 'SIN_EVALUAR', 'REGISTRADO', -13.158, -74.224],
  ['i2', 'INC-97ZXO-KNWXZ', 'acoso', 'Acoso', 'Carmen Alto', '2026-12-06T21:43:00.000Z', 'ALTA', 'EN_REVISION', -13.17, -74.215],
  ['i3', 'INC-KKDM8-HWEXE', 'robo', 'Robo', 'Ayacucho', '2026-12-06T21:06:00.000Z', 'URGENTE', 'EN_ATENCION', -13.16, -74.23],
  ['i4', 'INC-MGGM2-BEGYX', 'robo', 'Robo', 'San Juan Bautista', '2026-12-06T21:05:00.000Z', 'NORMAL', 'REGISTRADO', -13.175, -74.21],
  ['i5', 'INC-S6W57-7GFSV', 'accidente-transito', 'Accidente de tránsito', 'Ayacucho', '2026-12-06T21:03:00.000Z', 'SIN_EVALUAR', 'REGISTRADO', -13.155, -74.22],
];
const RESUMEN = {
  rol: 'operador', periodo: { desde: '2026-12-01T05:00:00.000Z', hasta: '2026-12-08T05:00:00.000Z' }, calculadoEn: '2026-12-08T15:00:00.000Z',
  sinTomar: 7, mios: 2, porEstado: { REGISTRADO: 5, EN_REVISION: 1, EN_ATENCION: 1 }, cerrados7d: { ATENDIDO: 0, DESCARTADO: 0 },
  recientes: CASOS.map(([id, referencia, , categoria, , registradoEn, prioridad, estado]) => ({ id, referencia, estado, categoria, prioridad, registradoEn })),
};
const MAPA = {
  filtros: { distrito: null, categoria: null, periodo: '7d' }, truncado: false,
  elementos: CASOS.map(([id, referencia, cid, nombre, distrito, registradoEn, prioridad, estado, lat, lon]) => ({
    id, referencia, categoria: { id: cid, nombre }, distrito: { id: distrito, nombre: distrito }, estado, prioridad, registradoEn, punto: { lat, lon }, publicacion: { vigente: false, reservada: false },
  })),
};
const ACTIVIDAD = CASOS.slice(0, 4).map(([id, referencia, , , distrito, instante], i) => ({
  id: `h${i}`, incidenteId: id, referencia, distrito, accion: i === 1 ? 'prioridad' : i === 2 ? 'asumir' : 'transicion', institucion: 'pnp', actorTipo: 'operador',
  actorNombre: 'Operador de pruebas SED-06', valorAnterior: i === 1 ? 'SIN_EVALUAR' : 'REGISTRADO', valorNuevo: i === 1 ? 'ALTA' : 'EN_REVISION', motivo: null, instante,
}));

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1536', { width: 1536, height: 1000 }], ['1100', { width: 1100, height: 900 }], ['1440', { width: 1440, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: OPERADOR, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/operador/panel') return route.fulfill({ json: { usuario: OPERADOR, secciones: SECCIONES } });
      if (r === '/panel/resumen') return route.fulfill({ json: RESUMEN });
      if (r === '/operador/mapa') return route.fulfill({ json: MAPA });
      if (r === '/panel/historial') return route.fulfill({ json: { periodo: RESUMEN.periodo, alcance: 'INCIDENTES', datos: ACTIVIDAD, siguiente: null } });
      if (r === '/publico/territorio/limites') return route.fulfill({ json: { type: 'FeatureCollection', features: [] } });
      if (r === '/publico/categorias') return route.fulfill({ json: { categorias: [{ id: 'robo', nombre: 'Robo' }, { id: 'pelea', nombre: 'Pelea' }] } });
      if (r === '/publico/territorio/distritos') return route.fulfill({ json: { distritos: [{ id: 'Ayacucho', nombre: 'Ayacucho' }, { id: 'Carmen Alto', nombre: 'Carmen Alto' }] } });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/operador/mapa`);
    await page.locator('.mapa-lista__enlace').first().waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(1500);
    const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (ancha > 1) desbordes.push(`${nombre}: ${ancha}px`);
    await page.screenshot({ path: resolve(SALIDA, `mapa-operador-${nombre}.png`), fullPage: true });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
