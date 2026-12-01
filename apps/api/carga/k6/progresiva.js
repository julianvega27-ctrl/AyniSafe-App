// Ensayo de carga progresiva (EQ-01 perfil academico, EQ-02; criterio 8 de la rubrica del Sprint 2).
// Etapas por defecto: 10, 50, 100, 200, 500 y 1.000 VU, cada una con rampa y meseta, y una recuperacion final.
// La latencia de cada etapa se mide SOLO en su meseta (la rampa va con la etiqueta «rampa»).
//
// Mezcla de operaciones por iteracion (documentada para EQ-01):
//   70 % consulta del mapa publico  GET  /api/v1/publico/mapa   (con y sin filtro de categoria)
//   10 % contenido publico          GET  /api/v1/publico/contenido
//   20 % registro de incidente      POST /api/v1/incidentes      (invitado, con Idempotency-Key)
// Cada VU espera entre 1 y 2 s entre iteraciones. Un VU no equivale a una persona ni a solicitudes por segundo.
//
// Uso (desde la raiz del repositorio; ver apps/api/carga/README.md):
//   k6 run -e BASE_URL=http://127.0.0.1:3100 apps/api/carga/k6/progresiva.js
import http from 'k6/http';
import exec from 'k6/execution';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:3100';
const ETAPAS = (__ENV.ETAPAS || '10,50,100,200,500,1000').split(',').map((x) => Number(x.trim()));
const RAMPA = Number(__ENV.RAMPA_S || 30);
const MESETA = Number(__ENV.MESETA_S || 60);
const RECUPERACION = Number(__ENV.RECUPERACION_S || 60);
const SALIDA = __ENV.SALIDA || 'docs/validacion/carga/progresiva';
const EJECUCION = __ENV.EJECUCION || String(Date.now());
const P95_MS = 3000; // EQ-01 (propuesta): 95 % de las respuestas por debajo de 3 s
const ERROR_MAX = 0.01; // EQ-01 y EQ-02: menos del 1 % de errores tecnicos

const registros = new Counter('registros_confirmados');
const registrosFallidos = new Counter('registros_fallidos');
const vusActivos = new Trend('vus_activos');

// Un solo escenario escalonado: los VU no se reinician entre etapas. La etiqueta de cada solicitud se
// calcula por tiempo transcurrido: [rampa | meseta] por etapa y, al final, la recuperacion.
const stages = [];
for (const n of ETAPAS) {
  stages.push({ duration: `${RAMPA}s`, target: n });
  stages.push({ duration: `${MESETA}s`, target: n });
}
const recup = Math.min(10, ETAPAS[0]);
stages.push({ duration: `${RECUPERACION}s`, target: recup });

function etapaActual() {
  const t = (Date.now() - exec.scenario.startTime) / 1000;
  let acumulado = 0;
  for (const n of ETAPAS) {
    if (t < acumulado + RAMPA) return 'rampa';
    acumulado += RAMPA;
    if (t < acumulado + MESETA) return String(n);
    acumulado += MESETA;
  }
  return 'recuperacion';
}

const thresholds = {
  // Parada de seguridad: si mas de la mitad de las solicitudes fallan, se detiene el ensayo y se conserva lo medido.
  http_req_failed: [{ threshold: 'rate<0.5', abortOnFail: true, delayAbortEval: '30s' }],
};
for (const n of [...ETAPAS.map(String), 'recuperacion']) {
  thresholds[`http_req_duration{etapa:${n}}`] = [`p(95)<${P95_MS}`];
  thresholds[`http_req_failed{etapa:${n}}`] = [`rate<${ERROR_MAX}`];
  thresholds[`http_req_duration{etapa:${n},operacion:registro}`] = ['max>=0'];
  thresholds[`http_req_duration{etapa:${n},operacion:mapa}`] = ['max>=0'];
  thresholds[`http_req_duration{etapa:${n},operacion:contenido}`] = ['max>=0'];
  thresholds[`vus_activos{etapa:${n}}`] = ['max>=0'];
  thresholds[`http_reqs{etapa:${n}}`] = ['count>=0'];
}

export const options = {
  scenarios: {
    progresiva: { executor: 'ramping-vus', startVUs: 0, stages, gracefulRampDown: '10s', gracefulStop: '15s' },
  },
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  discardResponseBodies: true,
};

const CATEGORIAS = ['robo', 'asalto', 'vandalismo', 'agresion'];
const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
const azar = (a, b) => a + Math.random() * (b - a);
// IP publica simulada por solicitud: cada invitado es un cliente distinto (ver iniciar-api.sh).
const ip = () => `${Math.floor(azar(11, 223))}.${Math.floor(azar(0, 255))}.${Math.floor(azar(0, 255))}.${Math.floor(azar(1, 254))}`;

