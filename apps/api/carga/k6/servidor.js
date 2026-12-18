// Ensayo de carga progresiva contra el entorno AWS (openspec/changes/despliegue-aws, design.md D14).
// Mismo formato de etapas que progresiva.js: la latencia de cada etapa se mide solo en su meseta.
//
// Mezcla de SOLO LECTURA por iteración (no crea incidentes, cuentas, fotos ni mensajes):
//   50 % mapa público              GET /api/v1/publico/mapa            (40 % sin filtro, 60 % con categoría)
//   15 % contenido público         GET /api/v1/publico/contenido
//    5 % distritos                 GET /api/v1/publico/territorio/distritos
//    5 % límites distritales       GET /api/v1/publico/territorio/limites
//   15 % inicio del administrador  GET /api/v1/panel/resumen             (caché Redis compartida)
//   10 % indicadores               GET /api/v1/panel/indicadores         (caché Redis compartida)
// Excluidos y declarados en carga/README.md: registro de incidentes, evidencias, asistente, contacto y
// resolución territorial (POST con límite por IP). No se envía X-Forwarded-For: el WAF y la API ven la
// IP real del generador, que solo está exenta de la regla de frecuencia del WAF durante el ensayo.
//
// La sesión del administrador se inicia una vez en setup() con una cuenta de verificación, se comparte
// entre los VU y se cierra en teardown().
//
// Uso (en el generador, vía SSM; ver apps/api/carga/README.md):
//   k6 run -e BASE_URL=https://<dominio> -e CORREO=soporte@<dominio> -e SEMILLA="$SEMILLA" -e EJECUCION=srv1 servidor.js
//   (SEMILLA se lee de SSM en el generador; también se admite CONTRASENA directa.)
// Prueba corta: -e ETAPAS=10 -e RAMPA_S=10 -e MESETA_S=60 -e RECUPERACION_S=10
import http from 'k6/http';
import exec from 'k6/execution';
import { check, fail, sleep } from 'k6';
import crypto from 'k6/crypto';
import { Trend } from 'k6/metrics';

const BASE = (__ENV.BASE_URL || '').replace(/\/$/, '');
const ETAPAS = (__ENV.ETAPAS || '10,50,100,200,500,1000').split(',').map((x) => Number(x.trim()));
const RAMPA = Number(__ENV.RAMPA_S || 30);
const MESETA = Number(__ENV.MESETA_S || 60);
const RECUPERACION = Number(__ENV.RECUPERACION_S || 60);
const SALIDA = __ENV.SALIDA || 'servidor';
const EJECUCION = __ENV.EJECUCION || String(Date.now());
const P95_MS = 3000; // EQ-01 (meta): 95 % de las respuestas por debajo de 3 s
const ERROR_MAX = 0.01; // EQ-01: menos del 1 % de errores técnicos

const OPERACIONES = ['mapa', 'contenido', 'distritos', 'limites', 'resumen', 'indicadores'];
const vusActivos = new Trend('vus_activos');

const stages = [];
for (const n of ETAPAS) {
  stages.push({ duration: `${RAMPA}s`, target: n });
  stages.push({ duration: `${MESETA}s`, target: n });
}
stages.push({ duration: `${RECUPERACION}s`, target: Math.min(10, ETAPAS[0]) });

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
  // Parada de seguridad: si más de la mitad falla, se detiene y se conserva lo medido.
  http_req_failed: [{ threshold: 'rate<0.5', abortOnFail: true, delayAbortEval: '30s' }],
};
for (const n of [...ETAPAS.map(String), 'recuperacion']) {
  thresholds[`http_req_duration{etapa:${n}}`] = [`p(95)<${P95_MS}`];
  thresholds[`http_req_failed{etapa:${n}}`] = [`rate<${ERROR_MAX}`];
  thresholds[`vus_activos{etapa:${n}}`] = ['max>=0'];
  thresholds[`http_reqs{etapa:${n}}`] = ['count>=0'];
  for (const op of OPERACIONES) thresholds[`http_req_duration{etapa:${n},operacion:${op}}`] = ['max>=0'];
}

export const options = {
  scenarios: {
    servidor: { executor: 'ramping-vus', startVUs: 0, stages, gracefulRampDown: '10s', gracefulStop: '15s' },
  },
  thresholds,
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  discardResponseBodies: true,
  userAgent: `k6-aynisafe-servidor/${EJECUCION}`,
};

const CATEGORIAS = ['robo', 'asalto', 'vandalismo', 'agresion'];

