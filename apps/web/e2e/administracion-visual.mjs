// Verificación visual de Categorías, Reglas, Contactos y Cuentas (consolidacion-panel-admin, tarea 6.2)
// con API interceptada: no acredita la integración con el backend (la cubren las pruebas Jest contra PostgreSQL).
// Desde apps/web, con `npx vite preview --port 5174 --strictPort` en marcha:
//   WEB_VISUAL_URL=http://127.0.0.1:5174 node e2e/administracion-visual.mjs
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SALIDA = resolve(WEB, '../../docs/validacion/capturas-panel-admin');
const destino = process.env.WEB_VISUAL_URL ?? 'http://127.0.0.1:5174';
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
if (!chrome) throw new Error('Configura CHROME_PATH con un navegador Chromium.');
mkdirSync(SALIDA, { recursive: true });
const axe = readFileSync(resolve(WEB, 'node_modules/axe-core/axe.min.js'), 'utf8');

const ADMIN = { id: '5482bbd9-ef53-4049-a095-19a9d0144eeb', nombre: 'Ana Torres', correo: 'ana@ejemplo.test', rol: 'administrador' };
const SECCIONES = ['inicio:Inicio', 'instituciones-sedes:Instituciones y sedes', 'operadores:Operadores', 'coberturas:Coberturas', 'categorias:Categorías', 'reglas:Reglas', 'contactos:Contactos', 'cuentas:Cuentas', 'indicadores:Indicadores', 'historial:Historial'];
const NOMBRES = ['Accidente de tránsito', 'Acoso', 'Actividad sospechosa', 'Agresión', 'Asalto', 'Daños por sismo', 'Deslizamiento', 'Emergencia médica', 'Incendio', 'Inundación', 'Otra emergencia', 'Otro incidente de seguridad', 'Pelea', 'Robo', 'Vandalismo', 'Violencia'];
const IDS = ['accidente-transito', 'acoso', 'actividad-sospechosa', 'agresion', 'asalto', 'danos-sismo', 'deslizamiento', 'emergencia-medica', 'incendio', 'inundacion', 'otra-emergencia', 'otro-incidente-seguridad', 'pelea', 'robo', 'vandalismo', 'violencia'];
const CATEGORIAS = IDS.map((id, i) => ({ id, nombre: NOMBRES[i], orden: i + 1, activa: id !== 'vandalismo' }));
const HISTORIAL_CAT = [{ categoriaId: 'vandalismo', categoria: 'Vandalismo', activa: false, motivo: 'Se fusiona con otra categoría durante el piloto', actorNombre: 'Ana Torres', creadoEn: '2026-11-29T15:00:00.000Z' }];
const PRIORIDAD = { 'emergencia-medica': 'URGENTE', incendio: 'URGENTE', 'actividad-sospechosa': 'NORMAL', 'otra-emergencia': 'NORMAL', 'otro-incidente-seguridad': 'NORMAL', vandalismo: 'NORMAL' };
const PRINCIPAL = { 'danos-sismo': 'bomberos', deslizamiento: 'bomberos', incendio: 'bomberos', inundacion: 'bomberos', 'emergencia-medica': 'samu', 'otra-emergencia': 'serenazgo' };
const NOMBRE_INST = { pnp: 'PNP', bomberos: 'Bomberos', samu: 'SAMU', serenazgo: 'Serenazgo' };
const REGLAS = {
  matriz: {
    version: 'matriz-09-v1',
    reglas: IDS.map((id, i) => {
      const p = PRINCIPAL[id] ?? 'pnp';
      return {
        categoriaId: id, categoria: NOMBRES[i], principal: { id: p, nombre: NOMBRE_INST[p] },
        simultaneas: ['actividad-sospechosa', 'vandalismo'].includes(id) ? [{ id: 'serenazgo', nombre: 'Serenazgo' }] : [],
        samuSiHeridos: ['agresion', 'pelea', 'violencia'].includes(id), accidente: id === 'accidente-transito',
      };
    }),
  },
  prioridad: { version: 'prioridad-categoria-v1', tabla: IDS.map((id, i) => ({ categoriaId: id, categoria: NOMBRES[i], prioridad: PRIORIDAD[id] ?? 'ALTA' })) },
};
const ALERTAS = {
  vigente: { version: 'alertas-v1', radioM: 1000, antiguedadH: 24, vigenteDesde: '2026-11-28T00:00:00.000Z', motivo: 'Valor inicial del documento 11 §6', actorNombre: null },
  limites: { radioM: { min: 100, max: 10000 }, antiguedadH: { min: 1, max: 24 } },
  historial: [{ version: 'alertas-v1', radioM: 1000, antiguedadH: 24, vigenteDesde: '2026-11-28T00:00:00.000Z', motivo: 'Valor inicial del documento 11 §6', actorNombre: null }],
};
const DUPLICADOS = {
  vigente: { version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120, vigenteDesde: '2026-11-29T00:00:00.000Z', motivo: 'Decisión del responsable del 29/11/2026', actorNombre: null },
  limites: { distanciaM: { min: 100, max: 1000 }, ventanaMin: { min: 30, max: 360 } },
  historial: [{ version: 'dup-2026-11-29', mismaCategoria: true, distanciaM: 300, ventanaMin: 120, vigenteDesde: '2026-11-29T00:00:00.000Z', motivo: 'Decisión del responsable del 29/11/2026', actorNombre: null }],
};
const DISTRITOS = [
  { id: 'DIS-01', nombre: 'Ayacucho', ubigeo: null },
  { id: 'DIS-02', nombre: 'San Juan Bautista', ubigeo: null },
  { id: 'DIS-03', nombre: 'Carmen Alto', ubigeo: null },
  { id: 'DIS-04', nombre: 'Jesús Nazareno', ubigeo: null },
  { id: 'DIS-05', nombre: 'Andrés Avelino Cáceres Dorregaray', ubigeo: null },
];
const base = { fuente: 'Directorio oficial verificado por llamada', verificadoEn: '2026-11-28', activo: true, actualizadoEn: '2026-11-29T15:00:00.000Z' };
const CONTACTOS = {
  contactos: [
    { ...base, id: '71111111-1111-4111-8111-111111111111', institucion: 'pnp', nombre: 'Central PNP', numero: '105', distritoId: null, cobertura: 'Todo el piloto' },
    { ...base, id: '72222222-2222-4222-8222-222222222222', institucion: 'bomberos', nombre: 'Central de Bomberos', numero: '116', distritoId: null, cobertura: 'Todo el piloto' },
    { ...base, id: '73333333-3333-4333-8333-333333333333', institucion: 'serenazgo', nombre: 'Serenazgo de Andrés Avelino Cáceres Dorregaray', numero: '+51066312345', distritoId: 'DIS-05', cobertura: 'Andrés Avelino Cáceres Dorregaray', activo: false },
  ],
  historial: [{ contactoId: '71111111-1111-4111-8111-111111111111', contacto: 'Central PNP', accion: 'crear', actorNombre: 'Ana Torres', creadoEn: '2026-11-29T15:00:00.000Z' }],
};
const CUENTA = { id: '44444444-4444-4444-8444-444444444444', nombre: 'María Fernanda Huamán Quispe', correo: 'maria.fernanda.huaman.quispe@correo-de-prueba.pe', estado: 'activo', creadaEn: '2026-11-20T10:00:00.000Z', historial: [] };

