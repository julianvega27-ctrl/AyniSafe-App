// Matriz de permisos usuario × recurso (EQ-04 y EQ-09; criterio 8 de la rubrica). Se ejecuta contra la API REAL
// compilada, con la composicion de produccion (no el arnes de Jest), y la copia `ayni_safe_carga`.
//
// Nivel 1 (por rol): las 94 operaciones del contrato × 4 actores (anonimo, ciudadano con cuenta, operador y
//   administrador). La regla esperada se deriva del esquema de seguridad y del prefijo de la ruta; cada resultado se
//   compara con ella. «Rechazado» es 401 o 403. Las rutas llevan identificadores ficticios y cuerpos vacios, asi que
//   el ensayo no modifica datos.
// Nivel 2 (por objeto): un conjunto pequeno de casos con datos reales de la copia: operadores de otras sedes e
//   instituciones, un ciudadano contra el incidente de otro, el detalle sanitario y los campos del mapa publico.
// Los casos por objeto mas amplios los cubre Jest (ver el informe).
//
// Requisitos: API de carga en el puerto 3100 (`bash apps/api/carga/iniciar-api.sh`) y contrasenas de medicion fijadas
// (`node carga/preparar-medicion-bd.mjs`, o el paso 1 del mismo).
// Uso (desde apps/api): node carga/matriz-permisos.mjs <carpeta de salida>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import * as yaml from 'js-yaml';

const [salida] = process.argv.slice(2);
if (!salida) {
  console.error('Uso: node carga/matriz-permisos.mjs <carpeta de salida>');
  process.exit(2);
}
mkdirSync(salida, { recursive: true });
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3100';
const ORIGEN = 'http://localhost:5173';
const CLAVE_INST = 'ClaveDePruebaCarga2026!!';
const CLAVE_CIUDADANO = 'clave-de-prueba-ciudadano-2026-xyz';
const aleatorio = (a, b) => a + Math.random() * (b - a);
const ip = () => `${Math.floor(aleatorio(11, 223))}.${Math.floor(aleatorio(0, 255))}.${Math.floor(aleatorio(0, 255))}.${Math.floor(aleatorio(1, 254))}`;
const ACTORES = ['anonimo', 'ciudadano', 'operador', 'administrador'];

async function http(metodo, ruta, { cookie, bearer, cuerpo, cabeceras } = {}) {
  const h = { Origin: ORIGEN, 'X-Forwarded-For': ip(), ...(cabeceras ?? {}) };
  if (cookie) h.Cookie = cookie;
  if (bearer) h.Authorization = `Bearer ${bearer}`;
  if (cuerpo !== undefined) h['Content-Type'] = 'application/json';
  const r = await fetch(`${BASE}/api/v1${ruta}`, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo), redirect: 'manual' });
  const texto = await r.text();
  let json = null;
  try { json = texto ? JSON.parse(texto) : null; } catch { /* no es JSON */ }
  return { estado: r.status, json, texto, setCookie: r.headers.getSetCookie?.() ?? [] };
}

async function sesionInstitucional(correo) {
  const r = await http('POST', '/auth/institucional/sesiones', { cuerpo: { correo, contrasena: CLAVE_INST } });
  if (r.estado !== 200) throw new Error(`No se pudo iniciar sesion como ${correo}: ${r.estado}`);
  return r.setCookie.map((c) => c.split(';')[0]).join('; ');
}
async function ciudadano(nombre) {
  const correo = `matriz-${nombre}-${randomUUID().slice(0, 8)}@ejemplo.com`;
  const alta = await http('POST', '/auth/ciudadanos/registro', { cuerpo: { nombre: `Ciudadano ${nombre}`, correo, contrasena: CLAVE_CIUDADANO } });
  if (alta.estado !== 201) throw new Error(`No se pudo registrar al ciudadano ${nombre}: ${alta.estado} ${alta.texto.slice(0, 120)}`);
  const login = await http('POST', '/auth/ciudadanos/sesiones', { cuerpo: { correo, contrasena: CLAVE_CIUDADANO } });
  if (login.estado !== 200) throw new Error(`No se pudo iniciar sesion al ciudadano ${nombre}: ${login.estado}`);
  return { correo, token: login.json.token };
}