export function setup() {
  if (!BASE.startsWith('https://')) fail('BASE_URL debe ser https://<dominio>.');
  if (!__ENV.CORREO || (!__ENV.CONTRASENA && !__ENV.SEMILLA)) fail('Faltan CORREO y CONTRASENA (o SEMILLA) de la cuenta de verificación.');
  // Con SEMILLA, la contraseña se deriva igual que en scripts/demostracion/sembrado.ts (claveDe).
  const correo = __ENV.CORREO.trim().toLowerCase();
  const contrasena = __ENV.CONTRASENA || `Ay-${crypto.hmac('sha256', __ENV.SEMILLA, correo, 'base64rawurl').slice(0, 20)}-9q`;
  const r = http.post(
    `${BASE}/api/v1/auth/institucional/sesiones`,
    JSON.stringify({ correo, contrasena }),
    { headers: { 'Content-Type': 'application/json', Origin: BASE }, tags: { etapa: 'preparacion' }, responseType: 'none' },
  );
  if (r.status !== 200) fail(`No se pudo iniciar la sesión de verificación (HTTP ${r.status}).`);
  const cookie = Object.entries(r.cookies)
    .map(([nombre, valores]) => `${nombre}=${valores[0].value}`)
    .join('; ');
  return { cookie };
}

function pedir(ruta, operacion, etapa, cookie) {
  const params = { tags: { etapa, operacion } };
  if (cookie) params.headers = { Cookie: cookie };
  const r = http.get(`${BASE}${ruta}`, params);
  check(r, { [`${operacion} 200`]: (x) => x.status === 200 });
}

export default function (datos) {
  const etapa = etapaActual();
  vusActivos.add(exec.instance.vusActive, { etapa });
  const dado = Math.random();
  if (dado < 0.5) {
    const filtro = Math.random() < 0.4 ? '' : `?categoria=${CATEGORIAS[Math.floor(Math.random() * CATEGORIAS.length)]}`;
    pedir(`/api/v1/publico/mapa${filtro}`, 'mapa', etapa);
  } else if (dado < 0.65) pedir('/api/v1/publico/contenido', 'contenido', etapa);
  else if (dado < 0.7) pedir('/api/v1/publico/territorio/distritos', 'distritos', etapa);
  else if (dado < 0.75) pedir('/api/v1/publico/territorio/limites', 'limites', etapa);
  else if (dado < 0.9) pedir('/api/v1/panel/resumen', 'resumen', etapa, datos.cookie);
  else pedir('/api/v1/panel/indicadores', 'indicadores', etapa, datos.cookie);
  sleep(1 + Math.random());
}

export function teardown(datos) {
  http.del(`${BASE}/api/v1/auth/institucional/sesion`, null, {
    headers: { Cookie: datos.cookie, Origin: BASE },
    tags: { etapa: 'cierre' },
  });
}

const v = (m, k) => (m && m.values && m.values[k] !== undefined ? m.values[k] : null);
const f = (x, d = 0) => (x === null ? '—' : Number(x).toFixed(d));

export function handleSummary(data) {
  delete data.setup_data; // contiene la cookie de sesión: no debe quedar en el informe
  const filas = [];
  for (const n of [...ETAPAS.map(String), 'recuperacion']) {
    const d = data.metrics[`http_req_duration{etapa:${n}}`];
    const porOperacion = {};
    for (const op of OPERACIONES) porOperacion[op] = v(data.metrics[`http_req_duration{etapa:${n},operacion:${op}}`], 'p(95)');
    filas.push({
      etapa: n,
      vusMax: v(data.metrics[`vus_activos{etapa:${n}}`], 'max'),
      solicitudes: v(data.metrics[`http_reqs{etapa:${n}}`], 'count'),
      p50: v(d, 'med'),
      p95: v(d, 'p(95)'),
      p99: v(d, 'p(99)'),
      max: v(d, 'max'),
      errores: v(data.metrics[`http_req_failed{etapa:${n}}`], 'rate'),
      p95PorOperacion: porOperacion,
    });
  }
  const resumen = {
    ejecucion: EJECUCION,
    baseUrl: BASE,
    etapas: ETAPAS,
    rampaS: RAMPA,
    mesetaS: MESETA,
    recuperacionS: RECUPERACION,
    soloLectura: true,
    solicitudesTotales: v(data.metrics.http_reqs, 'count'),
    solicitudesPorSegundo: v(data.metrics.http_reqs, 'rate'),
    iteraciones: v(data.metrics.iterations, 'count'),
    porEtapa: filas,
  };
  let texto = `\nEnsayo ${EJECUCION} contra ${BASE} (solo lectura)\netapa | VU max | solicitudes | p50 ms | p95 ms | p99 ms | errores %\n`;
  for (const x of filas) {
    texto += `${x.etapa} | ${f(x.vusMax)} | ${f(x.solicitudes)} | ${f(x.p50)} | ${f(x.p95)} | ${f(x.p99)} | ${x.errores === null ? '—' : (x.errores * 100).toFixed(2)}\n`;
  }
  texto += `Solicitudes por segundo (promedio del ensayo): ${f(resumen.solicitudesPorSegundo, 1)}\n`;
  return {
    [`${SALIDA}-${EJECUCION}.json`]: JSON.stringify({ resumen, k6: data }, null, 2),
    stdout: texto,
  };
}
