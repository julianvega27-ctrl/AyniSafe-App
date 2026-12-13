import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { componerDemostracion } from '../../scripts/demostracion/composicion';
import { ADMINISTRADORES, CASOS, CIUDADANOS, SEDES } from '../../scripts/demostracion/datos';
import { claveDe, correosSembrados, retirar, sembrar, type ResumenSiembra } from '../../scripts/demostracion/sembrado';
import { PrismaTerritorioAdapter } from '../../src/modules/consultas/infraestructura/prisma-territorio.adapter';
import { CONTRASTE_INEI, prepararPaquete } from '../../src/modules/consultas/infraestructura/paquete-territorial';
import { crearPrismaClient } from '../../src/modules/identidad/infraestructura/prisma-cliente';
import { MemoriaEvidenciasAdapter } from '../../src/modules/reportes/infraestructura/memoria-evidencias.adapter';
import { png } from '../fixtures/imagenes';
import { crearArnes, limpiarBd, SECRETO_PRUEBA, SECRETO_SEGUIMIENTO_PRUEBA, urlPruebas } from './arnes';
import { registrarIncidente } from './fixtures-enrutamiento';

/**
 * Siembra de demostración (despliegue-aws, tarea 9.2) contra PostgreSQL real con la cartografía INEI:
 * recorre la API en proceso, es idempotente, no usa rótulos de prueba y el retiro es selectivo.
 */
jest.setTimeout(240_000);

const prisma = crearPrismaClient(urlPruebas());
const DOMINIO = 'aynisafe.online';
const ORIGEN = `https://${DOMINIO}`;
const SEMILLA = 'semilla-de-la-siembra-con-al-menos-32-caracteres';
// Las fotos reales (generadas con IA) no se versionan: aquí cada archivo es un PNG sintético distinto.
const FOTOS = new Map<string, Buffer>();
const almacen = new MemoriaEvidenciasAdapter();
const { app, procesador, errores } = componerDemostracion({
  prisma,
  secretoLimitador: SECRETO_PRUEBA,
  secretoSeguimiento: SECRETO_SEGUIMIENTO_PRUEBA,
  origenWeb: ORIGEN,
  urlPublicaApi: ORIGEN,
  almacen,
  cuota: { maxBytes: 500 * 1024 * 1024, maxObjetos: 1000 },
});
const opciones = {
  prisma, app, procesador, dominio: DOMINIO, semilla: SEMILLA, origenWeb: ORIGEN,
  foto: (archivo: string) => FOTOS.get(archivo) ?? null,
};
// Un incidente y una cuenta ajenos a la siembra, para comprobar que el retiro no los toca.
const ajeno = crearArnes({ prisma: crearPrismaClient(urlPruebas()) });

let primera: ResumenSiembra;
let incidenteAjeno: { id: string };

beforeAll(async () => {
  const archivos = [...new Set(CASOS.flatMap((c) => c.fotos ?? []))];
  for (const [i, archivo] of archivos.entries()) FOTOS.set(archivo, await png(40 + i, 20));
  await limpiarBd(prisma);
  const bytes = readFileSync(resolve(__dirname, '../../data/ayacucho-metropolitano.geojson'));
  await new PrismaTerritorioAdapter(prisma).importar(prepararPaquete(bytes, CONTRASTE_INEI), true);
  await prisma.usuario.create({ data: { nombre: 'Cuenta ajena', correoNormalizado: 'ajena@otro-dominio.pe', rol: 'ciudadano', estado: 'activo', passwordHash: 'x' } });
  primera = await sembrar(opciones);
  incidenteAjeno = await registrarIncidente(ajeno.app, prisma, { punto: { latitud: -13.16, longitud: -74.2225, origen: 'manual' } });
});

afterAll(async () => {
  await procesador.esperarReposo();
  await prisma.$disconnect();
  await ajeno.prisma.$disconnect();
});

