// EQ-02 (meta aprobada el 29/11/2026): 50 solicitudes de registro por minuto durante 10 minutos; el 95 % se
// confirma en 2 s o menos, con menos del 1 % de errores tecnicos. Todo registro confirmado debe existir en la
// base de datos y conservar sus tareas pendientes (se comprueba aparte con verificar-persistencia.mjs).
//
// Limite declarado: el registro no invoca servicios externos de forma sincrona (ADR-004); aqui los adaptadores
// de correo, evidencias y push estan deshabilitados o son de prueba, de modo que las «demoras de 30 s en los
// servicios externos» de la meta NO se simulan con un doble lento. Se informa como limite, no como cumplimiento.
//
// Uso (desde la raiz del repositorio):
//   k6 run -e BASE_URL=http://127.0.0.1:3100 apps/api/carga/k6/eq02-registro.js
import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const BASE = __ENV.BASE_URL || 'http://127.0.0.1:3100';
const POR_MINUTO = Number(__ENV.POR_MINUTO || 50);
const DURACION = __ENV.DURACION || '10m';
const SALIDA = __ENV.SALIDA || 'docs/validacion/carga/eq02';
const EJECUCION = __ENV.EJECUCION || String(Date.now());

const confirmados = new Counter('registros_confirmados');
const fallidos = new Counter('registros_fallidos');

export const options = {
  scenarios: {
    registros: {
      executor: 'constant-arrival-rate',
      rate: POR_MINUTO,
      timeUnit: '1m',
      duration: DURACION,
      preAllocatedVUs: 20,
      maxVUs: 200,
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<2000'],
    http_req_failed: ['rate<0.01'],
  },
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

export default function () {
  const cuerpo = {
    categoriaId: CATEGORIAS[Math.floor(Math.random() * CATEGORIAS.length)],
    descripcion: `Prueba de carga k6 ${EJECUCION} sintetica, sin datos reales (EQ-02).`,
    ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60000).toISOString() },
    punto: { latitud: -13.1588 + azar(-0.01, 0.01), longitud: -74.2239 + azar(-0.01, 0.01), origen: 'manual' },
    telefonoContacto: `9${String(Math.floor(azar(10000000, 99999999)))}`,
  };
  const r = http.post(`${BASE}/api/v1/incidentes`, JSON.stringify(cuerpo), {
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': uuid(), 'X-Forwarded-For': ip() },
  });
  if (r.status === 201) confirmados.add(1);
  else fallidos.add(1);
  check(r, { 'registro 201': (x) => x.status === 201 });
}

const v = (m, k) => (m && m.values && m.values[k] !== undefined ? m.values[k] : null);

export function handleSummary(data) {
  const d = data.metrics.http_req_duration;
  const resumen = {
    ejecucion: EJECUCION,
    baseUrl: BASE,
    porMinuto: POR_MINUTO,
    duracion: DURACION,
    registrosConfirmados: v(data.metrics.registros_confirmados, 'count') || 0,
    registrosFallidos: v(data.metrics.registros_fallidos, 'count') || 0,
    p50: v(d, 'med'),
    p95: v(d, 'p(95)'),
    p99: v(d, 'p(99)'),
    max: v(d, 'max'),
    errores: v(data.metrics.http_req_failed, 'rate'),
    cumpleP95: !(d && d.thresholds && d.thresholds['p(95)<2000'] && d.thresholds['p(95)<2000'].ok === false),
    cumpleErrores: !(data.metrics.http_req_failed && data.metrics.http_req_failed.thresholds && data.metrics.http_req_failed.thresholds['rate<0.01'] && data.metrics.http_req_failed.thresholds['rate<0.01'].ok === false),
  };
  const texto = `\nEQ-02 ${EJECUCION}: ${resumen.registrosConfirmados} confirmados, ${resumen.registrosFallidos} fallidos · p50 ${resumen.p50 === null ? '—' : resumen.p50.toFixed(0)} ms · p95 ${resumen.p95 === null ? '—' : resumen.p95.toFixed(0)} ms (meta ≤ 2000) · errores ${resumen.errores === null ? '—' : (resumen.errores * 100).toFixed(2)} % (meta < 1 %)\n`;
  return { [`${SALIDA}-${EJECUCION}.json`]: JSON.stringify({ resumen, k6: data }, null, 2), stdout: texto };
}
