// Muestrea CPU, memoria y conexiones durante un ensayo (Windows). Cada N segundos anota una fila CSV con:
// la API (proceso que escucha en el puerto), todos los procesos postgres, el proceso k6 y las conexiones a la
// base del ensayo. La CPU se expresa en % de UN nucleo (puede superar 100 en procesos con varios hilos).
// k6 y la API comparten la laptop: la CPU de k6 se muestrea para declarar el limite del generador.
// Uso (desde apps/api, en otra terminal, antes de lanzar k6):
//   node carga/muestrear.mjs <salida.csv> [<puerto API=3100>] [<intervalo s=5>]
// Detener con Ctrl+C al terminar el ensayo.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import pg from 'pg';

const [salida, puertoArg = '3100', intervaloArg = '5'] = process.argv.slice(2);
if (!salida) {
  console.error('Uso: node carga/muestrear.mjs <salida.csv> [<puerto API=3100>] [<intervalo s=5>]');
  process.exit(2);
}
const puerto = Number(puertoArg);
const intervalo = Number(intervaloArg) * 1000;
const url = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)[1].replace(/\/[^/]+$/, '/ayni_safe_carga');
const cliente = new pg.Client({ connectionString: url });
await cliente.connect();

function powershell(comando) {
  return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', comando], { encoding: 'utf8' }).trim();
}

function pidApi() {
  const salidaPs = powershell(`(Get-NetTCPConnection -State Listen -LocalPort ${puerto} -ErrorAction SilentlyContinue | Select-Object -First 1).OwningProcess`);
  return salidaPs ? Number(salidaPs) : null;
}

/** CPU acumulada (s) y memoria (MB) de un conjunto de procesos. */
function medir(filtro) {
  const salidaPs = powershell(
    `$p = @(${filtro}); if ($p.Count -eq 0) { '0 0' } else { $cpu = ($p | Measure-Object CPU -Sum).Sum; $mem = ($p | Measure-Object WorkingSet64 -Sum).Sum; "$([double]$cpu) $([double]$mem)" }`,
  );
  const [cpu, mem] = salidaPs.split(' ').map(Number);
  return { cpu: cpu || 0, memMb: (mem || 0) / 1048576 };
}

const nucleos = Number(powershell('(Get-CimInstance Win32_ComputerSystem).NumberOfLogicalProcessors')) || 1;
writeFileSync(salida, `t_iso,api_cpu_pct,api_mem_mb,postgres_cpu_pct,postgres_mem_mb,k6_cpu_pct,k6_mem_mb,pg_conexiones,nucleos=${nucleos}\n`);
let previo = null;
let detener = false;
process.on('SIGINT', () => {
  detener = true;
});

while (!detener) {
  const pid = pidApi();
  const ahora = Date.now();
  const api = pid ? medir(`Get-Process -Id ${pid} -ErrorAction SilentlyContinue`) : { cpu: 0, memMb: 0 };
  const pgp = medir(`Get-Process postgres -ErrorAction SilentlyContinue`);
  const k6 = medir(`Get-Process k6 -ErrorAction SilentlyContinue`);
  const conexiones = Number((await cliente.query('select count(*) from pg_stat_activity where datname = current_database()')).rows[0].count);
  if (previo) {
    const seg = (ahora - previo.t) / 1000;
    const pct = (a, b) => (((a - b) / seg) * 100).toFixed(1);
    appendFileSync(
      salida,
      `${new Date(ahora).toISOString()},${pct(api.cpu, previo.api.cpu)},${api.memMb.toFixed(0)},${pct(pgp.cpu, previo.pgp.cpu)},${pgp.memMb.toFixed(0)},${pct(k6.cpu, previo.k6.cpu)},${k6.memMb.toFixed(0)},${conexiones}\n`,
    );
  }
  previo = { t: ahora, api, pgp, k6 };
  await new Promise((r) => setTimeout(r, intervalo));
}
await cliente.end();
console.log(`Muestras guardadas en ${salida}`);
