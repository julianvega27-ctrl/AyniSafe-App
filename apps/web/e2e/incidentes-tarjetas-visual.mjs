// Captura de las listas de incidentes en tarjetas (08/12/2026): Incidentes del administrador y bandeja del operador,
// con la API interceptada (no acredita la integracion con el backend). Con la web en marcha:
//   WEB_VISUAL_URL=http://localhost:5173 node e2e/incidentes-tarjetas-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-incidentes-tarjetas');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
const OPERADOR = { id: '6e7a1d55-1c61-4d3a-9d2a-0f4b5d1c2a11', nombre: 'Operador de demostración', correo: 'operador@ejemplo.test', rol: 'operador', correoVerificado: true };
const sede = (id, nombre, institucion, papel, extra = {}) => ({ id, nombre, institucion, papel, archivado: false, restituidoHasta: null, restitucionId: null, ...extra });
const BOMBEROS = sede('11111111-1111-4111-8111-111111111111', 'Compañía de Bomberos Salvador San Juan — n.º 222', 'bomberos', 'principal');
const SAMU = sede('22222222-2222-4222-8222-222222222222', 'Base SAMU Ayacucho', 'samu', 'simultanea');
const PNP = sede('44444444-4444-4444-8444-444444444444', 'Comisaría PNP Ayacucho «A»', 'pnp', 'principal');
let n = 0;
const fila = (categoria, distrito, extra = {}) => ({
  id: `bbbbbbbb-0000-4000-8000-0000000000${String(++n).padStart(2, '0')}`,
  referencia: `INC-DEMO${n}-ABCD`,
  categoria,
  distrito: { id: `DIS-0${n}`, nombre: distrito },
  institucionPrincipal: 'bomberos',
  sedes: [BOMBEROS, SAMU],
  estado: 'EN_REVISION',
  resultado: null,
  prioridad: 'ALTA',
  prioridadOrigen: 'propuesta',
  registradoEn: `2026-12-0${Math.min(n, 7)}T08:36:00.000Z`,
  primeraAsignacionEn: null,
  cerradoEn: null,
  vinculado: false,
  archivado: false,
  ...extra,
});
const ADMIN_FILAS = [
  fila({ id: 'danos-sismo', nombre: 'Daños por sismo' }, 'San Juan Bautista', { estado: 'EN_ATENCION', prioridadOrigen: 'revisada' }),
  fila({ id: 'incendio', nombre: 'Incendio' }, 'San Juan Bautista', { estado: 'CERRADO', resultado: 'ATENDIDO', prioridad: 'URGENTE', prioridadOrigen: 'revisada', cerradoEn: '2026-12-03T08:22:00.000Z' }),
  fila({ id: 'robo', nombre: 'Robo' }, 'Jesús Nazareno', { estado: 'EN_ATENCION', sedes: [PNP], institucionPrincipal: 'pnp' }),
  fila({ id: 'danos-sismo', nombre: 'Daños por sismo' }, 'Ayacucho', { vinculado: true }),
  fila({ id: 'pelea', nombre: 'Pelea' }, 'Ayacucho', { estado: 'REGISTRADO', prioridad: 'SIN_EVALUAR', prioridadOrigen: null, sedes: [PNP] }),
  fila({ id: 'incendio', nombre: 'Incendio' }, 'Andrés Avelino Cáceres Dorregaray', {
    estado: 'CERRADO', resultado: 'ATENDIDO', prioridad: 'SIN_EVALUAR', prioridadOrigen: null, archivado: true,
    cerradoEn: '2026-11-27T16:31:00.000Z', sedes: [{ ...BOMBEROS, archivado: true }, SAMU],
  }),
];
const BANDEJA = ADMIN_FILAS.slice(0, 5).map((f, i) => ({
  id: f.id, referencia: f.referencia, categoria: f.categoria, distrito: f.distrito, estado: f.estado, prioridad: f.prioridad,
  prioridadOrigen: f.prioridadOrigen, registradoEn: f.registradoEn, papel: i % 2 ? 'simultanea' : 'principal', vinculado: f.vinculado,
  responsable: i === 0 ? { asignado: true, esUsted: true } : null, condicionMedicaPorConfirmar: i === 3, restituidoHasta: null,
}));
const PERIODO = { desde: '2026-11-08T05:00:00.000Z', hasta: '2026-12-08T15:00:00.000Z' };

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const desbordes = [];
try {
  for (const [usuario, ruta, nombre] of [[ADMIN, '/panel/administrador/incidentes', 'administrador'], [OPERADOR, '/panel/operador/incidentes', 'operador']]) {
    for (const [ancho, viewport] of [['1440', { width: 1440, height: 900 }], ['1000', { width: 1000, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: ancho === '720-zoom200' ? 2 : 1 });
      await page.route('**/api/v1/**', (route) => {
        const r = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
        const seccion = (id, titulo) => ({ id, titulo, disponible: true });
        if (r === '/auth/institucional/sesion') return route.fulfill({ json: { usuario, expiresAt: '2026-12-09T00:00:00.000Z' } });
        if (r === '/administrador/panel') return route.fulfill({ json: { usuario, secciones: [seccion('inicio', 'Dashboard'), seccion('incidentes', 'Incidentes'), seccion('informes', 'Informes')] } });
        if (r === '/operador/panel') return route.fulfill({ json: { usuario, secciones: [seccion('inicio', 'Inicio'), seccion('incidentes', 'Incidentes')] } });
        if (r === '/panel/admin/incidentes') return route.fulfill({ json: { periodo: PERIODO, filtros: {}, elementos: ADMIN_FILAS, siguiente: null } });
        if (r === '/operador/incidentes') return route.fulfill({ json: { elementos: BANDEJA, siguiente: null } });
        if (r === '/admin/enrutamientos-pendientes') return route.fulfill({ json: { elementos: [], siguiente: null } });
        if (r === '/avisos/contador') return route.fulfill({ json: { noLeidos: 0 } });
        if (r.startsWith('/avisos')) return route.fulfill({ json: { datos: [] } });
        if (r === '/publico/territorio/distritos') return route.fulfill({ json: { distritos: [] } });
        if (r.endsWith('/categorias')) return route.fulfill({ json: { categorias: [], historial: [] } });
        if (r.endsWith('/sedes')) return route.fulfill({ json: { sedes: [] } });
        return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
      });
      await page.goto(`${destino}${ruta}`);
      await page.locator('.fila-tarjeta').first().waitFor();
      if (ancho === '720-zoom200') await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
      await page.waitForTimeout(300);
      const ancha = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (ancha > 1) desbordes.push(`${nombre}-${ancho}: ${ancha}px`);
      await page.screenshot({ path: resolve(SALIDA, `${nombre}-${ancho}.png`), fullPage: true });
      await page.close();
    }
  }
} finally {
  await browser.close();
}
console.log(desbordes.length ? `Desborde horizontal: ${desbordes.join(', ')}` : 'Sin desborde horizontal.');
