import { createHash, createHmac } from 'node:crypto';
import type { Express } from 'express';
import request from 'supertest';
import type { ProcesadorEntregas } from '../../src/compartido/eventos/procesador-entregas';
import { normalizarNombreSede } from '../../src/modules/identidad/dominio/organizacion';
import { Argon2idHashAdapter } from '../../src/modules/identidad/infraestructura/argon2id-hash.adapter';
import type { PrismaClient } from '../../src/modules/identidad/infraestructura/prisma-cliente';
import type { AlmacenEvidenciasPort } from '../../src/modules/reportes/aplicacion/puertos/evidencias.port';
import { ADMINISTRADORES, CASOS, CIUDADANOS, COMPETENCIAS, PUNTOS, SEDES, type CasoSembrado, type PersonaSembrada } from './datos';

/**
 * Siembra y retiro de los datos de demostración (design.md D13, tarea 9.2).
 *
 * - Cuentas y organización: se insertan directamente (como admin:bootstrap y los fixtures), activas,
 *   con hash Argon2id. La contraseña de cada cuenta se deriva de una semilla secreta y del correo:
 *   la semilla vive en SSM y ninguna contraseña se imprime ni se guarda en claro.
 * - Incidentes: pasan por la API real en proceso (registro, fotos, enrutamiento por el Outbox, asumir,
 *   verificar, publicar, atender, cerrar y precisión de SAMU). Después se desplazan sus marcas de tiempo
 *   para repartirlos en los últimos días.
 * - Idempotencia: cada caso usa una Idempotency-Key determinista; si ya existe, se omite.
 * - Retiro: borra solo lo sembrado (lista fija de correos y los incidentes de sus autores).
 */

export interface OpcionesSiembra {
  readonly prisma: PrismaClient;
  readonly app: Express;
  readonly procesador: ProcesadorEntregas;
  readonly dominio: string;
  readonly semilla: string;
  readonly origenWeb: string;
  /** Bytes de una foto de data/demostracion/fotos, o null si falta. */
  readonly foto: (archivo: string) => Buffer | null;
  readonly informar?: (linea: string) => void;
}

export interface ResumenSiembra {
  readonly cuentasCreadas: number;
  readonly sedesCreadas: number;
  readonly casosCreados: number;
  readonly casosOmitidos: number;
  readonly fotos: number;
  readonly fotosFaltantes: readonly string[];
}

const PREFIJO_CLAVE = 'aynisafe-demostracion/';

/** Contraseña de una cuenta sembrada: 27 caracteres, derivada con HMAC de la semilla y el correo. */
export function claveDe(semilla: string, correo: string): string {
  const h = createHmac('sha256', semilla).update(correo.toLowerCase()).digest('base64url');
  return `Ay-${h.slice(0, 20)}-9q`;
}

/** UUID v5-like determinista para la Idempotency-Key de cada caso. */
export function claveIdempotencia(clave: string): string {
  const h = createHash('sha1').update(PREFIJO_CLAVE + clave).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16)}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

export const correoDe = (p: PersonaSembrada, dominio: string): string => `${p.usuario}@${dominio}`.toLowerCase();

/** Todos los correos que la siembra crea: la lista cerrada que usa el retiro. */
export function correosSembrados(dominio: string): string[] {
  return [...ADMINISTRADORES, ...SEDES.flatMap((s) => s.operadores), ...CIUDADANOS].map((p) => correoDe(p, dominio));
}

function exigir(condicion: boolean, mensaje: string): asserts condicion {
  if (!condicion) throw new Error(mensaje);
}

