// E2E contra el entorno desplegado (openspec/changes/despliegue-aws, tarea 11.1; design.md D14).
// Recorre la web real (CloudFront → WAF → ALB → API → RDS/Valkey) sin interceptar la API:
//   portada y páginas legales, acceso del administrador (inicio, incidentes, indicadores, cierre de sesión),
//   acceso del operador (bandeja, detalle de un incidente sembrado, mapa operativo, cierre de sesión).
// Solo lecturas y ciclos de sesión: no crea, cambia ni borra datos.
//
// Credenciales de las cuentas de verificación por variables de entorno (nunca se imprimen):
//   E2E_URL=https://<dominio> E2E_ADMIN_CORREO=... E2E_ADMIN_CLAVE=... \
//   E2E_OPERADOR_CORREO=... E2E_OPERADOR_CLAVE=... node e2e/servidor.mjs
// Salida: capturas e informe en docs/validacion/servidor/e2e/.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/servidor/e2e');
const URL_BASE = (process.env.E2E_URL ?? '').replace(/\/$/, '');
const CUENTAS = {
  administrador: { correo: process.env.E2E_ADMIN_CORREO, clave: process.env.E2E_ADMIN_CLAVE },
  operador: { correo: process.env.E2E_OPERADOR_CORREO, clave: process.env.E2E_OPERADOR_CLAVE },
};
const CHROME = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);

if (!URL_BASE.startsWith('https://')) throw new Error('E2E_URL debe ser https://<dominio>.');
for (const [rol, c] of Object.entries(CUENTAS)) if (!c.correo || !c.clave) throw new Error(`Faltan las credenciales de ${rol} (E2E_*_CORREO y E2E_*_CLAVE).`);
if (!CHROME) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });

const ejecucion = new Date().toISOString();
const resultados = [];
const comprobar = (nombre, condicion, detalle = '') => {
  resultados.push({ nombre, ok: Boolean(condicion), detalle: condicion ? '' : String(detalle) });
  console.log(`${condicion ? 'OK   ' : 'FALLA'} ${nombre}${!condicion && detalle ? ` -> ${detalle}` : ''}`);
};
// Un paso que falla no detiene el resto: se registra y se sigue con el siguiente.
const paso = async (nombre, fn) => {
  try {
    await fn();
  } catch (e) {
    comprobar(nombre, false, e instanceof Error ? e.message.split('\n')[0] : 'error');
  }
};

const navegador = await chromium.launch({ executablePath: CHROME, headless: true });
const contexto = await navegador.newContext({ viewport: { width: 1366, height: 860 }, locale: 'es-PE' });
const errores5xx = [];
const ajenas = [];
contexto.on('response', (r) => {
  if (r.url().startsWith(`${URL_BASE}/api/`) && r.status() >= 500) errores5xx.push(`${r.status()} ${new URL(r.url()).pathname}`);
});
contexto.on('request', (r) => {
  const u = r.url();
  if (u.startsWith('http') && !u.startsWith(URL_BASE) && !u.startsWith('https://tile.openstreetmap.org')) ajenas.push(new URL(u).origin);
});
const pagina = await contexto.newPage();
const captura = (nombre) => pagina.screenshot({ path: resolve(SALIDA, `${nombre}.png`), fullPage: true });

async function ingresar(rol) {
  await pagina.goto(`${URL_BASE}/acceso`);
  await pagina.getByLabel('Correo').fill(CUENTAS[rol].correo);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(CUENTAS[rol].clave);
  await pagina.getByRole('button', { name: 'Ingresar' }).click();
  await pagina.waitForURL('**/panel/**', { timeout: 20000 });
  await pagina.getByRole('heading', { level: 1, name: rol === 'administrador' ? 'Panel del administrador' : 'Centro de operaciones' }).waitFor({ timeout: 20000 });
}

async function salir(rol) {
  await pagina.getByRole('button', { name: /^Cuenta de / }).click();
  await pagina.getByRole('button', { name: 'Cerrar sesión' }).click();
  await pagina.waitForURL((u) => !u.pathname.startsWith('/panel'), { timeout: 20000 });
  const r = await pagina.request.get(`${URL_BASE}/api/v1/auth/institucional/sesion`);
  comprobar(`${rol}: tras cerrar sesión la API ya no reconoce la cookie (401)`, r.status() === 401, `HTTP ${r.status()}`);
  await pagina.goBack();
  await pagina.waitForTimeout(800);
  const texto = (await pagina.locator('body').textContent()) ?? '';
  comprobar(`${rol}: «Atrás» tras cerrar sesión no muestra contenido privado`, !texto.includes('Panel del'), 'el panel sigue visible');
}

