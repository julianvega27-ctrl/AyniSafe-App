// Prepara la copia `ayni_safe_carga` para el informe de BD y cache. SOLO toca la copia, nunca `ayni_safe_dev`.
// Hace, en orden (todos los pasos son idempotentes):
//   1. Fija una contrasena de medicion a todos los operadores y administradores de la copia (para las pruebas de permisos).
//   2. Siembra publicaciones vigentes de los 1.500 incidentes en revision mas recientes (el mapa publico solo muestra
//      publicados). Es una SIEMBRA POR SQL con la misma forma que escribe la API; se declara en el informe.
//   3. Pone en espera (24 h) las entregas pendientes del Outbox, para que el consumidor de analisis no compita por CPU
//      con la medicion. No borra nada: el estado sigue siendo «pendiente».
//   4. Activa `auto_explain` y el registro de sentencias con parametros en la base de la copia.
//   5. Actualiza las estadisticas del planificador (VACUUM ANALYZE).
// Despues hay que (re)iniciar la API de carga, para que sus conexiones tomen la configuracion de registro.
// Uso (desde apps/api): node carga/preparar-medicion-bd.mjs
import { readFileSync } from 'node:fs';
import { Algorithm, hash } from '@node-rs/argon2';
import pg from 'pg';

const url = readFileSync('.env', 'utf8').match(/^DATABASE_URL=(.*)$/m)[1].replace(/\/[^/]+$/, '/ayni_safe_carga');
if (!url.endsWith('/ayni_safe_carga')) throw new Error('La base de destino debe ser ayni_safe_carga');
const c = new pg.Client({ connectionString: url });
await c.connect();

const clave = await hash('ClaveDePruebaCarga2026!!', { algorithm: Algorithm.Argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
const r1 = await c.query("update usuarios set password_hash = $1 where rol in ('operador', 'administrador')", [clave]);
console.log('1. contrasenas de medicion fijadas:', r1.rowCount);

await c.query('begin');
const r2 = await c.query(`INSERT INTO publicaciones_incidente (incidente_id, estado, reservada, institucion, categoria_id, distrito_id, latitud, longitud, ocurrido_en, vence_en)
  SELECT i.id, 'VIGENTE', false, 'pnp', e.categoria_id, e.distrito_id, e.latitud, e.longitud, e.ocurrido_en, e.ocurrido_en + interval '7 days'
    FROM incidentes i JOIN envios_incidente e ON e.incidente_id = i.id
   WHERE i.estado = 'EN_REVISION' AND i.principal_id IS NULL AND e.distrito_id IS NOT NULL AND e.latitud IS NOT NULL
   ORDER BY i.registrado_en DESC LIMIT 1500 ON CONFLICT (incidente_id) DO NOTHING`);
await c.query("update incidentes set verificacion = 'VERIFICADO' where id in (select incidente_id from publicaciones_incidente where estado = 'VIGENTE') and verificacion = 'SIN_VERIFICAR'");
await c.query('commit');
console.log('2. publicaciones sembradas:', r2.rowCount);

const r3 = await c.query("update entregas_evento set proximo_intento_en = now() + interval '24 hours' where estado = 'pendiente'");
console.log('3. entregas pendientes puestas en espera:', r3.rowCount);

for (const [k, v] of [
  ['session_preload_libraries', 'auto_explain'],
  ['auto_explain.log_min_duration', '0'],
  ['auto_explain.log_analyze', 'on'],
  ['auto_explain.log_buffers', 'on'],
  ['auto_explain.log_timing', 'on'],
  ['auto_explain.log_format', 'text'],
  ['log_min_duration_statement', '0'],
  ['log_parameter_max_length', '-1'],
]) await c.query(`ALTER DATABASE ayni_safe_carga SET ${k} = '${v}'`);
console.log('4. auto_explain y registro de sentencias activados (aplican a las conexiones nuevas)');

await c.query('VACUUM (ANALYZE)');
console.log('5. estadisticas actualizadas');
await c.end();