export async function sembrar(o: OpcionesSiembra): Promise<ResumenSiembra> {
  const { prisma } = o;
  const informar = o.informar ?? (() => undefined);
  const territorio = await prisma.estadoTerritorial.findFirst({ where: { versionId: { not: null } } });
  exigir(territorio !== null, 'No hay cartografía activa: ejecuta antes `npm run territorio importar --activar`.');

  // 1. Cuentas.
  const hash = new Argon2idHashAdapter();
  const ids = new Map<string, string>();
  let cuentasCreadas = 0;
  const cuenta = async (p: PersonaSembrada, rol: 'administrador' | 'operador' | 'ciudadano'): Promise<string> => {
    const correo = correoDe(p, o.dominio);
    const existente = await prisma.usuario.findUnique({ where: { correoNormalizado: correo } });
    if (existente) {
      exigir(existente.rol === rol, `La cuenta ${p.usuario} ya existe con otro rol.`);
      ids.set(correo, existente.id);
      return existente.id;
    }
    const u = await prisma.usuario.create({
      data: {
        nombre: p.nombre,
        correoNormalizado: correo,
        passwordHash: await hash.hash(claveDe(o.semilla, correo)),
        rol,
        estado: 'activo',
        ...(rol !== 'ciudadano' ? { correoVerificadoEn: new Date() } : {}),
      },
    });
    cuentasCreadas += 1;
    ids.set(correo, u.id);
    return u.id;
  };
  for (const a of ADMINISTRADORES) await cuenta(a, 'administrador');
  for (const c of CIUDADANOS) await cuenta(c, 'ciudadano');
  const creador = ids.get(correoDe(ADMINISTRADORES[0]!, o.dominio))!;

  // 2. Sedes de demostración, coberturas, competencias y pertenencias.
  let sedesCreadas = 0;
  const sedePorId = new Map<string, (typeof SEDES)[number]>();
  for (const s of SEDES) {
    const nombreNormalizado = normalizarNombreSede(s.nombre);
    let sede = await prisma.sede.findFirst({ where: { institucionId: s.institucion, nombreNormalizado } });
    if (!sede) {
      sede = await prisma.sede.create({
        data: {
          institucionId: s.institucion,
          nombre: s.nombre,
          nombreNormalizado,
          distritoUbicacionId: s.ubicacion,
          // La BD exige «verificada» (con fuente y fecha) para habilitar la atención. La fuente declara el
          // origen real del dato; es_demostracion mantiene visible que no es participación confirmada.
          verificacion: 'verificada',
          fuenteVerificacion: 'Catálogo de sedes del documento 10, configurado para la exposición del proyecto',
          verificadaEn: new Date(new Date().toISOString().slice(0, 10)),
          habilitadaAtencion: true,
          activa: true,
          esDemostracion: true,
          creadoPor: creador,
        },
      });
      sedesCreadas += 1;
    }
    exigir(sede.esDemostracion, `La sede «${s.nombre}» ya existe y no es de demostración: no se modifica.`);
    sedePorId.set(sede.id, s);
    await prisma.coberturaSede.createMany({ data: s.cobertura.map((distritoId) => ({ sedeId: sede.id, distritoId })), skipDuplicates: true });
    await prisma.competenciaSede.createMany({ data: COMPETENCIAS[s.institucion].map((categoriaId) => ({ sedeId: sede.id, categoriaId })), skipDuplicates: true });
    for (const op of s.operadores) {
      const usuarioId = await cuenta(op, 'operador');
      const ya = await prisma.pertenenciaOperador.findFirst({ where: { usuarioId } });
      if (!ya) await prisma.pertenenciaOperador.create({ data: { usuarioId, sedeId: sede.id } });
    }
  }
  informar(`cuentas nuevas: ${cuentasCreadas} · sedes nuevas: ${sedesCreadas}`);

  // 3. Sesiones (cookies institucionales y tokens ciudadanos), bajo demanda.
  const cookies = new Map<string, string>();
  const cookieDe = async (p: PersonaSembrada): Promise<string> => {
    const correo = correoDe(p, o.dominio);
    const ya = cookies.get(correo);
    if (ya) return ya;
    const r = await request(o.app).post('/api/v1/auth/institucional/sesiones').set('Origin', o.origenWeb).send({ correo, contrasena: claveDe(o.semilla, correo) });
    exigir(r.status === 200, `No se pudo iniciar la sesión de ${p.usuario} (HTTP ${r.status}).`);
    const setCookie = ([] as string[]).concat(r.headers['set-cookie'] ?? []);
    const valor = setCookie.map((c) => c.split(';')[0]).join('; ');
    cookies.set(correo, valor);
    return valor;
  };
  const tokens = new Map<string, string>();
  const tokenDe = async (p: PersonaSembrada): Promise<string> => {
    const correo = correoDe(p, o.dominio);
    const ya = tokens.get(correo);
    if (ya) return ya;
    const r = await request(o.app).post('/api/v1/auth/ciudadanos/sesiones').send({ correo, contrasena: claveDe(o.semilla, correo) });
    exigir(r.status === 200 && typeof r.body.token === 'string', `No se pudo iniciar la sesión ciudadana de ${p.usuario} (HTTP ${r.status}).`);
    tokens.set(correo, r.body.token as string);
    return r.body.token as string;
  };

  const procesar = async (): Promise<void> => {
    await o.procesador.esperarReposo();
    await o.procesador.procesarPendientes();
  };

  // 4. Casos.
  let casosCreados = 0;
  let casosOmitidos = 0;
  let fotos = 0;
  const fotosFaltantes: string[] = [];
  for (const caso of CASOS) {
    const clave = claveIdempotencia(caso.clave);
    if (await prisma.solicitudEnvio.findFirst({ where: { clave } })) {
      casosOmitidos += 1;
      continue;
    }
    const autor = CIUDADANOS[caso.autor]!;
    const token = await tokenDe(autor);
    const [latitud, longitud] = PUNTOS[caso.distrito][caso.punto]!;
    const r = await request(o.app)
      .post('/api/v1/incidentes')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', clave)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({
        categoriaId: caso.categoria,
        descripcion: caso.descripcion,
        ocurrencia: { modo: 'ahora', instante: new Date(Date.now() - 2 * 60_000).toISOString() },
        punto: { latitud, longitud, origen: 'manual' },
        ...(caso.heridos ? { heridos: caso.heridos } : {}),
        ...(caso.atencionMedica ? { atencionMedica: caso.atencionMedica } : {}),
        ...(caso.evaluacion ? { evaluacion: caso.evaluacion } : {}),
      }));
    exigir(r.status === 201, `Registro de «${caso.clave}» rechazado (HTTP ${r.status} ${r.body?.error?.code ?? ''} ${JSON.stringify(r.body?.error?.details ?? r.body?.error?.campos ?? r.body?.error?.fields ?? {})}).`);
    const incidente = await prisma.incidente.findUniqueOrThrow({ where: { referencia: r.body.referencia as string } });

    for (const archivo of caso.fotos ?? []) {
      const bytes = o.foto(archivo);
      if (!bytes) {
        fotosFaltantes.push(archivo);
        continue;
      }
      const f = await request(o.app)
        .post(`/api/v1/incidentes/${incidente.referencia}/evidencias`)
        .set('Authorization', `Bearer ${token}`)
        .set('Idempotency-Key', claveIdempotencia(`${caso.clave}/${archivo}`))
        .attach('foto', bytes, { filename: archivo, contentType: archivo.endsWith('.png') ? 'image/png' : 'image/jpeg' });
      exigir(f.status === 201, `Foto ${archivo} de «${caso.clave}» rechazada (HTTP ${f.status} ${f.body?.error?.code ?? ''}).`);
      fotos += 1;
    }

    await procesar();
    await avanzar(o, caso, incidente.id, sedePorId, cookieDe);
    await procesar();
    await desplazar(prisma, incidente.id, ((caso.dias * 24 + (caso.horas ?? 0)) * 60 + 5) * 60_000);
    casosCreados += 1;
    informar(`${String(casosCreados).padStart(2, '0')} ${incidente.referencia} ${caso.categoria} → ${caso.flujo}`);
  }
  return { cuentasCreadas, sedesCreadas, casosCreados, casosOmitidos, fotos, fotosFaltantes };
}

