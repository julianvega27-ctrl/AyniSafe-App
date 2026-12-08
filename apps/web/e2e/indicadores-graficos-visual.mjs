// Captura del Dashboard del administrador (resumen e indicadores, 07/12/2026) (panel-admin-reportes-periodo, tarea 7.6) con la API interceptada:
// no acredita la integracion con el backend. Con la web en marcha (`npm run dev` o `vite preview`):
//   WEB_VISUAL_URL=http://localhost:5173 node e2e/indicadores-graficos-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-indicadores-graficos');
const destino = process.env.WEB_VISUAL_URL ?? 'http://localhost:5173';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador', correoVerificado: true };
const SECCIONES = ['inicio:Dashboard', 'incidentes:Incidentes', 'informes:Informes', 'historial:Historial'];
const RESUMEN = {
  rol: 'administrador', periodo: { desde: '2026-11-30T15:00:00.000Z', hasta: '2026-12-07T15:00:00.000Z' }, calculadoEn: '2026-12-07T15:00:00.000Z',
  designacionesPendientes: 0, reasignacionesPendientes: 0, sedesOperativas: 14, operadoresActivos: 14,
  porEstado: { REGISTRADO: 7, EN_REVISION: 6, EN_ATENCION: 3 }, cerrados7d: { ATENDIDO: 1, DESCARTADO: 0 }, minutosHastaAsignacion: null,
};
const dias = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, 8 + i)).toISOString().slice(0, 10));
const DATOS = {
  rol: 'administrador',
  ambito: 'area',
  periodo: { dias: 30, desde: '2026-11-08T05:00:00.000Z', hasta: '2026-12-07T15:00:00.000Z' },
  calculadoEn: '2026-12-07T15:00:00.000Z',
  limitadoAConservados: true,
  filtros: {},
  total: { valor: 49 },
  cerrados: { ATENDIDO: { valor: 24 }, DESCARTADO: { valor: 6 } },
  minutosHastaAsignacion: 18.4,
  minutosHastaCierre: { promedio: 3000, mediana: 1500 },
  abiertosMas90: { valor: 0 },
  duplicados: { valor: 2 },
  prioridadCorregida: { valor: 3 },
  enRevision: { valor: 6 },
  comparacion: {
    periodoAnterior: { desde: '2026-10-09T05:00:00.000Z', hasta: '2026-11-08T04:59:59.999Z' },
    total: { anterior: 44, porcentaje: 11 },
    atendidos: { anterior: 16, porcentaje: 50 },
    enRevision: { anterior: 7, porcentaje: -14 },
  },
  porDistrito: [
    { id: 'DIS-01', nombre: 'Ayacucho', valor: 30 },
    { id: 'DIS-04', nombre: 'Andrés Avelino Cáceres Dorregaray', valor: 12 },
    { id: 'DIS-02', nombre: 'Carmen Alto', valor: 7 },
  ],
  porCategoria: [
    { id: 'robo', nombre: 'Robo', valor: 25 },
    { id: 'accidente', nombre: 'Accidente de tránsito', valor: 14 },
    { id: 'incendio', nombre: 'Incendio', valor: 10 },
  ],
  porDiaSemana: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'].map((n, i) => ({ id: String(i + 1), nombre: n, valor: [5, 6, 8, 4, 9, 12, 5][i] })),
  porFranja: [
    { id: '0', nombre: '00:00–06:00', valor: 4 },
    { id: '1', nombre: '06:00–12:00', valor: 13 },
    { id: '2', nombre: '12:00–18:00', valor: 17 },
    { id: '3', nombre: '18:00–24:00', valor: 15 },
  ],
  porPrioridad: [
    { id: 'NORMAL', nombre: 'NORMAL', valor: 24 },
    { id: 'ALTA', nombre: 'ALTA', valor: 12 },
    { id: 'URGENTE', nombre: 'URGENTE', valor: 8 },
    { id: 'SIN_EVALUAR', nombre: 'SIN_EVALUAR', valor: 5 },
  ],
  serie: { unidad: 'dia', grupos: dias.map((d, i) => ({ id: d, nombre: `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`, valor: [1, 3, 0, 2, 4, 1, 2][i % 7] })) },
  porInstitucion: [{ id: 'pnp', nombre: 'pnp', valor: 30 }, { id: 'serenazgo', nombre: 'serenazgo', valor: 19 }],
  porSede: [{ id: 's1', nombre: 'Comisaría Huamanga', valor: 30 }, { id: 's2', nombre: 'Serenazgo Central', valor: 19 }],
};

const browser = await chromium.launch({ executablePath: chrome, headless: true });
const resultados = [];
try {
  for (const [nombre, viewport] of [['1440', { width: 1440, height: 900 }], ['390', { width: 390, height: 844 }], ['720-zoom200', { width: 720, height: 450 }]]) {
    const page = await browser.newPage({ viewport });
    const errores = [];
    page.on('pageerror', (e) => errores.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    await page.route('**/api/v1/**', (route) => {
      const ruta = new URL(route.request().url()).pathname.replace(/^\/api\/v1/, '');
      if (ruta === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-08T00:00:00.000Z' } });
      if (ruta === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: SECCIONES.map((s) => ({ id: s.split(':')[0], titulo: s.split(':')[1], disponible: true })) } });
      if (ruta === '/panel/indicadores') return route.fulfill({ json: DATOS });
      if (ruta === '/panel/resumen') return route.fulfill({ json: RESUMEN });
      if (ruta === '/avisos/contador') return route.fulfill({ json: { noLeidos: 0 } });
      if (ruta.startsWith('/avisos')) return route.fulfill({ json: { datos: [] } });
      if (ruta === '/publico/territorio/distritos') return route.fulfill({ json: { distritos: [] } });
      if (ruta.endsWith('/categorias')) return route.fulfill({ json: { categorias: [], historial: [] } });
      if (ruta.endsWith('/sedes')) return route.fulfill({ json: { sedes: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    await page.goto(`${destino}/panel/administrador`);
    await page.getByRole('region', { name: 'Por prioridad' }).waitFor({ timeout: 15000 });
    const medidas = await page.evaluate(() => {
      const barras = [...document.querySelectorAll('.grafico__barra')].map((b) => {
        const r = b.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), fondo: getComputedStyle(b).backgroundColor };
      });
      const area = document.querySelector('.grafico-serie__area')?.getBoundingClientRect();
      return {
        barras: barras.length,
        barrasVisibles: barras.filter((b) => b.w > 1 && b.h > 1).length,
        ejemplo: barras.slice(0, 4),
        serie: area ? { w: Math.round(area.width), h: Math.round(area.height) } : null,
        puntos: document.querySelectorAll('.grafico-serie__punto').length,
        desborde: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    await page.screenshot({ path: resolve(SALIDA, `administrador-${nombre}.png`), fullPage: true });
    resultados.push({ nombre, ...medidas, errores });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(resultados, null, 1));