const CORREO_ADMIN = 'admin@aynisafe.local';
const CORREO_OPERADOR = 'operador.pnp.ayacucho@aynisafe.test';

// ---- Actores ------------------------------------------------------------------------------------------------------
const ciudadanoA = await ciudadano('A');
const credenciales = async (actor, fresco = false) => {
  if (actor === 'anonimo') return {};
  if (actor === 'ciudadano') return { bearer: fresco ? (await ciudadano('fresco')).token : ciudadanoA.token };
  return { cookie: await sesionInstitucional(actor === 'operador' ? CORREO_OPERADOR : CORREO_ADMIN) };
};
const cred = Object.fromEntries(await Promise.all(ACTORES.map(async (a) => [a, await credenciales(a)])));

// ---- Nivel 1: matriz por rol --------------------------------------------------------------------------------------
const api = yaml.load(readFileSync('openapi.yaml', 'utf8'));
const operaciones = [];
for (const [ruta, item] of Object.entries(api.paths)) {
  for (const [metodo, op] of Object.entries(item)) {
    if (!op || typeof op !== 'object' || !op.responses) continue;
    const seguridad = (op.security ?? api.security ?? []).map((s) => Object.keys(s).join('+')).join('|') || 'ninguna';
    operaciones.push({ metodo: metodo.toUpperCase(), ruta, seguridad, resumen: op.summary ?? '' });
  }
}

/** Regla esperada por actor: true = permitido, false = rechazado (401/403), null = sin expectativa (solo informativo). */
function esperado({ metodo, ruta, seguridad }) {
  const todos = (v) => Object.fromEntries(ACTORES.map((a) => [a, v]));
  if (metodo === 'DELETE' && (ruta === '/auth/sesion' || ruta === '/auth/institucional/sesion')) return todos(null);
  if (seguridad === 'ninguna') return todos(true); // publicas
  // POST /incidentes: lo reciben el invitado y el ciudadano con cuenta; una sesion institucional por cookie responde 403
  // (openapi.yaml, «Las cuentas institucionales no registran incidentes»).
  if (seguridad === '|bearerAuth') return { anonimo: true, ciudadano: true, operador: false, administrador: false };
  if (seguridad === 'bearerAuth') return { anonimo: false, ciudadano: true, operador: false, administrador: false };
  if (seguridad === 'bearerAuth|permisoEvidencias') return { anonimo: false, ciudadano: true, operador: false, administrador: false };
  if (seguridad === 'bearerAuth|cookieAuth') return { anonimo: false, ciudadano: true, operador: true, administrador: true };
  if (seguridad === 'cookieAuth') {
    if (ruta.startsWith('/administrador') || ruta.startsWith('/admin/')) return { anonimo: false, ciudadano: false, operador: false, administrador: true };
    if (ruta.startsWith('/operador')) return { anonimo: false, ciudadano: false, operador: true, administrador: false };
    if (ruta.startsWith('/panel') || ruta.startsWith('/institucional/perfil') || ruta === '/auth/institucional/sesion') return { anonimo: false, ciudadano: false, operador: true, administrador: true };
  }
  throw new Error(`Sin regla esperada para ${metodo} ${ruta} (${seguridad})`);
}
function grupo({ metodo, ruta, seguridad }) {
  if (metodo === 'DELETE' && (ruta === '/auth/sesion' || ruta === '/auth/institucional/sesion')) return '4. Cierre de sesión';
  if (seguridad === 'ninguna') return '1. Públicas, sin sesión';
  if (seguridad === '|bearerAuth' || seguridad === 'bearerAuth|permisoEvidencias') return '2. Reporte de incidentes y sus fotos';
  if (seguridad === 'bearerAuth') return '3. Ciudadano con cuenta';
  if (seguridad === 'bearerAuth|cookieAuth') return '5. Avisos (cualquier sesión)';
  if (ruta.startsWith('/operador')) return '6. Operador (/operador/…)';
  if (ruta.startsWith('/panel') || ruta.startsWith('/institucional/perfil') || ruta === '/auth/institucional/sesion') return '7. Panel institucional (operador y administrador)';
  return '8. Administrador (/administrador/…, /admin/…)';
}
const UUID_FICTICIO = '00000000-0000-4000-8000-000000000001';
const rutaConcreta = (ruta) => ruta.replace(/\{referencia\}/g, 'INC-ZZZZZ-ZZZZZ').replace(/\{[^}]+\}/g, UUID_FICTICIO);