let comprobaciones = 0;
const verificar = (ok, mensaje) => { comprobaciones++; if (!ok) throw new Error(mensaje); };
const sinDesborde = async (page, etiqueta) => {
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  verificar(desborde <= 0, `${etiqueta}: desborde horizontal de ${desborde}px`);
};
const sinInfracciones = async (page, etiqueta) => {
  await page.addScriptTag({ content: axe });
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => `${x.id} (${x.nodes.length})`));
  verificar(v.length === 0, `${etiqueta}: axe ${v.join(', ')}`);
};

const browser = await chromium.launch({ executablePath: chrome, headless: true });
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 720, height: 450 }]) {
    const page = await browser.newPage({ viewport });
    const mutaciones = [];
    await page.route('**/api/v1/**', (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const ruta = url.pathname.replace(/^\/api\/v1/, '');
      if (req.method() !== 'GET') mutaciones.push(`${req.method()} ${ruta}`);
      if (ruta === '/auth/institucional/sesion') return route.fulfill({ json: { usuario: ADMIN, expiresAt: '2026-12-01T00:00:00.000Z' } });
      if (ruta === '/administrador/panel') return route.fulfill({ json: { usuario: ADMIN, secciones: SECCIONES.map((s) => { const [id, titulo] = s.split(':'); return { id, titulo, disponible: true }; }) } });
      if (ruta === '/administrador/categorias') return route.fulfill({ json: { categorias: CATEGORIAS, historial: HISTORIAL_CAT } });
      if (ruta === '/administrador/reglas/alertas') return route.fulfill({ json: ALERTAS });
      if (ruta === '/administrador/reglas/duplicados') return route.fulfill({ json: DUPLICADOS });
      if (ruta === '/administrador/reglas/enrutamiento') return route.fulfill({ json: REGLAS });
      if (ruta === '/administrador/contactos') return route.fulfill({ json: CONTACTOS });
      if (ruta === '/publico/territorio/distritos') return route.fulfill({ json: { estado: 'pendiente', version: null, distritos: DISTRITOS } });
      if (ruta === '/administrador/cuentas') return route.fulfill({ json: { cuenta: CUENTA } });
      if (ruta === '/avisos/contador') return route.fulfill({ json: { noLeidos: 0 } });
      if (ruta.startsWith('/avisos')) return route.fulfill({ json: { datos: [] } });
      return route.fulfill({ status: 404, json: { error: { code: 'NOT_FOUND' } } });
    });
    const w = viewport.width;

    // Categorías: estados con texto, diálogo con Enter, Escape cierra sin enviar y el foco vuelve.
    await page.goto(`${destino}/panel/administrador/categorias`);
    await page.getByRole('list', { name: 'Categorías', exact: true }).waitFor();
    verificar((await page.getByText('Inactiva', { exact: true }).count()) === 1, `categorías ${w}px: falta el estado «Inactiva»`);
    await sinDesborde(page, `categorías ${w}px`);
    await sinInfracciones(page, `categorías ${w}px`);
    await page.screenshot({ path: resolve(SALIDA, `categorias-${w}.png`), fullPage: true });
    const boton = page.getByRole('button', { name: 'Desactivar Robo' });
    await boton.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('dialog').waitFor();
    await sinDesborde(page, `diálogo ${w}px`);
    await sinInfracciones(page, `diálogo ${w}px`);
    await page.screenshot({ path: resolve(SALIDA, `categorias-dialogo-${w}.png`) });
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    verificar(await boton.evaluate((b) => b === document.activeElement), `categorías ${w}px: el foco no volvió al botón`);
    verificar(mutaciones.length === 0, `categorías ${w}px: Escape envió ${mutaciones.join(', ')}`);

    // Reglas: matriz sin edición; antigüedad fuera de rango se indica y no se envía.
    await page.goto(`${destino}/panel/administrador/reglas`);
    await page.getByRole('list', { name: 'Reglas por categoría' }).waitFor();
    verificar((await page.getByRole('list', { name: 'Reglas por categoría' }).getByRole('button').count()) === 0, `reglas ${w}px: la matriz tiene botones`);
    const antiguedad = page.getByLabel(/^Antigüedad máxima \(h\)/);
    await antiguedad.fill('48');
    await page.getByRole('form', { name: 'Parámetros de alertas' }).getByRole('button', { name: 'Cambiar' }).click();
    await page.getByText(/de 1 a 24 h\./).first().waitFor();
    verificar(!(await page.getByRole('dialog').count()), `reglas ${w}px: se abrió el diálogo con un valor fuera de rango`);
    await sinDesborde(page, `reglas ${w}px`);
    await sinInfracciones(page, `reglas ${w}px`);
    await page.screenshot({ path: resolve(SALIDA, `reglas-${w}.png`), fullPage: true });

    // Contactos: grupos por cobertura, estado en texto, formulario sin motivo; nombres largos sin desbordar.
    await page.goto(`${destino}/panel/administrador/contactos`);
    await page.getByRole('list', { name: 'Contactos de Todo el piloto' }).waitFor();
    verificar(await page.getByRole('list', { name: 'Contactos de Andrés Avelino Cáceres Dorregaray' }).isVisible(), `contactos ${w}px: falta el grupo del distrito`);
    verificar((await page.getByText('Inactivo', { exact: true }).count()) === 1, `contactos ${w}px: falta el estado «Inactivo»`);
    verificar(!(await page.getByLabel(/^Motivo/).count()), `contactos ${w}px: se pide motivo`);
    await page.getByRole('button', { name: 'Editar Central PNP' }).click();
    await page.getByRole('button', { name: 'Guardar cambios' }).waitFor();
    await sinDesborde(page, `contactos ${w}px`);
    await sinInfracciones(page, `contactos ${w}px`);
    await page.screenshot({ path: resolve(SALIDA, `contactos-${w}.png`), fullPage: true });

    // Cuentas: búsqueda y ficha con nombre y correo largos, sin campos editables.
    await page.goto(`${destino}/panel/administrador/cuentas`);
    await page.getByLabel(/^Correo de la cuenta/).fill(CUENTA.correo);
    await page.getByRole('button', { name: 'Buscar' }).click();
    await page.getByText(CUENTA.nombre).waitFor();
    await sinDesborde(page, `cuentas ${w}px`);
    await sinInfracciones(page, `cuentas ${w}px`);
    await page.screenshot({ path: resolve(SALIDA, `cuentas-${w}.png`), fullPage: true });
    verificar(mutaciones.length === 0, `${w}px: se enviaron mutaciones inesperadas: ${mutaciones.join(', ')}`);
    await page.close();
  }
  console.log(`Panel del administrador: ${comprobaciones} comprobaciones superadas; capturas en ${SALIDA}`);
} finally {
  await browser.close();
}
