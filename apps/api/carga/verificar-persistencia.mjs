// Comprueba la persistencia tras un ensayo (EQ-02 y EQ-07): cada registro confirmado (201) debe existir en la base
// y las entregas del Outbox deben estar procesadas o pendientes, nunca perdidas.
// Uso (desde apps/api, con la API del ensayo detenida o en reposo):
//   node carga/verificar-persistencia.mjs <EJECUCION> [<registros confirmados segun k6>]
// <EJECUCION> es el valor de -e EJECUCION usado en k6 (se busca en la descripcion de cada envio).
import { readFileSync } from 'node:fs';
import pg from 'pg';

const [ejecucion, esperadosArg] = process.argv.slice(2);
if (!ejecucion) {
  console.error('Uso: node carga/verificar-persistencia.mjs <EJECUCION> [<registros confirmados segun k6>]');
  process.exit(2);
}
const url = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)[1].replace(/\/[^/]+$/, '/ayni_safe_carga');
const cliente = new pg.Client({ connectionString: url });
await cliente.connect();

const registrados = Number(
  (await cliente.query(`select count(*) from envios_incidente where descripcion like $1`, [`Prueba de carga k6 ${ejecucion} %`])).rows[0].count,
);
const entregas = (
  await cliente.query(
    `select e.consumidor, e.estado, count(*)::int as cantidad
       from entregas_evento e
      group by e.consumidor, e.estado
      order by e.consumidor, e.estado`,
  )
).rows;
const pendientes = entregas.filter((x) => x.estado !== 'procesada').reduce((s, x) => s + x.cantidad, 0);
await cliente.end();

const esperados = esperadosArg === undefined ? null : Number(esperadosArg);
if (registrados === 0 && esperados !== null && esperados > 0) {
  console.error(`AVISO: no hay envios con la descripcion «Prueba de carga k6 ${ejecucion} …». Revisa que <EJECUCION> sea exactamente el valor de -e EJECUCION usado en k6 (p. ej. prog1, no prog).`);
}
console.log(JSON.stringify({ ejecucion, registradosEnBd: registrados, confirmadosSegunK6: esperados, coinciden: esperados === null ? null : esperados === registrados, entregasPorConsumidorYEstado: entregas, entregasNoCompletadas: pendientes }, null, 2));
process.exit(esperados !== null && esperados !== registrados ? 1 : 0);