function consultarMapa(etapa) {
  const filtro = Math.random() < 0.4 ? '' : `?categoria=${CATEGORIAS[Math.floor(Math.random() * CATEGORIAS.length)]}`;
  const r = http.get(`${BASE}/api/v1/publico/mapa${filtro}`, { tags: { etapa, operacion: 'mapa' } });
  check(r, { 'mapa 200': (x) => x.status === 200 });
}

function consultarContenido(etapa) {
  const r = http.get(`${BASE}/api/v1/publico/contenido`, { tags: { etapa, operacion: 'contenido' } });
  check(r, { 'contenido 200': (x) => x.status === 200 });
}

function registrarIncidente(etapa) {
  const cuerpo = {
    categoriaId: CATEGORIAS[Math.floor(Math.random() * CATEGORIAS.length)],
    descripcion: `Prueba de carga k6 ${EJECUCION} sintetica, sin datos reales (VU ${exec.vu.idInTest}).`,
    ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60000).toISOString() },
    // Centro de la ciudad de Ayacucho, con una dispersion pequena.
    punto: { latitud: -13.1588 + azar(-0.01, 0.01), longitud: -74.2239 + azar(-0.01, 0.01), origen: 'manual' },
    telefonoContacto: `9${String(Math.floor(azar(10000000, 99999999)))}`,
  };
  const r = http.post(`${BASE}/api/v1/incidentes`, JSON.stringify(cuerpo), {
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': uuid(), 'X-Forwarded-For': ip() },
    tags: { etapa, operacion: 'registro' },
  });
  if (r.status === 201) registros.add(1, { etapa });
  else registrosFallidos.add(1, { etapa });
  check(r, { 'registro 201': (x) => x.status === 201 });
}

export default function () {
  const etapa = etapaActual();
  vusActivos.add(exec.instance.vusActive, { etapa });
  const dado = Math.random();
  if (dado < 0.7) consultarMapa(etapa);
  else if (dado < 0.8) consultarContenido(etapa);
  else registrarIncidente(etapa);
  sleep(1 + Math.random());
}

const v = (m, k) => (m && m.values && m.values[k] !== undefined ? m.values[k] : null);
const f = (x, d = 0) => (x === null ? '—' : Number(x).toFixed(d));

export function handleSummary(data) {
  const filas = [];
  for (const n of [...ETAPAS.map(String), 'recuperacion']) {
    const d = data.metrics[`http_req_duration{etapa:${n}}`];
    const fa = data.metrics[`http_req_failed{etapa:${n}}`];
    const vu = data.metrics[`vus_activos{etapa:${n}}`];
    const reg = data.metrics[`http_req_duration{etapa:${n},operacion:registro}`];
    filas.push({
      etapa: n,
      vusMax: v(vu, 'max'),
      solicitudes: v(data.metrics[`http_reqs{etapa:${n}}`], 'count'),
      p50: v(d, 'med'),
      p95: v(d, 'p(95)'),
      p99: v(d, 'p(99)'),
      max: v(d, 'max'),
      errores: v(fa, 'rate'),
      registroP95: v(reg, 'p(95)'),
      cumpleP95: d ? !(d.thresholds && d.thresholds[`p(95)<${P95_MS}`] && d.thresholds[`p(95)<${P95_MS}`].ok === false) : null,
    });
  }
  const regTotal = v(data.metrics.registros_confirmados, 'count') || 0;
  const regFall = v(data.metrics.registros_fallidos, 'count') || 0;
  const resumen = {
    ejecucion: EJECUCION,
    baseUrl: BASE,
    etapas: ETAPAS,
    rampaS: RAMPA,
    mesetaS: MESETA,
    recuperacionS: RECUPERACION,
    registrosConfirmados: regTotal,
    registrosFallidos: regFall,
    solicitudesTotales: v(data.metrics.http_reqs, 'count'),
    solicitudesPorSegundo: v(data.metrics.http_reqs, 'rate'),
    iteraciones: v(data.metrics.iterations, 'count'),
    porEtapa: filas,
  };
  let texto = `\nEnsayo ${EJECUCION} contra ${BASE}\netapa | VU max | solicitudes | p50 ms | p95 ms | p99 ms | errores %\n`;
  for (const x of filas) {
    texto += `${x.etapa} | ${f(x.vusMax)} | ${f(x.solicitudes)} | ${f(x.p50)} | ${f(x.p95)} | ${f(x.p99)} | ${x.errores === null ? '—' : (x.errores * 100).toFixed(2)}\n`;
  }
  texto += `Registros confirmados (201): ${regTotal} · fallidos: ${regFall}\n`;
  return {
    [`${SALIDA}-${EJECUCION}.json`]: JSON.stringify({ resumen, k6: data }, null, 2),
    stdout: texto,
  };
}