/** Lleva el caso a su estado final con los endpoints del panel del operador. */
async function avanzar(
  o: OpcionesSiembra,
  caso: CasoSembrado,
  id: string,
  sedePorId: ReadonlyMap<string, (typeof SEDES)[number]>,
  cookieDe: (p: PersonaSembrada) => Promise<string>,
): Promise<void> {
  const participaciones = await o.prisma.participacionIncidente.findMany({ where: { incidenteId: id, retiradaEn: null } });
  const principal = participaciones.find((p) => p.papel === 'principal');
  exigir(principal !== undefined, `«${caso.clave}» no tiene institución principal tras el enrutamiento: revisa coberturas y competencias.`);
  const sede = sedePorId.get(principal.sedeId);
  exigir(sede !== undefined, `La principal de «${caso.clave}» no es una sede de demostración.`);
  const operador = (caso.segundoOperador ? sede.operadores[1] : undefined) ?? sede.operadores[0]!;
  const cookie = await cookieDe(operador);
  const base = `/api/v1/operador/incidentes/${id}`;
  const post = async (ruta: string, cuerpo?: unknown): Promise<Record<string, unknown>> => {
    const r = request(o.app).post(`${base}${ruta}`).set('Cookie', cookie).set('Origin', o.origenWeb);
    const res = cuerpo === undefined ? await r : await r.set('Content-Type', 'application/json').send(JSON.stringify(cuerpo));
    exigir(res.status === 200 || res.status === 201, `«${caso.clave}» ${ruta || 'asumir'}: HTTP ${res.status} ${res.body?.error?.code ?? ''}`);
    return res.body as Record<string, unknown>;
  };
  const motivoVerificacion = 'Confirmado por llamada al informante y recorrido de la unidad.';

  if (caso.flujo !== 'registrado') await post('/asumir');
  if (['verificado', 'publicado', 'atendido'].includes(caso.flujo)) {
    await post('/verificacion', { valor: 'VERIFICADO', motivo: motivoVerificacion, estadoEsperado: 'EN_REVISION' });
  }
  // Verificar ya publica en el mapa (decisión del 27/11/2026): no hace falta una llamada aparte.
  if (['publicado', 'atencion', 'atendido'].includes(caso.flujo)) await post('/transiciones', { accion: 'iniciar_atencion', estadoEsperado: 'EN_REVISION' });
  if (caso.flujo === 'atendido') {
    await post('/transiciones', { accion: 'cerrar', estadoEsperado: 'EN_ATENCION', resultado: 'ATENDIDO', motivo: 'Atención concluida en el lugar.', resumenCiudadano: caso.cierre });
  }
  if (caso.flujo === 'descartado') {
    await post('/transiciones', { accion: 'cerrar', estadoEsperado: 'EN_REVISION', resultado: 'DESCARTADO', motivo: 'No se confirmó un hecho que requiera atención.', resumenCiudadano: caso.cierre });
  }

  if (caso.precisionSamu) {
    const samu = SEDES.find((s) => s.institucion === 'samu')!;
    const r = await request(o.app)
      .post(`${base}/evaluacion`)
      .set('Cookie', await cookieDe(samu.operadores[0]!))
      .set('Origin', o.origenWeb)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(caso.precisionSamu));
    exigir(r.status === 200 || r.status === 201, `«${caso.clave}» precisión de SAMU: HTTP ${r.status} ${r.body?.error?.code ?? ''}`);
  }
}