describe('siembra de demostración', () => {
  it('crea las cuentas, las sedes marcadas como demostración y todos los casos, sin errores internos', async () => {
    expect(primera).toMatchObject({ casosCreados: CASOS.length, casosOmitidos: 0, sedesCreadas: SEDES.length, fotosFaltantes: [] });
    expect(primera.fotos).toBe(CASOS.reduce((n, c) => n + (c.fotos?.length ?? 0), 0));
    expect(primera.cuentasCreadas).toBe(correosSembrados(DOMINIO).length);
    const sedes = await prisma.sede.findMany();
    expect(sedes).toHaveLength(SEDES.length);
    expect(sedes.every((s) => s.esDemostracion && s.habilitadaAtencion)).toBe(true);
    expect(errores()).toEqual([]);
  });

  it('cada caso termina en el estado de su flujo y los publicados siguen vigentes en el mapa', async () => {
    const esperado: Record<string, [string, string | null]> = {
      registrado: ['REGISTRADO', null], revision: ['EN_REVISION', null], verificado: ['EN_REVISION', null], publicado: ['EN_ATENCION', null],
      atencion: ['EN_ATENCION', null], atendido: ['CERRADO', 'ATENDIDO'], descartado: ['CERRADO', 'DESCARTADO'],
    };
    const clave = (estado: string, resultado: string | null) => `${estado}/${resultado ?? '-'}`;
    const previsto: Record<string, number> = {};
    for (const c of CASOS) {
      const k = clave(...esperado[c.flujo]!);
      previsto[k] = (previsto[k] ?? 0) + 1;
    }
    const reales = await prisma.incidente.findMany({ where: { id: { not: incidenteAjeno.id } }, select: { estado: true, resultado: true } });
    const obtenido: Record<string, number> = {};
    for (const i of reales) obtenido[clave(i.estado, i.resultado)] = (obtenido[clave(i.estado, i.resultado)] ?? 0) + 1;
    expect(obtenido).toEqual(previsto);
    const vigentes = await prisma.publicacionIncidente.count({ where: { estado: 'VIGENTE', venceEn: { gt: new Date() } } });
    // Verificar publica (decisión del 27/11/2026): verificados y publicados abiertos quedan en el mapa.
    expect(vigentes).toBe(CASOS.filter((c) => c.flujo === 'publicado' || c.flujo === 'verificado').length);
    const mapa = await (await import('supertest')).default(app).get('/api/v1/publico/mapa');
    expect(mapa.status).toBe(200);
  });

  it('reparte las fechas en los últimos días según cada caso', async () => {
    const masAntiguo = Math.max(...CASOS.map((c) => c.dias));
    const envios = await prisma.envioIncidente.findMany({ where: { incidenteId: { not: incidenteAjeno.id } }, select: { recibidoEn: true } });
    const dias = envios.map((e) => (Date.now() - e.recibidoEn.getTime()) / 86_400_000);
    expect(Math.max(...dias)).toBeGreaterThan(masAntiguo - 0.1);
    expect(Math.max(...dias)).toBeLessThan(masAntiguo + 1);
    const incidentes = await prisma.incidente.findMany({ where: { estado: 'CERRADO' } });
    expect(incidentes.every((i) => i.cerradoEn !== null && i.cerradoEn.getTime() < Date.now() - 5 * 86_400_000)).toBe(true);
  });

  it('las cuentas sembradas entran con la contraseña derivada de la semilla', async () => {
    const request = (await import('supertest')).default;
    const correo = `${SEDES.find((s) => s.institucion === 'samu')!.operadores[0]!.usuario}@${DOMINIO}`;
    const r = await request(app).post('/api/v1/auth/institucional/sesiones').set('Origin', ORIGEN).send({ correo, contrasena: claveDe(SEMILLA, correo) });
    expect(r.status).toBe(200);
    const mal = await request(app).post('/api/v1/auth/institucional/sesiones').set('Origin', ORIGEN).send({ correo, contrasena: claveDe('otra-semilla-distinta-de-32-caracteres-o-mas', correo) });
    expect(mal.status).toBe(401);
  });

  it('ningún texto sembrado dice prueba, test, demo, piloto ni ficticio', async () => {
    const prohibido = /\b(prueba\w*|test\w*|demo\w*|piloto\w*|ficticio\w*)\b/i;
    const textos = [
      ...CASOS.flatMap((c) => [c.descripcion, c.cierre ?? '', JSON.stringify(c.precisionSamu ?? {})]),
      ...SEDES.flatMap((s) => [s.nombre, ...s.operadores.map((p) => p.nombre)]),
      ...[...ADMINISTRADORES, ...CIUDADANOS].map((p) => p.nombre),
    ];
    const bd = await prisma.$queryRaw<{ texto: string | null }[]>`
      SELECT descripcion AS texto FROM envios_incidente
      UNION ALL SELECT resumen_ciudadano FROM incidentes
      UNION ALL SELECT nombre FROM usuarios WHERE correo_normalizado LIKE ${`%@${DOMINIO}`}
      UNION ALL SELECT nombre FROM sedes`;
    const historial = await prisma.historialIncidente.findMany();
    for (const t of [...textos, ...bd.map((x) => x.texto ?? ''), ...historial.map((h) => JSON.stringify(h))]) {
      expect(t).not.toMatch(prohibido);
    }
    expect(correosSembrados(DOMINIO).every((c) => c.endsWith(`@${DOMINIO}`))).toBe(true);
  });

  it('es idempotente: una segunda ejecución no crea nada', async () => {
    const antes = { incidentes: await prisma.incidente.count(), usuarios: await prisma.usuario.count(), evidencias: await prisma.evidenciaIncidente.count() };
    const segunda = await sembrar(opciones);
    expect(segunda).toMatchObject({ cuentasCreadas: 0, sedesCreadas: 0, casosCreados: 0, casosOmitidos: CASOS.length, fotos: 0 });
    expect({ incidentes: await prisma.incidente.count(), usuarios: await prisma.usuario.count(), evidencias: await prisma.evidenciaIncidente.count() }).toEqual(antes);
  });

  it('el retiro borra solo lo sembrado, con sus fotos, y deja lo ajeno intacto', async () => {
    const r = await retirar(prisma, DOMINIO, almacen);
    expect(r.incidentes).toBe(CASOS.length);
    expect(r.fotosEliminadas).toBe(primera.fotos);
    expect(r.cuentasBorradas + r.cuentasSuspendidas).toBe(correosSembrados(DOMINIO).length);
    expect(r.sedesBorradas + r.sedesDesactivadas).toBe(SEDES.length);
    expect(await prisma.incidente.findMany({ select: { id: true } })).toEqual([{ id: incidenteAjeno.id }]);
    expect(await prisma.usuario.count({ where: { correoNormalizado: { in: correosSembrados(DOMINIO) }, estado: 'activo' } })).toBe(0);
    expect(await prisma.usuario.count({ where: { correoNormalizado: 'ajena@otro-dominio.pe' } })).toBe(1);
    expect(await prisma.sede.count({ where: { activa: true } })).toBe(0);
  });
});