for (const op of operaciones) {
  op.grupo = grupo(op);
  op.esperado = esperado(op);
  op.observado = {};
  const conCuerpo = ['POST', 'PUT', 'PATCH'].includes(op.metodo);
  for (const actor of ACTORES) {
    const destructiva = op.metodo === 'DELETE' && (op.ruta === '/auth/sesion' || op.ruta === '/auth/institucional/sesion');
    const c = destructiva ? await credenciales(actor, true) : cred[actor];
    const cabeceras = op.ruta === '/incidentes' ? { 'Idempotency-Key': randomUUID() } : {};
    const r = await http(op.metodo, rutaConcreta(op.ruta), { ...c, cuerpo: conCuerpo ? {} : undefined, cabeceras });
    op.observado[actor] = r.estado;
  }
  op.cumple = Object.fromEntries(
    ACTORES.map((a) => {
      const e = op.esperado[a];
      const s = op.observado[a];
      const rechazado = s === 401 || s === 403;
      return [a, e === null ? null : e ? !rechazado : rechazado];
    }),
  );
}

// ---- Nivel 2: casos por objeto ------------------------------------------------------------------------------------
const casos = [];
const sinAcceso = (s) => s === 401 || s === 403 || s === 404;
const caso = (id, descripcion, esperadoTxt, estado, cumple) => {
  casos.push({ id, descripcion, esperado: esperadoTxt, observado: estado, cumple });
  console.log(`${cumple ? 'OK  ' : 'FALLA'} ${id.padEnd(5)} ${descripcion} -> ${estado}`);
};

const operadorCookie = cred.operador.cookie;
const lista = await http('GET', '/operador/incidentes', { cookie: operadorCookie });
const incidente = (lista.json?.elementos ?? []).find((e) => e.categoria?.id === 'robo') ?? lista.json?.elementos?.[0];
if (!incidente) throw new Error('El operador de prueba no ve incidentes en su bandeja: la copia no tiene datos');
const idInc = incidente.id;
const cookieDe = Object.fromEntries(
  await Promise.all(
    [
      ['pnp-otra-sede', 'operador.pnp.sanjuan@aynisafe.test'],
      ['bomberos', 'operador.bomberos.ayacucho63@aynisafe.test'],
      ['serenazgo', 'operador.serenazgo.ayacucho@aynisafe.test'],
      ['samu', 'operador.samu.ayacucho@aynisafe.test'],
    ].map(async ([k, correo]) => [k, await sesionInstitucional(correo)]),
  ),
);

