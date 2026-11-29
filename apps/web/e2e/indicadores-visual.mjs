// Verificación visual de la sección Indicadores (consolidacion-indicadores, tarea 3.4) con API interceptada:
// no acredita la integración con el backend (eso lo cubren las pruebas Jest contra PostgreSQL).
// Desde apps/web, con `npx vite preview --port 5174 --strictPort` en marcha:
//   WEB_VISUAL_URL=http://127.0.0.1:5174 node e2e/indicadores-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-indicadores');
const destino = process.env.WEB_VISUAL_URL ?? 'http://127.0.0.1:5174';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });
const axe = readFileSync(resolve(WEB, 'node_modules/axe-core/axe.min.js'), 'utf8');

const USUARIOS = {
  operador: { id: '0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8', nombre: 'Luis Quispe', correo: 'luis@ejemplo.test', rol: 'operador' },
  administrador: { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador' },
};
const SECCIONES = {
  operador: ['inicio:Inicio', 'incidentes:Incidentes', 'mapa:Mapa', 'indicadores:Indicadores', 'historial:Historial'],
  administrador: ['inicio:Inicio', 'instituciones-sedes:Instituciones y sedes', 'operadores:Operadores', 'coberturas:Coberturas', 'categorias:Categorías', 'reglas:Reglas', 'contenido-contactos:Contenido y contactos', 'indicadores:Indicadores', 'historial:Historial'],
};
const PENDIENTES = new Set(['categorias', 'reglas', 'contenido-contactos']);
const DATOS = (rol, dias) => ({
  rol,
  ambito: rol === 'operador' ? 'sede' : 'area',
  periodo: { dias, desde: new Date(Date.now() - dias * 864e5).toISOString(), hasta: new Date().toISOString() },
  total: { valor: dias * 3 },
  cerrados: { ATENDIDO: { valor: dias }, DESCARTADO: { oculto: true } },
  minutosHastaAsignacion: dias === 7 ? null : 18.4,
  porDistrito: [
    { id: 'DIS-01', nombre: 'Ayacucho', valor: dias * 2 },
    { id: 'DIS-04', nombre: 'Andrés Avelino Cáceres Dorregaray', valor: dias - 4 },
    { id: 'DIS-02', nombre: 'Carmen Alto', oculto: true },
    { id: 'sin-distrito', nombre: 'Sin distrito resuelto', oculto: true },
  ],
  porCategoria: [{ id: 'robo', nombre: 'Robo', valor: dias * 2 }, { id: 'accidente', nombre: 'Accidente de tránsito', oculto: true }, { id: 'incendio', nombre: 'Incendio', oculto: true }],
  porDiaSemana: [{ id: '1', nombre: 'Lunes', valor: dias }, { id: '6', nombre: 'Sábado', valor: dias * 2 }],
  porFranja: [{ id: '1', nombre: '06:00–12:00', valor: dias }, { id: '3', nombre: '18:00–24:00', valor: dias * 2 }],
});

let comprobaciones = 0;
const verificar = (ok, mensaje) => { comprobaciones++; if (!ok) throw new Error(mensaje); };
const browser = await chromium.launch({ executablePath: chrome, headless: true });
try {
  for (const rol of ['operador', 'administrador']) {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 720, height: 450 }]) {
      const page = await browser.newPage({ viewport });
      const consultas = [];
      await page.route('**/api/v1/**', (route) => {
        const url = new URL(route.request().url());
        const ruta = url.pathname.replace(/^\/api\/v1/, '');
        if (ruta === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: USUARIOS[rol], expiresAt: '2026-12-01T00:00:00.000Z' } });
        if (ruta === `/${rol}/panel`) {
          return route.fulfill({ json: { usuario: USUARIOS[rol], secciones: SECCIONES[rol].map((s) => { const [id, titulo] = s.split(':'); return { id, titulo, disponible: !PENDIENTES.has(id) }; }) } });
        }
        if (ruta === '/panel/indicadores') {
          consultas.push(url.search);
          return route.fulfill({ json: DATOS(rol, Number(url.searchParams.get('periodo'))) });
        }
        if (ruta === '/avisos/contador') return route.fulfill({ json: { noLeidos: 0 } });
        if (ruta.startsWith('/avisos')) return route.fulfill({ json: { datos: [] } });
        return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
      });
      await page.goto(`${destino}/panel/${rol}/indicadores`);
      await page.getByRole('region', { name: 'Por distrito' }).waitFor();
      verificar((await page.getByText('Menos de 5').count()) >= 4, `${rol}: faltan celdas «Menos de 5»`);
      verificar(await page.getByText(rol === 'operador' ? /participa tu sede/ : /toda el área piloto/).isVisible(), `${rol}: ámbito no declarado`);
      const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      verificar(desborde <= 0, `${rol} ${viewport.width}px: desborde horizontal de ${desborde}px`);
      // Periodo con teclado: foco en el selector y cambio a 7 días.
      const selector = page.getByRole('combobox', { name: 'Periodo' });
      await selector.focus();
      await selector.selectOption('7');
      await page.getByText('Sin datos suficientes').waitFor();
      verificar(consultas.at(-1) === '?periodo=7', `${rol}: no consultó periodo=7`);
      const foco = await page.evaluate(() => { const e = document.activeElement; return e ? getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e).boxShadow !== 'none' : false; });
      verificar(foco, `${rol}: foco no visible en el selector`);
      await page.addScriptTag({ content: axe });
      const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
      verificar(v.length === 0, `${rol} ${viewport.width}px: axe ${v.join(', ')}`);
      await page.selectOption('select', '30');
      await page.getByText(/^18[,.]4 min$/).waitFor();
      await page.screenshot({ path: resolve(SALIDA, `${rol}-${viewport.width}.png`), fullPage: true });
      await page.close();
    }
  }
  console.log(`Indicadores: ${comprobaciones} comprobaciones superadas; capturas en ${SALIDA}`);
} finally {
  await browser.close();
}
