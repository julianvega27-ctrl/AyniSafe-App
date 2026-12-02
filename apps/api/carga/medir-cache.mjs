// Medicion de la cache de servidor del resumen y los indicadores (cambio `cache-resumen-indice`, tarea 4.1).
// Por endpoint: la PRIMERA solicitud tras arrancar la API (sin entrada en la cache: calcula contra la base) y luego N
// solicitudes seguidas (con entrada vigente). Tambien verifica que `calculadoEn` no cambia dentro de la vigencia.
// Requisitos: la API de carga (ver iniciar-api.sh) en el puerto 3100 contra `ayni_safe_carga`, con las contrasenas de
// medicion ya fijadas (preparar-medicion-bd.mjs). Reiniciar la API antes de cada medicion para vaciar la cache.
// Uso (desde apps/api): node carga/medir-cache.mjs <archivo.json> <etiqueta> [<repeticiones=30>]
import { writeFileSync } from 'node:fs';

const [salida, etiqueta, repeticionesArg = '30'] = process.argv.slice(2);
if (!salida || !etiqueta) {
  console.error('Uso: node carga/medir-cache.mjs <archivo.json> <etiqueta> [<repeticiones=30>]');
  process.exit(2);
}
const N = Number(repeticionesArg);
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3100';
const ORIGEN = 'http://localhost:5173';
const CLAVE = 'ClaveDePruebaCarga2026!!';

async function sesion(correo) {
  const r = await fetch(`${BASE}/api/v1/auth/institucional/sesiones`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGEN },
    body: JSON.stringify({ correo, contrasena: CLAVE }),
  });
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesion como ${correo}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}

const pedir = async (ruta, cookie) => {
  const t0 = performance.now();
  const r = await fetch(`${BASE}${ruta}`, { headers: { Cookie: cookie } });
  const cuerpo = await r.text();
  const ms = performance.now() - t0;
  let calculadoEn = null;
  try {
    calculadoEn = JSON.parse(cuerpo).calculadoEn ?? null;
  } catch {
    /* cuerpo no JSON */
  }
  return { ms, status: r.status, calculadoEn };
};

const pct = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil((p / 100) * xs.length) - 1)];
const r1 = (x) => Math.round(x * 10) / 10;

const operador = await sesion('operador.pnp.ayacucho@aynisafe.test');
const admin = await sesion('admin@aynisafe.local');
const casos = [
  { id: 'resumen-administrador', ruta: '/api/v1/panel/resumen', cookie: admin },
  { id: 'indicadores-administrador', ruta: '/api/v1/panel/indicadores', cookie: admin },
  { id: 'indicadores-operador', ruta: '/api/v1/panel/indicadores', cookie: operador },
  { id: 'resumen-operador (no se guarda)', ruta: '/api/v1/panel/resumen', cookie: operador },
];

const resultados = [];
for (const c of casos) {
  const primera = await pedir(c.ruta, c.cookie);
  const siguientes = [];
  for (let i = 0; i < N; i++) siguientes.push(await pedir(c.ruta, c.cookie));
  const ms = siguientes.map((x) => x.ms);
  resultados.push({
    id: c.id,
    primera_ms: r1(primera.ms),
    primera_status: primera.status,
    repeticiones: N,
    siguientes_status: [...new Set(siguientes.map((x) => x.status))],
    siguientes_p50_ms: r1(pct(ms, 50)),
    siguientes_p95_ms: r1(pct(ms, 95)),
    siguientes_max_ms: r1(Math.max(...ms)),
    mismo_calculadoEn_en_todas: new Set([primera.calculadoEn, ...siguientes.map((x) => x.calculadoEn)]).size === 1,
  });
  console.log(JSON.stringify(resultados.at(-1)));
}
writeFileSync(salida, JSON.stringify({ etiqueta, fecha: new Date().toISOString(), base: BASE, resultados }, null, 2));