try {
  // 1. Portada y páginas legales por ruta directa (respaldo SPA de CloudFront).
  await paso('portada', async () => {
    const r = await pagina.goto(`${URL_BASE}/`);
    await pagina.locator('#titulo-portada').waitFor();
    comprobar('portada: 200 con presentación, contacto y enlace al panel', r?.status() === 200 && (await pagina.locator('#titulo-contacto').count()) === 1 && (await pagina.locator('a[href="/acceso"]').count()) > 0);
    await captura('01-portada');
  });
  for (const ruta of ['/terminos', '/privacidad', '/acceso']) {
    await paso(`ruta directa ${ruta}`, async () => {
      const r = await pagina.goto(`${URL_BASE}${ruta}`);
      await pagina.locator('h1').first().waitFor();
      comprobar(`ruta directa ${ruta}: 200 y contenido de la SPA`, r?.status() === 200);
    });
  }

  // 2. Administrador.
  await paso('administrador: acceso', async () => {
    await ingresar('administrador');
    comprobar('administrador: llega a su panel', pagina.url().endsWith('/panel/administrador'));
    await pagina.waitForLoadState('networkidle');
    await captura('02-admin-inicio');
  });
  await paso('administrador: incidentes', async () => {
    await pagina.goto(`${URL_BASE}/panel/administrador/incidentes`);
    await pagina.getByRole('heading', { name: 'Incidentes registrados' }).waitFor();
    await pagina.waitForLoadState('networkidle');
    const filas = await pagina.locator('.fila-tarjeta__titulo').count();
    comprobar('administrador: la lista de incidentes muestra los datos sembrados', filas > 0, `${filas} filas`);
    resultados.push({ nombre: 'incidentes visibles para el administrador (primera página)', ok: true, detalle: String(filas) });
    await captura('03-admin-incidentes');
  });
  await paso('administrador: indicadores', async () => {
    await pagina.goto(`${URL_BASE}/panel/administrador`);
    await pagina.getByRole('heading', { name: 'Análisis de incidentes' }).waitFor({ timeout: 20000 });
    await pagina.waitForLoadState('networkidle');
    comprobar('administrador: análisis de incidentes (indicadores) cargado', await pagina.getByRole('heading', { name: 'Por categoría' }).isVisible());
    await captura('04-admin-indicadores');
  });
  await paso('administrador: cierre de sesión', () => salir('administrador'));

  // 3. Operador.
  await paso('operador: acceso y bandeja', async () => {
    await ingresar('operador');
    await pagina.goto(`${URL_BASE}/panel/operador/incidentes`);
    await pagina.locator('#titulo-bandeja').waitFor();
    await pagina.waitForLoadState('networkidle');
    const filas = await pagina.locator('.incident-list-link').count();
    comprobar('operador: la bandeja de su sede tiene incidentes', filas > 0, `${filas} filas`);
    await captura('05-operador-bandeja');
  });
  await paso('operador: detalle', async () => {
    await pagina.locator('.incident-list-link').first().click();
    await pagina.waitForURL(/\/panel\/operador\/incidentes\/[0-9a-f-]{36}$/, { timeout: 20000 });
    // El detalle se carga después de la bandeja («Cargando el incidente…»): se espera a su referencia.
    const referencia = pagina.getByText(/INC-[0-9A-Z]{5}-[0-9A-Z]{5}/).first();
    const visible = await referencia.waitFor({ timeout: 20000 }).then(() => true, () => false);
    await pagina.waitForLoadState('networkidle');
    comprobar('operador: el detalle de un incidente sembrado muestra su referencia', visible, 'sin referencia INC- visible tras 20 s');
    await pagina.waitForLoadState('networkidle');
    await captura('06-operador-detalle');
  });
  await paso('operador: mapa operativo', async () => {
    await pagina.goto(`${URL_BASE}/panel/operador/mapa`);
    await pagina.locator('#titulo-mapa').waitFor({ timeout: 20000 });
    await pagina.waitForLoadState('networkidle');
    comprobar('operador: mapa operativo con su lista del período', await pagina.locator('#titulo-lista-mapa').isVisible());
    await captura('07-operador-mapa');
  });
  await paso('operador: cierre de sesión', () => salir('operador'));

  comprobar('ninguna respuesta 5xx de la API durante el recorrido', errores5xx.length === 0, errores5xx.slice(0, 5).join(', '));
  comprobar('sin solicitudes a otros orígenes (salvo teselas OSM)', ajenas.length === 0, [...new Set(ajenas)].join(', '));
} finally {
  await navegador.close();
}

const fallidas = resultados.filter((r) => !r.ok);
const informe = [
  `# E2E en el servidor — ${ejecucion}`,
  '',
  `Destino: ${URL_BASE} · Navegador: ${CHROME.includes('chrome') ? 'Chrome' : 'Edge'} (sin interceptar la API) · Resultado: **${fallidas.length === 0 ? 'en verde' : `${fallidas.length} fallas`}**`,
  '',
  '| Comprobación | Resultado |',
  '|---|---|',
  ...resultados.map((r) => `| ${r.nombre} | ${r.ok ? (r.detalle ? r.detalle : 'OK') : `FALLA: ${r.detalle}`} |`),
  '',
  'Capturas en esta misma carpeta (01 a 07). El recorrido solo lee datos e inicia y cierra sesiones.',
  '',
].join('\n');
writeFileSync(resolve(SALIDA, `informe-${ejecucion.replace(/[:.]/g, '-')}.md`), informe);
console.log(`\n${fallidas.length === 0 ? 'E2E en verde' : `${fallidas.length} comprobaciones fallaron`}. Informe en docs/validacion/servidor/e2e/.`);
process.exit(fallidas.length === 0 ? 0 : 1);