const detalleP = await http('GET', `/operador/incidentes/${idInc}`, { cookie: operadorCookie });
caso('O-01', `El operador de la sede en alcance ve el detalle de un incidente de su bandeja (${incidente.categoria?.id})`, '200', detalleP.estado, detalleP.estado === 200);
for (const [k, etiqueta] of [['pnp-otra-sede', 'PNP de otra sede'], ['bomberos', 'Bomberos (sin competencia en la categoría)']]) {
  const r = await http('GET', `/operador/incidentes/${idInc}`, { cookie: cookieDe[k] });
  caso(`O-0${k === 'pnp-otra-sede' ? 2 : 3}`, `${etiqueta} no ve el detalle de ese incidente`, '403 o 404 (sin datos)', r.estado, sinAcceso(r.estado) && !('descripcion' in (r.json ?? {})));
}
const adminDet = await http('GET', `/operador/incidentes/${idInc}`, { cookie: cred.administrador.cookie });
caso('O-04', 'El administrador no ve el detalle operativo del incidente', '401 o 403', adminDet.estado, adminDet.estado === 401 || adminDet.estado === 403);
const evalP = await http('GET', `/operador/incidentes/${idInc}/evaluacion`, { cookie: operadorCookie });
caso('O-05', 'Un operador de una institución sin acceso sanitario (PNP) no lee el detalle de la evaluación de heridos', '403 o 404', evalP.estado, sinAcceso(evalP.estado));
const contactoOtro = await http('GET', `/operador/incidentes/${idInc}/contacto`, { cookie: cookieDe['pnp-otra-sede'] });
caso('O-06', 'Un operador de otra sede no accede al teléfono del invitado de ese incidente', '403 o 404', contactoOtro.estado, sinAcceso(contactoOtro.estado));
const contactoSerenazgo = await http('GET', `/operador/incidentes/${idInc}/contacto`, { cookie: cookieDe.serenazgo });
caso('O-07', 'Un operador de apoyo (Serenazgo) no accede al teléfono del invitado', '403 o 404', contactoSerenazgo.estado, sinAcceso(contactoSerenazgo.estado));

const crear = await http('POST', '/incidentes', {
  bearer: ciudadanoA.token,
  cabeceras: { 'Idempotency-Key': randomUUID() },
  cuerpo: {
    categoriaId: 'robo',
    descripcion: 'Prueba de la matriz de permisos, dato sintético sin personas reales.',
    ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 60000).toISOString() },
    punto: { latitud: -13.1588, longitud: -74.2239, origen: 'manual' },
  },
});
const referencia = crear.json?.referencia;
const ciudadanoB = await ciudadano('B');
if (crear.estado !== 201 || !referencia) {
  caso('C-00', 'El ciudadano A registra un incidente con su cuenta', '201', crear.estado, false);
} else {
  const propia = await http('GET', `/ciudadano/incidentes/${referencia}`, { bearer: ciudadanoA.token });
  caso('C-01', 'El ciudadano A ve su propio incidente', '200', propia.estado, propia.estado === 200);
  const ajena = await http('GET', `/ciudadano/incidentes/${referencia}`, { bearer: ciudadanoB.token });
  caso('C-02', 'El ciudadano B no ve el incidente del ciudadano A', '403 o 404', ajena.estado, sinAcceso(ajena.estado));
  const anonima = await http('GET', `/ciudadano/incidentes/${referencia}`);
  caso('C-03', 'Sin sesión no se ve un incidente de ciudadano', '401', anonima.estado, anonima.estado === 401);
  const listaB = await http('GET', '/ciudadano/incidentes', { bearer: ciudadanoB.token });
  const textoB = JSON.stringify(listaB.json ?? {});
  caso('C-04', 'La lista del ciudadano B no contiene el incidente del ciudadano A', '200 sin la referencia', listaB.estado, listaB.estado === 200 && !textoB.includes(referencia));
  const evid = await http('GET', `/ciudadano/incidentes/${referencia}/evidencias/${UUID_FICTICIO}/contenido`, { bearer: ciudadanoB.token });
  caso('C-05', 'El ciudadano B no lee una evidencia de un incidente ajeno', '403 o 404', evid.estado, sinAcceso(evid.estado));
}

