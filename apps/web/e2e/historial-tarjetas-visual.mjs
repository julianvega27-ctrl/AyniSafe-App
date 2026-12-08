// Captura de «Historial» en tarjetas (08/12/2026) con la API interceptada (no acredita el backend).
// Con la web en marcha: WEB_VISUAL_URL=http://localhost:5173 node e2e/historial-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-historial-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
let n = 0;
const h = (accion, instante, extra = {}) => ({
  id: `h${++n}`, incidenteId: 'aaaaaaaa-0000-4000-8000-000000000001', referencia: `INC-7K2Q${n}-M4XZP`, distrito: 'Ayacucho', accion, institucion: 'pnp',
  actorTipo: 'operador', actorNombre: 'Omar Quispe Huamán', valorAnterior: null, valorNuevo: null, motivo: null, instante, ...extra,
});
const ACTIVIDAD = [
  h('transicion', '2026-12-07T15:42:00.000Z', { valorAnterior: 'REGISTRADO', valorNuevo: 'EN_REVISION' }),
  h('prioridad', '2026-12-07T15:10:00.000Z', { valorAnterior: 'SIN_EVALUAR', valorNuevo: 'ALTA', institucion: 'samu', actorNombre: 'Lucía Pariona' }),
  h('asumir', '2026-12-07T14:02:00.000Z', { institucion: 'bomberos', actorNombre: 'Rosa Cárdenas', distrito: 'Carmen Alto' }),
  h('verificacion', '2026-12-06T21:30:00.000Z', { valorNuevo: 'CONFIRMADO' }),
  h('reasignar', '2026-12-06T18:05:00.000Z', { motivo: 'La dirección corresponde a la jurisdicción de San Juan Bautista.', distrito: 'San Juan Bautista' }),
  h('vincular', '2026-12-06T16:40:00.000Z', { actorTipo: 'sistema', actorNombre: null }),
];
const ORGANIZACION = [
  { id: 'o1', accion: 'sede_actualizada', instante: '2026-12-07T16:00:00.000Z', campos: ['contacto', 'nombre'], institucion: 'pnp', sede: { id: 's1', nombre: 'Comisaría PNP Ayacucho «A»' }, operador: null, actorNombre: 'Ana Torres' },
  { id: 'o2', accion: 'operador_suspendido', instante: '2026-12-07T13:00:00.000Z', campos: [], institucion: 'pnp', sede: { id: 's1', nombre: 'Comisaría PNP Ayacucho «A»' }, operador: { nombre: 'Omar Quispe Huamán' }, actorNombre: 'Ana Torres', motivo: 'Cambio de turno permanente.' },
  { id: 'o3', accion: 'cobertura_reemplazada', instante: '2026-12-05T13:00:00.000Z', campos: [], institucion: 'samu', sede: { id: 's2', nombre: 'SAMU Ayacucho' }, operador: null, actorNombre: 'Ana Torres' },
];

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    await page.route('**/api/v1/**', (route) => {
      const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-09T00:00:00.000Z' } });
      if (r === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: [{ id: 'historial', titulo: 'Historial', disponible: true }] } });
      if (r === '/panel/historial')
        return route.fulfill({ json: { periodo: { desde: '2026-12-01T05:00:00.000Z', hasta: '2026-12-08T05:00:00.000Z' }, alcance: 'INCIDENTES', datos: ACTIVIDAD, siguiente: 'c2' } });
      if (r === '/administrador/organizacion/historial')
        return route.fulfill({ json: { periodo: { desde: '2026-12-01T05:00:00.000Z', hasta: '2026-12-08T05:00:00.000Z' }, datos: ORGANIZACION, siguiente: null } });
      if (r === '/publico/territorio/distritos') return route.fulfill({ json: { distritos: [{ id: 'd1', nombre: 'Ayacucho' }, { id: 'd2', nombre: 'Carmen Alto' }] } });
      if (r === '/administrador/organizacion/sedes') return route.fulfill({ json: { sedes: [] } });
      if (r.startsWith('/avisos')) return route.fulfill({ json: r.endsWith('contador') ? { noLeidos: 0 } : { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador/historial`);
    await page.locator('.actividad-item').first().waitFor();
    if (nombre === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
    await page.waitForTimeout(300);
    for (const vista of ['actividad', 'organizacion']) {
      if (vista === 'organizacion') {
        await page.getByRole('tab', { name: 'Cambios de organización' }).click();
        await page.locator('#panel-organizacion .actividad-item').first().waitFor();
        await page.waitForTimeout(300);
      }
      const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (ancha > 1) desbordes.push(`${vista}-${nombre}: ${ancha}px`);
      await page.screenshot({ path: resolve(SALIDA, `historial-${vista}-${nombre}.png`), fullPage: true });
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