// Tablas y columnas que no se desplazan: tareas y permisos se programan respecto de «ahora».
const NO_DESPLAZAR_TABLAS = new Set(['tareas_conservacion', 'permisos_evidencia']);
const NO_DESPLAZAR_COLUMNAS = new Set(['proximo_intento_en', 'bloqueado_hasta']);

async function columnasConFecha(prisma: PrismaClient): Promise<Map<string, string[]>> {
  const filas = await prisma.$queryRaw<{ tabla: string; columna: string }[]>`
    SELECT c.table_name AS tabla, c.column_name AS columna
    FROM information_schema.columns c
    WHERE c.table_schema = current_schema()
      AND c.data_type IN ('timestamp with time zone', 'timestamp without time zone', 'date')
      AND (c.table_name = 'incidentes' OR EXISTS (
        SELECT 1 FROM information_schema.columns k
        WHERE k.table_schema = c.table_schema AND k.table_name = c.table_name AND k.column_name = 'incidente_id'))`;
  const mapa = new Map<string, string[]>();
  for (const { tabla, columna } of filas) {
    if (NO_DESPLAZAR_TABLAS.has(tabla) || NO_DESPLAZAR_COLUMNAS.has(columna)) continue;
    mapa.set(tabla, [...(mapa.get(tabla) ?? []), columna]);
  }
  return mapa;
}

const ident = (x: string): string => `"${x.replace(/"/g, '""')}"`;

/** Mueve hacia el pasado todas las marcas de tiempo de un incidente sembrado. */
export async function desplazar(prisma: PrismaClient, incidenteId: string, ms: number): Promise<void> {
  const columnas = await columnasConFecha(prisma);
  await prisma.$transaction(async (tx) => {
    for (const [tabla, cols] of columnas) {
      const set = cols.map((c) => `${ident(c)} = ${ident(c)} - ($1::bigint * interval '1 millisecond')`).join(', ');
      const filtro = tabla === 'incidentes' ? 'id' : 'incidente_id';
      await tx.$executeRawUnsafe(`UPDATE ${ident(tabla)} SET ${set} WHERE ${filtro} = $2::uuid`, ms, incidenteId);
    }
  });
}

export interface ResumenRetiro {
  readonly incidentes: number;
  readonly cuentasBorradas: number;
  readonly cuentasSuspendidas: number;
  readonly sedesBorradas: number;
  readonly sedesDesactivadas: number;
  readonly fotosEliminadas: number;
}

