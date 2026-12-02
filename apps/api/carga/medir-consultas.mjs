// Medicion de las consultas criticas de lectura (criterio 5 de la rubrica: informe de BD y cache).
// 1) Latencia HTTP de cada endpoint: 3 solicitudes de calentamiento y N medidas (p50, p95, maximo).
// 2) Planes reales: con `auto_explain` activo en la copia (ver README), la API deja en el registro de PostgreSQL el plan
//    con tiempos y buffers de cada consulta que ejecuta, y el SQL con sus parametros. Aqui se guarda, por endpoint, el
//    fragmento del registro que produjo UNA solicitud (por posiciones de archivo, sin depender de zonas horarias).
// Requisitos: la API de carga en el puerto 3100 contra `ayni_safe_carga`, con las contrasenas de medicion ya fijadas.
// Uso (desde apps/api): node carga/medir-consultas.mjs <carpeta de salida> [<repeticiones=30>]
import { mkdirSync, readFileSync, statSync, writeFileSync, openSync, readSync, closeSync } from 'node:fs';
import { join } from 'node:path';

const [salida, repeticionesArg = '30'] = process.argv.slice(2);
if (!salida) {
  console.error('Uso: node carga/medir-consultas.mjs <carpeta de salida> [<repeticiones=30>]');
  process.exit(2);
}
const N = Number(repeticionesArg);
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3100';
const ORIGEN = 'http://localhost:5173';
const CLAVE = 'ClaveDePruebaCarga2026!!';
const REGISTRO_PG = '.pgdata/servidor.log';
mkdirSync(join(salida, 'planes'), { recursive: true });

async function sesion(correo) {
  const r = await fetch(`${BASE}/api/v1/auth/institucional/sesiones`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: ORIGEN },
    body: JSON.stringify({ correo, contrasena: CLAVE }),
  });
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesion como ${correo}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const operador = await sesion('operador.pnp.ayacucho@aynisafe.test');
const admin = await sesion('admin@aynisafe.local');

const pedir = async (ruta, cookie) => {
  const t0 = performance.now();
  const r = await fetch(`${BASE}${ruta}`, { headers: cookie ? { Cookie: cookie } : {} });
  const cuerpo = await r.text();
  return { ms: performance.now() - t0, status: r.status, bytes: Buffer.byteLength(cuerpo), cuerpo };
};

// Pagina profunda de la bandeja: se recorre el cursor FIFO hasta la pagina 40 (o hasta el final).
let cursorProfundo = null;
let paginas = 0;
{
  let cursor = null;
  for (; paginas < 40; paginas++) {
    const r = await pedir(`/api/v1/operador/incidentes${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, operador);
    const j = JSON.parse(r.cuerpo);
    if (!j.siguiente) break;
    cursor = j.siguiente;
  }
  cursorProfundo = cursor;
}

const casos = [
  { id: 'bandeja-primera-pagina', ruta: '/api/v1/operador/incidentes', cookie: operador },
  { id: 'bandeja-pagina-profunda', ruta: `/api/v1/operador/incidentes?cursor=${encodeURIComponent(cursorProfundo ?? '')}`, cookie: operador },
  { id: 'bandeja-sin-tomar', ruta: '/api/v1/operador/incidentes?responsable=sin_tomar', cookie: operador },
  { id: 'bandeja-mios', ruta: '/api/v1/operador/incidentes?responsable=mios', cookie: operador },
  { id: 'mapa-publico', ruta: '/api/v1/publico/mapa', cookie: null },
  { id: 'mapa-publico-categoria', ruta: '/api/v1/publico/mapa?categoria=robo', cookie: null },
  { id: 'mapa-operativo-7d', ruta: '/api/v1/operador/mapa?periodo=7d', cookie: operador },
  { id: 'avisos-lista', ruta: '/api/v1/avisos', cookie: operador },
  { id: 'avisos-no-leidos', ruta: '/api/v1/avisos?noLeidos=true&limite=20', cookie: operador },
  { id: 'avisos-contador', ruta: '/api/v1/avisos/contador', cookie: operador },
  { id: 'historial-operador', ruta: '/api/v1/panel/historial', cookie: operador },
  { id: 'historial-administrador', ruta: '/api/v1/panel/historial', cookie: admin },
  { id: 'resumen-operador', ruta: '/api/v1/panel/resumen', cookie: operador },
  { id: 'resumen-administrador', ruta: '/api/v1/panel/resumen', cookie: admin },
  { id: 'indicadores-operador', ruta: '/api/v1/panel/indicadores', cookie: operador },
  { id: 'indicadores-administrador', ruta: '/api/v1/panel/indicadores', cookie: admin },
];

const pct = (xs, p) => xs.slice().sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil((p / 100) * xs.length) - 1)];
const leerDesde = (desde, hasta) => {
  const fd = openSync(REGISTRO_PG, 'r');
  const buf = Buffer.alloc(hasta - desde);
  readSync(fd, buf, 0, hasta - desde, desde);
  closeSync(fd);
  return buf.toString('utf8');
};
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

const resultados = [];
const UMBRAL_LENTO_MS = 2000;
const REPETICIONES_LENTAS = 5;
for (const c of casos) {
  // Calentamiento adaptativo: si la primera solicitud pasa de 2 s, el endpoint es lento y se miden menos repeticiones
  // (se declara en el resultado) para que el ensayo no dure horas.
  const primera = await pedir(c.ruta, c.cookie);
  const lento = primera.ms > UMBRAL_LENTO_MS;
  if (!lento) for (let i = 0; i < 2; i++) await pedir(c.ruta, c.cookie);
  const reps = lento ? Math.min(N, REPETICIONES_LENTAS) : N;
  const tiempos = [];
  let ultimo = primera;
  for (let i = 0; i < reps; i++) {
    ultimo = await pedir(c.ruta, c.cookie);
    tiempos.push(ultimo.ms);
  }
  // Una solicitud aislada para capturar los planes reales en el registro de PostgreSQL.
  await dormir(800);
  const antes = statSync(REGISTRO_PG).size;
  const aislada = await pedir(c.ruta, c.cookie);
  await dormir(800);
  const despues = statSync(REGISTRO_PG).size;
  writeFileSync(join(salida, 'planes', `${c.id}.log`), leerDesde(antes, despues));
  resultados.push({
    id: c.id,
    ruta: c.ruta.replace(/cursor=[^&]+/, 'cursor=<pagina 40>'),
    estado: ultimo.status,
    bytes: ultimo.bytes,
    repeticiones: reps,
    lento,
    p50: pct(tiempos, 50),
    p95: pct(tiempos, 95),
    max: Math.max(...tiempos),
    solicitudAislada: aislada.ms,
  });
  console.log(`${c.id.padEnd(28)} ${String(ultimo.status).padEnd(4)} p50 ${pct(tiempos, 50).toFixed(1).padStart(7)} ms  p95 ${pct(tiempos, 95).toFixed(1).padStart(7)} ms  max ${Math.max(...tiempos).toFixed(1).padStart(7)} ms  ${ultimo.bytes} B  n=${reps}${lento ? ' (lento)' : ''}`);
}
writeFileSync(join(salida, 'latencias-http.json'), JSON.stringify({ fecha: new Date().toISOString(), base: BASE, paginasRecorridasParaElCursorProfundo: paginas, resultados }, null, 2));
console.log(`\nGuardado en ${salida}`);
