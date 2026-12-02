// Planes reales de las consultas lentas CON el indice ya migrado (cambio `cache-resumen-indice`, tarea 1.2).
// Toma el SQL y los parametros exactos capturados en el informe de BD (docs/validacion/bd-cache/planes), ejecuta
// `EXPLAIN (ANALYZE, BUFFERS)` sobre `ayni_safe_carga` (que debe tener ya aplicada la migracion 20261209100000) y guarda
// el plan completo. No crea ni elimina indices: a diferencia de probar-indices.mjs, evalua el esquema migrado.
// Uso (desde apps/api): node carga/plan-indice-migrado.mjs <carpeta de capturas (bd-cache)> [<repeticiones=3>]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';

const [carpeta, repArg = '3'] = process.argv.slice(2);
if (!carpeta) {
  console.error('Uso: node carga/plan-indice-migrado.mjs <carpeta de capturas (bd-cache)> [<repeticiones=3>]');
  process.exit(2);
}
const REPETICIONES = Number(repArg);
mkdirSync(join(carpeta, 'migrado'), { recursive: true });
const url = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)[1].replace(/\/[^/]+$/, '/ayni_safe_carga');
const c = new pg.Client({ connectionString: url });
await c.connect();

const INI = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d+ [-+A-Z0-9]+ \[\d+\] /;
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
    .map((b) => ({ ms: parseFloat(b[0].match(/duration: ([\d.]+) ms/)[1]), cuerpo: b.slice(1).map((l) => l.replace(/^\t/, '')) }))
    .filter((b) => b.cuerpo.join('\n').includes(contiene))
    .sort((a, b) => b.ms - a.ms);
  if (!candidatos.length) throw new Error(`Sin consulta con «${contiene}» en ${archivo}`);
  const cuerpo = candidatos[0].cuerpo;
  const iParams = cuerpo.findIndex((l) => l.startsWith('Query Parameters:'));
  const sql = cuerpo.slice(0, iParams === -1 ? cuerpo.length : iParams).join('\n').replace(/^Query Text: ?/, '').replace(/^\t/gm, '');
  const params = [];
  if (iParams !== -1) {
    for (const m of cuerpo[iParams].matchAll(/\$(\d+) = (NULL|'(?:[^']|'')*')/g)) params[Number(m[1]) - 1] = m[2] === 'NULL' ? null : m[2].slice(1, -1).replace(/''/g, "'");
  }
  return { sql: sql.trim(), params, msRegistro: candidatos[0].ms };
}

const CASOS = [
  { id: 'resumen-administrador', archivo: 'resumen-administrador.log', contiene: 'minutos' },
  { id: 'indicadores-administrador', archivo: 'indicadores-administrador.log', contiene: 'JOIN LATERAL' },
  { id: 'indicadores-operador', archivo: 'indicadores-operador.log', contiene: 'JOIN LATERAL' },
  { id: 'bandeja-primera-pagina (control)', archivo: 'bandeja-primera-pagina.log', contiene: 'FROM participaciones_incidente p' },
  { id: 'bandeja-sin-tomar (control)', archivo: 'bandeja-sin-tomar.log', contiene: 'FROM participaciones_incidente p' },
];

const resultados = [];
for (const k of CASOS) {
  const q = consulta(k.archivo, k.contiene);
  const ms = [];
  let plan = '';
  for (let i = 0; i < REPETICIONES; i++) {
    const r = await c.query(`EXPLAIN (ANALYZE, BUFFERS) ${q.sql}`, q.params);
    plan = r.rows.map((x) => x['QUERY PLAN']).join('\n');
    ms.push(parseFloat(plan.match(/Execution Time: ([\d.]+) ms/)[1]));
  }
  const buffers = Number((plan.split('\n').find((l) => /^ *Buffers:/.test(l)) ?? '').match(/shared hit=(\d+)/)?.[1] ?? 0);
  const usaIndice = /asignaciones_incidente_primera/.test(plan);
  writeFileSync(join(carpeta, 'migrado', `${k.id.replace(/[^a-z0-9-]+/gi, '_')}.txt`), plan);
  resultados.push({ id: k.id, registro_previo_ms: q.msRegistro, mejor_ms: Math.min(...ms), medidas_ms: ms, buffers, usa_indice_nuevo: usaIndice });
  console.log(`${k.id.padEnd(40)} previo ${String(q.msRegistro).padStart(10)} ms -> ahora ${Math.min(...ms).toFixed(1).padStart(8)} ms  buffers ${buffers}  indice nuevo: ${usaIndice}`);
}
writeFileSync(join(carpeta, 'migrado', 'resultados.json'), JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
await c.end();