/** Ejecuta DELETEs repitiendo hasta que no haya avance: el orden de las FK se resuelve solo. */
async function borrarEnOrden(prisma: PrismaClient, sentencias: readonly { sql: string; params: unknown[] }[]): Promise<void> {
  let pendientes = [...sentencias];
  while (pendientes.length > 0) {
    const fallidas: typeof pendientes = [];
    for (const s of pendientes) {
      try {
        await prisma.$executeRawUnsafe(s.sql, ...s.params);
      } catch {
        fallidas.push(s);
      }
    }
    if (fallidas.length === pendientes.length) break;
    pendientes = fallidas;
  }
}

export async function retirar(prisma: PrismaClient, dominio: string, almacen: AlmacenEvidenciasPort | null): Promise<ResumenRetiro> {
  const correos = correosSembrados(dominio);
  const usuarios = await prisma.usuario.findMany({ where: { correoNormalizado: { in: correos } }, select: { id: true } });
  const idsUsuarios = usuarios.map((u) => u.id);
  const envios = await prisma.envioIncidente.findMany({ where: { autorUsuarioId: { in: idsUsuarios } }, select: { incidenteId: true } });
  const idsIncidentes = envios.map((e) => e.incidenteId);

  let fotosEliminadas = 0;
  if (almacen) {
    for (const e of await prisma.evidenciaIncidente.findMany({ where: { incidenteId: { in: idsIncidentes } }, select: { publicId: true } })) {
      if ((await almacen.eliminar(e.publicId)) === 'eliminado') fotosEliminadas += 1;
    }
  }

  const tablas = await prisma.$queryRaw<{ tabla: string }[]>`
    SELECT table_name AS tabla FROM information_schema.columns
    WHERE table_schema = current_schema() AND column_name = 'incidente_id'`;
  await borrarEnOrden(prisma, [
    ...tablas.map(({ tabla }) => ({ sql: `DELETE FROM ${ident(tabla)} WHERE incidente_id = ANY($1::uuid[])`, params: [idsIncidentes] })),
    { sql: 'DELETE FROM incidentes WHERE id = ANY($1::uuid[])', params: [idsIncidentes] },
  ]);

  const sedes = await prisma.sede.findMany({
    where: { esDemostracion: true, OR: SEDES.map((s) => ({ institucionId: s.institucion, nombreNormalizado: normalizarNombreSede(s.nombre) })) },
    select: { id: true },
  });
  const idsSedes = sedes.map((s) => s.id);
  await prisma.pertenenciaOperador.deleteMany({ where: { OR: [{ sedeId: { in: idsSedes } }, { usuarioId: { in: idsUsuarios } }] } });
  await prisma.coberturaSede.deleteMany({ where: { sedeId: { in: idsSedes } } });
  await prisma.competenciaSede.deleteMany({ where: { sedeId: { in: idsSedes } } });
  let sedesBorradas = 0;
  let sedesDesactivadas = 0;
  for (const id of idsSedes) {
    try {
      await prisma.sede.delete({ where: { id } });
      sedesBorradas += 1;
    } catch {
      // La sede aparece en historial de organización u otra referencia: se desactiva sin borrar historia.
      await prisma.sede.update({ where: { id }, data: { activa: false, habilitadaAtencion: false } });
      sedesDesactivadas += 1;
    }
  }

  const tablasUsuario = await prisma.$queryRaw<{ tabla: string }[]>`
    SELECT table_name AS tabla FROM information_schema.columns
    WHERE table_schema = current_schema() AND column_name = 'usuario_id' AND table_name IN ('sesiones', 'tokens_cuenta', 'envios_correo', 'ventanas_intentos', 'avisos', 'dispositivos_push')`;
  await borrarEnOrden(prisma, tablasUsuario.map(({ tabla }) => ({ sql: `DELETE FROM ${ident(tabla)} WHERE usuario_id = ANY($1::uuid[])`, params: [idsUsuarios] })));
  let cuentasBorradas = 0;
  let cuentasSuspendidas = 0;
  for (const id of idsUsuarios) {
    try {
      await prisma.usuario.delete({ where: { id } });
      cuentasBorradas += 1;
    } catch {
      // Quedó referida por auditoría ajena a la siembra: se suspende en vez de borrar historia.
      await prisma.usuario.update({ where: { id }, data: { estado: 'suspendido' } });
      cuentasSuspendidas += 1;
    }
  }
  return { incidentes: idsIncidentes.length, cuentasBorradas, cuentasSuspendidas, sedesBorradas, sedesDesactivadas, fotosEliminadas };
}
