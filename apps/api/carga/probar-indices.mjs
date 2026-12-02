// Prueba de indices candidatos SOLO en la copia `ayni_safe_carga` (la version entregada esta congelada: no se agrega
// ninguna migracion). Toma el SQL y los parametros EXACTOS de los planes capturados por `medir-consultas.mjs`, ejecuta
// `EXPLAIN (ANALYZE, BUFFERS)` antes y despues de crear cada indice, guarda los planes completos y elimina el indice.
// Uso (desde apps/api): node carga/probar-indices.mjs <carpeta de capturas (bd-cache)>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const [carpeta] = process.argv.slice(2);
if (!carpeta) {
  console.error('Uso: node carga/probar-indices.mjs <carpeta de capturas (bd-cache)>');
  process.exit(2);
}
mkdirSync(join(carpeta, 'indices'), { recursive: true });
const url = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)[1].replace(/\/[^/]+$/, '/ayni_safe_carga');
const c = new pg.Client({ connectionString: url });
await c.connect();
// No registrar nuestras propias pruebas en el log de PostgreSQL ni pagar auto_explain.
await c.query("SET auto_explain.log_min_duration = -1");
await c.query('SET log_min_duration_statement = -1');

const INI = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d+ [-+A-Z0-9]+ \[\d+\] /;
/** Devuelve {sql, params} de la consulta mas lenta del archivo cuyo texto contiene `contiene`. */
function consulta(archivo, contiene) {
  const lineas = readFileSync(join(carpeta, 'planes', archivo), 'utf8').split('\n');
  const bloques = [];
  let cur = null;
  for (const l of lineas) {
    if (INI.test(l)) {
      if (cur) bloques.push(cur);
      cur = [l];
    } else if (cur) cur.push(l);
  }
  if (cur) bloques.push(cur);
  const candidatos = bloques
    .filter((b) => /duration: [\d.]+ ms  plan:/.test(b[0]))
    // Las lineas del bloque van con una tabulacion inicial en el registro de PostgreSQL.
    .map((b) => ({ ms: parseFloat(b[0].match(/duration: ([\d.]+) ms/)[1]), cuerpo: b.slice(1).map((l) => l.replace(/^\t/, '')) }))
    .filter((b) => b.cuerpo.join('\n').includes(contiene))
    .sort((a, b) => b.ms - a.ms);
  if (!candidatos.length) throw new Error(`Sin consulta con «${contiene}» en ${archivo}`);
  const cuerpo = candidatos[0].cuerpo;
  const iParams = cuerpo.findIndex((l) => l.startsWith('Query Parameters:'));
  const textoLineas = cuerpo.slice(0, iParams === -1 ? cuerpo.length : iParams);
  const sql = textoLineas.join('\n').replace(/^Query Text: ?/, '').replace(/^\t/gm, '');
  const params = [];
  if (iParams !== -1) {
    for (const m of cuerpo[iParams].matchAll(/\$(\d+) = (NULL|'(?:[^']|'')*')/g)) params[Number(m[1]) - 1] = m[2] === 'NULL' ? null : m[2].slice(1, -1).replace(/''/g, "'");
  }
  return { sql: sql.trim(), params, msRegistro: candidatos[0].ms };
}

const tiempo = (plan) => parseFloat(plan.match(/Execution Time: ([\d.]+) ms/)[1]);
const buffers = (plan) => Number((plan.split('\n').find((l) => /^ *Buffers:/.test(l)) ?? '').match(/shared hit=(\d+)/)?.[1] ?? 0);
async function explicar(sql, params) {
  const r = await c.query(`EXPLAIN (ANALYZE, BUFFERS) ${sql}`, params);
  return r.rows.map((x) => x['QUERY PLAN']).join('\n');
}
async function medir(sql, params, veces) {
  let ultimo = '';
  const ms = [];
  for (let i = 0; i < veces; i++) {
    ultimo = await explicar(sql, params);
    ms.push(tiempo(ultimo));
  }
  return { plan: ultimo, ms, mejor: Math.min(...ms), buffers: buffers(ultimo) };
}

const EXPERIMENTOS = [
  {
    id: 'E1-asignaciones-incidente',
    ddl: 'CREATE INDEX prueba_asignaciones_primera ON asignaciones_incidente (incidente_id, asignada_en)',
    indice: 'prueba_asignaciones_primera',
    tabla: 'asignaciones_incidente',
    casos: [
      { id: 'resumen-administrador', archivo: 'resumen-administrador.log', contiene: 'minutos', lenta: true },
      { id: 'indicadores-administrador', archivo: 'indicadores-administrador.log', contiene: 'JOIN LATERAL', lenta: true },
      { id: 'indicadores-operador', archivo: 'indicadores-operador.log', contiene: 'JOIN LATERAL', lenta: true },
      { id: 'bandeja-primera-pagina (sin regresion)', archivo: 'bandeja-primera-pagina.log', contiene: 'FROM participaciones_incidente p' },
      { id: 'bandeja-sin-tomar (sin regresion)', archivo: 'bandeja-sin-tomar.log', contiene: 'FROM participaciones_incidente p' },
    ],
  },
  {
    id: 'E2-enrutamientos-fifo',
    ddl: 'CREATE INDEX prueba_enrutamientos_fifo ON enrutamientos_incidente (registrado_en, incidente_id)',
    indice: 'prueba_enrutamientos_fifo',
    tabla: 'enrutamientos_incidente',
    casos: [
      { id: 'bandeja-primera-pagina', archivo: 'bandeja-primera-pagina.log', contiene: 'FROM participaciones_incidente p' },
      { id: 'bandeja-pagina-profunda', archivo: 'bandeja-pagina-profunda.log', contiene: 'FROM participaciones_incidente p' },
      { id: 'bandeja-mios', archivo: 'bandeja-mios.log', contiene: 'FROM participaciones_incidente p' },
      { id: 'bandeja-sin-tomar', archivo: 'bandeja-sin-tomar.log', contiene: 'FROM participaciones_incidente p' },
    ],
  },
];

const informe = [];
for (const e of EXPERIMENTOS) {
  console.log(`\n== ${e.id}: ${e.ddl}`);
  const antes = [];
  for (const k of e.casos) {
    const q = consulta(k.archivo, k.contiene);
    antes.push({ k, q, m: await medir(q.sql, q.params, k.lenta ? 1 : 3) });
    console.log(`   antes   ${k.id.padEnd(42)} ${antes.at(-1).m.mejor.toFixed(1).padStart(10)} ms  buffers ${antes.at(-1).m.buffers}`);
  }
  const t0 = Date.now();
  await c.query(e.ddl);
  await c.query(`ANALYZE ${e.tabla}`);
  const tam = (await c.query('select pg_size_pretty(pg_relation_size($1::regclass)) s', [e.indice])).rows[0].s;
  const construccion = Date.now() - t0;
  console.log(`   indice creado en ${construccion} ms (${tam})`);
  for (const a of antes) {
    const d = await medir(a.q.sql, a.q.params, 3);
    console.log(`   despues ${a.k.id.padEnd(42)} ${d.mejor.toFixed(1).padStart(10)} ms  buffers ${d.buffers}`);
    writeFileSync(join(carpeta, 'indices', `${e.id}__${a.k.id.replace(/[^a-z0-9-]+/gi, '_')}__antes.txt`), a.m.plan);
    writeFileSync(join(carpeta, 'indices', `${e.id}__${a.k.id.replace(/[^a-z0-9-]+/gi, '_')}__despues.txt`), d.plan);
    informe.push({ experimento: e.id, ddl: e.ddl, tamanoIndice: tam, construccionMs: construccion, caso: a.k.id, antesMs: a.m.mejor, despuesMs: d.mejor, antesBuffers: a.m.buffers, despuesBuffers: d.buffers, medidasAntes: a.m.ms, medidasDespues: d.ms });
  }
  await c.query(`DROP INDEX ${e.indice}`);
  await c.query(`ANALYZE ${e.tabla}`);
}
writeFileSync(join(carpeta, 'indices', 'resultados.json'), JSON.stringify({ fecha: new Date().toISOString(), informe }, null, 2));
await c.end();
console.log('\nIndices de prueba eliminados. Resultados en', join(carpeta, 'indices'));