const mapa = await http('GET', '/publico/mapa');
const claves = new Set();
const recorrer = (v) => {
  if (Array.isArray(v)) v.forEach(recorrer);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { claves.add(k); recorrer(x); }
};
recorrer(mapa.json);
const PROHIBIDAS = ['descripcion', 'telefono', 'telefonoContacto', 'referencia', 'incidenteId', 'usuarioId', 'autorUsuarioId', 'correo', 'evidencias', 'codigo', 'institucion', 'responsable'];
const encontradas = PROHIBIDAS.filter((k) => claves.has(k));
caso('P-01', 'El mapa público no incluye descripción, teléfono, referencia, identificadores internos, evidencias ni institución', '200 sin esos campos', `${mapa.estado}; campos: ${[...claves].sort().join(', ')}`, mapa.estado === 200 && encontradas.length === 0);
const seguimiento = await http('POST', '/publico/seguimiento', { cuerpo: { referencia: 'INC-ZZZZZ-ZZZZZ', codigo: 'CODIGO-INEXISTENTE-123456' } });
caso('P-02', 'Una consulta de seguimiento con referencia y código ajenos no revela si el incidente existe', '404 o 400, sin datos', seguimiento.estado, [400, 404].includes(seguimiento.estado) && !seguimiento.texto.includes('descripcion'));

// ---- Resultados ---------------------------------------------------------------------------------------------------
const desviaciones = [];
for (const op of operaciones) for (const a of ACTORES) if (op.cumple[a] === false) desviaciones.push({ operacion: `${op.metodo} ${op.ruta}`, actor: a, esperado: op.esperado[a] ? 'permitido' : 'rechazado (401/403)', observado: op.observado[a] });
const resumen = {
  fecha: new Date().toISOString(),
  base: BASE,
  actores: ACTORES,
  operaciones: operaciones.length,
  celdas: operaciones.length * ACTORES.length,
  celdasConExpectativa: operaciones.reduce((n, o) => n + ACTORES.filter((a) => o.cumple[a] !== null).length, 0),
  celdasQueCumplen: operaciones.reduce((n, o) => n + ACTORES.filter((a) => o.cumple[a] === true).length, 0),
  desviaciones,
  casosPorObjeto: { total: casos.length, cumplen: casos.filter((c) => c.cumple).length },
};
writeFileSync(join(salida, 'resultados.json'), JSON.stringify({ resumen, operaciones, casos }, null, 2));

const celda = (op, a) => {
  const s = op.observado[a];
  const marca = op.cumple[a] === false ? ' ⚠' : '';
  const e = op.esperado[a];
  return `${e === null ? '·' : e ? '✔' : '✖'} ${s}${marca}`;
};
let md = `# Detalle de la matriz de permisos (94 operaciones × 4 actores)\n\nGenerado por \`apps/api/carga/matriz-permisos.mjs\` el ${resumen.fecha}. Cada celda: expectativa (✔ permitido, ✖ rechazado con 401/403, · informativo) y el estado HTTP observado; ⚠ marca una diferencia con la expectativa.\n`;
for (const g of [...new Set(operaciones.map((o) => o.grupo))].sort()) {
  md += `\n## ${g}\n\n| Operación | Seguridad | Anónimo | Ciudadano | Operador | Administrador |\n|---|---|---|---|---|---|\n`;
  for (const o of operaciones.filter((x) => x.grupo === g)) md += `| \`${o.metodo} ${o.ruta}\` | ${o.seguridad} | ${ACTORES.map((a) => celda(o, a)).join(' | ')} |\n`;
}
writeFileSync(join(salida, 'detalle.md'), md);

console.log(`\nOperaciones: ${resumen.operaciones} · celdas con expectativa: ${resumen.celdasConExpectativa} · cumplen: ${resumen.celdasQueCumplen} · desviaciones: ${desviaciones.length}`);
for (const d of desviaciones) console.log(`  ⚠ ${d.operacion} [${d.actor}] esperado ${d.esperado}, observado ${d.observado}`);
console.log(`Casos por objeto: ${resumen.casosPorObjeto.cumplen}/${resumen.casosPorObjeto.total}`);
